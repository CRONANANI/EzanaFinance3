/**
 * Portfolio research, the server half (Dec 27 2026). SERVER ONLY; run it through
 * run-server.js, which supplies the cached price reader and the plan check.
 *
 * Reads the signed-in caller's own portfolio (or the fund of the organization their verified
 * membership names), the closes it needs, and hands them to the pure answer builder.
 *
 * Authorization: every read is filtered by `access.user.id`, or by `access.scope.orgId`, which
 * resolveResearchAccess took from an active membership row. The page context chooses between
 * the caller's own portfolios; it carries no id and no value. Market data requests carry
 * tickers only, never quantities, values or who is asking. The synthesis step sends one model
 * provider shares and ratios, never a dollar amount, a quantity or an identity.
 */
import { getOrgPositionBook } from '@/lib/org-position-book';
import { currentRun } from '@/lib/trading/mock-account-history';
import { replayTradesToValueSeries } from '@/lib/portfolio-trade-replay';
import {
  positionsFromConnected,
  positionsFromMock,
  withSectors,
} from '@/lib/portfolio-research/model';
import { withTimeout } from '@/lib/with-timeout';
import { buildPortfolioAnswer, portfolioNotice, prepare } from './answer';
import { datasetsFor } from '../presentation/stored-access';
import { statements } from '../universe/read';
import { PORTFOLIO_SOURCES } from './context';
import { INDEX_FUND } from './lookthrough';
import { planPortfolio } from './plan';
import { currentSnapshot } from '../learning/releases';
import { FACTOR_TICKERS, MACRO_SERIES } from './regress';
import { runFromPayload } from './run-shape';
import { analysesFor } from './scenarios';
import { synthesize } from './synthesis';
import { cleanThesis } from './thesis';
import { fundKind, stockPool } from './universe';

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const LOOKBACK_DAYS = 400;
const PRICE_BUDGET_MS = 14_000;
const MAX_HOLDINGS = 30;

/** Bars per ticker, and which tickers carry full-market volume. */
async function loadCloses(tickers, from, to, deadline, getCloses, consolidated = {}) {
  const out = {};
  const queue = [...new Set(tickers)];
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const t = queue.shift();
      const r = await withTimeout(
        getCloses(t, from, to),
        Math.max(500, deadline - Date.now()),
        `closes:${t}`,
      );
      /* The reader returns { candles, consolidated }; a plain array is accepted from tests. */
      const candles = Array.isArray(r.value) ? r.value : r.value?.candles;
      if (r.ok && candles?.length) {
        out[t] = candles;
        if (r.value.consolidated) consolidated[t] = true;
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return out;
}

/* ── the caller's portfolios ───────────────────────────────────────────── */

async function readMock(admin, userId) {
  const [p, t] = await Promise.all([
    admin
      .from('mock_portfolios')
      .select('portfolio, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    admin
      .from('mock_trades')
      .select('ticker, quantity, price, trade_type, total_amount, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(5000),
  ]);
  if (p.error) throw new Error(`mock portfolio: ${p.error.message}`);
  const portfolio = p.data?.portfolio || null;
  const positions = positionsFromMock(portfolio, p.data?.updated_at || null);
  return {
    source: 'mock',
    positions,
    cash: Number(portfolio?.cash) || 0,
    portfolio,
    trades: t.data || [],
  };
}

async function readConnected(admin, userId) {
  const { data, error } = await admin
    .from('plaid_holdings')
    .select(
      'ticker_symbol, security_name, security_type, quantity, price_per_share, total_value, cost_basis, synced_at',
    )
    .eq('user_id', userId);
  if (error) throw new Error(`connected holdings: ${error.message}`);
  return {
    source: 'connected',
    positions: positionsFromConnected({ holdings: data || [] }),
    cash: 0,
  };
}

async function readFund(admin, orgId) {
  const book = await getOrgPositionBook(admin, orgId);
  const positions = book
    .filter((p) => p.shares > 0 && p.value > 0)
    .map((p) => ({
      ticker: p.ticker,
      name: p.name,
      type: 'stock',
      quantity: p.shares,
      price: p.current_price ?? p.avg_cost,
      value: p.value,
      cost: p.cost || null,
      sector: p.sector,
      asOf: p.last_priced_at,
    }))
    .sort((a, b) => b.value - a.value);
  return { source: 'fund', positions, cash: 0 };
}

/** Pick the portfolio: the named or selected one, else the only one there is. */
async function resolveBook({ admin, access, intent }) {
  const userId = access.user.id;
  const orgId = access.scope?.orgId || null;
  const read = {
    mock: () => readMock(admin, userId),
    connected: () => readConnected(admin, userId),
    fund: () => (orgId ? readFund(admin, orgId) : null),
  };
  if (intent.source) {
    const book = await read[intent.source]();
    return { book, candidates: [] };
  }
  const all = (await Promise.all([read.connected(), read.mock()])).filter(
    (b) => b?.positions.length,
  );
  return all.length === 1 ? { book: all[0], candidates: [] } : { book: null, candidates: all };
}

async function readSectors(admin, tickers) {
  if (!tickers.length) return {};
  const { data } = await admin
    .from('ticker_sectors')
    .select('ticker, sector, is_current')
    .in('ticker', tickers.slice(0, 100));
  return Object.fromEntries(
    (data || []).filter((r) => r.sector && r.is_current !== false).map((r) => [r.ticker, r.sector]),
  );
}

/** What public N-PORT filings say these funds hold, largest positions first. */
async function readFundHoldings(admin, tickers) {
  if (!tickers.length) return {};
  const { data: funds } = await admin
    .from('sec_etf_funds')
    .select('series_id, ticker, report_date, status')
    .in('ticker', tickers);
  const out = {};
  await Promise.all(
    (funds || [])
      .filter((f) => f.status === 'ok' && f.report_date)
      .slice(0, 14)
      .map(async (f) => {
        const { data } = await admin
          .from('sec_etf_holdings')
          .select('ticker, name, pct_value, asset_category, country')
          .eq('series_id', f.series_id)
          .eq('report_date', f.report_date)
          .order('pct_value', { ascending: false })
          .limit(1000);
        if (data?.length)
          out[f.ticker] = {
            reportDate: f.report_date,
            rows: data.map((r) => ({
              ticker: r.ticker ? String(r.ticker).toUpperCase() : null,
              name: r.name || null,
              pct: Number(r.pct_value) || 0,
              asset: r.asset_category || null,
              country: r.country || null,
            })),
          };
      }),
  );
  return out;
}

/** Sectors for many tickers, in batches. */
async function readManySectors(admin, tickers) {
  const list = [...new Set(tickers.filter(Boolean))].slice(0, 900);
  const parts = await Promise.all(
    Array.from({ length: Math.ceil(list.length / 300) }, (_, i) =>
      admin
        .from('ticker_sectors')
        .select('ticker, sector, is_current')
        .in('ticker', list.slice(i * 300, (i + 1) * 300)),
    ),
  );
  return Object.fromEntries(
    parts
      .flatMap((p) => p.data || [])
      .filter((r) => r.sector && r.is_current !== false)
      .map((r) => [r.ticker, r.sector]),
  );
}

async function readHomes(admin, tickers) {
  const { data } = await admin
    .from('company_industry')
    .select('ticker, business_country')
    .in('ticker', tickers.slice(0, 100));
  return Object.fromEntries(
    (data || []).filter((r) => r.business_country).map((r) => [r.ticker, r.business_country]),
  );
}

/** The reader's active thesis, or their council fund's mandate. Never anyone else's. */
async function readThesis(admin, book, access) {
  if (book.source === 'fund') {
    const { data } = await admin
      .from('org_fund_config')
      .select(
        'investment_thesis, mandate_horizon, investment_style, focus_sectors, excluded_sectors',
      )
      .eq('org_id', access.scope.orgId)
      .maybeSingle();
    return cleanThesis(data, 'fund');
  }
  if (book.source !== 'mock') return null;
  const { data } = await admin
    .from('mock_theses')
    .select(
      'name, objective, time_horizon, risk_tolerance, sector_focus, position_rules, max_single_name_pct',
    )
    .eq('user_id', access.user.id)
    .eq('is_active', true)
    .limit(1);
  return cleanThesis(data?.[0], 'mock');
}

/** Without a plan to read, the answer is no. */
function mayReadContracts(plan) {
  if (!plan) return false;
  const datasets = datasetsFor(plan, 'standard');
  return !datasets || datasets.includes('gov-contracts');
}

function mayReadInsiders(plan) {
  if (!plan) return false;
  const datasets = datasetsFor(plan, 'standard');
  return !datasets || datasets.includes('insider-buys');
}

/** Federal awards by company for the last complete fiscal year, and reported revenue. */
/** Companies read inside the reader's funds. The rest of a fund is said to be unread. */
const FUND_COMPANIES = 60;

async function readContracts(admin, tickers, now) {
  const d = new Date(now);
  /* The federal fiscal year ends on September 30. */
  const year = d.getUTCMonth() >= 9 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const [c, v] = await Promise.all([
    admin
      .from('company_contract_history')
      .select('ticker, awarding_agency, total_amount, award_count')
      .eq('fiscal_year', year)
      .in('ticker', tickers)
      .limit(1000),
    admin
      .from('sec_fundamentals')
      .select('ticker, value, period_end')
      .eq('concept', 'revenue')
      .eq('period_type', 'annual')
      .in('ticker', tickers)
      .order('period_end', { ascending: false })
      .limit(400),
  ]);
  if (c.error) throw new Error(c.error.message);
  const revenue = {};
  for (const r of v.data || [])
    revenue[r.ticker] ||= { value: Number(r.value), periodEnd: r.period_end };
  return {
    contracts: (c.data || []).map((r) => ({ ...r, total_amount: Number(r.total_amount) })),
    revenue,
    year,
  };
}

async function readCongress(admin, tickers, now) {
  const since = iso(now - 365 * DAY);
  const { data, error } = await admin
    .from('congress_trades')
    .select('ticker, type, bioguide_id, transaction_date')
    .in('ticker', tickers)
    .gte('transaction_date', since)
    .limit(2000);
  if (error) throw new Error(error.message);
  return { trades: data || [], since };
}

async function readInsiders(admin, tickers, now) {
  const [rows, oldest] = await Promise.all([
    admin
      .from('sec_insider_transactions')
      .select('issuer_ticker, transaction_code, reporter_cik, transaction_date, value_usd')
      .in('issuer_ticker', tickers)
      .eq('table_kind', 'non_derivative')
      .in('transaction_code', ['P', 'S'])
      .gte('transaction_date', iso(now - 365 * DAY))
      .order('transaction_date', { ascending: false })
      .limit(1000),
    admin
      .from('sec_insider_transactions')
      .select('filed_at')
      .order('filed_at', { ascending: true })
      .limit(1),
  ]);
  if (rows.error || oldest.error) throw new Error((rows.error || oldest.error).message);
  const first = String(oldest.data?.[0]?.filed_at || '').slice(0, 10);
  const year = iso(now - 365 * DAY);
  return {
    since: first > year ? first : year,
    trades: (rows.data || []).map((r) => ({
      ticker: r.issuer_ticker,
      code: r.transaction_code,
      who: r.reporter_cik,
      date: r.transaction_date,
      value: r.value_usd,
    })),
  };
}

/** The mock account's daily value, from the trades of its current run and the same closes that
 *  value its holdings. Null when the log does not explain the account. */
async function mockHistory(book, closes, now) {
  const run = currentRun({ trades: book.trades, portfolio: book.portfolio });
  if (!run.reconciled)
    return {
      points: null,
      trades: null,
      note: 'The recorded trades do not explain today’s holdings, so past performance is not used.',
      boundary: run.boundary,
    };
  if (!run.trades.length)
    return {
      points: null,
      trades: null,
      note: 'No trades are recorded since this account started.',
    };
  const value =
    book.cash +
    book.positions.reduce(
      (s, p) => s + p.quantity * (closes[p.ticker]?.at(-1)?.close ?? p.price),
      0,
    );
  const maps = Object.fromEntries(
    Object.entries(closes).map(([t, c]) => [
      t,
      Object.fromEntries(c.map((x) => [x.date, x.close])),
    ]),
  );
  const replay = await replayTradesToValueSeries({
    trades: run.trades,
    currentCash: book.cash,
    currentValue: value,
    portfolioCreatedAt: run.trades[0].created_at,
    fetchHistoricalPrices: async () => maps,
  });
  /* A traded ticker with no closes would be carried flat at its trade price. */
  const missing = [...new Set(run.trades.map((t) => t.ticker))].filter((t) => !closes[t]);
  return {
    /* The replay runs to the machine's clock; the answer runs to its own. */
    points: replay.points
      .map((p) => ({ day: p.at.slice(0, 10), value: p.value }))
      .filter((p) => p.day <= iso(now)),
    trades: run.trades,
    note:
      [
        missing.length
          ? `No closes were found for ${missing.join(', ')}; those days use trade prices.`
          : null,
        run.ambiguous
          ? 'More than one start date explains this account, so its history begins at the latest one.'
          : null,
      ]
        .filter(Boolean)
        .join(' ') || null,
    boundary: run.earlier ? run.boundary : null,
  };
}

/* ── the run ───────────────────────────────────────────────────────────── */

/**
 * @returns a run object the research route records and streams, with run.portfolio the payload.
 */
export async function runPortfolioResearch({
  question,
  intent,
  access,
  admin,
  /* { focus, strategies, objectives, bookKey } of the caller's last portfolio answer. */
  previous = null,
  runId,
  emit = () => {},
  now = Date.now(),
  getCloses,
  hasRiskPlan,
  /* Optional readers; without one, the answer says that figure is not available. */
  getDividends = null,
  getMacro = null,
  complete = null,
  /* How this reader likes text written (research-preferences.js). Words only. */
  style = '',
  learning = {},
}) {
  const t0 = Date.now();
  const timing = {};
  const clock = async (name, work) => {
    const at = Date.now();
    try {
      return await work;
    } finally {
      timing[name] = (timing[name] || 0) + Date.now() - at;
    }
  };
  const plan = planPortfolio(question, intent, { snapshot: currentSnapshot(), ...learning });
  const finish = (payload) =>
    runFromPayload(payload, {
      plan,
      timing: { ...timing, total: Date.now() - t0 },
      runId,
      startedAt: new Date(t0).toISOString(),
      durationMs: Date.now() - t0,
      orgId: payload.context?.source === 'fund' ? access.scope?.orgId : null,
    });
  emit('stage', { stage: 'understanding' });
  if (!access.user)
    return finish(
      portfolioNotice({
        question,
        intent,
        status: 'signin',
        headline: 'Sign in to use your portfolio',
        text: 'Sonar can only read a portfolio that belongs to you. Sign in and ask again.',
        href: '/auth/signin',
      }),
    );
  if (intent.source === 'fund' && !access.scope?.orgId)
    return finish(
      portfolioNotice({
        question,
        intent,
        status: 'unavailable',
        headline: 'No council fund on this account',
        text: 'You are not an active member of an organization, so there is no fund to read.',
      }),
    );

  emit('stage', { stage: 'retrieving' });
  let resolved;
  try {
    resolved = await clock('portfolio', resolveBook({ admin, access, intent }));
  } catch (e) {
    console.warn('[sonar/portfolio] read failed', e?.message);
    return finish(
      portfolioNotice({
        question,
        intent,
        status: 'unavailable',
        headline: 'Your portfolio could not be read',
        text: 'The holdings did not load, so nothing was calculated. Try again shortly.',
      }),
    );
  }
  const { book, candidates } = resolved;
  if (!book)
    return finish(
      candidates.length
        ? portfolioNotice({
            question,
            intent,
            status: 'clarify',
            headline: 'Which portfolio?',
            text: 'You have more than one. Choose the one to analyze.',
            choices: candidates.map((c) => ({
              source: c.source,
              label: PORTFOLIO_SOURCES[c.source].label,
              question: `For my ${c.source === 'mock' ? 'mock' : 'connected'} portfolio: ${question}`,
            })),
          })
        : portfolioNotice({
            question,
            intent,
            status: 'empty',
            headline: 'No portfolio to analyze yet',
            text: 'Connect a brokerage or start a mock portfolio, then ask again.',
            href: '/company-research?view=portfolio',
          }),
    );
  if (!book.positions.length)
    return finish(
      portfolioNotice({
        question,
        intent,
        status: 'empty',
        headline: `Your ${PORTFOLIO_SOURCES[book.source].label.toLowerCase()} has no holdings`,
        text: 'There is nothing to analyze until it holds at least one position.',
        href: '/company-research?view=portfolio',
      }),
    );

  const tickers = book.positions.map((p) => p.ticker).filter(Boolean);
  const needs = new Set(analysesFor(intent.scenarios));
  if (intent.factorShock) needs.add('macro');
  const [sectorOf, allowed] = await Promise.all([
    readSectors(admin, tickers).catch(() => ({})),
    hasRiskPlan(access.user, admin).catch(() => false),
  ]);
  book.positions = withSectors(book.positions, sectorOf);
  const risk = allowed === true;

  const run =
    book.source === 'mock' ? currentRun({ trades: book.trades, portfolio: book.portfolio }) : null;
  const first =
    run?.reconciled && run.trades.length ? Date.parse(run.trades[0].created_at) - 7 * DAY : now;
  const from = iso(Math.max(now - 3 * 365 * DAY, Math.min(now - LOOKBACK_DAYS * DAY, first)));
  const to = iso(now);
  const traded = run?.reconciled ? run.trades.map((t) => String(t.ticker).toUpperCase()) : [];
  const benchmarks = needs.has('fits') ? ['SPY', 'QQQ', 'IWM', 'DIA'] : [intent.benchmark];
  const deadline = t0 + PRICE_BUDGET_MS;
  const consolidated = {};
  const soft = (p, fallback) => Promise.resolve(p).catch(() => fallback);
  const held = tickers.slice(0, 100);
  const ownFunds = book.positions.filter((p) => fundKind(p)).map((p) => p.ticker);
  const wantsStocks =
    needs.has('screen') && /\b(stocks?|companies|shares of|investments?)\b/i.test(question);

  const proxy = needs.has('indexsectors') ? INDEX_FUND[intent.benchmark] || null : null;

  /* Everything that does not depend on the diagnosis loads together. */
  /* A shared exposure is made from the contract records, so it needs the plan they need. */
  const closed =
    needs.has('exposures') && !mayReadContracts(access.entitlements) ? ['gov-contracts'] : [];
  const [
    closes,
    homeOf,
    dividends,
    macro,
    thesis,
    contracts,
    congress,
    insiders,
    funds,
    disclosures,
  ] = await Promise.all([
    clock(
      'prices',
      loadCloses(
        [
          ...benchmarks,
          intent.benchmark,
          ...tickers.slice(0, MAX_HOLDINGS),
          ...traded,
          ...(risk && needs.has('factors') ? FACTOR_TICKERS : []),
        ],
        from,
        to,
        deadline,
        getCloses,
        consolidated,
      ),
    ),
    needs.has('home') ? soft(readHomes(admin, held), {}) : {},
    needs.has('income') && getDividends
      ? clock('dividends', soft(readDividends(getDividends, held, now, deadline), {}))
      : {},
    getMacro && (needs.has('macro') || needs.has('riskfree'))
      ? clock('macro', soft(readMacro(getMacro, needs, from), {}))
      : {},
    /* A recorded thesis is read when it is asked about, or when changes are proposed. */
    needs.has('thesis') || needs.has('candidates')
      ? soft(readThesis(admin, book, access), null)
      : null,
    needs.has('contracts') && !closed.length ? soft(readContracts(admin, held, now), null) : null,
    needs.has('congress') ? soft(readCongress(admin, held, now), null) : null,
    needs.has('insiders')
      ? mayReadInsiders(access.entitlements)
        ? soft(readInsiders(admin, held, now), null)
        : { closed: true }
      : null,
    needs.has('lookthrough') || (needs.has('exposures') && ownFunds.length)
      ? soft(
          readFundHoldings(admin, [
            ...new Set([proxy, ...ownFunds, wantsStocks && 'IVV'].filter(Boolean)),
          ]),
          {},
        )
      : wantsStocks
        ? soft(readFundHoldings(admin, ['IVV']), {})
        : {},
    needs.has('exposures') ? soft(statements(admin, held), null) : null,
  ]);

  if (book.source === 'mock') {
    const h = await mockHistory(book, closes, now);
    book.points = h.points;
    book.trades = h.trades;
    book.pointsNote = h.note;
    book.boundary = h.boundary;
  }
  delete book.portfolio;

  /* The fund that stands for the index is not one of the reader's holdings. */
  const indexFund = proxy ? funds[proxy] || null : null;
  if (proxy && !ownFunds.includes(proxy)) delete funds[proxy];
  const constituents = [
    ...(indexFund?.rows || []).map((x) => x.ticker),
    ...Object.values(funds).flatMap((f) => f.rows.slice(0, 300).map((x) => x.ticker)),
  ];
  const allSectors = constituents.length
    ? await soft(readManySectors(admin, [...constituents, ...held]), sectorOf)
    : sectorOf;
  /* The largest companies inside the reader's funds, by what is invested in them. Their records are read too. */
  let inside = [];
  let allContracts = contracts;
  if (needs.has('exposures') && disclosures) {
    const value = Object.fromEntries(book.positions.map((h) => [h.ticker, Math.abs(h.value) || 0]));
    const size = new Map();
    for (const f of ownFunds)
      for (const x of funds[f]?.rows || [])
        if (x.ticker && !held.includes(x.ticker))
          size.set(x.ticker, (size.get(x.ticker) || 0) + (value[f] || 1) * x.pct);
    const top = [...size]
      .sort((a, b) => b[1] - a[1])
      .slice(0, FUND_COMPANIES)
      .map(([t]) => t);
    const [said, awards] = top.length
      ? await Promise.all([
          soft(statements(admin, top), null),
          contracts ? soft(readContracts(admin, top, now), null) : null,
        ])
      : [null, null];
    if (said) {
      inside = top;
      Object.assign(disclosures, said);
      if (awards)
        allContracts = {
          ...contracts,
          contracts: [...contracts.contracts, ...awards.contracts],
          revenue: { ...contracts.revenue, ...awards.revenue },
        };
    }
  }
  const extra = {
    inside,
    allContracts,
    consolidated,
    homeOf,
    dividends,
    riskFree: macro.DGS3MO || null,
    macro,
    thesis,
    contracts,
    disclosures,
    closed,
    congress,
    insiders,
    funds,
    indexFund,
    sectorOf: allSectors,
  };
  const input = {
    question,
    intent,
    book,
    closes,
    access: { risk },
    previous,
    extra,
    readAt: new Date(now).toISOString(),
  };
  if (wantsStocks && risk && funds.IVV) {
    const at = prepare(input);
    extra.stocks = stockPool({
      constituents: funds.IVV.rows.filter((x) => x.ticker),
      sectorOf: allSectors,
      held: tickers,
      sectors: at.sectorsAll,
    });
  }

  /* The instruments worth measuring depend on the diagnosis, so they load second. */
  const staged = prepare(input);
  if (staged.wanted.length) {
    emit('stage', { stage: 'verifying_evidence' });
    const pool = staged.wanted.filter((t) => !closes[t]);
    const [more, inside] = await Promise.all([
      clock(
        'screening',
        loadCloses(pool, from, to, Math.max(deadline, Date.now()) + 6000, getCloses, consolidated),
      ),
      soft(
        readFundHoldings(
          admin,
          staged.pool.filter((f) => f.role !== 'stock').map((f) => f.ticker),
        ),
        {},
      ),
    ]);
    Object.assign(closes, more);
    extra.funds = { ...inside, ...funds };
  }

  emit('stage', { stage: 'analyzing' });
  const at = Date.now();
  const calculated = buildPortfolioAnswer(input);
  timing.analytics = Date.now() - at;
  emit('stage', { stage: 'synthesizing' });
  /* The calculated answer is shown at once; the interpretation replaces its words if it
     arrives and passes its checks. */
  if (plan.path === 'analyst' && complete && calculated.answers)
    emit('panel', {
      source: 'portfolio',
      layout: { portfolio: { ...calculated, interpreting: true } },
    });
  const payload = await clock('synthesis', synthesize(calculated, plan, { complete, style }));
  emit('stage', { stage: 'validating' });
  return finish(payload);
}

async function readDividends(getDividends, tickers, now, deadline) {
  const from = iso(now - 5 * 365 * DAY);
  const out = {};
  const queue = [...tickers];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const t = queue.shift();
        const r = await withTimeout(
          getDividends(t, from),
          Math.max(500, deadline - Date.now()),
          `div:${t}`,
        );
        /* null means it could not be read, which is not the same as paying nothing. */
        out[t] = r.ok && Array.isArray(r.value) ? r.value : null;
      }
    }),
  );
  return out;
}

async function readMacro(getMacro, needs, from) {
  const ids = [
    ...(needs.has('macro') ? MACRO_SERIES.map((m) => m.id) : []),
    ...(needs.has('riskfree') ? ['DGS3MO'] : []),
  ];
  const rows = await Promise.all(ids.map((id) => getMacro(id, from).catch(() => null)));
  return Object.fromEntries(ids.map((id, i) => [id, rows[i]]).filter(([, v]) => v?.length));
}

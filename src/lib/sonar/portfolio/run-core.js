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
 * tickers only, never quantities, values or who is asking.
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
import { buildPortfolioAnswer, portfolioNotice } from './answer';
import { PORTFOLIO_SOURCES } from './context';
import { analysesFor } from './scenarios';
import { FUND_UNIVERSE } from './strategies';
import { runFromPayload } from './run-shape';

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const LOOKBACK_DAYS = 400;
const PRICE_BUDGET_MS = 14_000;
const MAX_HOLDINGS = 30;

async function loadCloses(tickers, from, to, deadline, getCloses) {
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
      if (r.ok && r.value?.length) out[t] = r.value;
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

/** What public N-PORT filings say these funds hold; tickers only. */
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
      .slice(0, 12)
      .map(async (f) => {
        const { data } = await admin
          .from('sec_etf_holdings')
          .select('ticker, pct_value')
          .eq('series_id', f.series_id)
          .eq('report_date', f.report_date)
          .not('ticker', 'is', null)
          .order('pct_value', { ascending: false })
          .limit(1000);
        if (data?.length)
          out[f.ticker] = {
            reportDate: f.report_date,
            rows: data.map((r) => ({
              ticker: String(r.ticker).toUpperCase(),
              pct: Number(r.pct_value) || 0,
            })),
          };
      }),
  );
  return out;
}

/** The mock account's daily value, from the trades of its current run and the same closes that
 *  value its holdings. Null when the log does not explain the account. */
async function mockHistory(book, closes) {
  const run = currentRun({ trades: book.trades, portfolio: book.portfolio });
  if (!run.reconciled)
    return {
      points: null,
      trades: null,
      note: 'The recorded trades do not explain today’s holdings, so past performance is not used.',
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
    points: replay.points.map((p) => ({ day: p.at.slice(0, 10), value: p.value })),
    trades: run.trades,
    note: missing.length
      ? `No closes were found for ${missing.join(', ')}; those days use trade prices.`
      : null,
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
  previousFocus = null,
  previousStrategies = [],
  runId,
  emit = () => {},
  now = Date.now(),
  getCloses,
  hasRiskPlan,
}) {
  const t0 = Date.now();
  const finish = (payload) =>
    runFromPayload(payload, {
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
    resolved = await resolveBook({ admin, access, intent });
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
  const closes = await loadCloses(
    [...benchmarks, intent.benchmark, ...tickers.slice(0, MAX_HOLDINGS), ...traded],
    from,
    to,
    deadline,
    getCloses,
  );

  if (book.source === 'mock') {
    const h = await mockHistory(book, closes);
    book.points = h.points;
    book.trades = h.trades;
    book.pointsNote = h.note;
  }
  delete book.portfolio;

  /* Research candidates: only for the strategies that will be offered, only on plans that
     include holding-level risk. */
  let pool = [];
  if (risk && (needs.has('candidates') || needs.has('compare'))) {
    emit('stage', { stage: 'verifying_evidence' });
    const draft = buildPortfolioAnswer({
      question,
      intent,
      book,
      closes,
      access: { risk },
      previousFocus,
      previousStrategies,
      readAt: new Date(now).toISOString(),
    });
    pool = [
      ...new Set(
        draft.strategies.flatMap((s) =>
          FUND_UNIVERSE.filter((f) => s.roles.includes(f.role)).map((f) => f.ticker),
        ),
      ),
    ].filter((t) => !tickers.includes(t));
    Object.assign(
      closes,
      await loadCloses(
        pool.filter((t) => !closes[t]),
        from,
        to,
        deadline + 6000,
        getCloses,
      ),
    );
  }
  const fundTickers = [
    ...new Set([
      ...(needs.has('overlap')
        ? book.positions
            .filter((p) => /etf|fund/i.test(`${p.type} ${p.sector}`))
            .map((p) => p.ticker)
        : []),
      ...pool,
    ]),
  ];
  const fundHoldings = await readFundHoldings(admin, fundTickers).catch(() => ({}));

  emit('stage', { stage: 'analyzing' });
  const payload = buildPortfolioAnswer({
    question,
    intent,
    book,
    closes,
    access: { risk },
    fundHoldings,
    previousFocus,
    previousStrategies,
    readAt: new Date(now).toISOString(),
  });
  emit('stage', { stage: 'synthesizing' });
  return finish(payload);
}

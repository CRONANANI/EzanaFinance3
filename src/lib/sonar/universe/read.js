/**
 * Who is in a research universe, and their figures, read in batches (Phase VII-B, Dec 29 2026). SERVER ONLY.
 *
 * One query answers for many companies, so an industry costs about as many reads as a company does. No model and
 * no market data request. A private list is read for its owner or for the council the request was verified for,
 * and is never put in a shared cache. Each part fails to a reason of its own.
 */
import { getOrgPositionBook } from '@/lib/org-position-book';
import { cacheGet, cacheSet } from '@/lib/sonar/engine/cache';
import { INDUSTRIES } from './ask';
import { CONCEPTS } from './measures';
import { isPrivateUniverse, universeOf } from './contract';
import { taggedStatements } from './dependencies';
import { QUARTER_CONCEPTS, SPLIT } from './quarters';

const DAY = 864e5;
const PAGE = 1000;
const CHUNK = 36;
/* Ownership is counted from every holding of every manager, so fewer companies fit in one answer. */
const POSITION_MOST = 40;
const TAGGED_MOST = 40;
const PRICED_MOST = 30;
const STATED = ['infrastructure_commitments', 'customer_concentration', 'export_risk'];
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const chunks = (xs, n) =>
  Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n));
const rowsOf = async (q) => {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data || [];
};
async function pages(build, max) {
  const out = [];
  for (let p = 0; p < max; p += 1) {
    // eslint-disable-next-line no-await-in-loop
    const got = await rowsOf(build().range(p * PAGE, p * PAGE + PAGE - 1));
    out.push(...got);
    if (got.length < PAGE) return out;
  }
  /* A list that was cut without a word would be taken for the whole. */
  throw new Error('The list is longer than its limit.');
}
/** The last federal year that has ended. It closes on September 30. */
export const federalYear = (now) =>
  now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

/* The largest first, by the newest calendar year most companies have filed. */
async function bySize(admin, members, now) {
  const frame = `CY${now.getUTCFullYear() - 1}`;
  const found = await Promise.all(
    chunks(
      members.map((m) => m.ticker),
      300,
    ).map((t) =>
      rowsOf(
        admin
          .from('sec_fundamentals')
          .select('ticker, value')
          .eq('concept', 'revenue')
          .eq('frame', frame)
          .in('ticker', t)
          .limit(PAGE),
      ),
    ),
  );
  const size = new Map(found.flat().map((r) => [r.ticker, Number(r.value)]));
  return [...members].sort((a, b) => (size.get(b.ticker) ?? -1) - (size.get(a.ticker) ?? -1));
}
const named = (r) => ({
  ticker: String(r.ticker).toUpperCase(),
  cik: r.cik || null,
  name: r.entity_name || null,
});

async function sectorMembers(admin, sectors) {
  return pages(
    () =>
      admin
        .from('ticker_sectors')
        .select('ticker, cik, sector')
        .in('sector', sectors)
        .eq('is_current', true)
        .order('ticker'),
    4,
  );
}

const RESOLVE = {
  named: async (admin, { companies }) => ({
    members: companies,
    criteria: 'Named in the question',
    source: 'The question',
  }),
  industry: async (admin, { spec, now }) => {
    const i = spec.sic
      ? { label: spec.label, sic: [spec.sic] }
      : INDUSTRIES.find((x) => x.id === spec.id);
    const rows = await pages(
      () =>
        admin
          .from('company_industry')
          .select('ticker, cik, entity_name')
          .in('sic', i.sic)
          .order('ticker'),
      3,
    );
    return {
      label: i.label,
      members: await bySize(admin, rows.map(named), now),
      criteria: `Files with the SEC under industry code ${i.sic.join(', ')}`,
      source: 'SEC company register',
      basis: 'the largest by revenue',
      limits: ['A company files under one code, whatever else it does.'],
    };
  },
  sector: async (admin, { spec, now }) => ({
    label: spec.id,
    members: await bySize(admin, (await sectorMembers(admin, [spec.id])).map(named), now),
    criteria: `Classified under ${spec.id}`,
    source: 'Ezana’s sector table',
    basis: 'the largest by revenue',
  }),
  contractors: async (admin, { now }) => {
    const year = federalYear(now);
    const rows = await pages(
      () =>
        admin
          .from('company_contract_history')
          .select('ticker, awarding_agency, total_amount')
          .eq('fiscal_year', year)
          .order('ticker')
          .order('awarding_agency'),
      12,
    );
    const sum = new Map();
    for (const r of rows)
      sum.set(r.ticker, (sum.get(r.ticker) || 0) + (Number(r.total_amount) || 0));
    return {
      members: [...sum]
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([ticker]) => ({ ticker })),
      criteria: `Federal money committed to it in fiscal ${year}, matched to a listed company`,
      source: 'Federal award records',
      basis: 'the ones with the most committed',
      limits: [
        'Awards are matched by reviewed names. Unmatched subsidiaries and subcontracts are missing.',
      ],
    };
  },
  watchlist: async (admin, { scope }) => {
    if (!scope?.userId) return { why: 'Sign in to use your watchlists' };
    const rows = await rowsOf(
      admin
        .from('user_watchlist_items')
        .select('ticker')
        .eq('user_id', scope.userId)
        .not('ticker', 'is', null)
        .order('created_at')
        .limit(500),
    );
    return {
      members: [...new Set(rows.map((r) => String(r.ticker).toUpperCase()))].map((ticker) => ({
        ticker,
      })),
      criteria: 'Any company on one of your watchlists',
      source: 'Your watchlists',
      basis: 'in the order you added them',
    };
  },
  council_positions: async (admin, { scope }) => {
    if (!scope?.orgId) return { why: 'You are not in an active council here' };
    const book = await getOrgPositionBook(admin, scope.orgId);
    return {
      members: book
        .filter((p) => p.shares > 0)
        .sort((a, b) => b.value - a.value)
        .map((p) => ({ ticker: p.ticker, name: p.name })),
      criteria: 'Held in the council’s fund today',
      source: 'The council’s position book',
      basis: 'the largest positions',
    };
  },
  council_coverage: async (admin, { scope, now }) => {
    if (!scope?.orgId) return { why: 'You are not in an active council here' };
    const rows = await rowsOf(
      admin.from('org_sector_coverage').select('sector').eq('org_id', scope.orgId).limit(200),
    );
    const sectors = [...new Set(rows.map((r) => r.sector).filter(Boolean))];
    if (!sectors.length) return { why: 'No sector coverage is set for your council' };
    return {
      members: await bySize(admin, (await sectorMembers(admin, sectors)).map(named), now),
      criteria: `In a sector the council covers: ${sectors.join(', ')}`,
      source: 'The council’s coverage and Ezana’s sector table',
      basis: 'the largest by revenue',
    };
  },
};

/** @returns {Promise<{ universe?: object, why?: string }>} */
export async function readUniverse(
  admin,
  spec,
  { companies = [], scope = {}, depth = 'standard', now = new Date() },
) {
  const got = await RESOLVE[spec.kind](admin, { spec, companies, scope, now });
  if (got.why) return { why: got.why };
  if (!got.members.length) return { why: 'No company is on file for this group' };
  return { universe: universeOf({ kind: spec.kind, observedOn: iso(now), depth, ...got }) };
}

/** The company's own industry, for a question about one company that needs others to compare it with. */
export async function industryOf(admin, ticker) {
  const { data } = await admin
    .from('company_industry')
    .select('sic, sic_description')
    .eq('ticker', ticker)
    .maybeSingle();
  return data?.sic
    ? {
        kind: 'industry',
        sic: data.sic,
        label: String(data.sic_description || 'Its industry').replace(/^Services-/, ''),
      }
    : null;
}

async function results(admin, tickers, now) {
  const since = iso(now.getTime() - 4 * 365 * DAY);
  const got = await Promise.all(
    chunks(tickers, CHUNK).map((t) =>
      pages(
        () =>
          admin
            .from('sec_fundamentals')
            .select('ticker, concept, period_end, value')
            .in('ticker', t)
            .in('concept', CONCEPTS)
            .eq('period_type', 'annual')
            .gte('period_end', since)
            .order('ticker')
            .order('concept')
            .order('frame'),
        3,
      ),
    ),
  );
  return got.flat();
}
/* Quarters for two years and one, the newest years, and the share counts on report covers. */
async function quarterly(admin, tickers, now) {
  const read = (t, concepts, type, days) =>
    pages(
      () =>
        admin
          .from('sec_fundamentals')
          .select('ticker, concept, period_type, period_end, value')
          .in('ticker', t)
          .in('concept', concepts)
          .eq('period_type', type)
          .gte('period_end', iso(now.getTime() - days * DAY))
          .order('ticker')
          .order('concept')
          .order('frame'),
      3,
    );
  const got = await Promise.all(
    chunks(tickers, CHUNK).flatMap((t) => [
      read(t, QUARTER_CONCEPTS, 'quarter', 800),
      read(t, QUARTER_CONCEPTS, 'annual', 550),
      read(t, ['shares_outstanding'], 'instant', 200),
    ]),
  );
  return got.flat();
}
/* Stored closes only. No price is requested for a comparison. */
async function storedPrices(admin, tickers, now) {
  const rows = (
    await Promise.all(
      chunks(tickers.slice(0, PRICED_MOST), 6).map((t) =>
        rowsOf(
          admin
            .from('price_data_cache')
            .select('ticker, date, close')
            .in('ticker', t)
            .gte('date', iso(now.getTime() - 200 * DAY))
            .order('date')
            .limit(PAGE),
        ),
      ),
    )
  ).flat();
  const out = {};
  for (const r of rows) {
    const close = Number(r.close);
    if (!(close > 0)) continue;
    const had = out[r.ticker];
    const move = had ? close / had.close : 1;
    out[r.ticker] = {
      close,
      date: String(r.date).slice(0, 10),
      jump: Boolean(had?.jump) || move >= SPLIT || move <= 1 / SPLIT,
    };
  }
  return out;
}
async function contracts(admin, tickers, now) {
  const year = federalYear(now);
  const rows = (
    await Promise.all(
      chunks(tickers, 60).map((t) =>
        pages(
          () =>
            admin
              .from('company_contract_history')
              .select('ticker, fiscal_year, awarding_agency, total_amount')
              .in('ticker', t)
              .in('fiscal_year', [year, year - 1])
              .order('ticker')
              .order('fiscal_year')
              .order('awarding_agency'),
          4,
        ),
      ),
    )
  ).flat();
  const out = {};
  for (const r of rows) {
    const v = Number(r.total_amount) || 0;
    const x = (out[r.ticker] ||= { year, now: 0, before: 0, agencies: [] });
    if (r.fiscal_year === year) {
      x.now += v;
      if (v > 0) x.agencies.push({ agency: r.awarding_agency, amount: v });
    } else x.before += v;
  }
  return out;
}
/* The two newest quarters most managers have reported. A manager that is missing from either is left out. */
async function positions(admin, tickers, now) {
  const end = new Date(now.getTime() - 47 * DAY);
  const q = Math.floor(end.getUTCMonth() / 3);
  const to = iso(Date.UTC(end.getUTCFullYear(), q * 3, 0));
  const from = iso(Date.UTC(end.getUTCFullYear(), q * 3 - 3, 0));
  const { data, error } = await admin.rpc('sec_13f_universe_cohort', {
    p_tickers: tickers.slice(0, POSITION_MOST),
    p_period: to,
    p_prior: from,
  });
  if (error) throw new Error(error.message);
  const rows = {};
  for (const r of data || []) {
    const middle = Number(r.middle_ratio);
    rows[r.ticker] = {
      now: Number(r.shares_now),
      before: Number(r.shares_prior),
      managers: r.managers,
      held: r.held_now,
      from,
      to,
      /* When the middle manager's count jumps by half or more, the shares were split. That is not buying. */
      split: middle >= 1.45 || (middle > 0 && middle <= 0.67),
    };
  }
  return { rows, managers: data?.[0]?.managers || 0, from, to };
}
async function congress(admin, tickers, now) {
  const rows = await pages(
    () =>
      admin
        .from('congress_trades')
        .select('ticker, type')
        .in('ticker', tickers)
        .gte('disclosure_date', iso(now.getTime() - 365 * DAY))
        .order('id'),
    8,
  );
  const out = {};
  for (const r of rows) {
    const x = (out[r.ticker] ||= { buys: 0, sells: 0 });
    if (/purchase|buy/i.test(r.type)) x.buys += 1;
    else if (/sale|sell/i.test(r.type)) x.sells += 1;
  }
  return out;
}
export async function statements(admin, tickers) {
  const rows = await rowsOf(
    admin
      .from('company_disclosures')
      .select('ticker, kind, party, quote, filed_at, source_url')
      .in('ticker', tickers)
      .in('kind', STATED)
      .eq('review_status', 'approved')
      .order('filed_at', { ascending: false })
      .limit(PAGE),
  );
  const out = {};
  for (const r of rows)
    (out[r.ticker] ||= []).push({
      kind: r.kind,
      party: r.party,
      quote: r.quote,
      filedAt: r.filed_at,
      url: r.source_url,
    });
  return out;
}

/* Customers and markets that the newest annual report tags with a share of revenue. */
async function tagged(admin, tickers) {
  const rows = await rowsOf(
    admin
      .from('company_report_facts')
      .select('ticker, filed_at, facts, source_url')
      .in('ticker', tickers.slice(0, TAGGED_MOST))
      .eq('form_type', '10-K')
      .order('filed_at', { ascending: false })
      .limit(TAGGED_MOST * 2),
  );
  const out = {};
  for (const r of rows)
    out[r.ticker] ||= taggedStatements({ facts: r.facts, filedAt: r.filed_at, url: r.source_url });
  return out;
}
/** Two readers of one kind of statement. The tagged share stands beside the quote, and replaces nothing. */
export const joinStatements = (...parts) => {
  const out = {};
  for (const p of parts)
    for (const [t, list] of Object.entries(p || {})) out[t] = [...(out[t] || []), ...list];
  return out;
};

const NEEDS = {
  contracts: /\b(?:government|federal|contracts?|contractors?|procurement|agenc\w+|defen[cs]e)\b/i,
  positions: /\b(?:institution\w*|13f|funds?|managers?|ownership|positioning|holders?)\b/i,
  congress: /\b(?:congress\w*|senators?|politicians?|lawmakers?)\b/i,
};
/** What a question needs beside results. A search for what to look into reads them all, where the plan allows. */
export const extrasFor = (asks, question) => {
  const all = asks.includes('research_discovery');
  return {
    contracts: all || asks.includes('shared_dependencies') || NEEDS.contracts.test(question),
    positions: all || NEEDS.positions.test(question),
    congress: NEEDS.congress.test(question),
    statements: all || asks.includes('shared_dependencies'),
    prices: asks.includes('universe_valuation'),
    quarters: asks.includes('universe_quarters') || asks.includes('universe_valuation'),
  };
};

/**
 * @param {{ admin, universe, asks, question, may: (source) => boolean, now?, ms? }} q
 * @returns {Promise<{ rows, x: object, read: object }>}  `read`: by panel, whether it was asked and why not
 */
export async function readUniverseFacts({
  admin,
  universe,
  asks,
  question,
  may,
  now = new Date(),
  ms = 7000,
}) {
  const tickers = universe.members.map((m) => m.ticker);
  const want = extrasFor(asks, question);
  const read = {};
  const open = !isPrivateUniverse(universe);
  /* Public records only, by the companies and the day. A private list never makes a shared key. */
  const kept = async (name, work) => {
    if (!open || universe.kind === 'named') return work();
    const key = `universe:v1:${name}:${universe.kind}:${universe.criteria}:${tickers.length}:${iso(now)}`;
    const hit = await cacheGet(key);
    if (hit !== undefined) return hit;
    const got = await work();
    await cacheSet(key, got, 6 * 3600);
    return got;
  };
  const part = async (name, panel, source, on, work) => {
    if (!on) return null;
    if (panel) read[panel] = { asked: true, why: null };
    if (!may(source)) {
      if (panel) read[panel].why = 'Your plan does not include this dataset, so it was not read';
      return null;
    }
    let t;
    try {
      const v = await Promise.race([
        kept(name, work),
        new Promise((_, no) => {
          t = setTimeout(() => no(new Error('time')), ms);
        }),
      ]);
      return v;
    } catch {
      if (panel) read[panel].why = 'This dataset could not be read in time';
      return null;
    } finally {
      clearTimeout(t);
    }
  };
  const [rows, c, p, g, s, f, quarters, prices] = await Promise.all([
    part('results', 'universe', 'company_financials', true, () => results(admin, tickers, now)),
    part('contracts', 'universeContracts', 'contracts_history', want.contracts, () =>
      contracts(admin, tickers, now),
    ),
    part('positions', 'universePositions', 'holder_positioning', want.positions, () =>
      positions(admin, tickers, now),
    ),
    part('congress', 'universeCongress', 'congress_company', want.congress, () =>
      congress(admin, tickers, now),
    ),
    part('statements', null, 'disclosures', want.statements, () => statements(admin, tickers)),
    part('tagged', null, 'filing_facts', want.statements, () => tagged(admin, tickers)),
    part('quarters', 'universeQuarters', 'company_financials', want.quarters, () =>
      quarterly(admin, tickers, now),
    ),
    part('prices', 'universePrices', 'price_performance', want.prices, () =>
      storedPrices(admin, tickers, now),
    ),
  ]);
  if (p)
    read.universePositions.limit = `${p.managers.toLocaleString('en-US')} managers reported in both quarters, ${p.from} and ${p.to}. Others are left out and are not counted as sellers.${tickers.length > POSITION_MOST ? ` Read for the first ${POSITION_MOST} companies.` : ''}`;
  if (c)
    read.universeContracts.limit = `Federal commitments are for the fiscal year ended September 30, ${federalYear(now)}. Defense awards appear up to 90 days late.`;
  return {
    rows: rows || [],
    x: { contracts: c, positions: p?.rows, congress: g, disclosures: joinStatements(s, f), now },
    quarters: want.quarters ? { rows: quarters || [], prices: prices || {} } : null,
    read,
  };
}

/**
 * The correlation panel for standard and deep research (Sonar 6.7 final, benchmark 02:
 * "How closely did the big chip stocks move together in 2026?").
 *
 * Universe: the tickers the question names, or a documented basket when it names a group
 * ("big chip stocks"); never inferred beyond that. Period: the calendar year the question
 * names (to today when it is the current year), otherwise the trailing twelve months.
 * Prices: getDailyOhlcv (lib/prices/daily-bars), one bounded request per ticker. A ticker is
 * used only when its bars carry a stated adjustment (split-adjusted, or split- and
 * dividend-adjusted); unadjusted or unknown bars are excluded with the reason, never treated
 * as clean returns. Returns: daily log price returns; the basis is stated (dividends are
 * included only when every ticker's bars are dividend-adjusted). No model call.
 */
import { correlationMatrix, MIN_OBSERVATIONS } from '../quant/correlation.js';
import { CORRELATION_RE } from '../answer-contract.js';

export const CORRELATION_PANEL_VERSION = 'sonar-correlation-panel-1';

/* A documented basket for a named group: fixed membership, stated in the answer. */
export const CORRELATION_BASKETS = [
  {
    id: 'large_us_semis',
    re: /\b(?:big|large|largest|major|biggest|top)\b[^.?]{0,20}\b(?:chip|semiconductor|semi)s?\b|\b(?:chip|semiconductor)\s+(?:giants|majors|leaders)\b/i,
    label: 'Large US-listed semiconductor stocks',
    tickers: ['NVDA', 'AVGO', 'AMD', 'QCOM', 'TXN', 'INTC', 'MU', 'ADI'],
    definition:
      'Ezana basket: eight of the largest US-listed semiconductor companies by market capitalization (fixed membership: NVDA, AVGO, AMD, QCOM, TXN, INTC, MU, ADI).',
  },
];

const STOP = new Set([
  'AI',
  'US',
  'USA',
  'CEO',
  'ETF',
  'YTD',
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  'FY',
  'DCF',
  'EPS',
  'GDP',
  'THE',
  'AND',
  'HOW',
  'DID',
]);

/** Whether a question asks about co-movement. */
export function wantsCorrelation(question = '') {
  return CORRELATION_RE.test(String(question || ''));
}

/** The universe: named tickers (two or more) or a documented basket. */
export function correlationUniverse(question = '', { tickers = [] } = {}) {
  const q = String(question || '');
  const named = [
    ...new Set([
      ...tickers.map((t) => String(t).toUpperCase()),
      ...(q.match(/\b[A-Z]{2,5}\b/g) || []).filter((t) => !STOP.has(t)),
    ]),
  ];
  if (named.length >= 2)
    return {
      id: 'named',
      label: named.join(', '),
      tickers: named.slice(0, 12),
      definition: 'The tickers named in the question.',
    };
  const b = CORRELATION_BASKETS.find((x) => x.re.test(q));
  return b ? { id: b.id, label: b.label, tickers: b.tickers, definition: b.definition } : null;
}

/** The observation period: a named calendar year, or the trailing twelve months. */
export function correlationPeriod(question = '', now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const m = /\b(?:in|during|for|through|over)\s+((?:19|20)\d{2})\b/i.exec(String(question || ''));
  if (m) {
    const y = Number(m[1]);
    const to = `${y}-12-31` < today ? `${y}-12-31` : today;
    return { from: `${y}-01-01`, to, label: to === today ? `${y} to date` : String(y) };
  }
  const from = new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  return { from, to: today, label: 'trailing twelve months' };
}

const ADJ_OK = new Set(['splits', 'splits_dividends']);

export async function buildCorrelationPanel({
  question,
  tickers = [],
  now = new Date(),
  getOhlcv,
  ms = 6000,
}) {
  const universe = correlationUniverse(question, { tickers });
  if (!universe)
    return {
      status: 'unavailable',
      reason: 'The question names no stocks or documented group to correlate.',
    };
  if (typeof getOhlcv !== 'function')
    return { status: 'unavailable', reason: 'No daily price source is available in this run.' };
  const period = correlationPeriod(question, now);
  /* A little history before the period so the first return in it has a prior close. */
  const from = new Date(Date.parse(period.from) - 10 * 86400000).toISOString().slice(0, 10);
  const fetched = await Promise.all(
    universe.tickers.map(async (t) => {
      let timer = null;
      const data = await Promise.race([
        Promise.resolve(getOhlcv(t, from, period.to)).catch(() => null),
        new Promise((r) => {
          timer = setTimeout(() => r(null), ms);
        }),
      ]);
      if (timer) clearTimeout(timer);
      return [t, data];
    }),
  );
  const excluded = [];
  const series = {};
  const adjustments = {};
  const providers = {};
  for (const [t, data] of fetched) {
    const bars = (data?.bars || []).filter(
      (b) => b && b.date >= period.from && b.date <= period.to,
    );
    if (!data || !bars.length) {
      excluded.push({ ticker: t, reason: 'no daily prices for the period' });
      continue;
    }
    if (!ADJ_OK.has(data.adjustment)) {
      excluded.push({
        ticker: t,
        reason: 'prices without a stated split adjustment (not used as returns)',
      });
      continue;
    }
    series[t] = bars.map((b) => ({ date: b.date, close: b.close }));
    adjustments[t] = data.adjustment;
    providers[t] = data.source || null;
  }
  /* One adjustment basis per answer: split-only (price) returns and dividend-adjusted (total)
     returns are not comparable, so the larger group is kept (split-only on a tie) and the
     others are excluded with the reason, never mixed into one matrix. */
  const byBasis = { splits: [], splits_dividends: [] };
  for (const [t, a] of Object.entries(adjustments)) byBasis[a].push(t);
  if (byBasis.splits.length && byBasis.splits_dividends.length) {
    const keep =
      byBasis.splits_dividends.length > byBasis.splits.length ? 'splits_dividends' : 'splits';
    const drop = keep === 'splits' ? 'splits_dividends' : 'splits';
    for (const t of byBasis[drop]) {
      excluded.push({
        ticker: t,
        reason:
          keep === 'splits'
            ? 'dividend-adjusted prices while the others are split-adjusted only (bases are not mixed)'
            : 'split-adjusted prices only while the others are dividend-adjusted (bases are not mixed)',
      });
      delete series[t];
      delete adjustments[t];
      delete providers[t];
    }
  }
  if (Object.keys(series).length < 2)
    return {
      status: 'unavailable',
      reason:
        'Fewer than two stocks have daily prices with one stated adjustment basis for the period, so no correlation is computed.',
      excluded,
    };
  const m = correlationMatrix(series, { minObservations: MIN_OBSERVATIONS });
  if (m.observations < MIN_OBSERVATIONS)
    return {
      status: 'unavailable',
      reason: `Only ${m.observations} shared trading-day returns in the period; at least ${MIN_OBSERVATIONS} are needed to state a correlation.`,
      excluded,
    };
  const allDiv = Object.values(adjustments).every((a) => a === 'splits_dividends');
  return {
    status: 'ok',
    section: {
      version: CORRELATION_PANEL_VERSION,
      universe,
      period,
      basis: allDiv
        ? 'Daily log returns of split- and dividend-adjusted closes.'
        : 'Daily log price returns of split-adjusted closes (dividends not included).',
      adjustments,
      excluded,
      provenance: correlationProvenance(series, providers, allDiv),
      ...m,
      /* The rebased series is long; keep it as values on the aligned dates. */
      dates: { from: m.dates.from, to: m.dates.to, all: m.dates.all },
    },
  };
}

/* Provider names as the reader sees them (lib/prices/daily-bars sources). */
export const PRICE_PROVIDERS = {
  fmp: {
    label: 'Financial Modeling Prep, end-of-day prices',
    adjustment: 'split-adjusted, not dividend-adjusted',
  },
  alpaca: {
    label: 'Alpaca market data, daily bars (IEX feed)',
    adjustment: 'split- and dividend-adjusted',
  },
};

/**
 * Where each series came from and how complete it is: the provider, the sessions it has in
 * the period, and the sessions it lacks against the union of every stock's sessions (a halt,
 * a late listing or a provider gap). The matrix itself uses only the sessions every stock
 * traded, so a missing session is dropped for every pair that includes that stock.
 */
export function correlationProvenance(series, providers, allDiv) {
  const union = new Set();
  for (const rows of Object.values(series)) for (const r of rows) union.add(r.date);
  const coverage = Object.fromEntries(
    Object.entries(series).map(([t, rows]) => [
      t,
      {
        sessions: rows.length,
        missing: union.size - new Set(rows.map((r) => r.date)).size,
        first: rows[0]?.date || null,
        last: rows[rows.length - 1]?.date || null,
        provider: providers[t] || null,
      },
    ]),
  );
  return {
    dataset: 'Ezana daily price history',
    providers: [...new Set(Object.values(providers).filter(Boolean))],
    adjustment: allDiv ? 'splits_dividends' : 'splits',
    returns: 'Daily log returns, ln(close on a session / close on the prior shared session)',
    unionSessions: union.size,
    coverage,
  };
}

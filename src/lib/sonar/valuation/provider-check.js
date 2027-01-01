/**
 * What the daily provider check asks for (api/cron/sonar-provider-check) and how it notes an answer. Pure.
 * The subjects are a control the provider has long covered, companies that listed recently, and two names that
 * have no listing at all. They are test subjects: no answer is built from this list.
 */
const quarterly = { period: 'quarter', limit: 8 };
const FULL = [
  ['profile', {}],
  ['quote', {}],
  ['income-statement', quarterly],
  ['balance-sheet-statement', quarterly],
  ['cash-flow-statement', quarterly],
  ['historical-market-capitalization', { limit: 10 }],
  ['analyst-estimates', { period: 'annual', limit: 6 }],
  ['ratios-ttm', {}],
  ['key-metrics-ttm', {}],
  ['stock-peers', {}],
  ['shares-float', {}],
];
const BRIEF = FULL.filter(([p]) =>
  ['profile', 'income-statement', 'balance-sheet-statement', 'analyst-estimates'].includes(p),
);

export const CHECKS = [
  ...[
    ['MSFT', FULL],
    ['ANT', FULL],
    ['CRWV', BRIEF],
  ].flatMap(([subject, list]) =>
    list.map(([path, params]) => ({ subject, path, params: { symbol: subject, ...params } })),
  ),
  ...['anthropic', 'openai', 'spacex'].map((query) => ({
    subject: query,
    path: 'search-name',
    params: { query, limit: 10 },
  })),
  { subject: 'treasury', path: 'treasury-rates', params: {} },
  { subject: 'news', path: 'news/stock', params: { symbols: 'ANT', limit: 5 } },
];

/** How many rows, how new, and the first row's figures and short words: enough to see what is usable. */
export function shapeOf(data) {
  if (data == null) return { rows: 0 };
  const rows = Array.isArray(data) ? data : [data];
  const first = rows[0] || {};
  const dates = rows
    .map((r) => r?.date || r?.publishedDate)
    .filter(Boolean)
    .map((d) => String(d).slice(0, 10))
    .sort();
  return {
    rows: rows.length,
    from: dates[0] || null,
    newest: dates.at(-1) || null,
    sample: Object.fromEntries(
      Object.entries(first)
        .filter(([, v]) => typeof v === 'number' || (typeof v === 'string' && v.length <= 60))
        .slice(0, 45),
    ),
  };
}

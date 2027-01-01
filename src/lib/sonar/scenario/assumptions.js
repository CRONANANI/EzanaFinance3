/**
 * Assumptions, in one shape, for every forward-looking method (Phase VI, Dec 28 2026).
 *
 * An assumption is not a fact. Each says where it came from, in this order of preference, and a value the
 * reader gave is never replaced by another:
 *
 *   user          stated in the question
 *   guidance      the company's own numerical outlook, from its results release (scenario/guided.js)
 *   estimate      a dated consensus of analysts
 *   history       what the company did in a stated period, carried forward
 *   default       a convention of the method, the same for every company
 *   illustrative  chosen to show a range. Not a forecast, and not what anybody expects
 *   solved        what the method worked out from the others
 *
 * Pure. Tested in scripts/check-sonar-scenario.mjs.
 */
import { ok, pct, points, signed, times, money } from './figures.js';

export const ORIGINS = {
  user: 'You gave this',
  guidance: 'Company outlook',
  estimate: 'Analysts’ estimate',
  history: 'Carried forward from results',
  default: 'Convention of the method',
  illustrative: 'Illustration, not a forecast',
  solved: 'Worked out',
};
const A = (label, unit, lo, hi, x = {}) => ({ label, unit, lo, hi, ...x });
/* `lo` and `hi`: outside them a value is refused and said to be, not bent to fit. */
export const ASSUMPTIONS = {
  revenue_growth: A('Revenue growth a year', 'pct', -0.9, 3),
  earnings_growth: A('Growth in earnings a share, a year', 'pct', -0.9, 3),
  fcf_growth: A('Growth in free cash flow a year', 'pct', -0.9, 3),
  gross_margin: A('Gross margin', 'pct', -1, 1),
  operating_margin: A('Operating margin', 'pct', -2, 1),
  tax_rate: A('Tax rate', 'pct', 0, 0.6),
  capex_share: A('Capital spending, share of revenue', 'pct', 0, 2),
  cash_margin: A('Free cash flow, share of revenue', 'pct', -2, 1),
  return_on_equity: A('Return on shareholders’ equity', 'pct', -1, 2),
  book_growth: A('Growth in book value a year', 'pct', -0.2, 0.5),
  depreciation_share: A('Depreciation, share of revenue', 'pct', 0, 1),
  working_capital: A('Working capital, share of the change in revenue', 'pct', -1, 2),
  discount_rate: A('Discount rate', 'pct', 0.005, 0.5),
  required_return: A('Return a year the buyer wants', 'pct', 0, 1),
  terminal_growth: A('Growth after the forecast', 'pct', -0.05, 0.06),
  multiple: A('Price to earnings at the end', 'times', 0.5, 300),
  cash_multiple: A('Price to free cash flow at the end', 'times', 0.5, 300),
  interest_rate: A('Interest rate on debt', 'pct', 0, 0.3),
  cash_yield: A('Interest earned on cash', 'pct', 0, 0.2),
  coverage: A('Operating income over interest', 'times', 1, 50),
  share_change: A('Change in the number of shares a year', 'pct', -0.5, 1),
  below_operating_line: A('Net income for each dollar of operating income', 'ratio', 0.2, 1.5),
  amount: A('Amount', 'money', 0, 5e12),
  dividend_change: A('Change in the dividend', 'pct', -1, 10),
  asset_life: A('Years the investment is used', 'years', 1, 50),
  fixed_costs: A('Operating costs that stay when revenue falls', 'pct', 0, 1),
  refinanced_share: A('Part of maturing debt that is borrowed again', 'pct', 0, 1),
  others_change: A('Change in the other segments and corporate costs', 'pct', -1, 3),
  dividend_yield: A('Dividends a year, share of the price', 'pct', 0, 0.3),
  market_shock: A('Fall or rise of the market', 'pct', -0.95, 2),
  sector_shock: A('Fall or rise of a sector', 'pct', -0.95, 2),
  security_shock: A('Fall or rise of a holding', 'pct', -1, 5),
  rate_move: A('Change in the 10-year Treasury yield', 'points', -0.1, 0.1),
  currency_move: A('Change in the US dollar', 'pct', -0.6, 1),
  commodity_move: A('Change in the oil price', 'pct', -0.95, 5),
  years: A('Years', 'years', 1, 10),
};
const TEXT = {
  pct: (v, a) => (/change|move|shock/.test(a) ? signed(v) : pct(v)),
  points: (v) => points(v, 2),
  times,
  money: (v) => money(v),
  years: (v) => `${v} ${v === 1 ? 'year' : 'years'}`,
  ratio: (v) => v.toFixed(2),
};

/**
 * @param {string} id  a key of ASSUMPTIONS
 * @param {string} origin  a key of ORIGINS
 * @param {{ basis?: string, asOf?: string, as?: string, label?: string, path?: number[] }} x
 *   `as`: another id for a second value of the same kind; `path`: one value a year
 * @returns {object|null} null when the value is outside the range the method can use
 */
export function assume(id, value, origin, x = {}) {
  const def = ASSUMPTIONS[id];
  if (!def || !ORIGINS[origin]) throw new Error(`Unknown assumption ${id} or origin ${origin}`);
  if (!ok(value) || value < def.lo || value > def.hi) return null;
  return {
    id: x.as || id,
    of: id,
    label: x.label || def.label,
    value,
    unit: def.unit,
    text: x.text || TEXT[def.unit](value, id),
    origin,
    originLabel: ORIGINS[origin],
    basis: x.basis || null,
    asOf: x.asOf || null,
  };
}

/** The first usable value, in the order given. A reader's own value comes first wherever there is one. */
export const firstOf = (...xs) => xs.find((x) => x) || null;

/* ── what a question states ────────────────────────────────────────────── */

const N = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const P = String.raw`${N}\s?(?:%|percent\b|per cent\b)`;
/* Never past an "and", which starts the next thing said. */
const GAP = String.raw`(?:(?!\band\b)[^.;?%\d]){0,40}?`;
const MONEY = String.raw`\$?\s?(\d{1,4}(?:[.,]\d+)?)\s?(trillion|billion|million|tn|bn|mn|[tbm]\b)`;
const SIZE = { t: 1e12, b: 1e9, m: 1e6 };
const DOWN =
  /\b(?:fall\w*|fell|drop\w*|declin\w*|shrink\w*|contract\w*|lower|down|cut\w*|slid\w*|los\w+|crash\w*|decreas\w*|reduc\w*|tumbl\w*|plung\w*|weaken\w*|slump\w*)\b/i;
const re = (s) => new RegExp(s, 'i');

const RULES = [
  ['terminal_growth', re(String.raw`${P} (?:terminal|perpetual|long[- ](?:term|run)) growth`)],
  ['discount_rate', re(String.raw`${P} (?:discount rate|wacc|cost of capital)`)],
  [
    'terminal_growth',
    re(String.raw`(?:terminal|perpetual|perpetuity|long[- ](?:term|run)) growth${GAP}${P}`),
  ],
  ['discount_rate', re(String.raw`(?:discount rate|wacc|cost of capital)${GAP}${P}`)],
  ['discount_rate', re(String.raw`${P}\s(?:discount rate|wacc|cost of capital)`)],
  [
    'required_return',
    re(
      String.raw`(?:want|need|require\w*|earn|make|for) (?:an? )?${P}\s(?:annual(?:ized)? |yearly )?returns?`,
    ),
  ],
  ['required_return', re(String.raw`returns? of ${P}`)],
  ['required_return', re(String.raw`${P}\s(?:annual(?:ized)?|yearly|a year) returns?`)],
  ['tax_rate', re(String.raw`tax rate${GAP}${P}`)],
  ['fcf_growth', re(String.raw`(?:free )?cash flow (?:growth|grows?|growing|rises?)${GAP}${P}`)],
  [
    'fcf_growth',
    re(String.raw`(?:free )?cash flow (?:falls?|declines?|drops?|shrinks?)${GAP}${P}`),
  ],
  [
    'earnings_growth',
    re(
      String.raw`(?:earnings|eps|profits?) (?:growth|grows?|growing|rises?|falls?|declines?|drops?|shrinks?)${GAP}${P}`,
    ),
  ],
  [
    'revenue_growth',
    re(
      String.raw`(?:revenues?|sales|top[- ]line)(?: growth)? (?:grow\w*|slow\w*|ris\w*|fall\w*|declin\w*|drop\w*|shrink\w*|accelerat\w*|decelerat\w*|increas\w*|is|of|at|to|stays?|remains?|averages?)${GAP}${P}`,
    ),
  ],
  [
    'revenue_growth',
    re(
      String.raw`(?<!earnings |terminal |cash flow |eps )growth (?:slow\w*|fall\w*|drop\w*|is|of|at|to|stays?|averages?|accelerat\w*)${GAP}${P}`,
    ),
  ],
  ['revenue_growth', re(String.raw`${P} (?:annual |yearly )?(?:revenue|sales) growth`)],
  ['gross_margin', re(String.raw`gross margins?${GAP}${P}`)],
  ['operating_margin', re(String.raw`(?:operating |ebit )margins?${GAP}${P}`)],
  [
    'operating_margin',
    re(
      String.raw`(?<!gross |net |profit )margins? (?:fall|falls|drop|drops|declin\w*|rise|rises|expand\w*|compress\w*|contract\w*|of|at|to|is|stays?)${GAP}${P}`,
    ),
  ],
  [
    'capex_share',
    re(String.raw`(?:capex|capital (?:spending|expenditures?))${GAP}${P} of (?:revenue|sales)`),
  ],
  [
    'interest_rate',
    re(String.raw`(?:interest rate|refinanc\w*|borrow\w*|debt)${GAP}(?:at|of|to) ${P}`),
  ],
  [
    'dividend_change',
    re(
      String.raw`(?:rais\w*|increas\w*|hik\w*|cut\w*|reduc\w*|lower\w*) (?:its |the )?dividends?${GAP}${P}`,
    ),
  ],
  [
    'dividend_change',
    re(String.raw`dividends? (?:rises?|falls?|grows?|increases?|is cut|is raised)${GAP}${P}`),
  ],
  ['share_change', re(String.raw`(?:share count|shares outstanding|number of shares)${GAP}${P}`)],
];
const MULTIPLE = [
  re(
    String.raw`(\d{1,3}(?:\.\d+)?)\s?(?:x|times)\s(?:its |the )?(?:forward |trailing |expected |future )?(?:earnings|profits?|eps)`,
  ),
  re(
    String.raw`(?:p\/?e|earnings multiple|price[- ]to[- ]earnings(?: ratio)?|multiple)${String.raw`[^.;?%\d]{0,30}?`}(\d{1,3}(?:\.\d+)?)\s?(?:x|times)?(?![\d%])`,
  ),
];

/**
 * The assumptions a question states, as decimals. A change ("by 2 points") is kept apart from a level.
 * @returns {Record<string, { value: number, change: boolean, text: string }>}
 */
export function readAssumptions(question) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 600);
  const out = {};
  for (const [id, r] of RULES) {
    if (out[id]) continue;
    const m = q.match(r);
    if (!m) continue;
    let v = Number(m[1]) / 100;
    const said = m[0];
    const change =
      /\bby\s+(?:about |around )?-?\d/i.test(said) &&
      !/growth$|^dividend_change|^share_change/.test(id);
    const signedAlready = v < 0;
    /* "Growth slows to 5%" is five; "revenue falls 5%" is minus five. */
    const falls =
      DOWN.test(said) &&
      !/\bto\s+(?:about |around |just |only )?-?\d/i.test(said) &&
      !/growth (?:fall|drop|slow)/i.test(said);
    if (falls && !signedAlready && (change || /growth$|change$/.test(id))) v = -v;
    out[id] = { value: v, change, text: said.trim() };
  }
  for (const r of MULTIPLE) {
    const m = q.match(r);
    if (m && !out.multiple)
      out.multiple = { value: Number(m[1]), change: false, text: m[0].trim() };
  }
  const y = q.match(
    /\b(?:over|for|in|within|next)\s+(?:the (?:next|coming) )?(\d{1,2}|two|three|four|five|seven|ten)[- ]?years?\b/i,
  );
  if (y) {
    const W = { two: 2, three: 3, four: 4, five: 5, seven: 7, ten: 10 };
    out.years = { value: W[y[1].toLowerCase()] || Number(y[1]), change: false, text: y[0].trim() };
  }
  const $ = q.match(re(MONEY));
  if ($)
    out.amount = {
      value: Number($[1].replace(',', '')) * SIZE[$[2][0].toLowerCase()],
      change: false,
      text: $[0].trim(),
    };
  const bp = q.match(re(String.raw`\b(\d{1,3})\s?(?:basis points|bps?)\b`));
  if (bp) out.basis_points = { value: Number(bp[1]) / 1e4, change: true, text: bp[0] };
  return out;
}

/** The reader's value for one assumption, with a change applied to what it changes. */
export function stated(said, id, { from = null, ...x } = {}) {
  const s = said?.[id];
  if (!s) return null;
  if (s.change && !ok(from)) return null;
  return assume(id, s.change ? from + s.value : s.value, 'user', {
    basis: `“${s.text}”`,
    ...x,
  });
}
/** Stated values a method could not use, so they are named and not dropped in silence. */
export const refused = (said, used) =>
  Object.entries(said || {})
    .filter(([id, s]) => ASSUMPTIONS[id] && !used.has(id) && !assume(id, s.value, 'user'))
    .map(([id, s]) => `${ASSUMPTIONS[id].label}: “${s.text}” is outside what can be calculated.`);

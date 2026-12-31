/**
 * Management's numerical guidance, from the company's own results release (Phase VI-B, Dec 28 2026).
 *
 * One statement gives one record: a metric, a value or a range, and the fiscal period it is for, in the
 * company's words. A sentence about the future with no figure is not guidance here. A figure whose period or
 * basis cannot be told is kept as `unresolved` with its sentence, and nothing uses it. Analysts' estimates
 * are never read as guidance. No model reads anything.
 *
 * Whether guidance went up or down is worked out from the company's own earlier figure for the same metric,
 * period and basis, and not from the wording.
 *
 * Pure. Tested in scripts/check-filing-facts.mjs.
 */
export const GUIDANCE_VERSION = 'guidance-pattern-v1';
export const GUIDANCE_STATUS = [
  'initial',
  'raised',
  'lowered',
  'narrowed',
  'reaffirmed',
  'withdrawn',
  'unresolved',
];

const M = (id, unit, re) => ({ id, unit, re });
/* In this order: "operating income" before "operating margin" would be wrong only if they overlapped. */
export const GUIDANCE_METRICS = [
  M('gross_margin', 'share', /\bgross (?:profit )?margins?(?: percentage| rate)?\b/i),
  M('operating_margin', 'share', /\boperating (?:profit )?margins?\b/i),
  M(
    'eps',
    'per_share',
    /\b(?:diluted )?(?:earnings|net income|EPS|income)(?: \(loss\))? per (?:diluted |common )*share\b|\bdiluted EPS\b|\bEPS\b/i,
  ),
  M('free_cash_flow', 'money', /\bfree cash flow\b/i),
  M(
    'operating_cash_flow',
    'money',
    /\b(?:operating cash flow|cash (?:flow |provided )?(?:from|by) operat\w+(?: activities)?)\b/i,
  ),
  M('capex', 'money', /\b(?:capital expenditures?|capital spending|capex)\b/i),
  M(
    'operating_income',
    'money',
    /\b(?:operating income|income from operations|operating profit)\b/i,
  ),
  M('adjusted_ebitda', 'money', /\badjusted EBITDA\b/i),
  M('operating_expenses', 'money', /\b(?:total )?operating expenses\b|\btotal expenses\b/i),
  M('deliveries', 'count', /\b(?:commercial (?:airplane|aircraft) |vehicle )?deliveries\b/i),
  M('revenue', 'money', /\b(?:net |total |consolidated )*(?:revenues?|sales)\b/i),
];

const FORWARD =
  /\b(?:expects?|expected|anticipates?|anticipated|projects?|projected|forecasts?|guidance|outlook|estimates?|targets?|targeting|sees|will be|to be (?:in the range|between|approximately))\b/i;
const WITHDRAW =
  /\b(?:withdraw\w*|withdrew|suspend\w*|no longer (?:provid\w+|issu\w+)|not (?:providing|issuing))\b[^.]{0,60}\b(?:guidance|outlook|forecast)\b/i;
/* Not what the company expects of itself, or not a figure for a period ahead. */
const NOT_IT =
  /\b(?:analysts?|consensus|industry|market size|addressable|compared (?:to|with) (?:our |the |prior )?(?:guidance|outlook)|exceed(?:ed|ing) (?:our |the )?(?:guidance|outlook)|above (?:our |the )?(?:guidance|outlook)|long[- ]term target|by (?:the end of )?20[3-9]\d|forward-looking statements?|risks and uncertainties)\b/i;
const N = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
const SCALE = String.raw`(?:\s?(trillion|billion|million|thousand))?`;
const TO = String.raw`\s?(?:to|and|-|–|—|through)\s?`; // reads a dash in filings: em-dash-ok
const MONEY = {
  range: new RegExp(String.raw`\$\s?(${N})${SCALE}${TO}\$?\s?(${N})${SCALE}`, 'i'),
  point: new RegExp(String.raw`\$\s?(${N})${SCALE}`, 'i'),
};
const PCT = {
  range: new RegExp(String.raw`(${N})\s?%?${TO}(${N})\s?(?:%|percent)`, 'i'),
  point: new RegExp(String.raw`(${N})\s?(?:%|percent)`, 'i'),
};
const COUNT = {
  range: new RegExp(String.raw`(${N})()${TO}(${N})()`, 'i'),
  point: new RegExp(String.raw`(${N})()`, 'i'),
};
const PLUS_MINUS = new RegExp(
  String.raw`(?:plus or minus|\+\/-|±)\s?(\$)?\s?(${N})\s?(%|percent|basis points|bps|billion|million|cents)?`,
  'i',
);
const K = { trillion: 1e12, billion: 1e9, million: 1e6, thousand: 1e3 };
const num = (s) => Number(String(s).replace(/,/g, ''));
const GROWTH = /\b(?:grow\w*|growth|increas\w*|decreas\w*|declin\w*|up|down)\b/i;

const ORD = { first: 1, second: 2, third: 3, fourth: 4 };
const YEAR = String.raw`(?:fiscal(?: year)?|full[- ]year|calendar(?: year)?|FY)?\s?'?(20\d\d)`;
/** The fiscal period a phrase names: "Q4 FY2026", "FY2026". */
export function periodOf(text) {
  const s = String(text || '');
  const q =
    s.match(
      new RegExp(
        String.raw`\b(first|second|third|fourth)[- ](?:fiscal )?quarter(?: of| for|,)?(?: the)?(?: our)?\s?${YEAR}\b`,
        'i',
      ),
    ) ||
    s.match(new RegExp(String.raw`\bQ([1-4])[ ,]*${YEAR}\b`, 'i')) ||
    s.match(/\b(first|second|third|fourth)[- ]quarter (?:fiscal )?(?:year )?(20\d\d)\b/i);
  if (q) return `Q${ORD[q[1].toLowerCase()] || q[1]} FY${q[2]}`;
  const y =
    s.match(
      /\b(?:fiscal(?: year)?|full[- ]year|FY|calendar(?: year)?|year ending [A-Z][a-z]+ \d+,)\s?'?(20\d\d)\b/i,
    ) ||
    s.match(/\b(20\d\d) (?:full[- ]year|fiscal year|annual|guidance|outlook)\b/i) ||
    s.match(/\bfor (?:the )?(?:year )?(20\d\d)\b/i) ||
    /* "2025 capital expenditures": the year in front of the metric. */
    s.match(
      /\b(20\d\d) (?:capital|total|net|revenues?|sales|operating|adjusted|diluted|free|gross|EPS)\b/i,
    );
  return y ? `FY${y[1]}` : null;
}

const basisOf = (s) =>
  /\bnon-GAAP\b|\badjusted\b|\bcore\b|\bcomparable\b/i.test(s)
    ? /(?<!non-)\bGAAP and non-GAAP\b/i.test(s)
      ? 'both'
      : 'non_gaap'
    : /(?<!non-)\bGAAP\b/i.test(s)
      ? 'gaap'
      : null;

function spread(s, low, high, unit) {
  const m = s.match(PLUS_MINUS);
  if (!m || low !== high) return [low, high];
  const by = num(m[2]);
  const u = (m[3] || '').toLowerCase();
  const d =
    unit === 'share'
      ? /basis|bps/.test(u)
        ? by / 1e4
        : by / 100
      : /%|percent/.test(u)
        ? (low * by) / 100
        : /cents/.test(u)
          ? by / 100
          : m[1]
            ? by * (K[u] || 1)
            : null;
  return d == null ? [low, high] : [low - d, high + d];
}

/** The value or range in one piece of a sentence. */
function valueOf(piece, unit) {
  const asShare = unit === 'share';
  const set = asShare ? PCT : unit === 'count' ? COUNT : MONEY;
  const clean = piece.replace(PLUS_MINUS, ' ');
  const r = clean.match(set.range);
  let low;
  let high;
  if (r) {
    if (asShare) [low, high] = [num(r[1]) / 100, num(r[2]) / 100];
    else {
      /* "$4.1 to $4.3 billion": the scale at the end is for both. */
      const k2 = K[(r[4] || '').toLowerCase()];
      const k1 = K[(r[2] || '').toLowerCase()] || k2;
      [low, high] = [num(r[1]) * (k1 || 1), num(r[3]) * (k2 || k1 || 1)];
    }
  } else {
    const p = clean.match(set.point);
    if (!p) return null;
    low = asShare ? num(p[1]) / 100 : num(p[1]) * (K[(p[2] || '').toLowerCase()] || 1);
    high = low;
  }
  if (!(Number.isFinite(low) && Number.isFinite(high))) return null;
  [low, high] = spread(piece, low, high, unit);
  return low <= high
    ? { low, high, point: r ? null : (low + high) / 2, at: (r || clean.match(set.point)).index }
    : null;
}

const plausible = (metric, v) =>
  metric.unit === 'share'
    ? v.high <= 1 && v.low >= -1
    : metric.unit === 'per_share'
      ? Math.abs(v.high) < 1000
      : metric.unit === 'count'
        ? v.low >= 10
        : v.low >= 1e5;

const pieces = (text) =>
  String(text || '')
    .replace(/\u00a0/g, ' ')
    .split(/\n+|(?<=[a-z0-9)%”"]\.)\s+(?=[A-Z“"•])|\s*[•●▪]\s*|;\s+(?=[A-Z])/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 15 && s.length <= 700);

/**
 * @param {string} text  the release as plain text
 * @param {{ currency?: string }} [opt]
 * @returns {Array<{ metric, unit, low, high, point, growth, period, basis, resolved, why, quote }>}
 */
export function readGuidance(text, { currency = 'USD' } = {}) {
  const out = [];
  let heading = null;
  const seen = new Set();
  const push = (r) => {
    const k = [r.metric, r.period, r.basis, r.growth, r.low, r.high].join('|');
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ currency: r.unit === 'share' ? null : currency, ...r });
  };
  for (const s of pieces(text)) {
    /* "Our outlook for the fourth quarter of fiscal 2026 is as follows:" sets the period of the lines under it. */
    const lead =
      /\b(?:outlook|guidance|expect\w*)\b/i.test(s) && /(?::|as follows\.?|following\.?)$/i.test(s);
    const title = s.length < 110 && /\b(?:outlook|guidance)\b/i.test(s);
    const p = periodOf(s);
    if (lead || title)
      heading = { period: p || heading?.period || null, basis: basisOf(s), left: 14 };
    else if (heading) heading.left -= 1;
    const under = heading && heading.left >= 0 ? heading : null;
    if (WITHDRAW.test(s)) {
      const m = GUIDANCE_METRICS.find((x) => x.re.test(s));
      push({
        metric: m?.id || 'all',
        unit: m?.unit || null,
        low: null,
        high: null,
        point: null,
        growth: false,
        period: p || under?.period || null,
        basis: null,
        withdrawn: true,
        resolved: true,
        why: null,
        quote: s,
      });
      continue;
    }
    if (NOT_IT.test(s) || (!FORWARD.test(s) && !under)) continue;
    const found = GUIDANCE_METRICS.map((m) => ({ m, at: s.search(m.re) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => a.at - b.at)
      /* "Non-GAAP diluted earnings per share" is not also "sales". */
      .filter((x, i, all) => !all.some((y, j) => j < i && y.at === x.at));
    if (!found.length) continue;
    /* More than two metrics in a sentence: which figure is whose is not certain enough. */
    found.forEach(({ m, at }, i) => {
      const end = found[i + 1]?.at ?? s.length;
      const piece = s.slice(at, end);
      const both = basisOf(s) === 'both' && /respectively/i.test(s);
      if (both) {
        /* "GAAP and non-GAAP gross margins are expected to be 74.8% and 75.0%, respectively, plus or minus 50 basis points" */
        const set = m.unit === 'share' ? PCT.point : MONEY.point;
        const all = [
          ...piece.replace(PLUS_MINUS, ' ').matchAll(new RegExp(set.source, 'gi')),
        ].slice(0, 2);
        if (all.length === 2)
          all.forEach((x, k) => {
            const scale = K[(x[2] || all[1][2] || '').toLowerCase()] || 1;
            const v = m.unit === 'share' ? num(x[1]) / 100 : num(x[1]) * scale;
            const [low, high] = spread(piece, v, v, m.unit);
            const period = p || under?.period || null;
            push({
              metric: m.id,
              unit: m.unit,
              low,
              high,
              point: v,
              growth: false,
              period,
              basis: k ? 'non_gaap' : 'gaap',
              resolved: Boolean(period),
              why: period ? null : 'no_period',
              quote: s,
            });
          });
        return;
      }
      let v = valueOf(piece, m.unit);
      let growth = false;
      let unit = m.unit;
      if (m.unit !== 'share') {
        const g = valueOf(piece, 'share');
        /* "Revenue to grow 8% to 10%": growth, unless a sum of money comes first. */
        if (g && GROWTH.test(s) && (!v || g.at < v.at)) {
          v = /\b(?:decreas\w*|declin\w*|down)\b/i.test(piece)
            ? { ...g, low: -g.high, high: -g.low, point: g.point == null ? null : -g.point }
            : g;
          growth = true;
          unit = 'share';
        }
      } else if (/\b(?:basis points|bps)\b/i.test(piece) && !/%|percent/.test(piece)) return;
      if (!v || !plausible({ ...m, unit }, v)) return;
      const period = p || under?.period || null;
      const said = basisOf(piece) || basisOf(s.slice(0, at)) || under?.basis || null;
      /* "GAAP and non-GAAP gross margin" with one figure: which of the two it is, the sentence does
         not say. It is kept with its sentence, and nothing uses it. */
      const one = said === 'both' ? null : said;
      const why = !period
        ? 'no_period'
        : found.length > 3
          ? 'many_metrics'
          : said === 'both'
            ? 'two_bases'
            : null;
      push({
        metric: m.id,
        unit,
        low: v.low,
        high: v.high,
        point: v.point,
        growth,
        period,
        basis: one,
        resolved: !why,
        why,
        quote: s,
      });
    });
  }
  return out.slice(0, 40);
}

const same = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-4;
const mid = (r) => r.point ?? (r.low + r.high) / 2;
export const guidanceKey = (r) =>
  [
    r.metric,
    r.growth ? 'growth' : 'level',
    r.period,
    r.basis || 'not_said',
    /* Another unit or currency is another figure, not a revision. */
    r.unit,
    r.currency || '',
  ].join('|');

/**
 * Each statement beside the company's own earlier one for the same thing.
 * @param {object[]} rows  records with `publishedAt`
 * @returns {object[]} newest first, with `status` and `supersededBy` (an accession number)
 */
export function guidanceHistory(rows) {
  const sorted = [...rows].sort((a, b) =>
    String(a.publishedAt).localeCompare(String(b.publishedAt)),
  );
  const last = new Map();
  const out = [];
  for (const r of sorted) {
    if (!r.resolved) {
      out.push({ ...r, status: 'unresolved', supersededBy: null });
      continue;
    }
    if (r.withdrawn) {
      const row = { ...r, status: 'withdrawn', supersededBy: null };
      for (const [k, p] of last)
        if ((r.metric === 'all' || p.metric === r.metric) && (!r.period || p.period === r.period)) {
          p.supersededBy = r.accession || null;
          last.delete(k);
        }
      out.push(row);
      continue;
    }
    const k = guidanceKey(r);
    const p = last.get(k);
    /* Two statements in one release are one statement. */
    if (p && p.accession === r.accession) continue;
    const status = !p
      ? 'initial'
      : same(r.low, p.low) && same(r.high, p.high)
        ? 'reaffirmed'
        : same(mid(r), mid(p))
          ? r.high - r.low < p.high - p.low
            ? 'narrowed'
            : 'reaffirmed'
          : mid(r) > mid(p)
            ? 'raised'
            : 'lowered';
    const row = {
      ...r,
      status,
      supersededBy: null,
      before: p ? { low: p.low, high: p.high, publishedAt: p.publishedAt } : null,
    };
    if (p) p.supersededBy = r.accession || null;
    last.set(k, row);
    out.push(row);
  }
  return out.reverse();
}

/** The guidance in force: the newest for each metric and period, not withdrawn and not yet reported. */
export const inForce = (history) =>
  history.filter((r) => !r.supersededBy && !['withdrawn', 'unresolved'].includes(r.status));

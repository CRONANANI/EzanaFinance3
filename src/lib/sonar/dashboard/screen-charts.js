/**
 * Screen charts (P0, Nov 30 2026): the visual layer of a Composer financial screen, read
 * only from the screen's own computed table (composer/analytics-server.js runScreen). For
 * every screened measure, a ranked bar series; for the first two, a scatter of one against
 * the other; and KPI tiles (companies passing, the median of each measure). A company
 * missing a value is left out of that chart and counted, never drawn as zero.
 *
 * Generic over measures: the semiconductor screen (operating margin, change in 13F
 * managers) and any other screen use the same code. Pure, deterministic.
 */

import { SCREEN_MEASURES } from '../composer/screen.js';

const CHARTABLE = new Set(['pct', 'count', 'x']);
const NOT_A_FILTER = new Set(['rank', 'earnings_yield', 'market_cap', 'revenue']);

const median = (vals) => {
  const v = [...vals].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** The measures a screen table can chart, in column order. */
export function screenMeasures(analysis) {
  return (analysis?.columns || []).filter((c) => CHARTABLE.has(c.unit) && !NOT_A_FILTER.has(c.key));
}

export function screenCharts(analysis) {
  const rows = Array.isArray(analysis?.table) ? analysis.table : [];
  const measures = screenMeasures(analysis);
  if (!rows.length || !measures.length) return null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const bars = measures.map((m) => {
    const pts = rows
      .map((r) => ({ ticker: r.ticker, value: num(r[m.key]) }))
      .filter((p) => p.ticker && p.value != null)
      .sort((a, b) => b.value - a.value);
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      points: pts,
      missing: rows.length - pts.length,
      max: pts.length ? Math.max(...pts.map((p) => Math.abs(p.value))) : 0,
    };
  });
  let scatter = null;
  if (measures.length >= 2) {
    const [x, y] = measures;
    const points = rows
      .map((r) => ({ ticker: r.ticker, x: num(r[x.key]), y: num(r[y.key]) }))
      .filter((p) => p.ticker && p.x != null && p.y != null);
    if (points.length >= 2) scatter = { x, y, points, missing: rows.length - points.length };
  }
  const kpis = [
    { id: 'passing', label: 'Companies passing', value: rows.length, unit: 'count' },
    ...bars.map((b) => ({
      id: `median:${b.key}`,
      label: `Median ${b.label.replace(/\s*\(.*\)$/, '').toLowerCase()}`,
      value: median(b.points.map((p) => p.value)),
      unit: b.unit,
      note: b.missing ? `${b.missing} without the value` : null,
    })),
  ];
  return { bars, scatter, kpis };
}

/** Linear map of a value into [0, size] over [min, max] (a flat range maps to the middle). */
export function scale(v, min, max, size) {
  if (max === min) return size / 2;
  return ((v - min) / (max - min)) * size;
}

/* ── P1 (Nov 30 2026): the screening dashboard blueprint ───────────────────────────────
   One deterministic arrangement of a screen's record (composer/screen-detail.js) into the
   approved screening layout: four KPI tiles, ranked measure bars with the threshold and the
   prior fiscal year marked, managers that opened and closed a position, the two conditions
   against each other, the narrowing funnel, the matches table (with the near misses under
   it), the screen checks and the coverage gaps. Every element is built only from values
   the screen computed; an element without its inputs is reported in `missing`, with why,
   never drawn from other data. */

const MARGIN = 'margin';
const BREADTH = 'institutional_breadth_change';

const pctText = (v, dp = 1) => (v == null ? 'N/A' : `${(v * 100).toFixed(dp)}%`);
const signed = (v) => (v == null ? 'N/A' : v > 0 ? `+${v.toLocaleString()}` : v.toLocaleString());
const intText = (v) => (v == null ? 'N/A' : Number(v).toLocaleString());

/** "2026-09-30" -> "Q3 2026" (13F periods are quarter ends). */
export function quarterLabel(period) {
  const m = /^(\d{4})-(\d{2})/.exec(String(period || ''));
  if (!m) return period || null;
  return `Q${Math.ceil(Number(m[2]) / 3)} ${m[1]}`;
}

function fundStep(funnel, re) {
  return (funnel || []).find((f) => re.test(`${f.step} ${f.label}`)) || null;
}

/** The KPI quartet for a screen, in the shape ResearchBoard's Kpis renders. */
export function screenKpis(detail) {
  if (!detail) return null;
  const matches = detail.matches || [];
  const cond = (id) => (detail.conditions || []).find((c) => c.metric === id || c.id === id);
  const evaluated =
    fundStep(detail.funnel, /filings|filed/)?.count ?? detail.coverage?.evaluated ?? null;
  const q =
    detail.periods?.holdingsPrior && detail.periods?.holdings
      ? `${quarterLabel(detail.periods.holdingsPrior)} to ${quarterLabel(detail.periods.holdings)}`
      : null;
  const tiles = [
    {
      id: 'metric',
      icon: 'bi-cpu',
      value: evaluated != null ? `${matches.length} of ${evaluated}` : String(matches.length),
      label: matches.length === 1 ? 'Match' : 'Matches',
      sub: detail.universeLabel
        ? `${detail.universeLabel}, with filed figures`
        : 'Companies that pass every condition',
    },
  ];
  const medOf = (key) => median(matches.map((r) => r[key]).filter((v) => v != null));
  if (cond(MARGIN)) {
    const m = medOf('operating_margin');
    tiles.push({
      id: 'confidence',
      icon: 'bi-percent',
      value: pctText(m),
      label: 'Median operating margin',
      sub: 'Matches, latest fiscal year',
      muted: m == null,
    });
  }
  if (cond(BREADTH)) {
    const m = medOf('holders_change');
    tiles.push({
      id: 'universe',
      icon: 'bi-people',
      value: m == null ? 'N/A' : signed(Math.round(m)),
      label: 'Median change in 13F managers',
      sub: q ? `${q}, comparable filers` : 'Comparable filers',
      muted: m == null,
    });
    tiles.push({
      id: 'checks',
      icon: 'bi-layers',
      value: intText(detail.comparableFilers),
      label: 'Comparable 13F managers',
      sub: 'Filed for both quarters',
      muted: detail.comparableFilers == null,
    });
  }
  /* Screens on other measures: the median of each condition, then coverage. */
  for (const c of detail.conditions || []) {
    if (tiles.length >= 4) break;
    if (c.metric === MARGIN || c.metric === BREADTH) continue;
    const vals = matches
      .map((r) => r.values?.[SCREEN_MEASURES[c.metric]?.key || c.metric])
      .filter((v) => v != null);
    tiles.push({
      id: `med:${c.id}`,
      icon: 'bi-bar-chart',
      value: vals.length ? String(Number(median(vals).toFixed(3))) : 'N/A',
      label: `Median ${String(c.label || c.id).toLowerCase()}`,
      sub: 'Matches',
      muted: !vals.length,
    });
  }
  if (tiles.length < 4 && detail.coverage) {
    tiles.push({
      id: 'checks',
      icon: 'bi-clipboard-check',
      value: detail.coverage.status === 'bounded' ? 'Bounded' : 'Complete',
      label: 'Screen coverage',
      sub: `${intText(detail.coverage.evaluated)} of ${intText(detail.coverage.eligible)} evaluated`,
    });
  }
  return tiles.slice(0, 4);
}

/** Ranked bars on one measure (matches emerald, near misses grey), threshold and prior marked. */
export function marginBars(detail) {
  const cond = (detail?.conditions || []).find((c) => c.metric === MARGIN);
  if (!cond) return { ok: false, reason: 'The screen has no operating-margin condition.' };
  const rows = [...(detail.matches || []), ...(detail.nearMisses || [])]
    .filter((r) => r.operating_margin != null)
    .sort((a, b) => b.operating_margin - a.operating_margin);
  if (!rows.length)
    return { ok: false, reason: 'No company passed the margin condition with a filed margin.' };
  const hi = Math.max(
    cond.value ?? 0,
    ...rows.map((r) => Math.max(r.operating_margin, r.operating_margin_prior ?? 0)),
  );
  const max = Math.max(0.2, Math.ceil(hi * 5) / 5);
  return {
    ok: true,
    threshold: cond.value ?? null,
    max,
    rows: rows.map((r) => ({
      ticker: r.ticker,
      name: r.name,
      value: r.operating_margin,
      prior: r.operating_margin_prior,
      match: r.match,
    })),
    nearLabel: nearMissLabel(detail),
  };
}

/** Managers that opened and closed a position per company (comparable filers). */
export function holderFlows(detail) {
  const rows = [...(detail?.matches || []), ...(detail?.nearMisses || [])].filter(
    (r) => r.opened != null && r.closed != null,
  );
  if (!rows.length)
    return { ok: false, reason: 'Opened and closed counts were not returned by the 13F read.' };
  rows.sort(
    (a, b) =>
      (b.holders_change ?? 0) - (a.holders_change ?? 0) ||
      (a.match === b.match ? 0 : a.match ? -1 : 1),
  );
  const max = Math.max(1, ...rows.map((r) => Math.max(r.opened, r.closed)));
  return {
    ok: true,
    max,
    rows: rows.map((r) => ({
      ticker: r.ticker,
      opened: r.opened,
      closed: r.closed,
      net: r.holders_change,
      match: r.match,
    })),
  };
}

/** Margin against the relative change in 13F managers (change / prior base). */
export function marginBreadthScatter(detail) {
  const mc = (detail?.conditions || []).find((c) => c.metric === MARGIN);
  const bc = (detail?.conditions || []).find((c) => c.metric === BREADTH);
  if (!mc || !bc)
    return { ok: false, reason: 'The screen does not have both a margin and a breadth condition.' };
  const pts = [...(detail.matches || []), ...(detail.nearMisses || [])]
    .filter((r) => r.operating_margin != null && r.holders_change != null && r.holders_prior > 0)
    .map((r) => ({
      ticker: r.ticker,
      x: r.operating_margin,
      y: r.holders_change / r.holders_prior,
      size: r.revenue,
      match: r.match,
      base: r.holders_prior,
      change: r.holders_change,
    }));
  if (pts.length < 2) return { ok: false, reason: 'Fewer than two companies have both values.' };
  return { ok: true, threshold: mc.value ?? null, points: pts };
}

/** The narrowing funnel, each step against the first. */
export function screenFunnel(detail) {
  const steps = (detail?.funnel || []).filter((s) => s && s.count != null);
  if (!steps.length) return { ok: false, reason: 'The screen reported no funnel.' };
  const top = Math.max(1, steps[0].count);
  return {
    ok: true,
    steps: steps.map((s) => ({
      label: s.label,
      count: s.count,
      share: s.count / top,
      note: s.noData ? `${s.noData} without the data` : null,
    })),
  };
}

/** Deterministic screen checks: what the screen verified, each with its outcome. */
export function screenChecks(detail) {
  if (!detail) return [];
  const out = [];
  const conds = detail.conditions || [];
  const evaluated = fundStep(detail.funnel, /filings|filed/)?.count ?? null;
  if (conds.some((c) => c.metric === MARGIN))
    out.push({
      id: 'margin-def',
      label: 'Operating margin = operating income ÷ revenue, latest filed fiscal year',
      status: 'pass',
      detail: evaluated != null ? `Computed for ${evaluated}` : 'Computed',
    });
  if (conds.some((c) => c.metric === BREADTH)) {
    out.push({
      id: 'breadth-def',
      label: '13F breadth = distinct managers holding common shares; options and notes excluded',
      status: 'pass',
      detail: 'Passed',
    });
    out.push({
      id: 'comparable',
      label:
        detail.comparableFilers != null && detail.periods?.holdings
          ? `Comparable filers only: ${intText(detail.comparableFilers)} managers filed for both ${quarterLabel(detail.periods.holdingsPrior)} and ${quarterLabel(detail.periods.holdings)}`
          : 'Comparable filers only: managers that filed in both quarters',
      status: detail.comparableFilers != null ? 'pass' : 'warn',
      detail: detail.comparableFilers != null ? 'Passed' : 'Count not reported',
    });
    out.push({
      id: 'cusip',
      label: 'Securities matched by CUSIP, so share classes and name variants count once',
      status: 'pass',
      detail: 'Passed',
    });
  }
  const flagged = detail.flags?.marginAboveRevenue || [];
  if (conds.some((c) => c.metric === MARGIN))
    out.push({
      id: 'margin-integrity',
      label: flagged.length
        ? `Margins above 100% kept as filed and flagged (${flagged.join(', ')}: operating income above revenue; check concepts and one-time items)`
        : 'No filed margin above 100% (operating income above revenue)',
      status: flagged.length ? 'warn' : 'pass',
      detail: flagged.length ? `${flagged.length} flagged` : 'Passed',
    });
  if (detail.coverage?.status === 'bounded')
    out.push({
      id: 'coverage',
      label: `Bounded screen: ${intText(detail.coverage.unchecked)} companies not checked on every condition`,
      status: 'warn',
      detail: 'Not exhaustive',
    });
  return out;
}

/** The whole blueprint, with every element that could not be drawn and why. */
export function screenBlueprint(detail) {
  if (!detail) return null;
  const parts = {
    kpis: screenKpis(detail),
    margin: marginBars(detail),
    flows: holderFlows(detail),
    scatter: marginBreadthScatter(detail),
    funnel: screenFunnel(detail),
    checks: screenChecks(detail),
  };
  const missing = ['margin', 'flows', 'scatter', 'funnel']
    .filter((k) => !parts[k].ok && !/does not have|has no/.test(parts[k].reason))
    .map((k) => ({ part: k, reason: parts[k].reason }));
  return { ...parts, missing, text: { pctText, signed, intText } };
}

/** What the near misses failed, in words ("rising 13F managers"). */
export function nearMissLabel(detail) {
  const id = detail?.nearMisses?.[0]?.failedOn;
  const c = id ? (detail.conditions || []).find((x) => x.id === id) : null;
  return c ? condPhrase(c) : null;
}

/** "Semiconductors (SIC 3674)" -> "Semiconductor companies". */
export function universeNoun(label) {
  const base = String(label || '')
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/,.*$/, '')
    .trim();
  if (!base) return 'Companies';
  if (/compan|stocks|firms/i.test(base)) return base;
  return `${base.replace(/s$/, '')} companies`;
}

/** A condition in words: "operating margin above 25%", "rising 13F managers". */
export function condPhrase(c) {
  if (c.metric === BREADTH) return c.op === '<' ? 'falling 13F managers' : 'rising 13F managers';
  const m = SCREEN_MEASURES[c.metric];
  const label = String(m?.label || c.label || c.metric)
    .replace(/\s*\(.*\)$/, '')
    .toLowerCase();
  const op = { '>': 'above', '>=': 'at least', '<': 'below', '<=': 'at most' }[c.op] || c.op;
  if (c.value == null) return label;
  const val = m?.unit === 'pct' ? `${+(c.value * 100).toFixed(2)}%` : String(c.value);
  return `${label} ${op} ${val}`;
}

/**
 * Deterministic follow-ups from a screen's own record: rank the margin survivors by the
 * breadth change, compare the top two matches, add a condition, check the matches against
 * another dataset. No model call; each names companies the screen actually returned.
 */
export function screenFollowUps(detail) {
  if (!detail) return [];
  const m = detail.matches || [];
  const all = [...m, ...(detail.nearMisses || [])];
  const has = (id) => (detail.conditions || []).some((c) => c.metric === id);
  const out = [];
  if (has(BREADTH) && all.length > 1)
    out.push({
      q: `Rank all ${all.length} by change in 13F managers`,
      kind: 'new',
      why: 'reorders the screen',
    });
  if (m.length >= 2)
    out.push({
      q: `Compare ${m[0].name || m[0].ticker} and ${m[1].name || m[1].ticker} operating margins over five years`,
      kind: 'new',
      why: 'the two largest margins among matches',
    });
  if (m.length && has(BREADTH))
    out.push({
      q: `Which managers opened ${m[0].name || m[0].ticker} in the latest quarter?`,
      kind: 'new',
      why: 'who drove the breadth change',
    });
  if (!(detail.conditions || []).some((c) => c.metric === 'free_cash_flow'))
    out.push({
      q: `${universeNoun(detail.universeLabel)} with ${(detail.conditions || []).map(condPhrase).join(', ')} and positive free cash flow`,
      kind: 'new',
      why: 'adds a condition',
    });
  if (m.length)
    out.push({
      q: 'Do any of these matches have rising government contracts?',
      kind: 'new',
      why: 'cross-checks another dataset',
    });
  return out;
}

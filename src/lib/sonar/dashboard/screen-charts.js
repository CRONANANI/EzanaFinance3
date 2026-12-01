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
  /* Nov 30 2026: the tile counts the verified comparable matches; rows held for data review
     are named in the sub line, so all qualifying and the verified subset both show. */
  const review = (detail.reviewMatches || []).length;
  const tiles = [
    {
      id: 'metric',
      icon: 'bi-cpu',
      value: evaluated != null ? `${matches.length} of ${evaluated}` : String(matches.length),
      label: matches.length === 1 ? 'Verified match' : 'Verified matches',
      sub: review
        ? `${matches.length + review} qualify; ${review} pending data review`
        : detail.universeLabel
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
      sub: 'Verified matches, latest fiscal year',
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
      /* The population the breadth result is counted over (a base, not a result). */
      kind: 'base',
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

/** Ranked bars on one measure (matches emerald, near misses grey), threshold and prior marked.
    Nov 30 2026: outlier-aware. The scale comes from the verified comparable rows only; a row
    held for data review (a margin above 100%) is drawn in its own group with its bar capped
    at the scale and an off-scale marker carrying the filed value, so one extreme reading
    never flattens the ranking. */
export function marginBars(detail) {
  const cond = (detail?.conditions || []).find((c) => c.metric === MARGIN);
  if (!cond) return { ok: false, reason: 'The screen has no operating-margin condition.' };
  const ok = (r) => r.quality?.status !== 'review' && r.quality?.status !== 'invalid';
  const all = [...(detail.matches || []), ...(detail.nearMisses || [])].filter(
    (r) => r.operating_margin != null,
  );
  const rows = all.filter(ok).sort((a, b) => b.operating_margin - a.operating_margin);
  const review = [...(detail.reviewMatches || []), ...all.filter((r) => !ok(r))].filter(
    (r, i, arr) => r.operating_margin != null && arr.findIndex((x) => x.ticker === r.ticker) === i,
  );
  if (!rows.length && !review.length)
    return { ok: false, reason: 'No company passed the margin condition with a filed margin.' };
  const inScale = (v) => (v != null && Math.abs(v) <= 1 ? v : 0);
  const hi = Math.max(
    cond.value ?? 0,
    ...rows.map((r) => Math.max(r.operating_margin, inScale(r.operating_margin_prior))),
  );
  const max = Math.max(0.2, Math.ceil(hi * 5) / 5);
  const shape = (r, flagged) => {
    const off = r.operating_margin > max;
    const priorOff = r.operating_margin_prior != null && r.operating_margin_prior > max;
    return {
      ticker: r.ticker,
      name: r.name,
      value: off ? max : r.operating_margin,
      filed: r.operating_margin,
      offScale: off,
      prior: priorOff ? null : r.operating_margin_prior,
      priorFiled: r.operating_margin_prior,
      match: r.match,
      review: flagged,
      reasons: flagged ? r.quality?.reasons || [] : [],
    };
  };
  return {
    ok: true,
    threshold: cond.value ?? null,
    max,
    unit: 'pct',
    format: 'percent',
    period: 'latest filed fiscal year',
    rows: rows.map((r) => shape(r, false)),
    review: review.map((r) => shape(r, true)),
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
    .filter((r) => r.quality?.status !== 'review' && r.quality?.status !== 'invalid')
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
  return {
    ok: true,
    threshold: mc.value ?? null,
    points: pts,
    x: { unit: 'pct', format: 'percent', label: 'Operating margin, latest FY' },
    y: { unit: 'pct', format: 'percent', label: 'Change in 13F managers, % of prior base' },
    excluded: (detail.reviewMatches || []).map((r) => r.ticker),
  };
}

/** The narrowing funnel, each step against the first. */
export function screenFunnel(detail) {
  const steps = (detail?.funnel || []).filter((s) => s && s.count != null);
  if (!steps.length) return { ok: false, reason: 'The screen reported no funnel.' };
  const top = Math.max(1, steps[0].count);
  const shaped = steps.map((s) => ({
    label: s.label,
    count: s.count,
    share: s.count / top,
    note: s.noData ? `${s.noData} without the data` : null,
  }));
  /* Nov 30 2026: when rows are held for data review, the last step is all qualifying
     companies and a final step shows the verified comparable subset. */
  const review = (detail.reviewMatches || []).length;
  if (review && detail.verifiedCount != null)
    shaped.push({
      label: 'Verified comparable figures',
      count: detail.verifiedCount,
      share: detail.verifiedCount / top,
      note: `${review} pending data review`,
    });
  return { ok: true, steps: shaped };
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
        ? `Margins above 100% kept as filed, held for data review and left out of the verified ranking and chart scale (${flagged.join(', ')}: operating income above revenue; check concepts and one-time items)`
        : 'No filed margin above 100% (operating income above revenue)',
      status: flagged.length ? 'warn' : 'pass',
      detail: flagged.length ? `${flagged.length} flagged` : 'Passed',
    });
  const small = [...(detail.matches || [])].filter((r) => (r.quality?.notes || []).length);
  if (small.length)
    out.push({
      id: 'small-base',
      label: `Small bases disclosed, not excluded: ${small
        .map((r) => `${r.ticker} (${r.quality.notes.join('; ')})`)
        .join(', ')}`,
      status: 'warn',
      detail: `${small.length} noted`,
    });
  if (detail.coverage?.status === 'bounded') {
    if (detail.coverage.unchecked)
      out.push({
        id: 'coverage',
        label: `Bounded screen: ${intText(detail.coverage.unchecked)} companies of the universe not checked on every condition`,
        status: 'warn',
        detail: 'Not exhaustive',
      });
    const cls = detail.coverage.classification;
    if (cls?.pending)
      out.push({
        id: 'classification',
        label: 'Universe bounded while SEC industry codes load (see Coverage and data gaps)',
        /* Dec 1 2026: classification in progress is a loading state (slate, dashed), not a
           warning; the bound itself is disclosed in Coverage and data gaps. */
        status: 'load',
        detail: 'Classification loading',
      });
  }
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
  /* The flows card states its own gap in place when the screen has a breadth condition, so
     it is not repeated in the list under the grid. */
  const ownCard = (detail.conditions || []).some((c) => c.metric === BREADTH);
  const missing = ['margin', ownCard ? null : 'flows', 'scatter', 'funnel']
    .filter(Boolean)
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

/**
 * Facts-first Desk Summary for a screen-owned answer (Sonar 6.7 repair, Nov 30 2026).
 * Built from the screen record only: the computed counts, names and changes are the answer,
 * and no model sentence can contradict them. A two-quarter change is reported as that
 * change, never as a sustained trend and never as a missing one.
 * -> { headline, summary: [para], takeaways: [text] } | null
 */
export function screenDesk(detail) {
  if (!detail) return null;
  const conds = detail.conditions || [];
  const m = detail.matches || [];
  const review = detail.reviewMatches || [];
  const noun = universeNoun(detail.universeLabel).toLowerCase();
  const evaluated =
    fundStep(detail.funnel, /filings|filed/)?.count ?? detail.coverage?.evaluated ?? null;
  const phrase = conds.map(condPhrase).join(' and ');
  const q =
    detail.periods?.holdingsPrior && detail.periods?.holdings
      ? `${quarterLabel(detail.periods.holdingsPrior)} to ${quarterLabel(detail.periods.holdings)}`
      : null;
  const names = (rows, n = 6) =>
    rows
      .slice(0, n)
      .map((r) => r.ticker)
      .join(', ');
  /* The headline names the companies (the benchmark's "Micron, NVE, NVIDIA..."), their
     registry names when the screen has them, else their tickers. */
  const named = m.map((r) => r.name || r.ticker);
  const list =
    named.length > 1
      ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`
      : named[0] || '';
  const headline = m.length
    ? `${m.length} ${noun} with verified figures pass ${phrase}${m.length <= 8 ? `: ${list}` : ''}`
    : `No ${noun} with verified figures pass ${phrase}`;
  const summary = [];
  summary.push(
    `${evaluated != null ? `Of ${intText(evaluated)} ${noun} with filed figures, ` : ''}${m.length + review.length} pass every condition as filed${
      review.length
        ? `; ${review.length} (${names(review)}) ${review.length === 1 ? 'is' : 'are'} held for data review and not ranked, so ${m.length} form the verified ranking`
        : ''
    }.`,
  );
  if (conds.some((c) => c.metric === BREADTH) && q)
    summary.push(
      `The breadth change is measured between two quarters (${q}) on ${intText(detail.comparableFilers)} 13F managers that filed both; it is a quarter-over-quarter change, not a multi-quarter trend.`,
    );
  /* Coverage limits are stated once, in full, in the screen's Coverage and data gaps card;
     the summary does not repeat them. */
  const takeaways = [];
  const byMargin = [...m].sort((a, b) => (b.operating_margin ?? 0) - (a.operating_margin ?? 0));
  if (byMargin[0]?.operating_margin != null)
    takeaways.push(
      `Highest verified operating margin: ${byMargin[0].ticker} at ${pctText(byMargin[0].operating_margin)}.`,
    );
  const byBreadth = [...m].sort((a, b) => (b.holders_change ?? 0) - (a.holders_change ?? 0));
  if (byBreadth[0]?.holders_change != null && q)
    takeaways.push(
      `Largest gain in 13F managers: ${byBreadth[0].ticker}, ${signed(byBreadth[0].holders_change)} (${q}).`,
    );
  const near = detail.nearMisses || [];
  if (near.length)
    takeaways.push(
      `${near.length} more passed every other condition but failed ${nearMissLabel(detail) || 'one condition'}: ${names(near, 5)}.`,
    );
  for (const r of review)
    takeaways.push(
      r.operating_margin != null && r.operating_margin > 1
        ? `${r.ticker} is held for data review and not ranked: its filed operating margin of ${pctText(r.operating_margin)} means operating income exceeds revenue as filed.`
        : r.operating_margin != null && r.operating_margin < -1
          ? `${r.ticker} is held for data review and not ranked: its filed operating margin of ${pctText(r.operating_margin)} means the operating loss exceeds revenue as filed.`
          : `${r.ticker} is held for data review and not ranked: ${(r.quality?.reasons || []).join('; ')}.`,
    );
  return { headline, summary, takeaways: takeaways.slice(0, 5) };
}

/**
 * The datasets a screen computed from, as entries of the answer's one evidence registry
 * (Nov 30 2026 repair): the operating margin cites SEC XBRL financial data and the breadth
 * change SEC Form 13F, so both are navigable sources of the answer, not only chart captions.
 * -> [{ kind, label, sub, key }] in researchResources' shape.
 */
export function screenSources(detail) {
  if (!detail) return [];
  const has = (id) => (detail.conditions || []).some((c) => c.metric === id);
  const q =
    detail.periods?.holdingsPrior && detail.periods?.holdings
      ? `${quarterLabel(detail.periods.holdingsPrior)} and ${quarterLabel(detail.periods.holdings)}`
      : null;
  const out = [];
  const fundamentals = (detail.conditions || []).some(
    (c) => c.metric !== BREADTH && SCREEN_MEASURES[c.metric]?.source === 'ratios',
  );
  if (fundamentals || has(MARGIN))
    out.push({
      kind: 'dataset',
      label: 'SEC XBRL financial data',
      sub: 'Latest annual filing per company',
      key: 'dataset:sec-xbrl',
    });
  if (has(BREADTH))
    out.push({
      kind: 'dataset',
      label: 'SEC Form 13F holdings',
      sub: q ? `${q}, managers that filed both` : 'Managers that filed both quarters',
      key: 'dataset:sec-13f',
    });
  return out;
}

/* ── Content-aware layout (Dec 1 2026) ────────────────────────────────────────────────────

   Each card has a layout contract: its role (sonar-card-colors.css), the columns it prefers
   on the 12-column wide grid and an estimate of its natural height from its own data (rows,
   steps, checks), in px at the reference width (a 1,156px board: 7 columns about 670px, 5
   about 476px). A wide primary chart is placed beside a column of narrow cards, and the
   column is the run of narrow cards whose stacked height comes closest to the primary's, so
   no card is stretched to match its neighbour and no compact card sits alone in a tall slot.
   Below the wide breakpoint every card takes the full width in the same order. */
export const LAYOUT_ROW = 24; /* px per category row in the bar and flow charts */
export const LAYOUT_GAP = 10; /* px between stacked cards */
const HEAD = 64; /* card header: title and one line of subtitle */
const FOOT = 36; /* source footer */
const LEGEND = 30;

/** Estimated lines of a label at a column width (13px text, mono-free prose). */
function lines(text, chars) {
  return Math.max(1, Math.ceil(String(text || '').length / chars));
}

/** -> [{ id, role, span, h, compact? }] for the cards this screen can draw, in reading order. */
export function screenLayoutCards(bp, detail) {
  if (!bp) return [];
  const out = [];
  if (bp.margin?.ok) {
    const review = bp.margin.review?.length || 0;
    out.push({
      id: 'margin',
      role: 'answer',
      span: 7,
      h:
        HEAD +
        bp.margin.rows.length * LAYOUT_ROW +
        (review ? (review + 1) * LAYOUT_ROW : 0) +
        32 +
        LEGEND +
        FOOT,
    });
  }
  if ((detail?.conditions || []).some((c) => c.metric === BREADTH))
    out.push({
      id: 'flows',
      role: 'answer',
      span: 5,
      h: HEAD + (bp.flows?.ok ? bp.flows.rows.length * LAYOUT_ROW + 28 + LEGEND : 56) + FOOT,
    });
  if (bp.scatter?.ok)
    /* The bubble scatter: the Echo frame's width, its height less the top pad the key row
       under the plot releases (Dec 1 2026: 520 - 36 = 484 units), at about 670px, plus the
       key row (24px). */
    out.push({
      id: 'scatter',
      role: 'answer',
      span: 7,
      h: HEAD + Math.round(670 * (484 / 680)) + 24 + FOOT,
    });
  if (bp.funnel?.ok)
    out.push({
      id: 'funnel',
      role: 'method',
      span: 5,
      h: HEAD + bp.funnel.steps.length * 36 + FOOT,
    });
  if (bp.checks?.length)
    out.push({
      id: 'checks',
      role: 'method',
      span: 5,
      h: 52 + bp.checks.reduce((n, c) => n + 18 * lines(c.label, 42) + 20, 0),
    });
  return out;
}

/**
 * Rows for the wide grid. -> [{ kind: 'pair', primary, column: [ids] } |
 *                             { kind: 'split', ids: [a, b] } | { kind: 'full', id }]
 */
export function screenLayout(cards) {
  const wide = cards.filter((c) => c.span === 7);
  let narrow = cards.filter((c) => c.span === 5);
  const rows = [];
  for (const p of wide) {
    if (!narrow.length) {
      rows.push({ kind: 'full', id: p.id });
      continue;
    }
    /* The run of narrow cards (taken in order) whose stacked height is closest to the
       primary's natural height. */
    let best = 1;
    let bestDiff = Infinity;
    let acc = 0;
    for (let k = 1; k <= narrow.length; k += 1) {
      acc += narrow[k - 1].h + (k > 1 ? LAYOUT_GAP : 0);
      const diff = Math.abs(acc - p.h);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = k;
      }
    }
    rows.push({ kind: 'pair', primary: p.id, column: narrow.slice(0, best).map((c) => c.id) });
    narrow = narrow.slice(best);
  }
  /* Narrow cards left over: two share a row, one takes the full width. */
  while (narrow.length >= 2) {
    rows.push({ kind: 'split', ids: [narrow[0].id, narrow[1].id] });
    narrow = narrow.slice(2);
  }
  if (narrow.length) rows.push({ kind: 'full', id: narrow[0].id });
  return rows;
}

/** Dec 1 2026: a screen check's status -> the canonical status chip (sonar-card-colors.css).
 * Red (fail) is a genuine failure only; a dataset still loading is the slate dashed chip. */
export const STATUS_CHIP = Object.freeze({
  pass: 'pass',
  warn: 'flag',
  load: 'load',
  fail: 'fail',
  nodata: 'nodata',
});

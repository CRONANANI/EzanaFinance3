/**
 * Sonar chart design system (Nov 30 2026): the homepage's portfolio comparison chart
 * (components/home/PortfolioComparisonChart.jsx), turned into shared rules for every Sonar
 * chart. Extends the platform CHART theme (lib/chart-theme.js) without changing it, so the
 * homepage is untouched. Colours are CSS custom properties declared in
 * components/sonar/sonar-tokens.css; each carries a theme-token fallback for charts drawn
 * outside a Sonar container.
 *
 * What the homepage does, and Sonar now does the same:
 *   - one lead series, emerald, negative when its window is down; stroke 1.75, others 1.5
 *   - only the lead is filled: a vertical gradient from 0.25 to 0 opacity of its own colour
 *   - dashed horizontal grid, no axis lines or tick marks, 11px muted ticks
 *   - a 1px crosshair, 3px active dot without a ring, no animation
 *   - an inverted tooltip with bold tabular mono values coloured by their series
 *   - a change chip: arrow, signed figure, 10% tint
 *
 * Where Sonar deliberately differs: the homepage smooths its lines (recharts monotone)
 * because it draws a continuous price path. Sonar draws reported observations (quarters,
 * fiscal years, filings), so a line is straight between points unless the series is a dense
 * daily path (DENSE_POINTS or more), where monotone matches the homepage without implying
 * values between reports.
 *
 * Pure and client-safe. Tested in scripts/check-sonar-homepage-design.mjs.
 */
import { CHART } from '../chart-theme.js';

export const CHART_SYSTEM_VERSION = 'sonar-chart-system-1';

/** Series colours in draw order after the lead (homepage benchmark hues, via tokens). */
export const SERIES_COLORS = [
  'var(--sonar-series-1, var(--emerald))',
  'var(--sonar-series-2, var(--chart-cat-4))',
  'var(--sonar-series-3, var(--chart-cat-5))',
  'var(--sonar-series-4, var(--chart-cat-3))',
  'var(--sonar-series-5, var(--chart-cat-7))',
  'var(--sonar-series-6, var(--chart-cat-6))',
];

export const SONAR_CHART = Object.freeze({
  ...CHART,
  tick: { ...CHART.tick, fontFamily: 'var(--font-mono)' },
  gridStroke: 'var(--sonar-grid, var(--border-secondary))',
  leadStrokeWidth: 1.75,
  seriesStrokeWidth: 1.5,
  upStroke: 'var(--sonar-series-up, var(--emerald))',
  downStroke: 'var(--sonar-series-down, var(--negative))',
  referenceStroke: 'var(--sonar-series-ref, var(--text-secondary))',
  referenceDash: CHART.benchmarkDash,
  inactiveStroke: 'var(--sonar-series-inactive, var(--chart-cat-8))',
  cursor: { stroke: 'var(--sonar-crosshair, var(--border-primary))', strokeWidth: 1 },
  zeroLine: { stroke: 'var(--sonar-crosshair, var(--border-primary))', strokeDasharray: '3 4' },
  activeDot: { r: 3, strokeWidth: 0 },
  margin: { top: 12, right: 4, left: 0, bottom: 0 },
  barRadius: 3,
  animate: false,
});

/** A dense daily path is smoothed like the homepage; reported observations are not. */
export const DENSE_POINTS = 40;
export function curveFor(pointCount) {
  return Number(pointCount) >= DENSE_POINTS ? 'monotone' : 'linear';
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** 'up' | 'down' | 'flat' from a window's first and last readings. */
export function toneOf(first, last) {
  if (!isNum(first) || !isNum(last)) return 'flat';
  if (last > first) return 'up';
  if (last < first) return 'down';
  return 'flat';
}

/** The lead stroke for a tone (the homepage lead turns negative when it is down). */
export function leadColor(tone) {
  return tone === 'down' ? SONAR_CHART.downStroke : SONAR_CHART.upStroke;
}

/**
 * The colour of each series: the lead by tone, references neutral, the rest in palette
 * order. -> { [key]: { color, dash, width, fill } }
 */
export function seriesStyles(series, { leadKey = null, tone = 'up' } = {}) {
  const list = Array.isArray(series) ? series : [];
  const lead = leadKey ?? list.find((s) => s?.tone !== 'reference')?.key ?? list[0]?.key;
  const out = {};
  let n = 1;
  for (const s of list) {
    if (!s) continue;
    if (s.key === lead)
      out[s.key] = {
        color: leadColor(tone),
        width: SONAR_CHART.leadStrokeWidth,
        dash: undefined,
        fill: true,
      };
    else if (s.tone === 'reference' || s.tone === 'benchmark')
      out[s.key] = {
        color: SONAR_CHART.referenceStroke,
        width: SONAR_CHART.seriesStrokeWidth,
        dash: SONAR_CHART.referenceDash,
        fill: false,
      };
    else {
      out[s.key] = {
        color: SERIES_COLORS[n % SERIES_COLORS.length],
        width: SONAR_CHART.seriesStrokeWidth,
        dash: undefined,
        fill: false,
      };
      n += 1;
    }
  }
  return out;
}

/**
 * Area-fill policy (documented; the homepage fills only its lead line): a single series is
 * filled; in a multi-series chart only the lead is, so fills never stack or hide another
 * line; nothing is filled when the lead crosses zero on a signed chart (a fill to the axis
 * would read as a quantity it is not), or for a categorical series.
 */
export function shouldFill({
  seriesCount = 1,
  isLead = true,
  crossesZero = false,
  categorical = false,
} = {}) {
  if (!isLead || categorical || crossesZero) return false;
  return seriesCount >= 1;
}

/** Gradient stops for a fill, as the homepage defines them. */
export function fillStops(color) {
  return [
    { offset: '0%', color, opacity: SONAR_CHART.gradientFromOpacity },
    { offset: '100%', color, opacity: SONAR_CHART.gradientToOpacity },
  ];
}

/** A signed percent, two decimals, as the homepage hero figures ('+1.23%', '-0.40%'). */
export function formatSignedPct(v, dp = 2) {
  if (!isNum(v)) return 'n/a';
  return `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(dp)}%`;
}

/** Bootstrap icon for a tone (the homepage chip). */
export function toneIcon(tone) {
  return tone === 'down' ? 'bi-arrow-down-right' : 'bi-arrow-up-right';
}

/**
 * Diverging scale for correlations and sensitivities. Positive is emerald, negative blue,
 * not red, so the two ends stay distinct for red-green colour vision; intensity is the
 * absolute value, capped at 70% so cell text keeps its contrast. A cell also carries its
 * sign in text, so colour never carries meaning alone.
 */
export function divergingCell(v, { max = 1 } = {}) {
  if (!isNum(v)) return { tone: 'na', alpha: 0 };
  const a = Math.round(Math.min(1, Math.abs(v) / (max || 1)) * 70);
  return { tone: v < 0 ? 'neg' : v > 0 ? 'pos' : 'zero', alpha: a };
}

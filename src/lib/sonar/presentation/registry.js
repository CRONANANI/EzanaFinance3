/**
 * The Sonar research component registry (Nov 28 2026).
 *
 * One versioned list of the approved financial research components a Sonar answer may draw.
 * The model never returns component code: the analytical layer returns verified results, and
 * this registry decides which known component can show each result, how wide it sits on the
 * 12-column report grid, and what state it is in (ready, partial, unavailable, unsupported).
 *
 * Each entry:
 *   id             stable component id, referenced by plans, saved reports and tests
 *   impl           the React implementation key (src/components/sonar/layout/implementations.js)
 *   label          what the component is, for the methodology line and screen readers
 *   objectives     analytical objectives it answers (ranking, trend, composition, ...)
 *   families       report families it belongs to (templates.js)
 *   visTypes       analysis visualization types it can render directly (analysis.js `type`)
 *   requires       fields the payload's `data` must carry
 *   sufficiency    (data) -> { ok, state, reason }: the minimum data for an honest render
 *   span           recommended grid span { wide, mid, min } in twelfths / sixths
 *   minHeight      px the component reserves, so nothing jumps when data arrives
 *   interactions   what the reader can do with it
 *   a11y           what it provides for assistive technology
 *   states         copy for empty, partial, unavailable and unsupported states
 *   freshness      the age at which data is labelled delayed (days), or null
 *   entitlement    null, or the plan feature that opens it
 *   evidence       true when every figure must cite evidence
 *   signature      (payload) -> string: two payloads with the same signature are redundant
 *
 * Pure and client-safe; unit-tested in scripts/check-sonar-presentation.mjs.
 */
import { num, comparableSnapshots, isMutuallyExclusive, coverageRatio } from './contracts';

export const REGISTRY_VERSION = 'sonar-components-v1';

const ok = { ok: true, state: 'ready', reason: null };
const hasOhlc = (b) => ['open', 'high', 'low', 'close'].every((k) => num(b?.[k]) !== null);
const no = (reason, state = 'unavailable') => ({ ok: false, state, reason });

const STATES = (what) => ({
  empty: `No ${what} was returned for this question.`,
  partial: `Part of the ${what} is missing; the gaps are marked.`,
  unavailable: `The ${what} could not be retrieved for this question.`,
  unsupported: `This answer has no ${what} that this view can show.`,
});

const sig = (p, extra = '') =>
  [p?.componentId, p?.metric || p?.title, p?.unit, p?.period?.label, p?.entity?.id, extra]
    .map((x) => String(x || '').toLowerCase())
    .join('|');

export const COMPONENTS = [
  {
    id: 'financial-metric-card',
    impl: 'SonarFinancialMetricCard',
    label: 'Financial metric',
    objectives: ['metric', 'trend'],
    families: ['company_fundamentals', 'macro', 'quant', 'government', 'institutional', 'congress'],
    visTypes: ['metric'],
    requires: ['value'],
    sufficiency: (d) => (num(d?.value) !== null ? ok : no('No verified value for this metric.')),
    span: { wide: 3, mid: 3, min: 3 },
    minHeight: 112,
    interactions: ['hover-tooltip'],
    a11y: ['text-equivalent'],
    states: STATES('metric'),
    freshness: 7,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p),
  },
  {
    id: 'financial-research-table',
    impl: 'SonarFinancialResearchTable',
    label: 'Research table',
    objectives: ['ranking', 'screen', 'comparison', 'intersection', 'list'],
    families: [
      'institutional',
      'congress',
      'government',
      'company_fundamentals',
      'macro',
      'quant',
      'cross_dataset',
    ],
    visTypes: ['table'],
    requires: ['columns', 'rows'],
    sufficiency: (d) => {
      if (!Array.isArray(d?.columns) || !d.columns.length) return no('No columns defined.');
      if (!Array.isArray(d?.rows)) return no('No rows returned.');
      if (!d.rows.length) return no('No rows matched.', 'empty');
      return ok;
    },
    span: { wide: 12, mid: 6, min: 12 },
    minHeight: 240,
    interactions: ['sort', 'filter', 'search', 'column-visibility', 'select', 'paginate', 'export'],
    a11y: ['semantic-table', 'aria-sort', 'keyboard'],
    states: STATES('table'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, (p?.data?.columns || []).map((c) => c.key).join(',')),
  },
  {
    id: 'ranking-evolution',
    impl: 'SonarRankingEvolutionChart',
    label: 'Ranking over reporting periods',
    objectives: ['ranking'],
    families: ['institutional', 'government', 'macro', 'company_fundamentals', 'cross_dataset'],
    visTypes: ['race', 'ranking_snapshots'],
    requires: ['snapshots'],
    sufficiency: (d) => {
      const snaps = Array.isArray(d?.snapshots) ? d.snapshots : [];
      if (!snaps.length) return no('No ranking was returned.', 'empty');
      if (comparableSnapshots(snaps).length) return ok;
      /* One period still ranks; it is drawn static, never animated. */
      const one = snaps.find((s) => (s?.rows || []).filter((r) => num(r?.value) !== null).length);
      return one
        ? { ok: true, state: 'static', reason: 'One reporting period only.' }
        : no('No ranked values.');
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 320,
    interactions: ['period-step', 'play-real-periods', 'chart-table-toggle', 'hover-tooltip'],
    a11y: ['table-view', 'reduced-motion', 'keyboard'],
    states: STATES('ranking'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'rank'),
  },
  {
    id: 'exposure-breakdown',
    impl: 'SonarExposureBreakdown',
    label: 'Exposure breakdown',
    objectives: ['composition'],
    families: ['company_fundamentals', 'institutional', 'government', 'quant', 'macro'],
    visTypes: ['donut', 'composition', 'stacked'],
    requires: ['parts'],
    sufficiency: (d) => {
      const parts = (d?.parts || []).filter((p) => num(p?.value) !== null);
      if (!parts.length) return no('No categories returned.', 'empty');
      if (parts.length < 2) return no('One category is not a breakdown.', 'unsupported');
      return isMutuallyExclusive(parts, { exclusive: d?.exclusive, total: d?.total })
        ? ok
        : { ok: true, state: 'overlapping', reason: 'Categories overlap; shown as ranked values.' };
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 300,
    interactions: ['hover-tooltip', 'legend-highlight', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('breakdown'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'share'),
  },
  {
    id: 'financial-activity-matrix',
    impl: 'SonarFinancialActivityMatrix',
    label: 'Activity by period',
    objectives: ['activity', 'trend'],
    families: ['congress', 'government', 'institutional', 'quant'],
    visTypes: ['timeline', 'matrix', 'activity'],
    requires: ['columns'],
    sufficiency: (d) => {
      const cols = Array.isArray(d?.columns) ? d.columns : [];
      if (!cols.length) return no('No periods returned.', 'empty');
      const vals = cols.flatMap((c) => (d.series || [{ key: 'value' }]).map((s) => c[s.key]));
      const cov = coverageRatio(vals);
      if (cov === 0) return no('No period has an observation.');
      return cov < 1
        ? { ok: true, state: 'partial', reason: 'Some periods have no observation.' }
        : ok;
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 260,
    interactions: ['hover-tooltip', 'keyboard-step', 'chart-table-toggle'],
    a11y: ['table-view', 'keyboard', 'text-equivalent'],
    states: STATES('activity record'),
    freshness: 3,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, (p?.data?.series || []).map((s) => s.key).join(',')),
  },
  {
    id: 'investment-universe-heatmap',
    impl: 'SonarInvestmentUniverseHeatmap',
    label: 'Investment universe map',
    objectives: ['universe', 'composition'],
    families: ['company_fundamentals', 'institutional', 'government', 'cross_dataset'],
    visTypes: ['heatmap', 'treemap'],
    requires: ['tiles', 'areaMeasure', 'colorMeasure'],
    sufficiency: (d) => {
      if (!d?.areaMeasure?.label || !d?.colorMeasure?.label)
        return no('Tile area and colour must each name their measure.', 'unsupported');
      const tiles = (d?.tiles || []).filter((t) => num(t?.area) !== null && num(t.area) > 0);
      if (tiles.length < 3) return no('Too few sized tiles for a map.', 'empty');
      return tiles.length < (d.tiles || []).length
        ? { ok: true, state: 'partial', reason: 'Tiles without a size are left out and listed.' }
        : ok;
    },
    span: { wide: 12, mid: 6, min: 8 },
    minHeight: 380,
    interactions: ['hover-tooltip', 'keyboard-step', 'select', 'chart-table-toggle'],
    a11y: ['table-view', 'keyboard'],
    states: STATES('universe'),
    freshness: 1,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, `${p?.data?.areaMeasure?.label}/${p?.data?.colorMeasure?.label}`),
  },
  {
    id: 'research-securities-monitor',
    impl: 'SonarResearchSecuritiesMonitor',
    label: 'Securities in this research',
    objectives: ['securities', 'list'],
    families: ['company_fundamentals', 'congress', 'institutional', 'quant', 'cross_dataset'],
    visTypes: ['securities'],
    requires: ['rows'],
    sufficiency: (d) => {
      const rows = (d?.rows || []).filter((r) => r && r.ticker);
      if (!rows.length) return no('No securities were identified.', 'empty');
      return ok;
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 280,
    interactions: ['sort', 'select', 'ask-follow-up'],
    a11y: ['semantic-table', 'aria-sort', 'keyboard'],
    states: STATES('security list'),
    freshness: 1,
    entitlement: null,
    evidence: true,
    signature: (p) =>
      sig(
        p,
        (p?.data?.rows || [])
          .map((r) => r.ticker)
          .sort()
          .join(','),
      ),
  },
  {
    id: 'research-activity-timeline',
    impl: 'SonarActivityTimeline',
    label: 'Annotated activity timeline',
    objectives: ['trend', 'events'],
    families: ['congress', 'government', 'institutional', 'company_fundamentals', 'macro'],
    visTypes: ['annotated_series', 'events'],
    requires: ['series'],
    sufficiency: (d) => {
      const pts = (d?.series || []).filter((p) => num(p?.y) !== null);
      if (pts.length < 2) return no('A trend needs two or more observations.', 'empty');
      return pts.length < (d.series || []).length
        ? { ok: true, state: 'partial', reason: 'Missing periods break the line.' }
        : ok;
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 320,
    interactions: ['hover-tooltip', 'event-drilldown', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('series'),
    freshness: 7,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'series'),
  },
  /* Sonar 6.7 dashboard cards (Nov 29 2026), adapted from the Spark Table, Analytics, Web3,
     Finance and Creator dashboard references onto Ezana tokens. Each one only draws when the
     evidence has the shape it needs; the dashboard grammar (dashboard/grammar.js) enforces the
     same rules before composition. */
  {
    id: 'price-candlestick',
    impl: 'SonarCandlestick',
    label: 'Candlestick (OHLC)',
    objectives: ['trend'],
    families: ['company_fundamentals', 'quant'],
    visTypes: ['candlestick', 'ohlc'],
    requires: ['bars'],
    sufficiency: (d) => {
      const bars = d?.bars || [];
      if (!bars.length) return no('No price sessions returned.', 'empty');
      const real = bars.filter(hasOhlc);
      if (real.length !== bars.length)
        return no(
          'Open, high, low and close are not all reported; a candlestick would be invented.',
          'unsupported',
        );
      if (real.length < 2) return no('One session is not a price history.', 'unsupported');
      if (
        real.some(
          (b) =>
            num(b.high) < Math.max(num(b.open), num(b.close)) ||
            num(b.low) > Math.min(num(b.open), num(b.close)),
        )
      )
        return no('A session reports a high below its body or a low above it.', 'unsupported');
      return ok;
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 300,
    interactions: ['crosshair', 'keyboard-scrub', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent', 'keyboard-scrub'],
    states: STATES('price history'),
    freshness: 3,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'ohlc'),
  },
  {
    id: 'relative-performance',
    impl: 'SonarRelativePerformance',
    label: 'Relative performance',
    objectives: ['trend', 'comparison'],
    families: ['company_fundamentals', 'quant', 'macro', 'institutional'],
    visTypes: ['relative_performance'],
    requires: ['series'],
    sufficiency: (d) => {
      const series = (d?.series || []).filter((s) =>
        (s?.points || []).some((p) => num(p?.y) !== null),
      );
      if (series.length < 2)
        return no('A comparison needs the subject and at least one benchmark.', 'unsupported');
      if (!series.some((s) => s.role === 'subject'))
        return no('No subject series is marked.', 'unsupported');
      const sets = series.map(
        (s) => new Set(s.points.filter((p) => num(p?.y) !== null).map((p) => String(p.x))),
      );
      const shared = [...sets[0]].filter((x) => sets.every((st) => st.has(x)));
      if (shared.length < 2)
        return no('The series share no common dates to compare on.', 'unsupported');
      return ok;
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 300,
    interactions: ['crosshair', 'keyboard-scrub', 'range-select', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent', 'keyboard-scrub'],
    states: STATES('comparison'),
    freshness: 3,
    entitlement: null,
    evidence: true,
    signature: (p) =>
      sig(
        p,
        (p?.data?.series || [])
          .map((s) => s.key || s.label)
          .sort()
          .join('+'),
      ),
  },
  {
    id: 'spark-table',
    impl: 'SonarSparkTable',
    label: 'Measures with sparklines',
    objectives: ['trend', 'comparison'],
    families: ['macro', 'company_fundamentals', 'quant', 'institutional', 'government'],
    visTypes: ['spark_table'],
    requires: ['rows'],
    sufficiency: (d) => {
      const rows = (d?.rows || []).filter(
        (r) => (r?.points || []).filter((p) => num(p?.y) !== null).length >= 2,
      );
      if (!rows.length) return no('No measures with a history returned.', 'empty');
      if (rows.length < 2) return no('One measure is a line chart, not a table.', 'unsupported');
      const sets = rows.map((r) => new Set(r.points.map((p) => String(p.x))));
      const shared = [...sets[0]].filter((x) => sets.every((st) => st.has(x)));
      if (shared.length < 2) return no('The measures share no common dates.', 'unsupported');
      return rows.length < (d?.rows || []).length
        ? {
            ok: true,
            state: 'partial',
            reason: 'Some measures had too little history and are left out.',
          }
        : ok;
    },
    span: { wide: 6, mid: 6, min: 6 },
    minHeight: 260,
    interactions: ['shared-crosshair', 'keyboard-scrub', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent', 'keyboard-scrub'],
    states: STATES('set of measures'),
    freshness: 7,
    entitlement: null,
    evidence: true,
    signature: (p) =>
      sig(
        p,
        (p?.data?.rows || [])
          .map((r) => r.id || r.label)
          .sort()
          .join('+'),
      ),
  },
  {
    id: 'mirrored-flow',
    impl: 'SonarMirroredFlow',
    label: 'Opposing flows',
    objectives: ['trend', 'activity'],
    families: ['congress', 'institutional', 'government', 'company_fundamentals'],
    visTypes: ['mirrored_flow'],
    requires: ['points'],
    sufficiency: (d) => {
      const pts = d?.points || [];
      if (!pts.length) return no('No flows returned.', 'empty');
      if (pts.length < 2) return no('One period is not a flow history.', 'unsupported');
      const vals = pts
        .flatMap((p) => [p?.up, p?.down])
        .filter((v) => v !== null && v !== undefined);
      if (vals.some((v) => num(v) === null))
        return no('A flow value is not a number.', 'unsupported');
      if (vals.some((v) => num(v) < 0))
        return no(
          'Opposing flows must be magnitudes; a negative value was returned.',
          'unsupported',
        );
      return ok;
    },
    span: { wide: 6, mid: 6, min: 6 },
    minHeight: 280,
    interactions: ['crosshair', 'keyboard-scrub', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent', 'keyboard-scrub'],
    states: STATES('flow history'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'mirrored'),
  },
  {
    id: 'allocation-bar',
    impl: 'SonarAllocationBar',
    label: 'Allocation',
    objectives: ['composition'],
    families: ['company_fundamentals', 'institutional', 'government', 'quant', 'macro'],
    visTypes: ['allocation'],
    requires: ['parts'],
    sufficiency: (d) => {
      const parts = (d?.parts || []).filter((p) => num(p?.value) !== null);
      if (!parts.length) return no('No categories returned.', 'empty');
      if (parts.length < 2) return no('One category is not an allocation.', 'unsupported');
      return isMutuallyExclusive(parts, { exclusive: d?.exclusive, total: d?.total })
        ? ok
        : { ok: true, state: 'overlapping', reason: 'Categories overlap; shown as values.' };
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 200,
    interactions: ['legend-highlight', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('allocation'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'share'),
  },
  {
    id: 'activity-calendar',
    impl: 'SonarActivityCalendar',
    label: 'Activity calendar',
    objectives: ['activity'],
    families: ['congress', 'government', 'institutional', 'company_fundamentals'],
    visTypes: ['calendar'],
    requires: ['days'],
    sufficiency: (d) => {
      const days = (d?.days || []).filter((x) => /^\d{4}-\d{2}-\d{2}/.test(String(x?.x || '')));
      if (!days.length) return no('No dated activity returned.', 'empty');
      if (days.length < 14)
        return no('Fewer than two weeks of days; a calendar would be mostly blank.', 'unsupported');
      if (
        days.some((x) => x.y !== null && x.y !== undefined && (num(x.y) === null || num(x.y) < 0))
      )
        return no('A day count is not a non-negative number.', 'unsupported');
      return ok;
    },
    span: { wide: 6, mid: 6, min: 6 },
    minHeight: 240,
    interactions: ['hover-tooltip', 'keyboard-focus', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('activity'),
    freshness: null,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'calendar'),
  },
  /* Nov 29 2026: the Web3 dashboard's gas, liquidity range, staking, block stream and live
     feed tiles, generalised so each draws from any source with the right shape (network gas
     and staking yield when a crypto source supplies them; RSI, 52-week ranges, dividends,
     award actions and insider trades from Sonar's own evidence). */
  {
    id: 'gauge-tile',
    impl: 'SonarGaugeTile',
    label: 'Gauge',
    objectives: ['trend', 'metric'],
    families: ['quant', 'company_fundamentals', 'macro', 'crypto'],
    visTypes: ['gauge'],
    requires: ['value', 'min', 'max'],
    sufficiency: (d) => {
      const v = num(d?.value);
      const lo = num(d?.min);
      const hi = num(d?.max);
      if (v === null) return no('No reading returned.', 'empty');
      if (lo === null || hi === null || !(hi > lo))
        return no('The scale is not stated; a gauge would invent one.', 'unsupported');
      if (v < lo || v > hi) return no('The reading is outside the stated scale.', 'unsupported');
      return ok;
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 200,
    interactions: ['chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('reading'),
    freshness: 3,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'gauge'),
  },
  {
    id: 'range-tile',
    impl: 'SonarRangeTile',
    label: 'Position in range',
    objectives: ['trend', 'metric', 'comparison'],
    families: ['quant', 'company_fundamentals', 'macro', 'crypto'],
    visTypes: ['range'],
    requires: ['low', 'high', 'value'],
    sufficiency: (d) => {
      const [lo, hi, v] = [num(d?.low), num(d?.high), num(d?.value)];
      if (v === null) return no('No current value returned.', 'empty');
      if (lo === null || hi === null || !(hi > lo))
        return no('The range has no valid low and high.', 'unsupported');
      return ok;
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 180,
    interactions: ['chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('range'),
    freshness: 3,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'range'),
  },
  {
    id: 'yield-tile',
    impl: 'SonarYieldTile',
    label: 'Yield and payments',
    objectives: ['metric', 'trend'],
    families: ['company_fundamentals', 'macro', 'crypto', 'institutional'],
    visTypes: ['yield'],
    requires: ['rate'],
    sufficiency: (d) => {
      const r = num(d?.rate);
      if (r === null) return no('No rate returned.', 'empty');
      if (r < 0 || r > 100)
        return no('The rate is not a percentage between 0 and 100.', 'unsupported');
      if (d?.amount !== undefined && d?.amount !== null && !(num(d.amount) >= 0))
        return no('The amount is not a non-negative number.', 'unsupported');
      return ok;
    },
    span: { wide: 4, mid: 3, min: 4 },
    minHeight: 200,
    interactions: ['chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('yield'),
    freshness: 7,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'yield'),
  },
  {
    id: 'event-stream',
    impl: 'SonarEventStream',
    label: 'Latest records',
    objectives: ['activity', 'trend'],
    families: ['government', 'institutional', 'congress', 'crypto', 'company_fundamentals'],
    visTypes: ['sequence', 'block_stream'],
    requires: ['items'],
    sufficiency: (d) => {
      const items = (d?.items || []).filter((it) => Number.isFinite(Date.parse(it?.x)));
      if (!items.length) return no('No dated records returned.', 'empty');
      if (items.length < 3)
        return no('Fewer than three records is a list, not a stream.', 'unsupported');
      if (items.some((it) => it.size !== undefined && it.size !== null && !(num(it.size) >= 0)))
        return no('A record size is not a non-negative number.', 'unsupported');
      return ok;
    },
    span: { wide: 8, mid: 6, min: 6 },
    minHeight: 200,
    interactions: ['select-item', 'keyboard-focus', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('record stream'),
    freshness: 1,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'stream'),
  },
  {
    id: 'live-feed',
    impl: 'SonarLiveFeed',
    label: 'Activity feed',
    objectives: ['activity'],
    families: ['congress', 'institutional', 'government', 'crypto', 'company_fundamentals'],
    visTypes: ['feed', 'live_feed'],
    requires: ['items'],
    sufficiency: (d) => {
      const items = (d?.items || []).filter(
        (it) => Number.isFinite(Date.parse(it?.x)) && it?.title,
      );
      if (!items.length) return no('No dated activity returned.', 'empty');
      if (items.length < 3) return no('Fewer than three records is not a feed.', 'unsupported');
      return items.length < (d?.items || []).length
        ? {
            ok: true,
            state: 'partial',
            reason: 'Some records had no date or title and are left out.',
          }
        : ok;
    },
    span: { wide: 6, mid: 6, min: 6 },
    minHeight: 280,
    interactions: ['filter-kind', 'chart-table-toggle'],
    a11y: ['table-view', 'text-equivalent'],
    states: STATES('activity feed'),
    freshness: 1,
    entitlement: null,
    evidence: true,
    signature: (p) => sig(p, 'feed'),
  },
];

/* ── Sonar for organizations (Nov 28 2026) ─────────────────────────────────────────────
   Council cards. They reuse the library's implementations where the shape matches (the
   exposure breakdown, the research table) and share two council components for the rest:
   a sectioned checklist (each item with its status and the record that motivated it) and a
   version comparison. Every council card requires the evidence of a council record and
   renders only inside an authorized organization context (org: true). */

const sectionsOk = (what) => (d) => {
  const n =
    (d?.sections || []).reduce((a, s) => a + (s.items || []).length, 0) + (d?.rows || []).length;
  return n ? ok : no(`No ${what} recorded.`, 'empty');
};
const orgCard = (id, label, objectives, visType, impl = 'SonarOrgChecklistCard', extra = {}) => ({
  id,
  impl,
  label,
  objectives,
  families: ['council'],
  visTypes: [visType],
  requires: ['sections'],
  sufficiency: sectionsOk(label.toLowerCase()),
  span: { wide: 6, mid: 6, min: 6 },
  minHeight: 220,
  interactions: ['source-drilldown'],
  a11y: ['text-equivalent'],
  states: STATES(label.toLowerCase()),
  freshness: null,
  entitlement: 'org_membership',
  evidence: true,
  org: true,
  signature: (p) => sig(p, visType),
  ...extra,
});

COMPONENTS.push(
  {
    ...orgCard(
      'council-portfolio-exposure',
      'Council portfolio exposure',
      ['composition', 'metric'],
      'org_exposure',
      'SonarExposureBreakdown',
    ),
    requires: ['parts'],
    sufficiency: (d) =>
      (d?.parts || []).filter((x) => num(x?.value) !== null).length >= 1
        ? ok
        : no('The council holds no positions.', 'empty'),
    span: { wide: 6, mid: 6, min: 6 },
    a11y: ['table-view', 'text-equivalent'],
  },
  {
    ...orgCard(
      'research-coverage-matrix',
      'Research coverage',
      ['list'],
      'org_coverage',
      'SonarFinancialResearchTable',
    ),
    requires: ['columns', 'rows'],
    sufficiency: (d) =>
      (d?.rows || []).length ? ok : no('The council holds no positions to cover.', 'empty'),
    span: { wide: 12, mid: 6, min: 12 },
    interactions: ['sort', 'search', 'source-drilldown'],
    a11y: ['semantic-table', 'aria-sort'],
  },
  orgCard('investment-thesis', 'Investment thesis', ['thesis'], 'org_thesis'),
  orgCard('valuation-assumption', 'Valuation assumptions', ['valuation'], 'org_valuation'),
  orgCard('ips-observation', 'Investment policy observations', ['policy'], 'org_policy'),
  orgCard(
    'ic-questions',
    'Investment committee questions',
    ['questions'],
    'org_questions',
    'SonarOrgChecklistCard',
    {
      span: { wide: 12, mid: 6, min: 12 },
    },
  ),
  orgCard('thesis-completeness', 'Thesis checklist', ['thesis'], 'org_completeness'),
  orgCard('pitch-evidence-summary', 'Pitch evidence', ['evidence'], 'org_pitch_evidence'),
  orgCard(
    'meeting-briefing',
    'Meeting briefing',
    ['briefing'],
    'org_briefing',
    'SonarOrgChecklistCard',
    {
      span: { wide: 12, mid: 6, min: 12 },
    },
  ),
  orgCard('thesis-monitoring', 'Thesis monitors', ['monitoring'], 'org_monitors'),
  orgCard('hindsight-analysis', 'Hindsight review', ['hindsight'], 'org_hindsight'),
  orgCard('team-research-activity', 'Team research activity', ['activity'], 'org_activity'),
  {
    ...orgCard(
      'research-version-comparison',
      'Research version comparison',
      ['history'],
      'org_versions',
      'SonarVersionComparison',
    ),
    requires: ['original'],
    sufficiency: (d) =>
      d?.original ? ok : no('No earlier version of this research is on record.', 'empty'),
    span: { wide: 12, mid: 6, min: 12 },
  },
);

/** Council cards only render inside an authorized organization context. */
export const isOrgComponent = (id) => Boolean(getComponentRaw(id)?.org);
function getComponentRaw(id) {
  return COMPONENTS.find((c) => c.id === id) || null;
}

const BY_ID = new Map(COMPONENTS.map((c) => [c.id, c]));
const BY_VIS = new Map();
for (const c of COMPONENTS) for (const t of c.visTypes) if (!BY_VIS.has(t)) BY_VIS.set(t, c);

/** A registry entry by id, or null. */
export const getComponent = (id) => BY_ID.get(id) || null;

/** The registry entry that renders an analysis visualization type, or null. */
export const componentForVisType = (type) => BY_VIS.get(type) || null;

/**
 * Whether a normalized payload can render in a component, and in which state.
 * -> { ok, state, reason, component }
 */
export function evaluate(payload) {
  const c = getComponent(payload?.componentId);
  if (!c) return { ok: false, state: 'unsupported', reason: 'Unknown component.', component: null };
  if (payload.access && payload.access.entitled === false)
    return { ok: false, state: 'locked', reason: 'Not included in your plan.', component: c };
  if (payload.completeness === 'unavailable')
    return {
      ok: false,
      state: 'unavailable',
      reason: payload.limitations[0] || null,
      component: c,
    };
  if (payload.completeness === 'unsupported')
    return {
      ok: false,
      state: 'unsupported',
      reason: payload.limitations[0] || null,
      component: c,
    };
  if (c.evidence && !payload.evidenceIds.length && !payload.source)
    return {
      ok: false,
      state: 'unavailable',
      reason: 'No evidence backs these figures.',
      component: c,
    };
  const res = c.sufficiency(payload.data || {});
  const partial = payload.completeness === 'partial' && res.state === 'ready';
  return { ...res, state: partial ? 'partial' : res.state, component: c };
}

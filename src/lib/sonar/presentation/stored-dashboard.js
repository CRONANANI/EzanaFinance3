/**
 * A research answer's dashboard, kept with the run (Dec 28 2026).
 *
 * A past answer reopened as text only, because its charts lived in the panels that are never
 * stored. The run now keeps the drawn components: small, typed, with the figures, the periods and
 * what each figure is. Reopening one reads this record. No source is read, no model is called and
 * no usage is counted.
 *
 *   build     after a run, from the same view and layout code the widget draws with
 *   read      checks version and shape; anything unknown is dropped, never guessed
 *   limit     on the server, on every retrieval: what rests on a dataset the reader's current
 *             plan does not include is removed (limitStoredRun)
 *
 * It lives inside sonar_research_runs.report, so it has that row's owner, council and policies
 * and needs no table. Pure. Tested in scripts/check-sonar-stored-dashboard.mjs.
 */
import { relevantView } from '../companion/relevance.js';
import { viewFromResearch } from '../companion/view.js';
import { researchDashboard } from './answer-dashboard.js';
import { PANEL_SOURCE } from './panel-source.js';
import { STORED_SCHEMA, readStoredDashboard } from './stored-record.js';

export { PANEL_SOURCE, readStoredDashboard };

export const STORED_MAX_BYTES = 60_000;
const FIELDS = [
  'category',
  'title',
  'topic',
  'nature',
  'primary',
  'kpis',
  'kpisFirst',
  'secondary',
  'library',
  'beside',
  'notDrawn',
];

/* Charts the analysis step draws, by their fixed id (engine/planner.js VIS_BY_SOURCE). */
const VISUAL_SOURCE = {
  lobbying_leaders: 'lobbying_leaders',
  congress_monthly: 'congress_sector',
  congress_most_traded: 'congress_sector',
  contracts_leaders: 'contracts_history',
  performance_leaders: 'price_performance',
  revenue_exposure: 'revenue_geo',
  commodity_price: 'commodity_series',
  macro_series: 'macro_series',
  holders_leaders: 'institutional_13f',
};

const bytes = (x) => new TextEncoder().encode(JSON.stringify(x ?? null)).length;

/** Sources a component rests on; null when that is not known. */
export function sourcesOf(c) {
  if (c?.sources) return c.sources;
  if (c?.panels?.length) {
    const s = c.panels.map((p) => PANEL_SOURCE[p]);
    return s.every(Boolean) ? [...new Set(s)] : null;
  }
  if (c?.id === 'technical') return ['price_performance'];
  return VISUAL_SOURCE[c?.id] ? [VISUAL_SOURCE[c.id]] : null;
}
/* A line keeps at most this many points; the last one is always kept. */
const thin = (points, n = 130) => {
  if (points.length <= n) return points;
  const step = (points.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => points[Math.round(i * step)]);
};
function compact(c) {
  if (!c) return null;
  const out = { ...c, sources: sourcesOf(c) };
  delete out.panels;
  delete out.draws;
  if (out.points) out.points = thin(out.points);
  if (out.lines) out.lines = out.lines.map((l) => ({ ...l, points: thin(l.points) }));
  /* The countries behind the map are many and the table has the ones that matter. */
  if (out.geo) out.geo = { ...out.geo, countries: undefined, rows: out.geo.rows.slice(0, 10) };
  if (out.rows?.length > 25) out.rows = out.rows.slice(0, 25);
  return out;
}

/**
 * @param {object} state  the run's folded state (research-state.js): plan, panels, analysis,
 *   report, evidence
 * @param {{ question?, asOf? }} opts
 * @returns {object|null} the record to keep, or null when there is nothing to draw
 */
export function buildStoredDashboard(state, { question = null, asOf = new Date() } = {}) {
  const full = viewFromResearch(state);
  if (!full || full.portfolio) return null;
  const v = relevantView(full, question || full.question);
  const d = researchDashboard(v);
  const brief = state.plan?.plan?.brief || null;
  const cat = v.catalysts?.status === 'ok' ? v.catalysts : null;
  /* An analysis figure rests on the sources of the records it was worked out from. */
  const at = new Map((state.evidence?.selected || []).map((e) => [e.id, e.source]));
  const sourcesBy = (x) => {
    const s = (x?.evidenceIds || x?.inputs || []).map((id) => at.get(id));
    return s.length && s.every(Boolean) ? [...new Set(s)] : null;
  };
  const figures = new Map(
    [...(state.analysis?.metrics || []), ...(state.analysis?.visualizations || [])].map((m) => [
      m.id,
      sourcesBy(m),
    ]),
  );
  const dash = Object.fromEntries(FIELDS.map((k) => [k, d[k] ?? null]));
  const keepOne = (c) => c && { ...compact(c), sources: sourcesOf(c) || figures.get(c.id) || null };
  dash.primary = keepOne(d.primary);
  dash.secondary = (d.secondary || []).map(keepOne);
  dash.library = (d.library || [])
    .slice(0, 2)
    .map((x) => ({ ...x, sources: figures.get(x.id) || sourcesOf({ id: x.id }) }));
  if (d.kpis)
    dash.kpis = {
      ...compact(d.kpis),
      items: d.kpis.items.map((m) => ({
        ...m,
        /* The first figures are the component's own; the rest came from the analysis step. */
        sources: m.analysis ? figures.get(m.id) || sourcesOf({ id: m.id }) : sourcesOf(d.kpis),
      })),
    };
  if (!dash.primary && !dash.kpis && !dash.secondary.length && !cat) return null;
  const record = {
    schema: STORED_SCHEMA,
    question: question || full.question || null,
    asOf: new Date(asOf).toISOString(),
    context: {
      subject: v.subject || null,
      companies: brief?.entities || [],
      method: v.method || null,
      objectives: v.objectives || [],
      horizon: brief?.timeHorizon || null,
      capabilities: brief?.capabilities?.run || [],
    },
    dashboard: dash,
    catalysts: cat,
    methodology: {
      calculations: brief?.calculations || [],
      limits: (brief?.capabilities?.limits || []).map((l) => `${l.label}: ${l.gap}`),
      evidence: (brief?.evidence || []).map(({ source, role }) => ({ source, role })),
    },
    evidenceIds: full.citations
      .map((c) => c.id)
      .filter(Boolean)
      .slice(0, 60),
    followUps: v.related || [],
  };
  /* Too large: the library pictures go first, then the price series, then the last charts. */
  if (bytes(record) > STORED_MAX_BYTES) record.dashboard.library = [];
  if (bytes(record) > STORED_MAX_BYTES && record.catalysts?.series)
    record.catalysts = { ...record.catalysts, series: thin(record.catalysts.series, 60) };
  while (bytes(record) > STORED_MAX_BYTES && record.dashboard.secondary.length)
    record.dashboard.secondary.pop();
  return bytes(record) > STORED_MAX_BYTES ? null : record;
}

/* The plan's rule for what a stored answer shows lives in one place: stored-access.js. */
export { limitStoredRun } from './stored-access.js';

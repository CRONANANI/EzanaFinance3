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
import { STORED_SCHEMA, readStoredDashboard } from './stored-record.js';

export { readStoredDashboard };

export const STORED_MAX_BYTES = 60_000;
const FIELDS = [
  'category',
  'title',
  'topic',
  'primary',
  'kpis',
  'kpisFirst',
  'secondary',
  'library',
  'beside',
  'notDrawn',
];

/* Which source fills each panel. A panel missing here cannot be matched to a plan, so anything
   resting on it is withheld from a reader whose plan does not include every dataset. */
export const PANEL_SOURCE = {
  financials: 'company_financials',
  balanceSheet: 'balance_sheet',
  segments: 'product_segments',
  capex: 'capex_monetization',
  hyperscalers: 'hyperscaler_capex',
  customerCapex: 'customer_capex',
  peers: 'peer_financials',
  expectations: 'estimates',
  disclosures: 'disclosures',
  revenueGeo: 'revenue_geo',
  performance: 'price_performance',
  technical: 'price_performance',
  correlation: 'price_performance',
  contracts: 'contracts_history',
  contractsProfile: 'contracts_profile',
  contractorExposure: 'contractor_exposure',
  lobbyingProfile: 'lobbying_profile',
  associations: 'lobbying_associations',
  congress: 'congress_company',
  congressActivity: 'congress_activity',
  politician: 'politician_dossier',
  positioning: 'holder_positioning',
  holders: 'institutional_13f',
  corporateEvents: 'corporate_events',
  leadership: 'leadership_records',
};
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

/**
 * A stored run as the reader's current plan may see it. Two sources need more than one dataset
 * and are listed in full, so either missing withholds them.
 *
 * @param {object} report    sonar_research_runs.report
 * @param {string[]|null} datasets  the reader's datasets now; null: all of them
 * @param {{ sourceDataset: object }} gates  planner.js SOURCE_DATASET
 * @returns {{ report, withheld: string[] }}  `withheld`: dataset ids
 */
export function limitStoredRun(report, datasets, { sourceDataset }) {
  if (!report || typeof report !== 'object' || !datasets) return { report, withheld: [] };
  const has = new Set(datasets);
  const needs = (s) =>
    s === 'leadership_records'
      ? ['sec-filings', 'prediction-markets']
      : sourceDataset[s]
        ? [sourceDataset[s]]
        : [];
  const withheld = new Set();
  const allowed = (sources) => {
    if (!sources) return false;
    const missing = sources.flatMap(needs).filter((d) => !has.has(d));
    missing.forEach((d) => withheld.add(d));
    return !missing.length;
  };
  const locked = new Set();
  const evidence = (Array.isArray(report.evidence) ? report.evidence : []).filter((e) => {
    const ok = !needs(e.source).some((d) => !has.has(d));
    if (!ok) {
      needs(e.source).forEach((d) => !has.has(d) && withheld.add(d));
      [e.id, e.marker].filter(Boolean).forEach((x) => locked.add(x));
    }
    return ok;
  });
  const cites = (x) => [...(x?.markers || []), ...(x?.evidenceIds || []), ...(x?.inputs || [])];
  /* A statement that rests on any withheld record is withheld with it. */
  const free = (x) => typeof x !== 'object' || !cites(x).some((m) => locked.has(m));
  const out = {
    ...report,
    evidence,
    keyFindings: (report.keyFindings || []).filter(free),
    analysis: (report.analysis || []).filter(free),
    metrics: (Array.isArray(report.metrics) ? report.metrics : []).filter(free),
  };
  const st = readStoredDashboard(report.dashboard);
  if (st) {
    const d = st.dashboard;
    const keep = (c) => (c && allowed(c.sources) ? c : null);
    const items = (d.kpis?.items || []).filter((m) => allowed(m.sources));
    const filed = (st.catalysts?.sources || []).some((s) => s.kind === 'filing');
    out.dashboard = {
      ...st,
      dashboard: {
        ...d,
        primary: keep(d.primary),
        kpis: d.kpis && items.length ? { ...d.kpis, items } : null,
        secondary: d.secondary.map(keep).filter(Boolean),
        library: d.library.filter((x) => keep(x)),
      },
      catalysts: st.catalysts && filed && !allowed(['corporate_events']) ? null : st.catalysts,
    };
  } else delete out.dashboard;
  if (locked.size) {
    const lead = report.executiveConclusion;
    if (!free(lead)) {
      out.executiveConclusion = null;
      out.headline = null;
      out.summary = null;
    }
    out.takeaways = [];
  }
  return { report: out, withheld: [...withheld] };
}

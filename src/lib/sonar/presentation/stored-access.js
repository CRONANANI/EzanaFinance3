/**
 * What a stored answer shows a reader, by the plan they have now (Phase V, Dec 28 2026).
 *
 * One rule for every copy of a research answer the server hands out: a run opened from history,
 * a saved answer, a report in a council's library and the version a council workflow quotes. It
 * runs on the server, before the response is written. A page that hides something has already
 * sent it, so nothing here is left to a page.
 *
 *   record      evidence from a dataset the plan does not include is removed
 *   statement   a finding, a figure, a chart or a relationship that rests on a removed record goes
 *               with it, wherever in the answer it is
 *   panel       matched to its source; one whose source is not known is withheld from a reader
 *               whose plan does not include every dataset
 *   free text   a summary cites nothing, so it cannot be checked: withheld once anything is
 *
 * It limits what is sent and deletes nothing. The stored row keeps everything, so a reader who
 * takes the plan again sees the whole answer again. A file already downloaded is theirs.
 *
 * Whose answer it is comes first and is decided elsewhere: the row's owner, the council in use and
 * the database's own rules. Pure. Tested in scripts/check-sonar-stored-access.mjs.
 */
import { DERIVED_PANELS, PANEL_SOURCE, STATUS_PANELS } from './panel-source.js';
import { readStoredDashboard } from './stored-record.js';

export const STORED_ACCESS_VERSION = 'stored-access-v1';

const list = (x) => (Array.isArray(x) ? x : []);
const isObj = (x) => Boolean(x) && typeof x === 'object';
/* Two sources need more than one dataset and are listed in full, so either missing withholds. */
const BOTH = { leadership_records: ['sec-filings', 'prediction-markets'] };
/* Older composed results do not say what they rest on; their own words do. */
const WORDS = [
  [/\b13F\b|institutional (?:holder|ownership|holding)/i, '13f'],
  [/\blobbying\b/i, 'lobbying'],
  [/\bprediction market/i, 'prediction-markets'],
];

/**
 * The reader's gate.
 * @param {string[]|null} datasets  what the plan includes now; null: every dataset
 * @param {{ sourceDataset: object }} gates  engine/planner.js SOURCE_DATASET
 */
export function gateFor(datasets, { sourceDataset }) {
  const has = datasets ? new Set(datasets) : null;
  const withheld = new Set();
  const needs = (s) => BOTH[s] || (sourceDataset[s] ? [sourceDataset[s]] : []);
  const missing = (sources) => (has ? sources.flatMap(needs).filter((d) => !has.has(d)) : []);
  const allowed = (sources) => {
    if (!has) return true;
    if (!Array.isArray(sources)) return false;
    const no = missing(sources);
    no.forEach((d) => withheld.add(d));
    /* A price panel that also held an unnamed panel cannot be checked. */
    return !no.length && !sources.some((s) => String(s).startsWith('panel:'));
  };
  const evidence = (e) => {
    if (!has) return true;
    const rests = [e?.source, ...list(e?.restsOn)].filter(Boolean);
    const no = missing(rests);
    if (e?.source === 'research_composer' && !e.restsOn)
      for (const [re, d] of WORDS)
        if (!has.has(d) && re.test(`${e.title || ''} ${e.text || ''}`)) no.push(d);
    no.forEach((d) => withheld.add(d));
    return !no.length;
  };
  return { all: !has, allowed, evidence, withheld };
}

const CITES = ['markers', 'evidenceIds', 'inputs', 'refs', 'sourceIds', 'evidence_ids'];
const cites = (x) => CITES.flatMap((k) => list(x?.[k])).filter((v) => typeof v === 'string');
/* A sentence with "[S4]" in it cites S4 whether or not it lists it. */
const INLINE = /\[?\b(S\d{1,3})\b\]?/g;

/** A copy with everything that rests on a locked record removed, at any depth. */
function without(value, locked, depth = 0) {
  if (!locked.size || depth > 14 || value == null) return value;
  const rests = (x) => cites(x).some((id) => locked.has(id));
  if (Array.isArray(value))
    return value
      .filter((x) => !(isObj(x) && rests(x)))
      .filter(
        (x) => !(typeof x === 'string' && [...x.matchAll(INLINE)].some((m) => locked.has(m[1]))),
      )
      .map((x) => without(x, locked, depth + 1));
  if (typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      CITES.includes(k)
        ? v
        : isObj(v) && !Array.isArray(v) && rests(v)
          ? null
          : without(v, locked, depth + 1),
    ]),
  );
}

/** Panels the plan includes. The reasoning panel is limited entry by entry. */
export function limitPanels(panels, gate) {
  if (gate.all || !isObj(panels)) return panels;
  const out = {};
  for (const [k, v] of Object.entries(panels)) {
    if (STATUS_PANELS.has(k) || k === 'portfolio') out[k] = v;
    else if (k === 'forward') {
      /* A scenario is whole or not there: its table quotes the figures it was worked out from. */
      const studies = list(v?.studies).filter((s) => gate.allowed(s.sources));
      if (studies.length) out[k] = { ...v, studies };
    } else if (DERIVED_PANELS.has(k)) {
      const own = (xs) => list(xs).filter((x) => gate.allowed(x.sources));
      const relationships = own(v?.relationships);
      const cut = relationships.length < list(v?.relationships).length;
      const hypotheses = own(v?.hypotheses);
      out[k] = {
        ...v,
        relationships,
        hypotheses,
        timeline: own(v?.timeline),
        /* A gap quotes the findings it is about. */
        gaps: cut || hypotheses.length < list(v?.hypotheses).length ? [] : v?.gaps,
      };
    } else if (k === 'catalysts') {
      const filed = list(v?.sources).some((s) => s.kind === 'filing');
      if (!filed || gate.allowed(['corporate_events'])) out[k] = v;
    } else if (PANEL_SOURCE[k] ? gate.allowed([PANEL_SOURCE[k]]) : gate.allowed(null)) out[k] = v;
  }
  return out;
}

function lockedIn(rows, gate) {
  const locked = new Set();
  const kept = list(rows).filter((e) => {
    if (gate.evidence(e)) return true;
    [e.id, e.marker].filter(Boolean).forEach((x) => locked.add(x));
    return false;
  });
  return { kept, locked };
}
const freeOf = (locked) => (x) => !isObj(x) || !cites(x).some((m) => locked.has(m));

/**
 * A stored run (sonar_research_runs.report) as the reader's current plan may see it.
 * @returns {{ report, withheld: string[] }}  `withheld`: dataset ids
 */
export function limitStoredRun(report, datasets, gates) {
  if (!report || typeof report !== 'object' || !datasets) return { report, withheld: [] };
  const gate = gateFor(datasets, gates);
  const { kept, locked } = lockedIn(report.evidence, gate);
  const { dashboard: raw, evidence: _e, portfolio, modelSnapshot, ...rest } = report;
  const out = {
    ...without(rest, locked),
    evidence: kept,
    ...(portfolio ? { portfolio } : {}),
    ...(modelSnapshot ? { modelSnapshot } : {}),
  };
  const st = readStoredDashboard(raw);
  if (st) {
    const d = st.dashboard;
    const keep = (c) => (c && gate.allowed(c.sources) ? c : null);
    const items = (d.kpis?.items || []).filter((m) => gate.allowed(m.sources));
    const { catalysts } = limitPanels({ catalysts: st.catalysts }, gate);
    out.dashboard = {
      ...st,
      dashboard: {
        ...d,
        primary: keep(d.primary),
        kpis: d.kpis && items.length ? { ...d.kpis, items } : null,
        secondary: d.secondary.map(keep).filter(Boolean),
        library: d.library.filter((x) => keep(x)),
      },
      catalysts: catalysts ?? null,
    };
  }
  if (locked.size) {
    out.takeaways = [];
    out.summary = null;
    if (!freeOf(locked)(report.executiveConclusion)) {
      out.executiveConclusion = null;
      out.headline = null;
    }
  }
  return { report: out, withheld: [...gate.withheld] };
}

/**
 * A saved copy (saved research, a council report's version): the whole folded state.
 * @returns {{ snapshot, withheld: string[] }}
 */
export function limitSnapshot(snapshot, datasets, gates) {
  if (!isObj(snapshot) || !datasets) return { snapshot, withheld: [] };
  const gate = gateFor(datasets, gates);
  const a = lockedIn(snapshot.run?.evidence, gate);
  const b = lockedIn(snapshot.evidence?.selected, gate);
  /* A record kept once without its source elsewhere is still the same record. */
  const locked = new Set([...a.locked, ...b.locked]);
  const { panels, ...rest } = snapshot;
  const free = freeOf(locked);
  const lead = snapshot.report?.executiveConclusion || snapshot.run?.executiveConclusion;
  const out = without(rest, locked);
  out.panels = limitPanels(panels, gate);
  if (out.run) out.run = { ...out.run, evidence: a.kept.filter((e) => !locked.has(e.id)) };
  if (out.evidence?.selected)
    out.evidence = { ...out.evidence, selected: b.kept.filter((e) => !locked.has(e.id)) };
  /* A quick answer has no records, only the names of what it read. A live web answer
     (`adaptive`) rests on public pages, which no plan limits. */
  if (!snapshot.run && !snapshot.report && !snapshot.adaptive) {
    const named = list(snapshot.sources).map((s) => ({
      source: 'research_composer',
      text: s.name,
    }));
    if (named.some((e) => !gate.evidence(e)))
      Object.assign(out, { summary: null, headline: null, takeaways: [], sources: [] });
  }
  if (locked.size) {
    const cut = (x) =>
      isObj(x)
        ? {
            ...x,
            summary: null,
            takeaways: [],
            brief: null,
            ...(free(lead) ? {} : { headline: null, executiveConclusion: null }),
          }
        : x;
    out.report = cut(out.report);
    out.run = cut(out.run);
    Object.assign(out, { summary: null, takeaways: [], brief: null, memory: null });
    if (!free(lead)) out.headline = null;
    out.sources = [];
    /* A composed table does not say which record each of its rows came from. */
    out.composition = null;
  }
  return { snapshot: out, withheld: [...gate.withheld] };
}

/**
 * A council report's summary, as its lists show it. The conclusion's sources are kept with it
 * (org-sonar/reports.js); an older summary is judged by its own words.
 */
export function limitSummary(summary, datasets, gates) {
  if (!isObj(summary) || !datasets) return summary;
  const gate = gateFor(datasets, gates);
  const ok = Array.isArray(summary.restsOn)
    ? gate.allowed(summary.restsOn)
    : gate.evidence({ source: 'research_composer', text: summary.conclusion });
  return ok ? summary : { ...summary, conclusion: '', withheld: true };
}

/** The rule a live run uses: a deep run reads every dataset while the plan includes deep runs. */
export const datasetsFor = (plan, depth) =>
  depth === 'deep' && plan.deepRunsPerDay > 0 && !licensed(plan) ? null : plan.datasets;
/** A council's licence covers its deep runs too: they read what it includes and no more. */
export const licensed = (plan) => ['organization', 'both'].includes(plan?.governedBy);

/**
 * Sonar 6.7 intelligent dashboard composition (Nov 29 2026).
 *
 *   research question -> analytical tasks (tasks.js, reusing the run's intent)
 *   -> candidate cards (everything the research and the deterministic models produced)
 *   -> data-shape inspection and grammar checks (grammar.js)
 *   -> scoring, redundancy and budget -> selected and rejected cards, each with a reason
 *   -> reading order and spans (layout.js packRows: height-aware, reading order kept)
 *   -> a versioned, validated dashboard specification
 *
 * The composer is downstream of the research engine and never changes evidence or numbers:
 * it only decides which existing, verified results to show, how prominently, and in what
 * order. It cannot invent a card: it chooses from CARD_TYPES only, and a spec that fails
 * validateDashboardSpec is not used (the board falls back to its previous layout).
 *
 * Pure, deterministic and client-safe: identical inputs give an identical spec. No model call.
 * Unit-tested in scripts/check-sonar-6-7.mjs.
 */
import { saidAlready } from '../presentation/identity.js';
import { PRESENTATION_LEVELS, presentationLevel } from '../presentation/emphasis.js';
import { packDetailRows } from '../country-intel-view.js';
import { CARD_TYPES, VISUAL_SPANS, isRegisteredType } from './cards.js';
import {
  inspectShape,
  grammarRejection,
  representationOf,
  taskFit,
  REPRESENTATIONS,
  REJECTION_LABELS,
} from './grammar.js';
import { classifyTasks, THEME_LABELS } from './tasks.js';
import { VALUATION_PARTS, isValuationPart, selectValuationParts } from './valuation-parts.js';
import { estimateHeight, packRows } from './layout.js';
import { bandsOf, inReadingOrder, regionsOf } from './skeleton.js';
import { OWNED_LEGACY_TYPES, ownerOf, relevanceOf, visualDomain } from './ownership.js';

/* How much of a card is text, which needs more height as it gets narrower. */
const FLOW = { findings: 0.8, research_team: 0.6, methodology: 0.5, sources: 0.2, gaps: 0.7 };

export const DASHBOARD_VERSION = 'sonar-dashboard-6.7';

/** Visual card budget by research depth (the Desk Summary, KPIs and evidence are extra). */
export const VISUAL_BUDGET = { quick: 2, standard: 4, deep: 6 };

/** Presentation-registry component -> representation, for results matched to a component. */
const BY_COMPONENT = {
  'financial-metric-card': 'metric',
  'financial-research-table': 'table',
  'exposure-breakdown': 'composition',
  'ranking-evolution': 'ranking',
  'investment-universe-heatmap': 'matrix',
  'financial-activity-matrix': 'activity',
  'research-activity-timeline': 'events',
  'research-securities-monitor': 'securities',
  'price-candlestick': 'candlestick',
  'relative-performance': 'relative',
  'spark-table': 'spark_table',
  'mirrored-flow': 'mirrored',
  'allocation-bar': 'composition',
  'activity-calendar': 'calendar',
  'gauge-tile': 'gauge',
  'range-tile': 'range',
  'yield-tile': 'yield',
  'event-stream': 'stream',
  'live-feed': 'feed',
  /* The technical card (SonarTechnicalChart): validated OHLC with server-computed RSI. */
  'price-technical': 'candlestick',
};

/** Themes for which a valuation model is the answer, or at least part of it. */
const VALUATION_TASKS = ['valuation', 'sensitivity', 'scenario'];
/** Themes for which a valuation summary is relevant context when one exists. */
const VALUATION_CONTEXT_THEMES = ['general', 'comparison', 'trend', 'risk'];
/** Generic themes: the research plan's own "answers the question" marking is enough. For a
    specific theme (technical, valuation, lobbying, ...) a chart must serve one of its tasks. */
const GENERIC_THEMES = ['general', 'trend', 'ranking', 'comparison', 'event'];
/** A market price series is part of the answer only for these themes; elsewhere it is
    unrelated market data (a DCF answer does not need the share price chart). */
const PRICE_THEMES = ['technical', 'comparison', 'general', 'trend', 'event'];
const PRICE_SERIES = /\b(price|close|closing|share price|daily close)\b/i;

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function visualRepresentation(c) {
  return representationOf(c.vis) || BY_COMPONENT[c.componentId] || null;
}

const PLACES =
  /\b(?:countr(?:y|ies)|nations?|where|worldwide|regions?|geograph\w*|producers?|producing|exporters?|importers?|economies|by country)\b/i;
const MARKETS =
  /\b(?:oil|gas|gold|silver|copper|wheat|corn|rice|coal|commodit\w*|energy|supply|output|production|exports?|imports?|sanctions?|tariffs?|war|conflict|geopolit\w*|inflation|gdp|trade)\b/i;
/**
 * What a map is for in this answer: 'lead' when the question is about places, 'context' when places bear on it, and
 * 'none' when they do not.
 */
export function geographyRole({ question = '', theme = 'general', leads = false } = {}) {
  if (PLACES.test(question) && !leads) return 'lead';
  if (theme === 'ranking' && !leads) return 'lead';
  if (PLACES.test(question) || MARKETS.test(question)) return 'context';
  return 'none';
}

/** Score a visual candidate. Components are kept for the inspector. */
function scoreVisual(c, rep, tasks, theme) {
  let relevance = taskFit(rep, tasks);
  /* On a generic question, a chart the research plan marked as answering it keeps a floor of
     relevance (viz-plan.js already checked it measures what was asked). */
  if (c.role === 'primary' && (relevance > 0 || GENERIC_THEMES.includes(theme)))
    relevance = Math.max(relevance, 0.6);
  const what = `${c.vis?.metric || ''} ${c.vis?.title || c.title || ''}`;
  if (rep === 'time_series' && PRICE_SERIES.test(what) && !PRICE_THEMES.includes(theme))
    relevance = 0;
  const quality = c.state === 'partial' ? 0.6 : 1;
  const interaction = (c.views || []).includes('table') ? 1 : 0.5;
  const complexity = rep === 'matrix' || rep === 'table' ? 0.6 : rep === 'metric' ? 0.1 : 0.3;
  /* A price chart that also carries the server-computed indicators (RSI, averages, volume)
     says strictly more than a bare candlestick of the same bars. */
  const indicatorBonus = c.indicators?.rsi ? 10 : 0;
  const score =
    indicatorBonus +
    Math.round(
      100 *
        (0.5 * relevance +
          0.2 * quality +
          0.15 * (c.role === 'primary' ? 1 : 0) +
          0.1 * interaction +
          0.05 * (1 - complexity)),
    );
  return { score, relevance, quality, interaction, complexity };
}

const reasonFor = (rep, tasks) => {
  const served = REPRESENTATIONS[rep]?.tasks || [];
  const hit = (tasks || []).find((t) => served.includes(t.id));
  return hit
    ? `${REPRESENTATIONS[rep].label} for ${hit.id.replace(/_/g, ' ')}`
    : `${REPRESENTATIONS[rep]?.label || 'Visual'} the research plan marked as answering the question`;
};

/**
 * Compose the dashboard.
 * @param {object} input
 *   question, intent, spec        the run's question, analytical intent and research spec
 *   depth                         'quick' | 'standard' | 'deep'
 *   candidates                    [{ id, type, title?, vis?, componentId?, role?, state?,
 *                                    views?, sources?, evidenceIds?, coverage? }]
 * -> dashboard specification (see validateDashboardSpec)
 */
export function composeDashboard({
  question = '',
  intent = null,
  spec = null,
  depth = 'standard',
  candidates = [],
  /* Nov 30 2026 repair: the answer's analytical owner from the board (ownership.js
     compositionOwner: a computed screen, an ownership ranking). The composer adds the
     valuation and technical owners it finds itself. */
  owner = null,
  /* Jan 2 2027: the chart the selection put first (presentation/select.js), and the charts that say what another
     part of the answer already says. The page and the assistant then lead with the same thing. */
  lead = null,
  repeats = [],
} = {}) {
  const cls = classifyTasks({ question, intent, spec });
  const { tasks, theme } = cls;
  /* Dec 31 2026: a question for one figure is not answered with a wall of charts, at any depth. */
  const level = presentationLevel(question);
  const budget = Math.min(
    VISUAL_BUDGET[depth] ?? VISUAL_BUDGET.standard,
    PRESENTATION_LEVELS[level].charts,
  );
  const valuationAsked = tasks.some((t) => VALUATION_TASKS.includes(t.id) && t.weight >= 0.6);
  const hasModel = candidates.some(
    (c) => c?.type === 'valuation_model' || isValuationPart(c?.type),
  );
  const vparts = [];

  const selected = [];
  const rejected = [];
  const trace = [];
  const reject = (c, code, detail = null) =>
    rejected.push({
      id: c.id,
      type: c.type,
      title: c.title || null,
      reason: code,
      label: REJECTION_LABELS[code] || code,
      detail,
    });

  /* 1. Non-visual cards: pinned evidence and summary cards, and the valuation rules. */
  const visuals = [];
  candidates.forEach((c, index) => {
    if (!c || !c.id || !isRegisteredType(c.type)) {
      if (c?.id) reject(c, 'no_registered_representation');
      return;
    }
    const def = CARD_TYPES[c.type];
    if (c.type === 'visual') {
      visuals.push({ ...c, index });
      return;
    }
    /* The 6.6 workbench parts are chosen together below (valuation-parts.js). */
    if (isValuationPart(c.type)) {
      vparts.push({ ...c, index });
      return;
    }
    if (c.type === 'valuation_model') {
      if (valuationAsked || VALUATION_CONTEXT_THEMES.includes(theme)) {
        selected.push({
          ...c,
          index,
          group: valuationAsked ? 3.5 : def.group,
          priority: valuationAsked ? 1 : 50,
          reason: valuationAsked
            ? 'Deterministic valuation model answers the valuation question'
            : 'Valuation model for the company the question is about',
        });
      } else reject(c, 'valuation_not_requested');
      return;
    }
    if (c.type === 'valuation_snapshot') {
      if (hasModel && valuationAsked) reject(c, 'duplicate_valuation_summary');
      else if (valuationAsked || VALUATION_CONTEXT_THEMES.includes(theme))
        selected.push({
          ...c,
          index,
          group: def.group,
          priority: 10,
          reason: 'Valuation at a glance',
        });
      else reject(c, 'valuation_not_requested');
      return;
    }
    if (c.type === 'ranking_snapshot') {
      const fit = (def.tasks || []).some((t) => tasks.some((x) => x.id === t));
      if (fit)
        selected.push({
          ...c,
          index,
          group: def.group,
          priority: 10,
          reason: 'Top of the ranking at a glance',
        });
      else reject(c, 'unrelated_to_question');
      return;
    }
    /* A KPI strip is as wide as its tiles (three columns each), so one or two tiles sit
       beside the next card instead of stretching across an empty row. */
    const tiles = Number.isInteger(c.tiles) && c.tiles > 0 ? Math.min(c.tiles, 4) : null;
    const span =
      c.type === 'kpi_strip' && tiles
        ? { wide: tiles * 3, min: tiles * 3, mid: tiles <= 2 ? 3 : 6 }
        : undefined;
    selected.push({
      ...c,
      index,
      ...(span ? { span } : {}),
      group: def.group,
      /* A card that answers the question itself comes before the charts chosen beside it. */
      priority:
        c.type === 'desk_summary' ? 0 : c.leads ? 0.5 : c.tier === 'supplementary' ? 30 : 20,
      reason:
        {
          desk_summary: 'Direct answer, findings and sources (always first)',
          lead: 'Context that leads the answer',
          composition_result: 'The composed analysis the question asked for',
          kpi_strip: 'Headline metrics for the question',
          answer_panel: 'Records the sources returned for this part of the question',
          activity: "Ezana's computed activity panel",
          findings: 'Key findings with their evidence',
          research_team: 'Research team, confidence and method',
          unavailable: 'Requested analyses that could not be shown, and why',
          methodology: 'Methodology and limitations stay visible',
          sources: 'Evidence and sources',
          gaps: 'Data gaps stay visible on free answers',
        }[c.type] || def.family,
    });
  });

  /* 1b. Valuation parts: only the sections the question needs, from its tasks and the 6.6
     plan's focus; summary and assumptions travel together. */
  if (vparts.length) {
    const picked = selectValuationParts({
      parts: vparts,
      tasks,
      valuationAsked,
      contextual: VALUATION_CONTEXT_THEMES.includes(theme),
      depth,
      question,
    });
    for (const p of picked.selected) {
      const def = VALUATION_PARTS[p.type];
      selected.push({
        ...p,
        group: p.supporting ? 5.6 : picked.asked ? 3.5 : CARD_TYPES[p.type].group,
        priority: (p.supporting ? 40 : picked.asked ? 1 : 50) + p.order,
        /* Collapsed model detail runs the full width under the dashboard. */
        span: p.supporting ? { wide: 12, min: 12, mid: 6 } : { ...(p.span || def.span) },
        estHeight: def.h,
        reason: p.reason,
      });
    }
    for (const r of picked.rejected) reject(r.candidate, r.code);
    /* Nov 29 repair: when the valuation cards answer the question, they lead. The Research
       Composer's narrative and the generic metric strip become supporting material after
       them (the board shows the composer's narrative collapsed), so the same value is not
       presented first as prose and again as the model. */
    if (picked.asked && picked.selected.length) {
      for (const card of selected) {
        if (card.type === 'composition_result') {
          card.group = 5.5;
          card.priority = 30;
          card.supporting = true;
          card.reason = 'Supporting detail: the valuation cards answer the question';
        } else if (card.type === 'kpi_strip') {
          card.group = 4.5;
          card.reason = 'Research metrics, after the valuation figures';
        }
      }
    }
  }

  /* 2. Visual cards: grammar, relevance, redundancy, budget. */
  const scored = [];
  for (const c of visuals) {
    const rep = visualRepresentation(c);
    const shape = c.vis ? inspectShape(c.vis) : { representation: rep };
    const grammar = c.vis
      ? grammarRejection(c.vis, shape)
      : rep
        ? null
        : 'no_registered_representation';
    if (grammar) {
      reject(c, grammar);
      trace.push({ id: c.id, representation: rep, shape, outcome: grammar });
      continue;
    }
    if (c.state === 'unavailable') {
      reject(c, 'unavailable_data');
      continue;
    }
    if (repeats.includes(c.vis?.id)) {
      reject(c, 'redundant', 'shown by another part of the answer');
      trace.push({ id: c.id, representation: rep, shape, outcome: 'redundant' });
      continue;
    }
    const s = scoreVisual(c, rep, tasks, theme);
    /* A map has to help answer. Asked about places it can lead; about a market or an event it is background, after
       what answers the question; about one company's worth it has no place. */
    if (c.geographic) {
      const role = geographyRole({ question, theme, leads: selected.some((x) => x.leads) });
      if (role === 'none') {
        reject(c, 'unrelated_to_question');
        continue;
      }
      if (role === 'context') {
        s.relevance = Math.max(s.relevance, 0.3);
        s.score = Math.min(s.score, 20);
        c.background = true;
      } else s.relevance = Math.max(s.relevance, 0.6);
    }
    trace.push({ id: c.id, representation: rep, shape, ...s, outcome: 'scored' });
    if (s.relevance <= 0) {
      reject(c, 'unrelated_to_question');
      continue;
    }
    scored.push({ ...c, rep, ...s });
  }
  /* The technical card keeps the lead of a technical answer: it holds the price, the volume and the RSI. */
  const first = (c) => (lead && c.vis?.id === lead && !technicalLeads ? 1 : 0);
  const technicalLeads =
    theme === 'technical' && scored.some((c) => c.componentId === 'price-technical');
  scored.sort(
    (a, b) =>
      first(b) - first(a) || b.score - a.score || a.index - b.index || a.id.localeCompare(b.id),
  );
  const seen = new Set();
  const drawnVis = [];
  let kept = 0;
  /* With the technical card's RSI pane on the page, a separate RSI chart repeats it. */
  const techRsi = scored.some((c) => c.componentId === 'price-technical' && c.indicators?.rsi);
  for (const c of scored) {
    if (
      techRsi &&
      c.componentId !== 'price-technical' &&
      /\brsi\b|relative strength/i.test(`${c.vis?.metric || ''} ${c.vis?.title || c.title || ''}`)
    ) {
      reject(c, 'redundant', 'shown in the technical chart RSI pane');
      continue;
    }
    /* A candlestick and a closing-price line of the same security show one price history:
       keep the higher scoring (the candlestick, when real OHLC exists, carries a table view). */
    const isPrice =
      c.rep === 'candlestick' ||
      (c.rep === 'time_series' &&
        PRICE_SERIES.test(`${c.vis?.metric || ''} ${c.vis?.title || ''}`));
    const sig = isPrice
      ? `price|${norm(c.vis?.unit || 'usd')}`
      : `${c.rep}|${norm(c.vis?.metric || c.title || c.vis?.title)}|${norm(c.vis?.unit)}`;
    /* One finding is drawn once, whatever its drawings are called (presentation/identity.js). */
    if (seen.has(sig) || (c.vis && saidAlready(c.vis, drawnVis))) {
      reject(c, 'redundant');
      continue;
    }
    if (kept >= budget) {
      reject(c, 'below_budget_cutoff', `score ${c.score}, budget ${budget}`);
      continue;
    }
    seen.add(sig);
    if (c.vis) drawnVis.push(c.vis);
    let vs = c.preferSpan || VISUAL_SPANS[c.rep] || CARD_TYPES.visual.span;
    /* A table of a few columns does not need the row to itself. */
    const columns = c.rep === 'table' ? c.vis?.columns?.length || 0 : 0;
    if (!c.preferSpan && columns > 0 && columns <= 4) vs = { ...vs, wide: 6 };
    selected.push({
      ...c,
      group: CARD_TYPES.visual.group,
      priority: kept + 1,
      span: { wide: vs.wide, min: vs.min, mid: vs.mid },
      minHeight: vs.minHeight,
      reason: reasonFor(c.rep, tasks),
    });
    kept += 1;
  }

  /* A snapshot is the top of a ranking. With the ranking itself on the page, which also opens as a table, it says
     nothing more, however many rows the ranking has (owner, Jan 2 2027). */
  const snapIdx = selected.findIndex((c) => c.type === 'ranking_snapshot' && c.sourceVisId);
  if (snapIdx >= 0) {
    const snap = selected[snapIdx];
    const dup = selected.find(
      (c) => c.type === 'visual' && c.rep === 'ranking' && c.vis?.id === snap.sourceVisId,
    );
    if (dup) {
      selected.splice(snapIdx, 1);
      reject(snap, 'redundant', `same rows as ${dup.title || dup.id}`);
    }
  }

  /* 2b. Composition ownership (Nov 30 2026 repair). One analytical owner per answer: a
     computed screen or ownership ranking (from the board), a requested valuation model, or
     a validated technical chart on a technical question. The owner's dashboard is the
     analytical body; the legacy generic cards do not render beside it, and every retrieved
     visual is direct (kept, unless the owner already draws that measure), context
     (collapsed under Additional context) or unrelated (not shown). No owner: no change. */
  const valuationOwned = selected.some((c) => isValuationPart(c.type) && !c.supporting);
  const technicalOwned =
    theme === 'technical' && selected.some((c) => c.componentId === 'price-technical');
  const effOwner =
    owner || (valuationOwned ? ownerOf('valuation') : technicalOwned ? ownerOf('technical') : null);
  const context = [];
  if (effOwner) {
    for (let i = selected.length - 1; i >= 0; i -= 1) {
      const c = selected[i];
      const drop = (code) => {
        selected.splice(i, 1);
        reject(c, code);
      };
      /* A note about the research itself (memory, freshness) does not interrupt the answer
         and its dashboard: it moves below the analysis, above the sources. */
      if (c.type === 'lead') selected[i] = { ...c, group: 8.5 };
      else if (OWNED_LEGACY_TYPES.has(c.type)) drop('owned_by_composition');
      else if (c.type === 'valuation_snapshot' && effOwner.family !== 'ownership')
        drop('owned_by_composition');
      else if (c.type === 'methodology' && effOwner.providesCoverage) drop('owned_by_composition');
      else if (c.type === 'visual' && c.componentId !== 'price-technical') {
        const rel = relevanceOf(visualDomain(c.vis || c), effOwner);
        if (rel === 'unrelated') drop('unrelated_to_question');
        else if (rel === 'context' || (rel === 'direct' && effOwner.family === 'screen')) {
          selected.splice(i, 1);
          if (rel === 'context') {
            context.unshift(c.id);
            reject(c, 'additional_context');
          } else reject(c, 'shown_in_composition');
        }
      }
    }
  }

  /* 3. Reading order: group, then priority, then the order the research produced. */
  selected.sort((a, b) => a.group - b.group || a.priority - b.priority || a.index - b.index);
  /* Then by the parts every answer has (skeleton.js). */
  selected.splice(0, selected.length, ...inReadingOrder(selected));
  const regions = regionsOf(selected);

  /* 4. Spans. The lead visual is prominent, and a compact card that follows it sits beside it. */
  const firstVisual = selected.findIndex((c) => c.type === 'visual');
  const kIdx = selected.findIndex((c) => c.type === 'kpi_strip');
  const kpi = kIdx >= 0 ? selected[kIdx] : null;
  /* Jan 1 2027: the figures are a part of their own on every page (skeleton.js), so a short row of them
     takes the row and is not set beside the chart that follows. */
  if (kpi && Number.isInteger(kpi.tiles) && kpi.tiles > 0) kpi.span = { wide: 12, min: 12, mid: 6 };
  if (firstVisual >= 0) {
    const lead = selected[firstVisual];
    const next = selected[firstVisual + 1];
    /* A lead that asks for the full width (the technical price chart, preferSpan wide 12)
       keeps it; the next visual starts its own row instead of halving the lead. */
    if (lead.preferSpan?.wide === 12) lead.span = { ...lead.span, wide: 12 };
    /* A map needs the width it asked for wherever it stands. */
    else if (next?.preferSpan?.wide === 12) lead.span = { ...lead.span };
    else if (next?.type === 'visual') {
      const nextMin = next.span?.min ?? 4;
      if (lead.span.wide >= 8 && nextMin <= 4) next.span = { ...next.span, wide: 4, min: 4 };
      else if (lead.span.wide >= 8 && next.span.wide >= 8) {
        lead.span = { ...lead.span, wide: 6 };
        next.span = { ...next.span, wide: 6 };
      }
    } else if (lead.span.wide < 8) lead.span = { ...lead.span, wide: 8 };
  }
  /* What answers the question is the widest card of its row, whatever stands beside it. */
  const answers = selected.find((c) => regions.get(c.id) === 'primary');
  if (answers) {
    const s = answers.span || CARD_TYPES[answers.type].span;
    answers.span = { ...s, wide: Math.max(s.wide, 7), min: Math.max(s.min || 0, 7) };
  }
  const cellsForPacking = selected.map((c) => {
    const s = c.span || CARD_TYPES[c.type].span;
    return {
      id: c.id,
      span: s.wide,
      min: s.min,
      mid: s.mid,
      /* Supporting detail is one closed line. */
      h: c.supporting ? 40 : estimateHeight(c),
      flow: c.flow ?? FLOW[c.type] ?? 0,
    };
  });
  /* Which cards share a row (layout.js): by content, and always in reading order. The analysis and what it means
     are packed together, so an explanation can stand beside the chart it explains. The answer, its figures and
     the evidence keep rows of their own. */
  const wide = new Map();
  const mid = new Map();
  let rowsBefore = 0;
  for (const band of bandsOf(cellsForPacking, regions)) {
    let last = rowsBefore;
    for (const r of packRows(band)) {
      const row = r.row + rowsBefore;
      last = Math.max(last, row + 1);
      wide.set(r.id, { ...r, row });
    }
    rowsBefore = last;
    for (const r of packDetailRows(
      band.map((c) => ({
        id: c.id,
        span: c.mid || Math.max(3, Math.round(c.span / 2)),
        min: c.mid || Math.max(3, Math.round((c.min || c.span) / 2)),
      })),
      6,
    ))
      mid.set(r.id, r);
  }

  const fit = new Map(
    cellsForPacking.map(({ id, span, min, h, flow }) => [id, { span, min, h, flow }]),
  );
  const cards = selected.map((c) => {
    const def = CARD_TYPES[c.type];
    const w = wide.get(c.id);
    return {
      id: c.id,
      type: c.type,
      title: c.title || null,
      region: regions.get(c.id),
      family: def.family,
      representation: c.rep || null,
      priority: c.priority,
      row: w?.row ?? null,
      /* Cards with the same one share a column of the row (AnswerGrid.jsx). */
      stack: w?.stack || null,
      supporting: Boolean(c.supporting),
      componentId: c.componentId || null,
      indicators: c.indicators || null,
      estHeight: fit.get(c.id)?.h ?? null,
      /* What the card asked for, so the page can share the rows out again when another turns out empty. */
      fit: fit.get(c.id),
      span: { wide: w?.span ?? 12, mid: mid.get(c.id)?.span ?? 6, min: (c.span || def.span).min },
      minHeight: c.minHeight ?? def.minHeight,
      layout: c.layout || null,
      dataRef: c.dataRef || c.id,
      reason: c.reason,
      provenance: { sources: c.sources || [], evidenceIds: c.evidenceIds || [] },
      coverage: c.coverage || null,
      missing: c.state === 'partial' ? 'partial' : 'complete',
      interactions: def.interactions,
      alt: def.alt,
      score: c.score ?? null,
    };
  });

  return {
    version: DASHBOARD_VERSION,
    researchIntent: theme,
    researchIntentLabel: THEME_LABELS[theme] || theme,
    tasks,
    depth,
    level,
    budget,
    deskSummary: cards.find((c) => c.type === 'desk_summary')?.id || null,
    owner: effOwner
      ? {
          family: effOwner.family,
          label: effOwner.label,
          providesCoverage: Boolean(effOwner.providesCoverage),
          providesSummary: Boolean(effOwner.providesSummary),
        }
      : null,
    context,
    layout: { density: 'compact', grid: '12-column', columns: { wide: 12, mid: 6, narrow: 1 } },
    cards,
    rejected,
    trace,
  };
}

/**
 * Validate a dashboard specification before rendering. A failing spec is not rendered.
 * -> { ok, errors: [string] }
 */
export function validateDashboardSpec(spec) {
  const errors = [];
  if (!spec || spec.version !== DASHBOARD_VERSION) errors.push('unsupported spec version');
  const cards = Array.isArray(spec?.cards) ? spec.cards : [];
  if (!cards.length) errors.push('no cards');
  if (cards.length && cards[0].type !== 'desk_summary')
    errors.push('the Desk Summary must be first');
  const ids = new Set();
  const rowSums = new Map();
  const stacks = new Set();
  for (const c of cards) {
    if (!c?.id) errors.push('card without id');
    else if (ids.has(c.id)) errors.push(`duplicate card id ${c.id}`);
    ids.add(c?.id);
    if (!isRegisteredType(c?.type)) errors.push(`unregistered card type ${c?.type}`);
    const w = c?.span?.wide;
    const m = c?.span?.mid;
    if (!Number.isInteger(w) || w < 1 || w > 12) errors.push(`invalid wide span on ${c?.id}`);
    if (!Number.isInteger(m) || m < 1 || m > 6) errors.push(`invalid mid span on ${c?.id}`);
    if (!Number.isFinite(c?.minHeight) || c.minHeight < 0)
      errors.push(`invalid height on ${c?.id}`);
    if (c?.type === 'visual' && !REPRESENTATIONS[c.representation])
      errors.push(`unknown representation on ${c?.id}`);
    if (!c?.reason) errors.push(`no selection reason on ${c?.id}`);
    /* A stack is one column, however many cards are in it. */
    if (Number.isInteger(c?.row) && !(c.stack && stacks.has(c.stack)))
      rowSums.set(c.row, (rowSums.get(c.row) || 0) + (w || 0));
    if (c?.stack) stacks.add(c.stack);
  }
  for (const [row, sum] of rowSums)
    if (sum !== 12) errors.push(`row ${row} spans ${sum} of 12 columns`);
  return { ok: errors.length === 0, errors };
}

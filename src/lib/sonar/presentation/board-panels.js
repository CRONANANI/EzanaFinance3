/**
 * The widget's components on the full Sonar page (Dec 28 2026).
 *
 * The widget drew reported results, segments, regions and a balance sheet from a run's panels;
 * the full page drew only what the analysis step had turned into a chart. Both now take their
 * components from presentation/panel-components.js. What the board already draws is left to it: a
 * chart of the same series, the price chart, the valuation cards.
 *
 * A past run brings its stored components instead, since its panels are not kept. Pure.
 */
import { viewFromResearch } from '../companion/view.js';
import { compactVisual, drawable, researchDashboard } from './answer-dashboard.js';
import { saidAlready } from './identity.js';
import { purposeOf } from './component-contracts.js';
import { saysOf } from './select.js';

export const BOARD_PANELS_MAX = 4;
const WHOLE_MAX = 14;
/* The figures of an answer made of several methods, and the chart that says it is one. */
export const LEADING_FIGURES = ['valuation_now', 'shock_figures'];
export const WHOLE_ANSWERS = [
  'valuation_range',
  'shock_price',
  'shock_lines',
  'shock_history',
  'shock_correlation',
  'shock_older',
];
const TITLE = {
  results: 'Latest results',
  balance: 'Balance sheet',
  contractFacts: 'Contract figures',
  holderFacts: 'Who holds it',
  congressFacts: 'Congressional trades',
  returns: 'Share price change',
  multiples: 'Valuation multiples',
};

/* The same selection the assistant shows (researchDashboard): the page decides nothing of its own about what the
   answer needs, only what its own cards already draw. */
function answerOf(v, state) {
  if (v.stored) return v.stored.dashboard;
  const any = v.objectives.length || v.views.length || v.panels?.eventScreen || v.panels?.forward;
  return v.panels && any ? researchDashboard(v, { level: state.level || null }) : null;
}
/* The row of figures under its own name, without those the page's own strip of figures shows. */
function figuresOf(k, v) {
  if (!k?.of || v.stored) return null;
  const items = k.items.filter((m) => !m.analysis);
  return items.length && k.of !== 'kpis' ? { ...k, id: k.of, items } : null;
}

/**
 * What leads the answer on the page, as in the assistant, and the charts of the analysis step that say what a panel
 * already says. The board hands both to the composer (dashboard/compose.js).
 * @returns {{ lead: string|null, repeats: string[] }}
 */
export function boardOrder(state, parts = []) {
  const v = viewFromResearch(state);
  const d = v && !v.portfolio ? answerOf(v, state) : null;
  if (!d) return { lead: null, repeats: [] };
  const on = new Set(parts.filter((c) => c.type !== 'kpis').map(saysOf));
  return {
    lead: d.primary?.id || null,
    repeats: (v.visuals || [])
      .map((x) => ({ id: x?.id, raw: x, c: compactVisual(x) }))
      .filter(
        (x) =>
          x.c &&
          x.id !== d.primary?.id &&
          (on.has(saysOf(x.c)) ||
            saidAlready(
              x.raw,
              parts.filter((c) => c.type === 'series'),
            )),
      )
      .map((x) => x.id),
  };
}

/**
 * @param {object} state  research state (live, saved or from history)
 * @param {{ drawn?: string[], price?: boolean, valuation?: boolean, correlation?: boolean }} has
 *   `drawn`: ids of the charts the board draws; the rest: whether it has those cards
 * @returns {Array<object>} components for AnswerComponent
 */
export function boardPanels(state, has = {}) {
  const v = viewFromResearch(state);
  if (!v || v.portfolio) return [];
  const drawn = new Set(has.drawn || []);
  const skip = new Set([
    'correlations',
    ...(has.price ? ['returns', 'technical'] : []),
    ...(has.valuation ? ['multiples'] : []),
  ]);
  const d = answerOf(v, state);
  if (!d) return [];
  const own = figuresOf(d.kpis, v);
  const more = d.secondary || [];
  const [charts, others] = [
    [d.primary, ...more].filter((c) => c && c.type !== 'kpis'),
    more.filter((c) => c?.type === 'kpis'),
  ];
  const from = v.stored
    ? [d.primary, d.kpis, ...more]
    : (() => {
        const analysis = new Set((v.visuals || []).map((x) => x?.id));
        const panels = charts.filter((c) => !analysis.has(c.id) && c.type !== 'technical');
        const studies = panels.filter((c) => purposeOf(c).study);
        const reasoned = panels.filter((c) => purposeOf(c).shape === 'reason');
        const drawnHere = panels.filter((c) => !studies.includes(c) && !reasoned.includes(c));
        const facts = [own, ...others].filter((c) => c && !LEADING_FIGURES.includes(c.id));
        /* Figures and charts in turn, so the limit never leaves only one kind. */
        const turns = [];
        for (let i = 0; i < Math.max(drawnHere.length, facts.length); i += 1)
          turns.push(drawnHere[i], facts[i]);
        /* Scenarios lead and the reasoning has its own room: neither takes what the charts have. */
        return [
          own && LEADING_FIGURES.includes(own.id) ? own : null,
          ...studies,
          ...turns
            .filter(Boolean)
            .slice(0, studies.length ? Math.max(2, v.objectives.length) : BOARD_PANELS_MAX),
          ...reasoned,
        ].filter(Boolean);
      })();
  const seen = new Set();
  return (
    from
      .filter(
        (c) =>
          drawable(c) &&
          !skip.has(c.id) &&
          !seen.has(c.id) &&
          seen.add(c.id) &&
          !drawn.has(c.id) &&
          !(c.draws || []).some((d) => drawn.has(d)),
      )
      /* One answer made of several methods is not cut in the middle. */
      .slice(
        0,
        from.some((c) => WHOLE_ANSWERS.includes(c?.id))
          ? WHOLE_MAX
          : (v.stored ? 7 : BOARD_PANELS_MAX + 3) + 1,
      )
      .map((c) => ({
        ...c,
        title: c.title || TITLE[c.id] || (c.type === 'kpis' ? 'Figures' : null),
      }))
  );
}

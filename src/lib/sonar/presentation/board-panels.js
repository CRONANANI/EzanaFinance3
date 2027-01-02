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
import { panelComponents } from './panel-components.js';
import { drawable } from './answer-dashboard.js';

export const BOARD_PANELS_MAX = 4;
const WHOLE_MAX = 12;
/* The figures of an answer made of several methods, and the chart that says it is one. */
export const LEADING_FIGURES = ['valuation_now', 'shock_figures'];
export const WHOLE_ANSWERS = [
  'valuation_range',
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
  const from = v.stored
    ? [v.stored.dashboard.primary, v.stored.dashboard.kpis, ...v.stored.dashboard.secondary]
    : (() => {
        if (
          !v.panels ||
          !(v.objectives.length || v.views.length || v.panels.eventScreen || v.panels.forward)
        )
          return [];
        const p = panelComponents(v.panels, v.objectives, {
          ticker: v.subject?.kind === 'company' ? v.subject.id : null,
          per: v.objectives.length > 1 ? 1 : 2,
          views: v.views,
        });
        /* Figures and charts in turn, so the limit never leaves only one kind. */
        const out = [];
        for (let i = 0; i < Math.max(p.charts.length, p.facts.length); i += 1)
          out.push(p.charts[i], p.facts[i]);
        /* The reasoning has its own room: it is not one more chart. */
        /* Scenarios lead, and take none of the room the charts have. */
        return [
          ...p.facts.filter((c) => LEADING_FIGURES.includes(c.id)),
          ...p.forward,
          ...out.filter(Boolean).slice(0, p.forward.length ? 2 : BOARD_PANELS_MAX),
          ...p.reasoned,
        ];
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

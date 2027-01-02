/**
 * The place a section of an adaptive answer takes on the shared grid (Jan 2 2027): the width it prefers, the least
 * it can be read at, its estimated height and how much of that is text. components/sonar/AnswerGrid.jsx packs them.
 *
 * It describes a kind of section and never a subject: a table of suppliers and a table of ports sit on the page in
 * the same way. A section without an entry takes a row of its own. Pure.
 */
const count = (s) => (s?.rows || s?.items || s?.markers || s?.companies || []).length || 3;

const table = (s) => {
  const cols = (s.columns || []).length;
  return { span: cols > 5 ? 12 : 6, min: cols > 5 ? 9 : 5, h: 80 + 42 * count(s) };
};
const scenarios = (s) => ({ span: 12, min: 8, h: 90 + 70 * count(s), flow: 0.4 });
/* How much there is to read: about 180 characters to a line of a full-width card. */
const letters = (v) =>
  typeof v === 'string'
    ? v.length
    : v && typeof v === 'object'
      ? Object.entries(v).reduce(
          (n, [k, x]) => n + (/^(id|url|cites|type|key)$/.test(k) ? 0 : letters(x)),
          0,
        )
      : 0;
const words = (s) => ({
  span: 12,
  min: 5,
  h: Math.round(60 + 44 * count(s) + (letters(s) / 180) * 22),
  flow: 0.6,
});
const list = (s) => ({ span: 5, min: 4, h: 60 + 64 * count(s), flow: 0.3 });
const half = (h) => () => ({ span: 6, min: 5, h });

const CELL = {
  ranked_bars: (s) => ({ span: 7, min: 5, h: 90 + 32 * count(s) }),
  bottleneck_assessment: (s) => ({ span: 6, min: 5, h: 80 + 44 * count(s) }),
  risk_matrix: (s) => ({ span: 6, min: 5, h: 80 + 44 * count(s) }),
  change_compare: () => ({ span: 4, min: 3, h: 240 }),
  indicator_chart: () => ({ span: 4, min: 4, h: 310 }),
  input_trend: () => ({ span: 4, min: 4, h: 350 }),
  series_chart: () => ({ span: 8, min: 6, h: 350 }),
  price_comparison: () => ({ span: 8, min: 6, h: 360 }),
  company_exposure: (s) => ({ span: 8, min: 6, h: 70 + 84 * Math.ceil(count(s) / 3) }),
  monitor_list: list,
  watchpoints: list,
  forecast_market: (s) => ({ span: 6, min: 5, h: 80 + 70 * count(s) }),
  news_timeline: words,
  event_timeline: words,
  analysis: words,
  key_findings: words,
  risk: words,
  scenario_matrix: scenarios,
  scenario_table: scenarios,
  valuation: table,
  ranking: table,
  data_table: table,
  sector_exposure: table,
  policy_tracker: table,
  macro_timeseries: table,
  catalyst_calendar: table,
  portfolio_attribution: table,
  us_impact: half(360),
  gold_markets: half(360),
  fx_drivers: () => ({ span: 7, min: 6, h: 360 }),
  fx_risk_scope: () => ({ span: 5, min: 4, h: 340 }),
  fx_monitor: () => ({ span: 7, min: 6, h: 320 }),
  fx_outlook: () => ({ span: 5, min: 4, h: 300 }),
  ex_definitions: half(300),
  ex_equations: half(300),
  ex_measures: half(320),
  ex_diagram: half(320),
};

export function sectionCell(section) {
  const at = CELL[section?.type]?.(section);
  return { span: 12, min: 12, h: 320, flow: 0, ...at };
}

/** Sections that close an answer, in one place at its foot: what it rests on and where it stops. */
export const CLOSING_SECTIONS = new Set(['sources', 'ex_sources', 'limitations']);

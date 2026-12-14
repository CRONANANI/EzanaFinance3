/**
 * Sonar adaptive research: the analytical component registry (Dec 14 2026).
 *
 * Each reusable component an executor may emit has one contract here: the data it needs
 * (required and optional fields), the evidence it accepts, a validator, its layout
 * constraints, its accessibility and empty-state behaviour, and the scenarios it serves. The
 * model never produces markup or chart configuration: an executor turns validated research
 * data into these contracts, `schema.js` runs `validate` on every report, and trusted React
 * components render them (SonarIndustrySections.jsx).
 *
 * `validate(section)` returns null when the section may render, or the reason it may not.
 */
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const nonEmpty = (a) => Array.isArray(a) && a.length > 0;

export const COMPONENTS = {
  key_metrics: {
    label: 'Key intelligence metrics',
    required: ['items[].label', 'items[].value', 'items[].kind', 'items[].cites'],
    optional: [
      'items[].icon',
      'unit',
      'date',
      'change{text,dir}',
      'secondary',
      'tone',
      'tip',
      'href',
    ],
    evidence: [
      'Measured (stored dataset)',
      'Proxy (stored aggregate)',
      'Reported (retrieved page)',
    ],
    layout: { span: 'full', columns: '2 to 4 equal; wraps to 2 then 1' },
    a11y: 'A list; direction is an arrow and words, tone never the only signal; tooltip text is in the DOM.',
    empty: 'Omitted below two metrics.',
    scenarios: ['industry', 'macro', 'country', 'company'],
    validate: (s) => {
      const items = s.items || [];
      if (items.length < 2 || items.length > 4) return 'needs two to four metrics';
      for (const m of items) {
        if (!text(m.label) || !text(m.value)) return 'metric without a label or value';
        if (!['Measured', 'Proxy', 'Reported', 'Computed'].includes(m.kind)) return 'metric kind';
        if (!nonEmpty(m.cites)) return `metric "${m.label}" has no source`;
        if (m.tone && !['adverse', 'favorable', 'neutral'].includes(m.tone)) return 'metric tone';
      }
      return null;
    },
  },
  ranked_bars: {
    label: 'Ranked concentration chart',
    required: ['title', 'unit', 'classification', 'rows[].{id,label,value}', 'cites'],
    optional: [
      'period',
      'measure',
      'rows[].share',
      'concentration{top3,top5,hhi,reason}',
      'related{rowId:[]}',
    ],
    evidence: ['One retrieved source, one measure, one classification and period'],
    layout: { span: 'half', pairsWith: ['risk_matrix'], minRows: 3 },
    a11y: 'Bars are a list of buttons with value text; a table of the same values follows.',
    empty: 'Omitted without three rows from one source.',
    scenarios: [
      'industry sourcing',
      'production by country',
      'contract recipients',
      'ownership',
      'revenue by geography',
    ],
    validate: (s) => {
      if (!text(s.title) || !text(s.unit) || !text(s.classification))
        return 'title, unit or classification';
      const rows = s.rows || [];
      if (rows.length < 3) return 'fewer than three rows';
      if (rows.some((r) => !text(r.label) || !num(r.value) || r.value < 0)) return 'row value';
      if (new Set(rows.map((r) => r.id)).size !== rows.length) return 'duplicate row id';
      if (!nonEmpty(s.cites)) return 'no source';
      if (s.concentration?.hhi != null && s.concentration?.shares == null)
        return 'HHI without shares';
      return null;
    },
  },
  risk_matrix: {
    label: 'Risk assessment matrix',
    required: [
      'rows[].{id,constraint,severity,trend,evidence}',
      'note (says assessments are qualitative)',
    ],
    optional: ['rows[].{icon,stage,why,transmission,regions,companies,sufficiency,cites}'],
    evidence: ['Retrieved sources; unsourced rows are marked interpretation'],
    layout: { span: 'half', pairsWith: ['ranked_bars', 'input_trend'] },
    a11y: 'Rows are disclosure buttons (aria-expanded); severity is a word, not a colour.',
    empty: 'Omitted with no assessed constraint.',
    scenarios: ['industry', 'corporate risk', 'geopolitical exposure', 'regulatory', 'thesis risk'],
    validate: (s) => {
      if (!nonEmpty(s.rows)) return 'no assessed constraint';
      if (!/assessment/i.test(s.note || '')) return 'missing the assessment label';
      const sev = [
        'Very high',
        'High',
        'Elevated',
        'Moderate',
        'Low',
        'Region dependent',
        'Insufficient evidence',
      ];
      for (const r of s.rows) {
        if (!text(r.id) || !text(r.constraint) || !text(r.evidence)) return 'row fields';
        if (!sev.includes(r.severity)) return `severity "${r.severity}"`;
        if (!['Rising', 'Easing', 'Stable', 'Unclear'].includes(r.trend))
          return `trend "${r.trend}"`;
      }
      return null;
    },
  },
  change_compare: {
    label: 'Comparative change',
    required: [
      'items[].{title,measure,basis,unit,previous{period,value},latest{period,value},change,cites}',
    ],
    optional: [],
    evidence: ['Two observations of one measure from one source'],
    layout: { span: 'third', groupsWith: ['indicator_chart', 'input_trend'] },
    a11y: 'Values in text; the bar pair is decorative beside them.',
    empty: 'Omitted without two dated observations.',
    scenarios: ['sourcing shifts', 'market share', 'revenue mix', 'ownership change', 'adoption'],
    validate: (s) => {
      if (!nonEmpty(s.items)) return 'no comparison';
      for (const c of s.items) {
        if (!text(c.measure) || !text(c.unit) || !text(c.basis)) return 'measure, unit or basis';
        if (!num(c.previous?.value) || !num(c.latest?.value)) return 'observation values';
        if (c.previous.period === c.latest.period) return 'same period twice';
        if (c.unit === '%' && c.change?.pp == null) return 'a percentage needs a point change';
        if (!nonEmpty(c.cites)) return 'no source';
      }
      return null;
    },
  },
  indicator_chart: {
    label: 'Economic indicator chart',
    required: ['title', 'unit', 'mode (series|selected)', 'points[].{period,value}', 'cites'],
    optional: ['baseline', 'baselineLabel', 'latest', 'previous', 'change', 'note'],
    evidence: ['A stored series, or published observations from a retrieved page'],
    layout: { span: 'third', groupsWith: ['change_compare', 'input_trend'] },
    a11y: 'An SVG with role img and a text summary of latest, previous and baseline.',
    empty: 'Omitted below two observations.',
    scenarios: [
      'supply chain pressure',
      'policy uncertainty',
      'inflation',
      'PMI',
      'rates',
      'spreads',
      'risk indices',
    ],
    validate: (s) => {
      if (!text(s.title) || !text(s.unit)) return 'title or unit';
      if (!['series', 'selected'].includes(s.mode)) return 'mode';
      if (!Array.isArray(s.points) || s.points.length < 2) return 'fewer than two observations';
      if (s.points.some((p) => !text(p.period) || !num(p.value))) return 'observation';
      if (!nonEmpty(s.cites)) return 'no source';
      return null;
    },
  },
  input_trend: {
    label: 'Input cost trend',
    required: ['inputs[].{id,name,unit,points[].{period,value},cites}'],
    optional: ['indexed{base,months,series}', 'ranges', 'defaultRange', 'note', 'inputs[].role'],
    evidence: ['Stored monthly series (World Bank Pink Sheet)'],
    layout: {
      span: 'third or half',
      groupsWith: ['change_compare', 'indicator_chart'],
      pairsWith: ['risk_matrix'],
    },
    a11y: 'Range and series are buttons with aria-pressed; latest, change, high and low are text.',
    empty: 'Omitted below twelve monthly observations.',
    scenarios: ['commodities', 'energy', 'metals', 'agriculture', 'freight benchmarks'],
    validate: (s) => {
      if (!nonEmpty(s.inputs)) return 'no input series';
      for (const i of s.inputs) {
        if (!text(i.name) || !text(i.unit)) return 'input name or unit';
        if (!Array.isArray(i.points) || i.points.length < 12)
          return 'fewer than twelve observations';
        if (!nonEmpty(i.cites)) return 'no source';
      }
      /* Different units share an axis only as an index. */
      if (s.indexed && !/\d/.test(s.indexed.base || '')) return 'index base';
      return null;
    },
  },
  relationship_flow: {
    label: 'Relationship flow',
    required: ['stages[].{key,label}', 'basis (conceptual|research)', 'note'],
    optional: ['stages[].{icon,description,severity,constraints,companies,findings,cites}'],
    evidence: [
      'Stage placement from the research step; stages conceptual unless proposed by research',
    ],
    layout: { span: 'full' },
    a11y: 'An ordered list; each stage is a button revealing its detail (aria-expanded).',
    empty: 'Omitted when no constraint is placed on a stage.',
    scenarios: ['value chains', 'process flows', 'transmission chains'],
    validate: (s) => {
      if (!Array.isArray(s.stages) || s.stages.length < 3 || s.stages.length > 7)
        return 'three to seven stages';
      if (s.stages.some((st) => !text(st.key) || !text(st.label))) return 'stage key or label';
      if (!['conceptual', 'research'].includes(s.basis)) return 'basis';
      return null;
    },
  },
  company_exposure: {
    label: 'Company exposure',
    required: ['rows[].{id,name,channel,basis}'],
    optional: ['rows[].{ticker,exchange,detail,stages,bottlenecks,href,cites}'],
    evidence: ['Disclosed needs a retrieved source; otherwise inferred'],
    layout: { span: 'two-thirds', pairsWith: ['monitor_list'] },
    a11y: 'Cards are disclosure buttons; logos are decorative with the ticker as text.',
    empty: 'Omitted when no company is tied to the findings.',
    scenarios: ['industry to markets', 'supplier exposure', 'policy exposure'],
    validate: (s) => {
      if (!nonEmpty(s.rows)) return 'no company';
      for (const r of s.rows) {
        if (!text(r.name) || !text(r.channel)) return 'company name or channel';
        if (!['disclosed', 'inferred'].includes(r.basis)) return 'basis';
        if (r.basis === 'disclosed' && !nonEmpty(r.cites)) return 'disclosed without a source';
      }
      return null;
    },
  },
  monitor_list: {
    label: 'What to monitor',
    required: ['items[].name'],
    optional: ['items[].{source,why,latest,frequency,href,cites}'],
    evidence: ['Stored series with their latest reading; research-named indicators'],
    layout: { span: 'third', pairsWith: ['company_exposure'] },
    a11y: 'A list; no alert control (no background monitoring exists for these indicators).',
    empty: 'Omitted with nothing to watch.',
    scenarios: ['all research'],
    validate: (s) =>
      nonEmpty(s.items) && s.items.every((i) => text(i.name)) ? null : 'no indicator',
  },
  analysis: {
    label: 'Analytical findings',
    required: ['items[].{kind,heading,text}'],
    optional: ['items[].{kindLabel,interpretation,cites}'],
    evidence: ['Retrieved sources; unsourced items marked interpretation'],
    layout: { span: 'full' },
    a11y: 'Headings in order (h3) under the section heading.',
    empty: 'Omitted when the research returned none.',
    scenarios: ['all research'],
    validate: (s) =>
      nonEmpty(s.items) && s.items.every((i) => text(i.heading) && text(i.text))
        ? null
        : 'no analysis',
  },
  margin_model: {
    label: 'Financial sensitivity',
    required: ['defaults'],
    optional: ['industry'],
    evidence: ['None: hypothetical assumptions the reader sets'],
    layout: { span: 'full' },
    a11y: 'Labelled range inputs with outputs; the result is announced (aria-live).',
    empty: 'Rendered only where costs are the question’s channel.',
    scenarios: ['input costs', 'tariffs', 'freight', 'pricing'],
    validate: (s) => (s.defaults && typeof s.defaults === 'object' ? null : 'no assumptions'),
  },
};

export const COMPONENT_TYPES = Object.keys(COMPONENTS);

/** The registry's verdict on one section (null when it may render). */
export function validateComponent(section) {
  const c = COMPONENTS[section?.type];
  return c ? c.validate(section) : null;
}

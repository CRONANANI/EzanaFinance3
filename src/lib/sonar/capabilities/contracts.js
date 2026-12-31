/**
 * Research capability contracts (Dec 27 2026): one description of what Sonar can do, read by the
 * question engine's tests, the research planner, the answer evaluator, the admin page and the
 * report.
 *
 * A contract is DERIVED, never written twice. Its parts come from the registries that already
 * run the research:
 *   sources      engine/domains.js (needs), engine/planner.js (plan gate), and
 *                analysts/dataset-capabilities.js (what a value means, freshness, limits)
 *   portfolio    portfolio/scenarios.js (analyses, components, support, what is missing) and
 *                portfolio/components.js (least data behind each component)
 *   composer     composer/registry.js (subjects, datasets, output)
 *   council      org-sonar/intelligence/intent.js
 * The only facts kept beside them are the evaluation results (validation.js), the pairs of
 * datasets that may be compared (pairs.js) and PHRASING below.
 *
 * Contract ids are the `evidence` strings of the suggested questions: a source name,
 * 'portfolio:<scenario>', 'composer:<capability>' or 'council:<capability>'.
 *
 * Pure. Not imported by browser code: the question engine reads validation.js alone.
 */
import { CAPABILITIES as DATASETS } from '../analysts/dataset-capabilities.js';
import { SOURCES } from '../engine/domains.js';
import { SOURCE_DATASET } from '../engine/planner.js';
import { PORTFOLIO_SCENARIOS, PLAN_RISK_SCENARIOS, SCENARIO } from '../portfolio/scenarios.js';
import { PORTFOLIO_COMPONENTS } from '../portfolio/components.js';
import { CAPABILITIES as COMPOSED, analyticsDatasets } from '../composer/registry.js';
import { levelsFor } from './levels.js';
import { maturityOf } from './maturity.js';
import { PAIRS } from './pairs.js';
import { VALIDATION, isWithheld } from './validation.js';

export const CONTRACTS_VERSION = 'capability-contracts-v2';
export const STAGES = ['intent', 'data', 'calculation', 'written', 'endToEnd'];

/* Words a question about a source must or must not use, so its scope is never overstated. */
export const PHRASING = {
  campaign_finance: {
    must: /\bmembers?\b|\bsuper PAC\b/i,
    why: 'covers sitting members of Congress, not every candidate',
  },
  public_attention: {
    must: /\bWikipedia\b/,
    mustNot: /\b(demand|sales|popular\w*|sentiment)\b/i,
    why: 'views of a tracked set of Wikipedia articles',
  },
  crowd_forecasts: {
    must: /\bcrowd|forecasters?\b/i,
    why: 'play-money opinion, not a market price',
  },
  shipping_activity: {
    mustNot: /\b(cause\w*|blockade\w*)\b/i,
    why: 'counts ships, not the reason they moved',
  },
  federal_rules: {
    mustNot: /\baffect\w*|\bimpact\w*/i,
    why: 'a sector tag does not show that a company is affected',
  },
};

const datasetsBySource = {};
for (const d of Object.values(DATASETS))
  for (const s of d.engineSources || []) (datasetsBySource[s] ||= []).push(d);
/* The macro readers cover the whole catalogue. */
const macro = Object.values(DATASETS).filter((d) => d.kind === 'macro');
const EXTRA = {
  macro_series: macro,
  macro_country: macro,
};
const ENTITY = {
  ticker: 'company',
  tickers: 'companies',
  politician: 'member of Congress',
  country: 'country',
  countries: 'countries',
  commodity: 'commodity',
  industry: 'industry',
};
const entitiesOf = (needs) => [
  ...new Set(needs.flatMap((n) => n.split('|')).map((n) => ENTITY[n] || n)),
];
const uniq = (l) => [...new Set(l.filter(Boolean))];

function status(id, { data, calculation, validation }) {
  const v = validation[id] || {};
  return {
    intent: true,
    data,
    /* null: nothing is calculated, the answer cites records */
    calculation,
    written: v.written || 'not evaluated',
    endToEnd: Boolean(v.written === 'passed' && v.reviewed?.by && v.reviewed?.at),
  };
}

function sourceContract(id, validation) {
  const src = SOURCES[id];
  if (!src) return null;
  const sets = datasetsBySource[id] || EXTRA[id] || [];
  const described = sets.length <= 6 ? sets : [];
  return {
    id,
    kind: 'source',
    label: described[0]?.label || id.replace(/_/g, ' '),
    needs: src.needs,
    entities: entitiesOf(src.needs),
    datasets: { required: [id], optional: [] },
    calculations: [],
    coverage: uniq(described.map((d) => (d.freshDays ? `within ${d.freshDays} days` : null))),
    entitlements: { datasets: uniq([SOURCE_DATASET[id]]), feature: null },
    components: ['findings', 'metrics', 'sources'],
    evidence: `cited ${src.category.replace(/_/g, ' ')} (reliability ${src.reliability})`,
    limitations: uniq([PHRASING[id]?.why, ...described.map((d) => d.semantics)]),
    status: status(id, { data: true, calculation: null, validation }),
  };
}

function portfolioContract(id, validation) {
  const s = SCENARIO[id.slice('portfolio:'.length)];
  if (!s) return null;
  return {
    id,
    kind: 'portfolio',
    label: s.label,
    needs: ['holdings'],
    entities: ['portfolio'],
    datasets: { required: s.needs, optional: [] },
    calculations: s.needs,
    coverage: uniq(s.components.map((c) => PORTFOLIO_COMPONENTS[c]?.min)),
    entitlements: { datasets: [], feature: PLAN_RISK_SCENARIOS.has(s.id) ? 'quant-lab' : null },
    components: s.components,
    evidence: 'figures calculated from the reader’s holdings and daily prices',
    limitations: uniq([s.missing]),
    status: status(id, {
      data: s.support === 'full',
      calculation: s.support === 'full',
      validation,
    }),
  };
}

function composerContract(id, validation) {
  const cap = COMPOSED[id.slice('composer:'.length)];
  if (!cap) return null;
  return {
    id,
    kind: 'composer',
    label: cap.label,
    needs: cap.subjectless ? [] : ['subject'],
    entities: cap.subjects,
    datasets: {
      required: analyticsDatasets({ capability: cap.key, params: {} }),
      optional: [],
    },
    calculations: [cap.key],
    coverage: [],
    entitlements: {
      datasets: analyticsDatasets({ capability: cap.key, params: {} }),
      feature: null,
    },
    components: ['table', 'metrics', 'sources'],
    evidence: `${cap.output} results with the records behind them`,
    limitations: uniq(Object.values(cap.unsupportedFor || {})),
    status: status(id, { data: true, calculation: true, validation }),
  };
}

/** The contract for one evidence id, or null when Sonar has no such capability. `maturity` is how
 *  far it has been proven (maturity.js); `levels` is which kinds of question it can support
 *  (levels.js). Neither depends on a plan, and neither switches the capability off. */
export function contractFor(id, opts = {}) {
  const c = baseContract(id, opts);
  return c ? { ...c, maturity: maturityOf(c, opts), levels: levelsFor(c) } : null;
}

function baseContract(id, { validation = VALIDATION } = {}) {
  const key = String(id || '');
  if (key.startsWith('portfolio:')) return portfolioContract(key, validation);
  if (key.startsWith('composer:')) return composerContract(key, validation);
  if (key.startsWith('council'))
    return {
      id: key,
      kind: 'council',
      label: 'Council records',
      needs: ['membership'],
      entities: ['council'],
      datasets: { required: ['council records'], optional: [] },
      calculations: [key],
      coverage: [],
      entitlements: { datasets: [], feature: null, membership: true },
      components: ['findings', 'metrics'],
      evidence: 'the council’s own records, scoped on the server',
      limitations: ['Members of the council only.'],
      status: status(key, { data: true, calculation: true, validation }),
    };
  return sourceContract(key, validation);
}

/** Every capability Sonar has a contract for. */
export const allContracts = (opts) =>
  [
    ...Object.keys(SOURCES),
    ...PORTFOLIO_SCENARIOS.map((s) => `portfolio:${s.id}`),
    ...Object.keys(COMPOSED).map((k) => `composer:${k}`),
    'council',
  ].map((id) => contractFor(id, opts));

/**
 * Whether a question resting on this evidence may be suggested. `why` names the failed test.
 * Written and end-to-end validation are reported and not yet required: no evaluation has run.
 * A capability whose written answers failed one is refused.
 */
export function suggestable(evidence, { pair = null, text = null, validation = VALIDATION } = {}) {
  const c = contractFor(evidence, { validation });
  if (!c) return { ok: false, why: 'no such capability' };
  if (isWithheld(evidence, validation))
    return {
      ok: false,
      why:
        validation[evidence]?.written === 'failed'
          ? 'written answers failed'
          : 'returned nothing in production',
    };
  if (!c.status.data) return { ok: false, why: 'data is partial' };
  if (c.status.calculation === false) return { ok: false, why: 'not calculated' };
  if (pair) {
    const p = PAIRS[pair];
    if (!p) return { ok: false, why: 'the two datasets have no declared relationship' };
    const other = p.sources.map((s) => contractFor(s, { validation })).find((x) => !x?.status.data);
    if (other !== undefined) return { ok: false, why: 'the other dataset is not available' };
  }
  if (text) {
    const ph = PHRASING[evidence];
    if (ph?.must && !ph.must.test(text)) return { ok: false, why: `scope not stated: ${ph.why}` };
    if (ph?.mustNot?.test(text)) return { ok: false, why: `claims too much: ${ph.why}` };
  }
  return { ok: true, why: null };
}

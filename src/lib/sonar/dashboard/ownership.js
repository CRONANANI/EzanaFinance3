/**
 * Composition ownership and answer relevance (Sonar 6.7 architectural repair, Nov 30 2026).
 *
 * One analytical owner per answer. When a validated query-family result exists (a computed
 * financial screen, an institutional-ownership ranking, a requested valuation model, a
 * validated technical chart), it owns the analytical body of the board: the legacy generic
 * cards (ranking snapshot, generic findings, research team, data-gaps strip, memory note) do
 * not render beside it, and every other retrieved result is classified against the owner's
 * analytical requirements:
 *
 *   direct     the owner's own measures or the data that defines its universe
 *   context    related but not the answer (collapsed under "Additional context")
 *   unrelated  not part of the answer: not drawn, not counted as evidence
 *
 * Without an owner the board keeps its legacy layout (the deliberate fallback for questions
 * no specialized dashboard covers). Pure, deterministic, client-safe. Tested in
 * scripts/check-sonar-ownership-repair.mjs.
 */

export const OWNERSHIP_VERSION = 'sonar-ownership-1';

/** Research source key -> analytical domain. */
export const SOURCE_DOMAIN = {
  research_composer: 'composition',
  company_financials: 'fundamentals',
  product_segments: 'fundamentals',
  sec_xbrl: 'fundamentals',
  industry_registry: 'universe',
  institutional_13f: 'ownership',
  holder_positioning: 'ownership',
  titans: 'ownership',
  sec_filings: 'filings',
  revenue_geo: 'geography',
  contracts_history: 'government',
  contract_awards: 'government',
  lobbying_company: 'lobbying',
  lobbying: 'lobbying',
  price_performance: 'market',
  price_history: 'market',
  market_snapshot: 'market',
  analysts: 'market',
  congress_trades: 'congress',
  news: 'news',
  echo: 'editorial',
  macro_series: 'macro',
};

/** Screen measure -> domain (composer/screen.js SCREEN_MEASURES keys and metric ids). */
const MEASURE_DOMAIN = [
  [/breadth|holders|13f|institutional|ownership/i, 'ownership'],
  [/contract|obligation|award/i, 'government'],
  [/lobby/i, 'lobbying'],
  [/price|return|momentum|drawdown|volatility|rsi|ytd/i, 'market'],
  [/congress|politic/i, 'congress'],
  [/./, 'fundamentals'],
];
export function measureDomain(metric) {
  const m = String(metric || '');
  return MEASURE_DOMAIN.find(([re]) => re.test(m))[1];
}

/** A retrieved visualization's domain, from its id, metric, title and source. */
export function visualDomain(vis) {
  const text = `${vis?.id || ''} ${vis?.metric || ''} ${vis?.title || ''} ${vis?.source || ''}`
    .toLowerCase()
    .replace(/_/g, ' ');
  if (/region|geograph|country|countries|china|taiwan|hong kong|segment/.test(text))
    return 'geography';
  if (/contract|obligation|award|agency|usaspending/.test(text)) return 'government';
  if (/lobby/.test(text)) return 'lobbying';
  if (/congress|politician|senat|house member/.test(text)) return 'congress';
  if (/holder|holding|13f|institution|ownership|manager/.test(text)) return 'ownership';
  if (/price|performance|return|close|candle|rsi|volume|ytd/.test(text)) return 'market';
  if (/revenue|margin|income|earnings|cash flow|fcf|capex|ebit|valuation/.test(text))
    return 'fundamentals';
  if (/yield|rate|inflation|gdp|macro|currency|fx/.test(text)) return 'macro';
  return 'other';
}

const FAMILY = {
  /* A computed screen draws its own measures, funnel, table and coverage. Generic retrieval
     about the same companies is context at most. */
  screen: {
    label: 'Financial screen',
    direct: ['composition', 'universe'],
    context: [],
    providesCoverage: true,
    providesSummary: true,
  },
  ownership: {
    label: 'Institutional ownership',
    direct: ['composition', 'ownership', 'universe'],
    context: ['fundamentals', 'market'],
    providesCoverage: false,
    providesSummary: false,
  },
  valuation: {
    label: 'Valuation',
    direct: ['composition', 'fundamentals', 'market'],
    context: ['filings', 'news', 'editorial'],
    providesCoverage: false,
    providesSummary: false,
  },
  /* Sonar 6.7 final (benchmark 02): a computed return correlation draws its own matrix,
     pairs, rebased paths and scope, and states its own coverage and summary. */
  correlation: {
    label: 'Correlation',
    direct: ['market'],
    context: ['news', 'editorial'],
    providesCoverage: true,
    providesSummary: true,
  },
  technical: {
    label: 'Technical analysis',
    direct: ['market'],
    context: ['news'],
    providesCoverage: false,
    providesSummary: false,
  },
};

/**
 * The owner a composition provides, if any. `composition` is the Research Composer result
 * the board received (state.composition).
 * -> null | { family, label, measures, direct:Set, context:Set, providesCoverage, ... }
 */
export function compositionOwner(composition) {
  const analyses = Array.isArray(composition?.analyses) ? composition.analyses : [];
  const done = (cap) => analyses.find((a) => a?.capability === cap && a.status === 'done');
  const screen = done('financial-screen');
  if (screen?.screenDetail) {
    const measures = (screen.screenDetail.conditions || []).map((c) => c.metric || c.id);
    const def = FAMILY.screen;
    /* The screen's own measures are drawn by the screen; generic results on the same
       domains are related context (collapsed), never a second primary chart. */
    const context = new Set(def.context);
    for (const m of measures) context.add(measureDomain(m));
    return {
      family: 'screen',
      label: def.label,
      measures,
      direct: new Set(def.direct),
      context,
      providesCoverage: def.providesCoverage,
      providesSummary: def.providesSummary,
    };
  }
  const own = done('institutional-ownership');
  if (own && Array.isArray(own.table) && own.table.length) return ownerOf('ownership');
  return null;
}

/** An owner of one of the named families (valuation, technical, ownership, screen). */
export function ownerOf(family) {
  const def = FAMILY[family];
  if (!def) return null;
  return {
    family,
    label: def.label,
    measures: [],
    direct: new Set(def.direct),
    context: new Set(def.context),
    providesCoverage: def.providesCoverage,
    providesSummary: def.providesSummary,
  };
}

/** 'direct' | 'context' | 'unrelated' for a domain under an owner (no owner: direct). */
export function relevanceOf(domain, owner) {
  if (!owner) return 'direct';
  if (owner.direct.has(domain)) return 'direct';
  if (owner.context.has(domain)) return 'context';
  /* A source the registry does not classify is kept as context, never silently dropped. */
  if (domain === 'other') return 'context';
  return 'unrelated';
}

/** The evidence that belongs to the answer (unrelated retrieval removed), each marked. */
export function answerEvidence(evidence, owner) {
  const list = Array.isArray(evidence) ? evidence : [];
  if (!owner) return list;
  return list
    .map((e) => ({ e, rel: relevanceOf(SOURCE_DOMAIN[e?.source] || 'other', owner) }))
    .filter((x) => x.rel !== 'unrelated')
    .map((x) => (x.rel === 'context' ? { ...x.e, context: true } : x.e));
}

/** Legacy generic cards a validated owner replaces (by card type, cards.js). */
export const OWNED_LEGACY_TYPES = new Set([
  'ranking_snapshot',
  'findings',
  'research_team',
  'gaps',
  'kpi_strip',
]);

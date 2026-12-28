/**
 * Side-widget relevance (Nov 30 2026). The widget used to render every metric and every
 * retrieved visualization a research run produced: a stock-move question about Disney showed
 * capex tiles and a congressional trades chart. The full page already rejects cards that are
 * unrelated to the question (dashboard/compose.js); the widget now applies the same principle
 * with the same domain classifier (dashboard/ownership.js):
 *
 *   primary     the domain the question asks about         -> shown first
 *   supporting  market and fundamentals context for a company question -> shown after
 *   irrelevant  congress, lobbying, contracts, ownership, geography the question never named
 *               -> hidden (still in the run, still in Full Sonar)
 *
 * Pure; tested in scripts/check-sonar-catalysts.mjs.
 */
import { measureDomain, visualDomain } from '@/lib/sonar/dashboard/ownership';

const ASKED = [
  [/\b(congress|politician|senat|lawmaker|house member|stock act)/i, 'congress'],
  [/\b(contract|government|federal|agency|award|defen[cs]e spending)/i, 'government'],
  [/\blobby/i, 'lobbying'],
  [/\b(13f|institution|ownership|holders?|fund(s)? (own|hold)|breadth)/i, 'ownership'],
  [/\b(region|geograph|country|countries|china|segment)/i, 'geography'],
  [
    /\b(price|shares?|stock|rall|rise|rose|risen|fell|fall|drop|return|perform|momentum|technical|chart|catalyst|moved?|why)\b/i,
    'market',
  ],
  [
    /\b(revenue|margin|earnings|eps|cash flow|fcf|capex|valuation|profit|guidance|fundamental|balance sheet|debt)/i,
    'fundamentals',
  ],
  [/\b(rate|yield|inflation|gdp|macro|currency|fx)\b/i, 'macro'],
];

/** The domains a question asks about (primary). */
export function askedDomains(question) {
  const q = String(question || '');
  return new Set(ASKED.filter(([re]) => re.test(q)).map(([, d]) => d));
}

/* Dec 27 2026: what the plan read the question as also says what it asks about. "What part of
   sales comes from Uncle Sam?" names no contract, and hid the contract figures. */
const METHOD_DOMAINS = {
  government_dependency: ['government'],
  ownership: ['ownership'],
  political_regulatory: ['congress', 'lobbying'],
  geopolitical_exposure: ['geography'],
  technical: ['market'],
  price_move: ['market'],
  valuation: ['fundamentals', 'market'],
  fundamentals: ['fundamentals'],
  company_risk: ['fundamentals', 'geography'],
  macro: ['macro'],
};

/** primary | supporting | irrelevant for one domain under one question. */
export function widgetRelevance(domain, asked) {
  if (asked.has(domain)) return 'primary';
  /* A company question with no named domain gets market and fundamentals as context. */
  if (!asked.size && (domain === 'market' || domain === 'fundamentals')) return 'supporting';
  /* A stock-move question keeps fundamentals as context only when nothing else is shown. */
  if (domain === 'fundamentals' && asked.has('market')) return 'optional';
  return 'irrelevant';
}

/**
 * Filter a companion view for the question. Catalyst answers hide generic metrics and visuals
 * entirely: the catalyst analysis carries its own chart and evidence.
 */
export function relevantView(view, question) {
  if (!view) return view;
  if (view.catalysts && view.catalysts.status === 'ok')
    return {
      ...view,
      metrics: [],
      visuals: [],
      /* The card is the price-move part; charts are kept for the other parts of the question. */
      objectives: (view.objectives || []).filter((o) => o !== 'price_move'),
      panels: (view.objectives || []).some((o) => o !== 'price_move') ? view.panels : null,
      suppressed: (view.metrics?.length || 0) + (view.visuals?.length || 0),
    };
  /* A portfolio answer carries its own metrics and charts. */
  if (view.portfolio) return { ...view, metrics: [], visuals: [], findings: [], suppressed: 0 };
  const asked = askedDomains(question || view.question);
  for (const m of view.objectives?.length ? view.objectives : [view.method])
    for (const d of METHOD_DOMAINS[m] || []) asked.add(d);
  const rank = { primary: 0, supporting: 1 };
  const keep = (items, domainOf) =>
    (items || [])
      .map((x) => ({ x, r: widgetRelevance(domainOf(x), asked) }))
      .filter((o) => o.r in rank)
      .sort((a, b) => rank[a.r] - rank[b.r])
      .map((o) => o.x);
  const metrics = keep(view.metrics, (m) => measureDomain(`${m.id || ''} ${m.label || ''}`));
  const visuals = keep(view.visuals, visualDomain);
  return {
    ...view,
    metrics,
    visuals,
    suppressed:
      (view.metrics?.length || 0) - metrics.length + (view.visuals?.length || 0) - visuals.length,
  };
}

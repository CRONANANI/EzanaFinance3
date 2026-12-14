/**
 * Sonar adaptive research: the industry registry and question intent (Dec 13 2026, extended
 * Dec 14 2026). Pure and deterministic; industry-supply.js re-exports it.
 *
 * Each industry: how a question names it, its value-chain stages (the planner's default,
 * conceptual, in the order goods move; the research step may propose a better-fitting list),
 * the dimensions research asks about, and the World Bank Pink Sheet input series Ezana
 * stores that bear on it. A commodity the question names leads the inputs (COMMODITIES).
 * An input that is only a proxy says so in `role`.
 */
import { countryOf } from './country-ref';

const PINK = (name, unit, role, icon = 'bi-box-seam') => ({
  key: `PINK:${name}`,
  name,
  unit,
  role,
  icon,
});
const S = (key, label, icon, description) => ({ key, label, icon, description });

/* Commodities a question can name; the matching series leads the industry's inputs. */
export const COMMODITIES = [
  {
    re: /\bcotton\b/i,
    inputs: [PINK('Cotton, A Index', '$/kg', 'Benchmark price for raw cotton', 'bi-flower1')],
  },
  {
    re: /\bcopper\b/i,
    inputs: [PINK('Copper', '$/mt', 'Benchmark price for copper', 'bi-lightning')],
  },
  {
    re: /\bnickel\b/i,
    inputs: [PINK('Nickel', '$/mt', 'Benchmark price for nickel', 'bi-battery-half')],
  },
  {
    re: /\balumin(i)?um\b/i,
    inputs: [PINK('Aluminum', '$/mt', 'Benchmark price for aluminum', 'bi-box')],
  },
  {
    re: /\bcoffee\b/i,
    inputs: [
      PINK('Coffee, Arabica', '$/kg', 'Benchmark price for arabica coffee', 'bi-cup-hot'),
      PINK('Coffee, Robusta', '$/kg', 'Benchmark price for robusta coffee', 'bi-cup-hot'),
    ],
  },
  { re: /\bcocoa\b/i, inputs: [PINK('Cocoa', '$/kg', 'Benchmark price for cocoa', 'bi-cup')] },
  { re: /\bsugar\b/i, inputs: [PINK('Sugar, world', '$/kg', 'World sugar benchmark', 'bi-cup')] },
  {
    re: /\bwheat\b/i,
    inputs: [PINK('Wheat, US HRW', '$/mt', 'US hard red winter wheat', 'bi-basket')],
  },
  {
    re: /\brubber\b/i,
    inputs: [PINK('Rubber, RSS3', '$/kg', 'Natural rubber benchmark', 'bi-circle')],
  },
  {
    re: /\b(iron ore|steel)\b/i,
    inputs: [
      PINK('Iron ore, cfr spot', '$/dmtu', 'Iron ore benchmark (steel input)', 'bi-minecart'),
    ],
  },
  {
    re: /\b(crude|oil prices?|brent|fuel|freight|shipping)\b/i,
    inputs: [
      PINK(
        'Crude oil, Brent',
        '$/bbl',
        'Benchmark crude oil price (fuel and freight cost proxy)',
        'bi-droplet',
      ),
    ],
  },
  {
    re: /\bnatural gas\b/i,
    inputs: [PINK('Natural gas, Europe', '$/mmbtu', 'European natural gas benchmark', 'bi-fire')],
  },
];

export const INDUSTRIES = [
  {
    key: 'fashion',
    label: 'Fashion, apparel and textiles',
    category: 'Apparel and textiles',
    short: 'fashion',
    re: /\b(fashion|apparel|garments?|clothing|textiles?|footwear|clothes)\b/i,
    stages: [
      S('materials', 'Raw materials', 'bi-flower1', 'Fibre availability and price'),
      S('textiles', 'Textile processing', 'bi-layers', 'Spinning, weaving, dyeing, finishing'),
      S('manufacturing', 'Garment manufacturing', 'bi-scissors', 'Labor, quality and flexibility'),
      S('logistics', 'Distribution and logistics', 'bi-truck', 'Tariffs, transport and delays'),
      S('retail', 'Retail', 'bi-bag', 'Inventory, fulfilment and margins'),
    ],
    dimensions: [
      'sourcing concentration by supplier country',
      'trade policy and tariffs',
      'manufacturing capacity and flexibility',
      'logistics and freight',
      'materials (cotton, synthetics)',
      'labor',
      'compliance (forced-labor rules, traceability)',
    ],
    inputs: [
      PINK('Cotton, A Index', '$/kg', 'Benchmark price for raw cotton', 'bi-flower1'),
      PINK(
        'Crude oil, Brent',
        '$/bbl',
        'Feedstock proxy for polyester and other synthetic fibres, and for fuel',
        'bi-droplet',
      ),
    ],
    terms: ['apparel', 'textile', 'garment', 'fashion', 'cotton', 'tariff', 'sourcing'],
  },
  {
    key: 'semiconductors',
    label: 'Semiconductors',
    category: 'Semiconductors',
    short: 'semiconductor',
    re: /\b(semiconductors?|chips?|chipmakers?|foundr(y|ies)|wafers?|fabs?)\b/i,
    stages: [
      S('design', 'Design', 'bi-vector-pen', 'Chip design, IP and EDA tools'),
      S('equipment', 'Equipment and materials', 'bi-gear', 'Lithography, gases, wafers'),
      S('fabrication', 'Fabrication', 'bi-cpu', 'Wafer fabs and process nodes'),
      S('packaging', 'Packaging and testing', 'bi-box-seam', 'Advanced packaging capacity'),
      S('markets', 'End markets', 'bi-phone', 'Data centres, devices, autos'),
    ],
    dimensions: [
      'fabrication capacity',
      'advanced packaging capacity',
      'equipment and export controls',
      'critical materials and gases',
      'geographic concentration',
      'power and water',
      'skilled labor',
    ],
    inputs: [
      PINK(
        'Copper',
        '$/mt',
        'Benchmark price for copper (interconnects, packaging)',
        'bi-lightning',
      ),
    ],
    terms: ['semiconductor', 'chip', 'foundry', 'wafer', 'packaging', 'export control'],
  },
  {
    key: 'automotive',
    label: 'Automotive and electric vehicles',
    category: 'Automotive',
    short: 'automotive',
    re: /\b(automotive|automakers?|auto industry|carmakers?|car makers?|vehicles?|evs?|electric vehicles?|car production)\b/i,
    stages: [
      S('materials', 'Raw materials', 'bi-minecart', 'Lithium, nickel, metals'),
      S('components', 'Components and batteries', 'bi-battery-charging', 'Cells, chips, parts'),
      S('assembly', 'Vehicle assembly', 'bi-car-front', 'Plants and line rates'),
      S('logistics', 'Logistics', 'bi-truck', 'Shipping and tariffs'),
      S('retail', 'Dealers and buyers', 'bi-shop', 'Demand and pricing'),
    ],
    dimensions: [
      'battery materials and cells',
      'semiconductors and electronics',
      'trade policy and tariffs',
      'charging and demand',
      'manufacturing capacity',
      'logistics',
      'labor',
    ],
    inputs: [
      PINK('Nickel', '$/mt', 'Benchmark price for nickel (battery cathodes)', 'bi-battery-half'),
      PINK('Aluminum', '$/mt', 'Benchmark price for aluminum (bodies, battery housings)', 'bi-box'),
      PINK('Copper', '$/mt', 'Benchmark price for copper (wiring, motors)', 'bi-lightning'),
    ],
    terms: ['automaker', 'vehicle', 'battery', 'EV', 'auto parts', 'tariff'],
  },
  {
    key: 'aerospace',
    label: 'Aerospace manufacturing',
    category: 'Aerospace',
    short: 'aerospace',
    re: /\b(aerospace|aircraft|airplanes?|aeroplanes?|jet engines?|airframes?|plane makers?|planemakers?)\b/i,
    stages: [
      S('materials', 'Materials and forgings', 'bi-hammer', 'Titanium, castings, forgings'),
      S(
        'components',
        'Components and engines',
        'bi-gear-wide-connected',
        'Engines, avionics, parts',
      ),
      S('assembly', 'Final assembly', 'bi-tools', 'Rate limits and quality'),
      S('certification', 'Certification and delivery', 'bi-patch-check', 'Regulators and handover'),
      S('customers', 'Airlines and lessors', 'bi-airplane', 'Backlogs and fleet plans'),
    ],
    dimensions: [
      'engine and parts supply',
      'castings and forgings',
      'labor and skills',
      'quality and certification',
      'production rate limits',
      'materials',
    ],
    inputs: [
      PINK('Aluminum', '$/mt', 'Benchmark price for aluminum (airframes)', 'bi-box'),
      PINK('Nickel', '$/mt', 'Benchmark price for nickel (engine superalloys)', 'bi-battery-half'),
    ],
    terms: ['aerospace', 'aircraft', 'engine', 'supplier', 'deliveries', 'backlog'],
  },
  {
    key: 'pharmaceuticals',
    label: 'Pharmaceuticals',
    category: 'Pharmaceuticals',
    short: 'pharmaceutical',
    re: /\b(pharma|pharmaceuticals?|drugmakers?|drug makers?|generic drugs?|active pharmaceutical ingredients?|drug (supply|shortages?))\b/i,
    stages: [
      S('rnd', 'Research and development', 'bi-eyedropper', 'Pipelines and trials'),
      S('api', 'Active ingredients', 'bi-capsule', 'API and intermediates'),
      S('manufacturing', 'Manufacturing', 'bi-prescription2', 'Formulation and sterile fill'),
      S('distribution', 'Distribution', 'bi-box-seam', 'Wholesale and cold chain'),
      S('markets', 'Healthcare markets', 'bi-hospital', 'Pharmacies, hospitals, payers'),
    ],
    dimensions: [
      'active-ingredient concentration',
      'trade policy and tariffs',
      'regulatory and quality',
      'manufacturing capacity',
      'sterile injectables',
      'logistics',
    ],
    inputs: [],
    terms: ['pharmaceutical', 'drug', 'ingredient', 'shortage', 'FDA', 'tariff'],
  },
  {
    key: 'agriculture',
    label: 'Agriculture and food production',
    category: 'Agriculture and food',
    short: 'agricultural',
    re: /\b(agricultur(e|al)|farm(ing|ers)?|crops?|fertili[sz]ers?|agribusiness|coffee|cocoa|grain|food (industry|production|supply))\b/i,
    stages: [
      S('materials', 'Inputs', 'bi-flower2', 'Fertilizer, seed, energy'),
      S('farming', 'Farming', 'bi-tree', 'Yields and weather'),
      S('processing', 'Storage and processing', 'bi-building', 'Milling, roasting, storage'),
      S('logistics', 'Transport', 'bi-truck', 'Shipping and export rules'),
      S('customers', 'Food companies and retail', 'bi-basket', 'Pricing and margins'),
    ],
    dimensions: [
      'fertilizer',
      'weather and yields',
      'trade policy',
      'logistics',
      'labor',
      'energy',
      'disease and pests',
    ],
    inputs: [
      PINK('Urea', '$/mt', 'Benchmark price for urea (nitrogen fertilizer)', 'bi-droplet-half'),
      PINK('DAP', '$/mt', 'Benchmark price for diammonium phosphate', 'bi-droplet-half'),
      PINK('Potassium chloride **', '$/mt', 'Benchmark price for potash', 'bi-droplet-half'),
    ],
    terms: ['fertilizer', 'harvest', 'crop', 'grain', 'drought', 'export ban'],
  },
  {
    key: 'energy',
    label: 'Energy',
    category: 'Energy',
    short: 'energy',
    re: /\b(energy (industry|sector|supply)|oil and gas|oil & gas|refin(ing|ers?|eries)|lng|power generation|utilities)\b/i,
    stages: [
      S('exploration', 'Exploration', 'bi-search', 'Licensing and drilling'),
      S('production', 'Production', 'bi-fuel-pump', 'Output and spare capacity'),
      S('transport', 'Transportation', 'bi-water', 'Pipelines, tankers, chokepoints'),
      S('refining', 'Refining', 'bi-building-gear', 'Refinery and LNG capacity'),
      S('distribution', 'Distribution', 'bi-lightning-charge', 'Grids and retail fuel'),
    ],
    dimensions: [
      'production',
      'shipping chokepoints',
      'refining capacity',
      'grid and transformers',
      'sanctions',
      'equipment',
    ],
    inputs: [
      PINK('Crude oil, Brent', '$/bbl', 'Benchmark crude oil price', 'bi-droplet'),
      PINK('Natural gas, Europe', '$/mmbtu', 'European natural gas benchmark', 'bi-fire'),
      PINK('Natural gas, US', '$/mmbtu', 'US natural gas benchmark', 'bi-fire'),
    ],
    terms: ['oil', 'gas', 'LNG', 'refinery', 'pipeline', 'grid'],
  },
  {
    key: 'industrials',
    label: 'Industrial manufacturing',
    category: 'Industrials',
    short: 'industrial',
    re: /\b(industrial manufactur\w*|industrial (companies|firms|sector)|industrials|manufacturers|machinery makers?|equipment makers?)\b/i,
    stages: [
      S('materials', 'Metals and materials', 'bi-minecart', 'Copper, steel, aluminum'),
      S('components', 'Components', 'bi-gear', 'Motors, electronics, castings'),
      S('assembly', 'Fabrication and assembly', 'bi-tools', 'Plant capacity and labor'),
      S('logistics', 'Logistics', 'bi-truck', 'Freight and lead times'),
      S('customers', 'Industrial customers', 'bi-building', 'Orders and pricing'),
    ],
    dimensions: [
      'metal input costs',
      'component supply',
      'labor',
      'energy',
      'freight',
      'trade policy',
    ],
    inputs: [
      PINK('Copper', '$/mt', 'Benchmark price for copper', 'bi-lightning'),
      PINK('Aluminum', '$/mt', 'Benchmark price for aluminum', 'bi-box'),
      PINK('Iron ore, cfr spot', '$/dmtu', 'Iron ore benchmark (steel input)', 'bi-minecart'),
    ],
    terms: ['manufacturer', 'industrial', 'factory', 'orders', 'metals', 'tariff'],
  },
];

/* A question about industries in general ("Which industries are most exposed to rising
   freight costs?"): no single value chain, so no stage diagram is drawn. */
export const CROSS_INDUSTRY = {
  key: 'cross',
  label: 'Cross-industry',
  category: 'Cross-industry',
  short: 'cross-industry',
  stages: [],
  dimensions: [
    'which industries carry the cost',
    'how large a share of costs it is',
    'pricing power',
    'contracts and hedging',
  ],
  inputs: [],
  terms: ['industries', 'costs', 'freight', 'margins', 'exposure'],
};

export const INDUSTRY_BY_KEY = Object.fromEntries(
  [...INDUSTRIES, CROSS_INDUSTRY].map((i) => [i.key, i]),
);

/** The industry's inputs with any commodity the question names first, deduplicated. */
export function inputsFor(industryKey, text = '') {
  const ind = INDUSTRY_BY_KEY[industryKey];
  const named = COMMODITIES.filter((c) => c.re.test(text)).flatMap((c) => c.inputs);
  const seen = new Set();
  return [...named, ...(ind?.inputs || [])]
    .filter((i) => !seen.has(i.key) && seen.add(i.key))
    .slice(0, 3);
}

/* The supply side of a question: bottlenecks, constraints, dependence, exposure to costs. */
const SUPPLY_RE =
  /\b(bottlenecks?|supply[- ]chains?|supply (side|industry|constraints?|issues?|problems?|risks?|shortages?)|constraints?|constrained|shortages?|lead[- ]times?|limiting|holding back|sourcing|suppliers?|dependen(t|ce|cy)|reliant|reliance|exposed to|exposure to|input costs?|raw materials?|operational risks?|disruptions?|(cotton|copper|coffee|freight|shipping|transport(ation)?|material|energy|tariff|input) (costs?|prices?)|rising \w+ (costs?|prices?))\b/i;
const MARGIN_RE = /\b(margins?|profitab|earnings|costs? of goods|cogs)\b/i;
const DEPEND_RE = /\b(dependen(t|ce|cy)|reliant|reliance)\b/i;
const EXPOSED_RE = /\b(most exposed|exposed to|exposure to|vulnerable to)\b/i;
const POSITION_RE = /\b(best|better|well|worst) (positioned|placed)\b|\bmost resilient\b/i;
const CROSS_RE = /\b(which|what) industries\b|\bindustries (are|most|that)\b/i;

/**
 * Does the question ask about an industry's supply side? Pure.
 * @returns {null | { industry: string, intent: 'bottlenecks'|'dependence'|'cost_exposure'|'input_margin'|'positioning', country: string|null, commodity: string|null }}
 */
export function industryIntent(text, { hasCompany = false } = {}) {
  const t = String(text || '');
  if (hasCompany || !SUPPLY_RE.test(t)) return null;
  const hit = INDUSTRIES.map((ind) => ({ ind, at: t.search(ind.re) }))
    .filter((h) => h.at !== -1)
    .sort((a, b) => a.at - b.at)[0];
  const cross = !hit && CROSS_RE.test(t);
  if (!hit && !cross) return null;
  const country = countryOf(t);
  const named = COMMODITIES.find((c) => c.re.test(t));
  /* "How could rising copper prices affect manufacturers?" asks how an input cost passes
     through, which is the margin question even without the word. */
  const passThrough = Boolean(named) && /\b(affect|impact|hit|squeeze|pass through)\b/i.test(t);
  const intent = DEPEND_RE.test(t)
    ? 'dependence'
    : POSITION_RE.test(t)
      ? 'positioning'
      : MARGIN_RE.test(t) || passThrough
        ? 'input_margin'
        : EXPOSED_RE.test(t)
          ? 'cost_exposure'
          : 'bottlenecks';
  const commodity = named?.inputs[0]?.name || null;
  return {
    industry: cross ? 'cross' : hit.ind.key,
    intent,
    country: country?.name || null,
    commodity,
  };
}

/**
 * What each research component is for (Jan 2 2027). The contract every component of an answer is chosen by.
 *
 * A dataset that arrived is not a reason to draw it. Each view of a panel (panel-components.js) says here what it
 * helps to decide, for which kinds of question, what it measures and in what shape, and the least it needs to say
 * anything. presentation/select.js reads these and picks. Nothing here names a company, a person or a country.
 *
 *   purpose     the question it answers, in a sentence
 *   answers     kinds of question it is evidence for (semantic/research-intent.js)
 *   about       words a reader would use for it
 *   measure     what it measures. Two components of one measure in one shape say the same thing
 *   shape       level | trend | split | rank | list | compare | reason
 *   least       rows, periods or figures it needs before it shows anything
 *   entities    what it can be about
 *   askedOnly   drawn only for a question that names it, however good the data is
 *   optional    panels that make it fuller and that it can do without
 *   with        a component it explains: it follows that one
 *   weigh       how much it matters for this subject, from 0 to 1, when that can be told from the figures
 *   withheldAs  the plain reason when its figures cannot support it
 *
 * The rest of a contract is kept once, where it already was, and contractOf() brings it together: definition,
 * method, source and limit in finance/figure-contract.js, width and height in dashboard/layout.js, the datasets in
 * presentation/panel-source.js. Pure. Tested in scripts/check-sonar-selection.mjs.
 */
import { FIGURES } from '../finance/figure-contract.js';
import { componentHeight, componentSpan } from '../dashboard/layout.js';
import { PANEL_SOURCE } from './panel-source.js';

export const COMPONENT_CONTRACT_VERSION = 'component-contract-v1';
export const SHAPES = ['level', 'trend', 'split', 'rank', 'list', 'compare', 'reason'];

const num = (x) => (x == null || !Number.isFinite(Number(x)) ? null : Number(x));
const C = (purpose, answers, about, measure, shape, x = {}) => ({
  purpose,
  answers,
  about,
  measure,
  shape,
  least: shape === 'level' || shape === 'list' ? 1 : 2,
  entities: ['company'],
  askedOnly: false,
  optional: [],
  with: null,
  weigh: null,
  compact: true,
  ...x,
});
const revenueOf = (p) =>
  num((p.financials?.years || p.capex?.years || [])[0]?.revenue) ||
  num((p.capex?.years || [])[0]?.revenue);
const contractsWeigh = (p) => {
  const k = p.contractsProfile;
  const last = (k?.years || []).find((y) => y.fy === k.lastComplete);
  const r = revenueOf(p);
  return last && r ? Math.min(1, (num(last.amount) || 0) / r) : null;
};

export const COMPONENT_CONTRACTS = {
  /* ── results ── */
  revenueYears: C('How sales have changed', ['fundamentals', 'valuation', 'company_risk'], 'revenue growth sales history', 'revenue', 'trend'),
  results: C('What it earned in the newest period', ['fundamentals', 'company_risk'], 'revenue earnings margin results quarter', 'results', 'level'),
  cashAndCapex: C('What is left after investment', ['fundamentals'], 'cash flow capex investment', 'cash', 'trend'),
  balance: C('What it owes and holds', ['fundamentals', 'company_risk'], 'debt cash balance sheet leverage', 'debt', 'level'),
  segments: C('Which businesses the sales come from', ['fundamentals', 'company_risk', 'geopolitical_exposure'], 'segment business revenue products', 'revenue_segment', 'split'),
  regions: C('Where the sales come from', ['geopolitical_exposure', 'company_risk'], 'region geographic exposure countries', 'revenue_region', 'split'),
  regionShare: C('How much companies depend on one region', ['geopolitical_exposure'], 'region exposure compare', 'revenue_region', 'compare', { entities: ['company', 'group'] }),
  peerMargins: C('Whether it earns more on a sale than others', ['fundamentals', 'valuation', 'company_risk'], 'peer margin competitors', 'margin', 'compare', { entities: ['company', 'group'] }),
  peerGrowth: C('Whether it grows faster than others', ['valuation'], 'peer growth competitors', 'growth', 'compare', { entities: ['company', 'group'] }),
  customerSpend: C('Whether its customers are spending', [], 'customers capex spending demand', 'customer_capex', 'rank', { askedOnly: true }),

  /* ── price and worth ── */
  multiples: C('What the market pays for each dollar earned or sold', ['valuation', 'company_risk'], 'valuation multiple price to earnings', 'multiple', 'level'),
  estimates: C('What analysts expect sales to be', ['valuation'], 'forecast estimates consensus expected revenue analysts growth', 'revenue', 'trend', { optional: ['financials', 'capex'] }),
  returns: C('How the shares have done', ['technical', 'price_move'], 'return performance price shares', 'price', 'level'),
  performance: C('Which shares did best', ['price_move'], 'return performance price shares', 'price', 'rank', { entities: ['group'] }),
  correlations: C('How closely prices move together', ['quant_strategy'], 'correlation together diversify', 'correlation', 'rank', { entities: ['company', 'group'] }),

  /* ── government ── */
  contractYears: C('How federal commitments have changed', ['government_dependency'], 'contract government federal spending history', 'contract', 'trend', { weigh: contractsWeigh }),
  contractFacts: C('How large federal commitments are', ['government_dependency'], 'contract government federal agency', 'contract', 'level', { weigh: contractsWeigh }),
  agencies: C('Which agencies it depends on', ['government_dependency'], 'contract agency government department', 'contract_agency', 'split', { weigh: contractsWeigh, with: 'contractYears' }),
  contractors: C('Which companies get the most', ['government_dependency'], 'contract government contractors largest', 'contract', 'rank', { entities: ['group', 'market'] }),
  contractorExposure: C('Which companies it matters most to', ['government_dependency'], 'contract government dependent exposure revenue', 'contract_scale', 'rank', { entities: ['group', 'market'] }),
  lobbyingYears: C('How much it spends to be heard', ['political_regulatory'], 'lobbying spend washington', 'lobbying', 'trend'),
  rulesOnRecord: C('Which rules could bear on it', ['political_regulatory', 'geopolitical_exposure'], 'rule regulation export controls tariff federal register', 'rules', 'list', { askedOnly: true, entities: ['company', 'group', 'market', 'economy'] }),

  /* ── owners and insiders ── */
  holders: C('Who owns the most', ['ownership'], 'holder institutional owner', 'holder', 'rank', { entities: ['company', 'group'] }),
  holderFacts: C('Whether institutions added or sold', ['ownership'], 'holder institutional buying selling added reduced', 'holder_change', 'level'),
  holderTrend: C('Whether more institutions own it', ['ownership'], 'holder institutional trend', 'holder', 'trend'),
  insiderMonths: C('Whether its own people are buying or selling', ['ownership'], 'insider insiders executives officers directors form buying selling', 'insider', 'trend', { askedOnly: true }),
  insiderTrades: C('Who inside the company traded', ['ownership'], 'insider insiders executives officers directors form trades', 'insider', 'list', { askedOnly: true, with: 'insiderMonths' }),
  stakesOnRecord: C('Who holds more than 5%', ['ownership'], 'activist stake stakes holder 13d', 'stake', 'rank', { askedOnly: true, least: 1 }),
  fundsHolding: C('Which funds hold it', ['ownership'], 'fund funds etf weight', 'fund', 'rank', { askedOnly: true }),
  payYears: C('How the chief executive is paid', ['leadership', 'leadership_succession'], 'pay compensation executive ceo salary', 'pay', 'trend', { askedOnly: true }),

  /* ── Congress ── */
  congressMonths: C('When members traded', ['political_regulatory'], 'trades congress purchases sales months', 'congress', 'trend', { entities: ['company', 'group', 'market'] }),
  congressFacts: C('How much members traded', ['political_regulatory'], 'trades congress members purchases sales', 'congress', 'level', { entities: ['company', 'group', 'market'] }),
  memberTrades: C('What the member traded', ['political_regulatory'], 'trades bought purchased sold purchases sales stocks transactions', 'member_trade', 'list', { entities: ['member'] }),
  memberHoldings: C('What the member is estimated to hold', ['political_regulatory'], 'portfolio holdings diversified diversification concentration positions', 'member_holding', 'split', { entities: ['member'] }),

  /* ── people, events and records ── */
  leadershipRecords: C('Who runs it and what is on record', ['leadership', 'leadership_succession'], 'ceo leadership successor chief executive', 'leadership', 'list'),
  eventScreen: C('Which companies filed it', [], 'filings companies events', 'filing', 'list', { entities: ['group', 'market'] }),
  corporateEvents: C('What the company told the SEC', ['price_move', 'leadership', 'leadership_succession'], 'events filings announced', 'event', 'list'),
  filingPassages: C('What the company says can go wrong', ['company_risk'], 'risks filing disclosure', 'disclosure', 'list'),
  marketsOnRecord: C('What prediction markets ask about it', ['macro', 'leadership_succession', 'political_regulatory'], 'prediction market odds probability chance polymarket kalshi', 'odds', 'list', { askedOnly: true, entities: ['company', 'market', 'economy', 'member'] }),
  supplyChain: C('Where it sits in the chain', ['company_risk', 'geopolitical_exposure'], 'supply chain supplier layers value', 'chain', 'list', { askedOnly: true, least: 2 }),
  rivalProducts: C('What competes with it', ['company_risk'], 'competition competitors rival products', 'rival', 'list', { askedOnly: true }),

  /* ── the reasoning ── */
  explanations: C('Which explanations fit', ['company_risk', 'price_move'], 'why explanation cause', 'hypothesis', 'reason'),
  comparisons: C('What agrees and what does not', [], 'compare divergence', 'comparison', 'reason'),
  timeline: C('What came first', [], 'timeline when events', 'event', 'reason'),
  coverage: C('What was read and what was not', [], 'coverage', 'coverage', 'reason'),
}; // prettier-ignore

/* The studies worked out for a question (scenario/run.js): the question asked for the method, so each is evidence
   for it. They are kept whole and in their own order. */
const STUDY = [
  [/^valuation_range$/, 'What each method says it is worth', 'valuation', 'compare'],
  [/^valuation_|^reverse_dcf|^price_growth/, 'What the price needs to be right', 'valuation', 'compare'],
  [/^shock_price$/, 'What the price did, and when each event came', 'market_price', 'trend'],
  [/^shock_drivers$/, 'What else it moves with', 'market_drivers', 'rank'],
  [/^shock_(?:lines|history|older)/, 'What prices did after earlier events', 'market_history', 'trend'],
  [/^shock_/, 'How other markets moved over the same months', 'market_history', 'compare'],
  [/^universe_|^shared_|^research_discovery/, 'How the companies differ', 'group', 'compare'],
]; // prettier-ignore

/* A chart of the analysis step has no contract of its own. Its type and its title say what it is. */
const SHAPE_OF = {
  line: 'trend',
  timeline: 'trend',
  series: 'trend',
  columns: 'trend',
  technical: 'trend',
  lines: 'trend',
  bars: 'rank',
  leaderboard: 'rank',
  share: 'split',
  pairs: 'compare',
  matrix: 'compare',
  table: 'list',
  records: 'list',
  links: 'list',
  kpis: 'level',
};
const MEASURED = [
  ['margin', /\bmargins?\b/i],
  ['capex', /\b(?:cap-?ex|capital (?:spending|expenditures?))\b/i],
  ['cash', /\b(?:cash|fcf)\b/i],
  ['earnings', /\b(?:earnings|net income|profit|eps)\b/i],
  ['contract', /\b(?:contracts?|obligations?)\b/i],
  ['lobbying', /\blobbying\b/i],
  ['holder', /\b(?:holders?|13f|institution\w*)\b/i],
  ['congress', /\b(?:congress\w*|senat\w*)\b/i],
  ['revenue', /\b(?:revenue|sales)\b/i],
  ['price', /\b(?:price|close|return)\b/i],
];
const SPLIT_BY = /\bby (?:segment|region|country|agency|product|customer|sector|state)\b/i;

/** The contract of a component, or one read from its type and title when it has none. */
export function purposeOf(c) {
  const id = c?.of || c?.id;
  const own = COMPONENT_CONTRACTS[id];
  if (own) return own;
  const study = STUDY.find(([re]) => re.test(id || ''));
  if (study)
    return C(study[1], [], c.title || '', `${study[2]}:${id}`, study[3], {
      study: study[2],
      least: 1,
    });
  const words = `${c?.title || ''} ${c?.metric || ''}`;
  const named = MEASURED.filter(([, re]) => re.test(words)).map(([k]) => k);
  const shape = SPLIT_BY.test(words) ? 'split' : SHAPE_OF[c?.type] || 'list';
  return C('Evidence the analysis drew', [], words, named[0] || `own:${id}`, shape, {
    derived: true,
    entities: ['company', 'group', 'market', 'economy', 'member'],
  });
}

/** Everything known about a component in one record: for a check, a test and the development inspector. */
export function contractOf(c) {
  const id = c?.of || c?.id;
  const f = FIGURES[id] || c?.meta || null;
  const p = purposeOf(c);
  return {
    version: COMPONENT_CONTRACT_VERSION,
    id,
    type: c?.type || null,
    ...p,
    requires: c?.panels || [],
    sources: [...new Set((c?.panels || []).map((x) => PANEL_SOURCE[x]).filter(Boolean))],
    evidence: f && {
      definition: f.definition,
      method: f.method,
      source: f.source,
      limitation: f.limitation,
    },
    size: c?.type ? { ...componentSpan(c), ...componentHeight(c) } : null,
    responsive: { wide: 12, mid: 6, narrow: 1 },
  };
}

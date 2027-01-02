/**
 * Whether a question is about a group of companies, which one, and what it wants to know (Phase VII-B, Dec 29 2026).
 *
 * "How do chip makers compare on margins?" names no company, and "Do my watchlist companies share a customer?"
 * names a list only the reader has. Industries are the SEC's own codes, so a company is in one because it filed
 * under that code. No company is named here. Rules only. Pure.
 */
import { SECTOR_WORDS } from '../portfolio/vocabulary.js';
import { FIGURE_WORDS, measuresAsked, pairOf } from './measures.js';
import { quartersAsked } from './quarters.js';

/* SEC standard industrial classification codes. */
const I = (id, label, sic, re) => ({ id, label, sic, re });
export const INDUSTRIES = [
  I(
    'semiconductors',
    'Semiconductors',
    ['3674'],
    /\b(?:semiconductors?|semis|chip ?(?:makers?|stocks|compan\w+|industry|sector|names)|chips)\b/i,
  ),
  I('software', 'Packaged software', ['7372'], /\bsoftware\b/i),
  I(
    'defense',
    'Aerospace and defense',
    ['3721', '3724', '3728', '3730', '3760', '3761', '3769', '3812'],
    /\b(?:defen[cs]e|aerospace)\b/i,
  ),
  I('pharma', 'Pharmaceuticals', ['2834'], /\b(?:pharma\w*|drug ?(?:makers?|compan\w+|stocks))\b/i),
  I('biotech', 'Biological products', ['2836'], /\bbiotech\w*\b/i),
  I(
    'medical_devices',
    'Medical instruments',
    ['3841', '3842', '3845'],
    /\bmed(?:ical)?[- ]?(?:devices?|tech|instruments?)\b/i,
  ),
  I('banks', 'Commercial banks', ['6021', '6022', '6029'], /\bbanks?\b/i),
  I('insurers', 'Insurers', ['6311', '6321', '6324', '6331'], /\binsur(?:ers?|ance)\b/i),
  I('brokers', 'Brokers and dealers', ['6211'], /\b(?:brokers?|brokerages?|investment banks?)\b/i),
  I(
    'oil_gas',
    'Oil and gas producers',
    ['1311', '2911'],
    /\b(?:oil (?:and gas )?(?:producers?|compan\w+|stocks|majors|industry|sector)|oil and gas)\b/i,
  ),
  I('utilities_electric', 'Electric utilities', ['4911', '4931'], /\belectric utilit\w+\b/i),
  I(
    'gold_miners',
    'Gold and silver miners',
    ['1040'],
    /\b(?:gold|silver) (?:miners?|producers?|stocks)\b/i,
  ),
  I('miners', 'Metal miners', ['1000'], /\b(?:metal )?(?:miners?|mining)\b/i),
  I(
    'carmakers',
    'Car makers',
    ['3711'],
    /\b(?:car ?makers?|auto ?makers?|automakers?|vehicle makers?)\b/i,
  ),
  I('car_parts', 'Car parts', ['3714'], /\b(?:car|auto(?:motive)?) parts\b/i),
  I('airlines', 'Airlines', ['4512'], /\bairlines?\b/i),
  I('railroads', 'Railroads', ['4011'], /\brail ?roads?\b/i),
  I('shipping', 'Freight shipping', ['4412'], /\bshipping (?:compan\w+|stocks|lines|industry)\b/i),
  I('truckers', 'Trucking', ['4213'], /\btruck(?:ers|ing)\b/i),
  I('restaurants', 'Restaurants', ['5812'], /\brestaurants?\b/i),
  I('hotels', 'Hotels', ['7011'], /\bhotels?\b/i),
  I(
    'retailers_online',
    'Online and mail-order retail',
    ['5961'],
    /\b(?:e-?commerce|online retail\w*)\b/i,
  ),
  I('homebuilders', 'Home builders', ['1531'], /\bhome ?builders?\b/i),
  I('reits', 'Real estate investment trusts', ['6798'], /\breits?\b/i),
  I(
    'telecoms',
    'Telecommunications',
    ['4812', '4813', '4899'],
    /\b(?:telecoms?|telecommunications)\b/i,
  ),
  I(
    'chemicals',
    'Chemicals',
    ['2800', '2810', '2820', '2821', '2860', '2890'],
    /\bchemicals? (?:compan\w+|makers?|stocks|industry|sector)\b/i,
  ),
  I(
    'computer_hardware',
    'Computers and storage',
    ['3570', '3571', '3572', '3576', '3577'],
    /\b(?:computer hardware|server makers?|storage makers?)\b/i,
  ),
];
const GROUP =
  /\b(?:compan(?:y|ies)|stocks|firms|names|makers?|producers?|industry|sector|space|peers|players|group|businesses|banks|insurers|airlines|railroads|restaurants|hotels|retailers|utilities|miners|homebuilders|reits|automakers|carmakers|truckers|chipmakers|semis|contractors|brokers)\b/i;
const CONTRACTORS =
  /\b(?:(?:federal|government|defen[cs]e|listed) contractors?|contractors?\b.{0,30}\b(?:federal|government))\b/i;

/** The group a question names, or null. A listed company it names comes first and is handled by the caller. */
export function groupIn(question) {
  const q = String(question || '').slice(0, 700);
  if (/\bmy watch-?lists?\b|\b(?:on|in|from) (?:my|the) watch-?lists?\b/i.test(q))
    return { kind: 'watchlist' };
  if (
    /\b(?:our|the) (?:council|fund|club|team)(?:'s|’s)? (?:coverage|covered)\b|\bsectors? we cover\b|\bour coverage\b/i.test(
      q,
    )
  )
    return { kind: 'council_coverage' };
  if (
    /\b(?:our|the) (?:council|fund|club|team)(?:'s|’s)? (?:holdings|positions|portfolio|companies|stocks)\b/i.test(
      q,
    )
  )
    return { kind: 'council_positions' };
  if (CONTRACTORS.test(q)) return { kind: 'contractors' };
  const industry = INDUSTRIES.find((i) => i.re.test(q));
  if (industry && GROUP.test(q)) return { kind: 'industry', id: industry.id };
  const sector = SECTOR_WORDS.find(([re]) => re.test(q))?.[1];
  if (sector && GROUP.test(q)) return { kind: 'sector', id: sector };
  return null;
}

const DISCOVER =
  /\bwhat (?:should|could|would|else (?:should|could|is worth)|is worth|might) (?:i |we |an investor )?(?:\w+ )?(?:look\w*|investigat\w*|research\w*|dig\w*|watch\w*|check\w*|study\w*|explor\w*|next)\b|\bworth (?:investigating|researching|looking into|a (?:closer|second|deeper) look)\b|\b(?:overlook\w*|under-?appreciated|under the radar|stands? out|standing out|out of the ordinary|unusual|anomal\w+|surpris\w+|red flags?|warning signs?)\b|\bwhat (?:am i|are we|are (?:people|investors)|is everyone) missing\b|\b(?:find|discover|surface|spot)\b.{0,40}\b(?:developments?|dependenc\w+|risks?|opportunit\w+|divergen\w+|changes?|anything)\b/i;
const DIVERGE =
  /\bdiverg\w*|\bdisconnect\w*|\bmismatch\w*|\bout of (?:step|line|sync)\b|\bgap between\b|\bcontradict\w*|\b(?:in)?consisten\w+ with\b|\bkeep(?:ing)? (?:up|pace)\b|\b(?:reflected|showing up) in\b|\bnot (?:showing|reflected|translating|turning)\b/i;
const CONTRAST = /\b(?:while|despite|even (?:though|as|while)|although|but|yet|whereas|without)\b/i;
const SHARE_WORD =
  /\b(?:shar(?:e|ed|es|ing)|same|common|both|all|each|together|jointly|overlap\w*|in common)\b/i;
const DEPEND =
  /\b(?:customers?|clients?|suppliers?|agenc(?:y|ies)|dependen\w+|depend(?:s|ed)? on|rel(?:y|ies|iance)|expos\w+|regulat\w+|export (?:controls?|rules?)|buyers?)\b/i;
/* "Do the ones that spend more grow faster?" asks how two figures go together over the companies. */
const RELATE =
  /\b(?:companies|firms|stocks|ones|those|makers|names|banks|contractors)\b.{0,20}\b(?:that|with|which|who)\b.{0,60}\b(?:more|higher|faster|larger|bigger|greater|lower|less|better)\b|\b(?:relationship|correlat\w+|link) between\b/i;
const RANK =
  /\b(?:which|who|what)\b.{0,80}\b(?:most|highest|largest|biggest|fastest|best|lowest|least|slowest|weakest|strongest|greatest)\b|\b(?:rank|top (?:\d+|five|ten))\b/i;

export const UNIVERSE_ASKS = {
  universe_comparison: 'Companies side by side',
  universe_statistics: 'The group as a whole',
  universe_relationship: 'Whether two figures go together',
  financial_divergence: 'Figures that moved apart',
  shared_dependencies: 'What several companies depend on',
  universe_quarters: 'Newest quarter and twelve months',
  universe_valuation: 'Price against results',
  research_discovery: 'What to look into next',
};

/**
 * The group beside a question about a market (commodity/ask.js groupBeside): its reported results, in the order of
 * the figure asked about. How much each company moves with the market is not measured, and the study says so.
 */
export function besideMarket(found, market) {
  if (!found) return null;
  const own = measuresAsked(found.asked).filter((m) => m !== 'congress_net');
  const measures = own.length ? own : ['operating_margin', 'margin_change', 'revenue_growth'];
  return {
    universe: found.group,
    asks: ['universe_statistics'],
    measures,
    rank: measures[0],
    lowest: false,
    beside: market,
  };
}

/**
 * @param {string} question
 * @param {{ companies?: Array<{ ticker, name }>, compares?: boolean }} q
 *   `compares`: a method that applies one set of assumptions to the companies already answers the comparison
 * @returns {null | { universe, asks: string[], measures: string[], rank: string|null }}
 */
export function universeAsk(question, { companies = [], compares = false } = {}) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 700);
  const group = groupIn(q);
  const universe =
    companies.length && !group
      ? { kind: 'named' }
      : companies.length > 1 && group && group.kind !== 'watchlist'
        ? { kind: 'named' }
        : companies.length === 1 && group
          ? { kind: 'named', beside: group }
          : group;
  if (!universe) return null;
  const words = FIGURE_WORDS.filter(([, re]) => re.test(q)).map(([id]) => id);
  const several = universe.kind !== 'named' || companies.length > 1;
  const asks = [];
  if (DISCOVER.test(q)) asks.push('research_discovery');
  if (DIVERGE.test(q) ? words.length > 0 || several : CONTRAST.test(q) && words.length > 1)
    asks.push('financial_divergence');
  if (several && SHARE_WORD.test(q) && DEPEND.test(q)) asks.push('shared_dependencies');
  const measures = measuresAsked(q);
  if (several && universe.kind !== 'named' && RELATE.test(q) && pairOf(measures))
    asks.push('universe_relationship');
  const general =
    /\b(?:compar\w+|versus|vs\.?|differ\w*|side by side|against each other|stack up|trends?|typical|average|median|across|overview|doing|perform\w*)\b/i;
  /* Rates or prices acting on a group is another question, and so is who in Congress trades it: both have their
     own answer (macro research and the sector's trading record). */
  const elsewhere =
    /\b(?:inflation|interest rates?|tariffs?|the (?:fed|dollar|economy)|recession|today|this week|news)\b/i.test(
      q,
    ) ||
    (measures.length === 1 && measures[0] === 'congress_net');
  /* A method that prices each company on one set of assumptions already compares them. */
  if (several && !elsewhere && !compares) asks.push(...quartersAsked(q));
  if (several && !asks.length && !elsewhere && (measures.length || general.test(q))) {
    if (universe.kind === 'named') {
      if (!compares) asks.push('universe_comparison');
    } else asks.push('universe_statistics');
  }
  if (!asks.length) return null;
  return {
    universe,
    asks,
    measures,
    rank: RANK.test(q) && measures.length ? measures[0] : null,
    lowest: /\b(?:lowest|least|slowest|weakest|smallest)\b/i.test(q),
  };
}

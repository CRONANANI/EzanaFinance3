/**
 * The whole of what a question asks, as one record (Phase IV-B, Dec 27 2026).
 *
 * research-intent.js reads the objectives. This adds the rest a planner needs to be checked
 * against: who it is about, over what time, against what, under what supposition, and which
 * datasets it asks for by name. Everything here is read from the question or passed in by the
 * caller; nothing is filled with a guess, so an empty field means the question does not say.
 *
 * Pure, client-safe.
 */
import { measuresIn } from '../finance/interpretation.js';

export const FRAME_VERSION = 'intent-frame-v1';

/* A dataset asked for by name. A topic is not a request: "defence spending" is not "the contract
   records". Each names the engine source that reads it. */
const DATASETS = [
  ['sec_filings', /\bsec filings?\b|\b(?:10-?[kq]|8-?k)s?\b|\bannual reports?\b|\bedgar\b/i],
  ['institutional_13f', /\b13-?fs?\b|\binstitutional (?:filings?|holdings? (?:data|records?))\b/i],
  [
    'lobbying_company',
    /\blobbying (?:records?|disclosures?|filings?|data|spend\w*|reports?|dollars)\b/i,
  ],
  [
    'congress_company',
    /\bcongress\w* (?:trades?|trading|disclosures?|purchases|transactions)\b|\btrades? by (?:congress|senators|lawmakers)\b/i,
  ],
  [
    'contracts_history',
    /\b(?:federal|government) contracts? (?:data|records?|awards?|history)\b|\bcontract (?:awards?|records?)\b|\busaspending\b/i,
  ],
  ['analysts', /\banalysts?['’]? (?:ratings?|targets?|recommendations?|opinions?)\b/i],
  ['estimates', /\b(?:analysts?['’]? |consensus |earnings )estimates?\b/i],
  ['prediction_markets', /\bprediction markets?\b|\bpolymarket\b|\bkalshi\b/i],
  ['public_attention', /\bwikipedia\b/i],
  [
    'insider_trades',
    /\binsider (?:trades?|transactions?|filings?|purchases|sales)\b|\bform 4s?\b/i,
  ],
  ['activist_stakes', /\b(?:schedule )?13-?[dg]s?\b|\bactivist (?:stakes?|filings?)\b/i],
  ['fund_holdings', /\betf holdings?\b|\bn-?port\b/i],
  ['executive_pay', /\b(?:executive|ceo) (?:pay|compensation)\b/i],
  ['country_rankings', /\bempire rankings?\b/i],
  ['crowd_forecasts', /\bcrowd forecasts?\b|\bmanifold\b/i],
  ['echo', /\bezana echo\b/i],
];
export const namedDatasets = (q) => DATASETS.filter(([, re]) => re.test(q)).map(([id]) => id);

const BENCH = [
  ['SPY', /\bs&p(?: ?500)?\b|\bsp ?500\b|\bspy\b/i],
  ['QQQ', /\bnasdaq(?:[- ]?100)?\b|\bqqq\b/i],
  ['IWM', /\brussell(?: 2000)?\b|\biwm\b/i],
  ['DIA', /\bdow(?: jones)?\b/i],
];
const HORIZON =
  /\b(?:(?:over|in|during|for|within)\s+)?(?:the\s+)?(?:last|past|next|coming|previous)\s+(?:\d+|one|two|three|four|five|six|ten|twelve|few|several)?\s*(?:day|week|month|quarter|year|decade)s?\b|\b(?:this|last|next)\s+(?:week|month|quarter|year)\b|\bsince\s+(?:\w+\s+)?\d{4}\b|\b(?:in|by|during)\s+(?:19|20)\d{2}\b|\byear[- ]to[- ]date\b|\bytd\b|\btoday\b|\bright now\b/i;
const SHOCK =
  /\b(?:if|suppose|assum\w+|imagine|what (?:happens|if)|when)\b[^?.;]{0,90}|\b\w+ (?:falls?|drops?|rises?|fell|dropped|rose) (?:by )?\d+(?:\.\d+)?\s?%/i;

/**
 * @param {object} reading  readResearchIntent()
 * @param {{ companies?: Array<{ ticker, name }>, sector?: {id,label}|null, countries?: string[],
 *   benchmark?: string|null, period?: string|null, userLevel?: string|null, from?: string|null,
 *   scenarios?: string[] }} ctx
 */
export function intentFrame(reading, ctx = {}) {
  const q = reading.question;
  const companies = (ctx.companies || []).filter((c) => c?.ticker);
  const entities = [
    ...companies.map((c) => ({ type: 'company', id: c.ticker, label: c.name || c.ticker })),
    ...(ctx.sector?.id ? [{ type: 'sector', id: ctx.sector.id, label: ctx.sector.label }] : []),
    ...(ctx.countries || []).map((id) => ({ type: 'country', id, label: id })),
    ...(reading.subject === 'portfolio'
      ? [{ type: 'portfolio', id: 'own', label: 'the reader’s portfolio' }]
      : []),
  ];
  const named = BENCH.find(([, re]) => re.test(q))?.[0] || null;
  const shock = q.match(SHOCK)?.[0]?.trim() || null;
  return {
    version: FRAME_VERSION,
    primary: reading.primary,
    secondary: reading.secondary,
    entities,
    entityTypes: [...new Set(entities.map((e) => e.type))],
    measures: measuresIn({ text: q }),
    horizon: { asked: q.match(HORIZON)?.[0] || null, page: ctx.period || null },
    benchmark: { asked: named, used: named || ctx.benchmark || null },
    comparisonGroup:
      companies.length > 1
        ? companies.slice(1).map((c) => c.ticker)
        : /\b(?:peers?|rivals?|competitors?|other \w+|the (?:rest of the )?(?:sector|industry))\b/i.test(
              q,
            )
          ? ['peers']
          : [],
    assumptions: reading.ideas.includes('suppose') && shock ? [shock] : [],
    depth: reading.level,
    userLevel: ctx.userLevel || null,
    conversation: { from: ctx.from || null, carriedObjective: Boolean(reading.carried) },
    datasets: namedDatasets(q),
    ambiguity: reading.ambiguity,
    unsupported: reading.limits,
  };
}

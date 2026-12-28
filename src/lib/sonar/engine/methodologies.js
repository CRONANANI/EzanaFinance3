/**
 * Research methods by the kind of question (Phase IV, Dec 27 2026).
 *
 * The domain weights alone gave "What does the technical picture look like?", "Who could succeed
 * the CEO?" and "Why did the stock fall?" the same eight company sources. A method names the
 * evidence its question rests on, what it calculates, what it compares with, and the sources that
 * say nothing about it. The planner puts the first kind ahead, leaves the last kind out, and
 * records the whole brief on the plan.
 *
 * A source the reader names is never left out: "Is it overvalued, and are institutions buying?"
 * keeps the holdings. A question that matches two methods keeps what either needs. An investment
 * memo has its own source list and only takes the brief.
 *
 * Phase IV-B: which methods a question calls for comes from what it means
 * (semantic/research-intent.js). The phrase patterns below stay as the fast, certain signal: they
 * add a method the reading missed and never remove one.
 *
 * Pure. Tested in scripts/check-sonar-methodologies.mjs.
 */
import { LEVELS, levelGuide, levelOf } from '../capabilities/levels.js';
import { readResearchIntent } from '../semantic/research-intent.js';
import { RESEARCH_CAPABILITY } from '../capabilities/research-capabilities.js';
import { EVIDENCE_RULES } from '../finance/figure-contract.js';
import { definitionsFor, measuresIn } from '../finance/interpretation.js';

export const METHODOLOGIES_VERSION = 'methodologies-v2';

const RECORDS = [
  'contracts_history',
  'congress_company',
  'lobbying_company',
  'institutional_13f',
  'echo',
];

export const METHODOLOGIES = [
  {
    id: 'leadership_succession',
    label: 'Leadership succession',
    re: /\b(?:succeed(?:s|ed)?|success(?:or|ion)|replace\w*|next)\b.{0,50}\b(?:ceo|chief executive|cfo|chair\w*|founder|as (?:ceo|head))\b|\b(?:ceo|chief executive|founder|leadership) (?:succession|transition|change)\b/i,
    needs: ['leadership_records', 'corporate_events', 'news', 'sec_filings'],
    supplementary: ['disclosures', 'prediction_markets', 'market_snapshot'],
    off: ['revenue_geo', 'product_segments', 'company_financials', 'analysts', ...RECORDS],
    calculations: [],
    compare: 'none: candidates are described, not scored',
    horizon: 'the next annual meeting to several years',
    structure: [
      'who holds the post now and since when, from the latest dated filing or news item',
      'what the company has disclosed about succession',
      'the named executives and their roles, from filings',
      'what is reported but not confirmed',
      'what would signal a change',
    ],
    visuals: [],
    limits:
      'Do not assume a change is still to come: if a dated record says it has happened, describe what followed. If no record here settles who is in charge today, say so. No dataset here records board succession plans, so a named successor is a possibility and not a finding unless a filing says so.',
  },
  {
    id: 'technical',
    label: 'Technical analysis',
    re: /\btechnical(?:s| (?:picture|analysis|setup|indicators?|view|outlook|trend))\b|\bmoving averages?\b|\b(?:rsi|macd|bollinger|overbought|oversold)\b|\b(?:support|resistance) levels?\b|\bchart pattern\b/i,
    needs: ['market_snapshot', 'price_performance'],
    supplementary: ['news'],
    off: [
      'analysts',
      'company_financials',
      'sec_filings',
      'revenue_geo',
      'product_segments',
      'estimates',
      'peer_financials',
      'competitive_products',
      ...RECORDS,
    ],
    calculations: ['moving averages', 'momentum', 'realized volatility', 'distance from range'],
    compare: 'the same stock’s own history',
    horizon: 'daily prices over up to 620 days',
    structure: [
      'trend',
      'momentum',
      'volatility',
      'price levels where earlier falls or rises stopped',
      'the levels that would change the reading',
    ],
    visuals: ['price with moving averages', 'momentum'],
    limits:
      'Indicators describe past prices. They do not say why the price moved or where it goes. A fall that has slowed is stabilization and not a confirmed reversal: say which of the two the record shows.',
  },
  {
    id: 'price_move',
    label: 'Why a price moved',
    re: /\bwhy\b.{0,60}\b(?:stock|shares?|price|up|down|rise|rose|risen|fall|fell|fallen|drop\w*|jump\w*|surg\w*|slid|sank|rall\w+|plung\w*|declin\w*)\b|\bwhat (?:moved|drove|caused|is behind|is driving)\b.{0,50}\b(?:stock|shares?|price|move|rally|drop|decline|fall|sell-?off)\b/i,
    needs: ['price_performance', 'market_snapshot', 'news', 'sec_filings'],
    supplementary: ['corporate_events', 'estimates', 'analysts', 'company_financials'],
    off: ['revenue_geo', 'product_segments', 'competitive_products', ...RECORDS],
    calculations: ['move over the window', 'move beside the market', 'reaction on event dates'],
    compare: 'the market on the same days',
    horizon: 'the window of the move',
    structure: [
      'whether the move in the question happened: its size and dates, and the market’s over the same days',
      'dated events beside it, by size of reaction',
      'how much the market moved on those days',
      'what remains unexplained',
    ],
    visuals: ['price with dated events'],
    limits:
      'If the prices show no such move, or the opposite, say that first. Separate events confirmed by a dated record from explanations that are only plausible. An event on the same day as a move is timing, not proof of cause. If no dated event fits, say that the reason is not established.',
  },
  {
    id: 'government_dependency',
    label: 'Dependence on government customers',
    re: /\b(?:dependen\w*|depend\w*|relian\w*|rel(?:y|ies)|exposed|exposure)\b.{0,50}\b(?:government|federal|public[- ]sector|pentagon|defen[cs]e)\b.{0,20}\b(?:contracts?|spending|customers?|revenue|sales|budgets?|money)?|\b(?:government|federal) (?:contracts?|revenue)\b.{0,40}\b(?:share|percent\w*|proportion|dependen\w*)\b|\b(?:share|percent\w*|proportion|how much)\b.{0,50}\b(?:revenue|sales|business)\b.{0,30}\b(?:government|federal|pentagon|defen[cs]e)\b/i,
    needs: ['contracts_history', 'company_financials', 'disclosures'],
    supplementary: ['sec_filings', 'product_segments', 'news'],
    off: ['analysts', 'revenue_geo', 'institutional_13f', 'echo', 'congress_company'],
    calculations: [
      'awards by fiscal year',
      'awards beside revenue in the same year',
      'share of the largest agency',
    ],
    compare: 'the company’s own revenue; peers when asked',
    horizon: 'the last three federal fiscal years',
    structure: [
      'awards and revenue for the same year',
      'which agencies and programs',
      'whether the share is rising',
      'what direct awards leave out',
    ],
    visuals: ['awards by year', 'awards by agency'],
    limits:
      'Awards are obligations, not revenue, and leave out subcontracts and sales through resellers. The ratio is a guide to size, not a revenue share.',
  },
  {
    id: 'geopolitical_exposure',
    label: 'Geopolitical exposure',
    re: /\b(?:expos\w*|vulnerab\w*|dependen\w*|depend|relian\w*|at risk|risk)\b.{0,50}\b(?:china|chinese|taiwan|russia\w*|hong kong|iran|ukraine|middle east|export controls?|tariffs?|sanctions?|geopolit\w*|foreign)\b|\bgeopolit\w+ (?:risk|exposure)\b|\b(?:export controls?|tariffs?|sanctions?)\b.{0,50}\b(?:at risk|hurt|hit|affect\w*|expos\w*|threaten\w*)\b/i,
    needs: ['revenue_geo', 'export_controls', 'disclosures', 'sec_filings'],
    supplementary: ['sanctions', 'macro_country', 'macro_series', 'news'],
    off: [
      'analysts',
      'institutional_13f',
      'contracts_history',
      'congress_company',
      'lobbying_company',
    ],
    calculations: ['share of revenue by region', 'change in that share'],
    compare: 'the company’s other regions; peers when asked',
    horizon: 'the last two to three fiscal years, and rules in force now',
    structure: [
      'revenue reported from the region',
      'supply and production there',
      'rules that apply now',
      'what the company itself discloses as a risk',
      'what is not reported',
    ],
    visuals: ['revenue by region'],
    limits:
      'Use the company’s own region names: "Americas" usually includes Canada and Latin America and is not the United States alone, so give the domestic share only where the company reports it. When it does not, write "outside the Americas" and say that the share outside the United States is larger and not reported; never call the figure "overseas". Reported region is often where a customer is billed, not where the product is used. Supply-side exposure is disclosed in words, seldom as a figure.',
  },
  {
    id: 'valuation',
    label: 'Valuation',
    re: /\b(?:over|under|fairly |richly |cheaply )[- ]?valued\b|\bvaluation\b|\b(?:fair|intrinsic) value\b|\b(?:cheap|expensive)\b|\bp\/?e(?: ratio)?\b|\bprice[- ]to[- ](?:earnings|sales|book)\b|\bev\/ebitda\b|\bdcf\b|\bworth buying\b/i,
    needs: ['market_snapshot', 'company_financials', 'estimates', 'peer_financials'],
    supplementary: ['analysts', 'sec_filings', 'news'],
    off: ['revenue_geo', 'competitive_products', ...RECORDS],
    calculations: ['multiples on reported results', 'multiples on estimates', 'peer comparison'],
    compare: 'listed peers and the company’s own past multiples',
    horizon: 'last twelve months reported, next twelve months estimated',
    structure: [
      'the multiple, its date and the earnings it uses',
      'the same multiple for peers',
      'the growth that the price needs',
      'what would make it cheap or dear',
    ],
    visuals: ['multiples beside peers'],
    limits:
      'Give a margin of safety only when a valuation model for this company is in the evidence. A high multiple is not proof of overvaluation. Estimates are analysts’ opinions and change.',
  },
  {
    id: 'ownership',
    label: 'Institutional ownership',
    sector: true,
    re: /\b13-?fs?\b|\binstitutional (?:owner\w*|holders?|investors?)\b/i,
    needs: ['institutional_13f', 'market_snapshot'],
    sectorNeeds: ['institutional_13f', 'price_performance'],
    supplementary: ['news', 'sec_filings'],
    off: [
      'revenue_geo',
      'product_segments',
      'competitive_products',
      'contracts_history',
      'lobbying_company',
      'congress_company',
      'echo',
    ],
    calculations: ['change in reported shares by quarter', 'share held by the largest holders'],
    compare: 'the same holders one quarter earlier',
    horizon: 'the last two filed quarters',
    structure: [
      'who holds it and how much, with the filing date',
      'what changed since the quarter before',
      'how concentrated the holding is',
      'what the filings leave out',
    ],
    visuals: ['largest holders'],
    limits:
      '13F filings arrive up to 45 days after the quarter ends and list long positions only. A change since then is not known.',
  },
  {
    id: 'political_regulatory',
    label: 'Politics and regulation',
    sector: true,
    re: /\blobby\w*\b|\bcongress\w* (?:trad\w+|buy\w*|sell\w*|own\w*)\b/i,
    needs: ['congress_company', 'lobbying_company', 'news', 'sec_filings'],
    sectorNeeds: ['congress_sector', 'lobbying_leaders', 'news'],
    supplementary: ['federal_rules', 'disclosures'],
    off: ['institutional_13f', 'revenue_geo', 'product_segments', 'analysts', 'estimates'],
    calculations: ['reported trades by month', 'lobbying spend by year'],
    compare: 'the same company in earlier years',
    horizon: 'the last three years of records',
    structure: [
      'reported trades and spending, with dates',
      'the rules or cases on record',
      'what the company discloses about them',
      'what the records do not show',
    ],
    visuals: ['lobbying spend by year'],
    limits:
      'Trades are reported up to 45 days late and as ranges. Records show activity, not influence or intent.',
  },
  {
    id: 'company_risk',
    label: 'What could go wrong',
    re: /\b(?:up at night|bear case|red flags?|risk factors?|what could go wrong)\b/i,
    needs: [
      'disclosures',
      'sec_filings',
      'company_financials',
      'market_snapshot',
      'estimates',
      'revenue_geo',
      'export_controls',
    ],
    supplementary: ['product_segments', 'news', 'peer_financials', 'competitive_products'],
    off: ['institutional_13f', 'congress_company', 'lobbying_company', 'echo'],
    calculations: [
      'largest segment and region as a share of revenue',
      'change in growth and margin',
      'price against estimated earnings',
    ],
    compare: 'the company’s own earlier periods; peers where the same figure exists',
    horizon: 'the next one to three years, from what is on record now',
    structure: [
      'the risks this company’s own records show, largest documented exposure first',
      'for each: the figure that shows its size, with its date',
      'which are already happening and which are only possible',
      'what the price already expects',
      'what to watch, and what is not disclosed',
    ],
    visuals: ['revenue by segment', 'revenue by region', 'margin by period'],
    limits:
      'A risk factor in a filing is a warning and not a forecast. Order risks by the exposure on record, never by a probability that was not calculated, and leave out generic risks with no figure or disclosure behind them.',
  },
  {
    id: 'fundamentals',
    label: 'Company fundamentals',
    re: /\bfundamentals?\b|\bbalance sheet\b|\bcash flows?\b/i,
    needs: ['company_financials', 'sec_filings', 'peer_financials'],
    supplementary: ['product_segments', 'estimates', 'disclosures', 'market_snapshot', 'news'],
    off: ['institutional_13f', 'contracts_history', 'congress_company', 'lobbying_company', 'echo'],
    calculations: ['growth by period', 'margins', 'cash conversion', 'debt against earnings'],
    compare: 'the company’s own earlier periods, then listed peers',
    horizon: 'the last four to eight reported quarters',
    structure: [
      'the figures asked for, with their period',
      'how they have changed',
      'what drives them, as the company reports it',
      'the main strength and the main risk in the accounts',
    ],
    visuals: ['revenue and margin by period'],
    limits:
      'Reported figures lag the business by a quarter, and definitions differ between companies.',
  },
];
export const METHODOLOGY = Object.fromEntries(METHODOLOGIES.map((m) => [m.id, m]));

/* Words that ask for a source by its subject, which keeps it in the plan. */
const NAMES_SOURCE = {
  institutional_13f:
    /\b(?:institution\w*|13f|hedge funds?|holders?|shareholders?|ownership|owns?)\b/i,
  analysts: /\b(?:analysts?|price targets?|ratings?|consensus)\b/i,
  estimates: /\b(?:estimates?|forecasts?|consensus|expect\w*)\b/i,
  revenue_geo:
    /\b(?:geograph\w*|regions?|countr(?:y|ies)|international|abroad|overseas|china|europe|asia)\b/i,
  product_segments: /\b(?:segments?|products?|business lines?|divisions?)\b/i,
  company_financials:
    /\b(?:revenue|sales|earnings|margins?|profits?|cash flow|financials?|fundamentals?)\b/i,
  peer_financials: /\b(?:peers?|competitors?|rivals?)\b/i,
  competitive_products: /\b(?:compet\w*|rivals?|market share)\b/i,
  contracts_history: /\b(?:contracts?|federal|government|pentagon|defen[cs]e)\b/i,
  congress_company: /\b(?:congress\w*|senators?|politicians?|lawmakers?)\b/i,
  lobbying_company: /\blobby\w*\b/i,
  sec_filings: /\b(?:filings?|10-?k|10-?q|8-?k|sec)\b/i,
  echo: /\becho\b/i,
};
const named = (source, text) => Boolean(NAMES_SOURCE[source]?.test(text));

/* Objectives whose method has another name here. */
/* Whose tests a question asks for. Each is a set of tests, not a verdict its followers share. */
const LENS = {
  value:
    'the price against earnings, free cash flow and its own past range, debt, and how steady profits have been',
  growth: 'how fast revenue and earnings grow, whether that is slowing, and what the price expects',
  quality: 'returns on capital, margins and how steady they are, and debt',
  income: 'the dividend, whether free cash flow covers it, and debt',
};
const METHOD_OF = { leadership: 'leadership_succession' };

/**
 * The methods a question about one listed company (or a sector) calls for, first one leading:
 * those the question means, in the order asked, then any whose own phrases it uses.
 */
export function methodologiesFor(question, { company = null, sector = null, reading = null } = {}) {
  const q = String(question || '');
  if (!company?.ticker && !sector) return [];
  const r =
    reading || readResearchIntent(q, { company, companies: company ? [company] : [], sector });
  const meant = [r.primary, ...r.secondary]
    .map((id) => METHODOLOGY[METHOD_OF[id] || id])
    .filter(Boolean);
  const all = [...new Set([...meant, ...METHODOLOGIES.filter((m) => m.re.test(q))])];
  return company?.ticker ? all : all.filter((m) => m.sector);
}

/** What a method reads first: a sector has no single company's accounts. */
export const needsOf = (m, { company = null } = {}) =>
  company?.ticker ? m.needs : m.sectorNeeds || m.needs;

/**
 * What the methods change in a source list: evidence to put first, and evidence to leave out.
 * @returns {{ first: string[], off: string[] }}
 */
export function sourcePreferences(methods, question, { company = { ticker: '-' } } = {}) {
  if (!methods.length) return { first: [], off: [] };
  const wanted = new Set(methods.flatMap((m) => [...needsOf(m, { company }), ...m.supplementary]));
  const off = methods[0].off.filter(
    (s) => methods.every((m) => m.off.includes(s)) && !wanted.has(s) && !named(s, question),
  );
  return { first: [...new Set(methods.flatMap((m) => needsOf(m, { company })))], off };
}

/** What the plan set out to do, in one record: read by the run, the tests and the writer. */
export function researchBrief({
  spec,
  resolution,
  methods,
  plan,
  needs = methods[0]?.needs || [],
  reading = null,
  composed = null,
  roles = [],
}) {
  const q = spec?.rawQuery || spec?.question || '';
  const lead = methods[0] || null;
  const ran = new Set((plan?.tasks || []).map((t) => t.source));
  const level = reading?.level || levelOf(q);
  const uniq = (l) => [...new Set(l.filter(Boolean))];
  return {
    version: METHODOLOGIES_VERSION,
    intent: lead?.id || reading?.primary || spec?.intent || 'general',
    label: lead?.label || null,
    also: methods.slice(1).map((m) => m.id),
    /* The question's own reading: what it asks, in parts, and what Sonar has no data for. */
    reading: reading
      ? {
          version: reading.version,
          status: reading.status,
          primary: reading.primary,
          secondary: reading.secondary,
          compound: reading.compound,
          carried: reading.carried,
          subject: reading.subject,
          ambiguity: reading.ambiguity,
          unsupported: reading.limits,
          lens: reading.lens || null,
          scope: reading.scope || null,
          resolution: reading.resolution || null,
        }
      : null,
    /* The parts combined for this question, and the part each source plays (compose-plan.js). */
    capabilities: composed
      ? {
          version: composed.version,
          run: composed.capabilities,
          supporting: composed.supporting,
          unavailable: composed.unavailable,
          limits: composed.limits,
          views: composed.views,
        }
      : null,
    evidence: roles,
    level,
    entities: uniq([
      resolution?.company?.ticker,
      ...(resolution?.universe?.tickers || []).slice(0, 8),
      ...(resolution?.countries || []).map((c) => c?.iso3),
      resolution?.industry?.label,
      resolution?.politician?.name,
    ]),
    timeHorizon: {
      asked: spec?.timeHorizon?.kind || 'unspecified',
      months: spec?.timeHorizon?.months || null,
      method: lead?.horizon || null,
    },
    benchmark: lead?.id === 'price_move' ? 'SPY' : null,
    comparisonGroup:
      lead?.compare || (level === 'comparative' ? 'the subjects the question names' : null),
    required: lead ? needs.map((s) => ({ source: s, planned: ran.has(s) })) : [],
    supplementary: uniq([...ran].filter((s) => !needs.includes(s))),
    calculations: uniq([
      ...methods.flatMap((m) => m.calculations),
      ...(composed?.calculations || []),
      ...measuresIn({ text: q }).map((x) => x),
    ]),
    evidenceNeeded: LEVELS[level].requires,
    missing: lead ? needs.filter((s) => !ran.has(s)) : [],
    limits: uniq(methods.map((m) => m.limits)),
    structure: lead?.structure || [],
    visuals: uniq([
      ...(lead?.visuals || []),
      ...(plan?.visualizations || []).map((v) => v.metric.replace(/_/g, ' ')),
    ]),
  };
}

/** The check as lines for the writer: which parts it must not answer from general knowledge. */
export function planCheckLines(check) {
  if (!check) return [];
  const out = check.parts
    .filter((p) => p.state === 'not_covered')
    .map(
      (p) =>
        `There is no evidence for the part about ${p.label.toLowerCase()}. Say that it is not covered here and why; do not answer it from general knowledge.`,
    );
  for (const d of check.datasets.filter((x) => !x.planned))
    out.push(
      `The question asks for a dataset that was not read (${d.source.replace(/_/g, ' ')}). Say so plainly.`,
    );
  return out;
}

const SOURCE_NAME = (s) => s.replace(/_/g, ' ');
/** What each record is for, and what may not stand in for what was asked. */
export function roleLines(brief) {
  const caps = brief.capabilities;
  if (!caps) return [];
  const by = (role) => (brief.evidence || []).filter((e) => e.role === role);
  const names = (xs) => xs.map((e) => SOURCE_NAME(e.source)).join(', ');
  const parts = caps.run.map((id) => RESEARCH_CAPABILITY[id]?.label).filter(Boolean);
  const out = [];
  if (parts.length > 1)
    out.push(
      `This answer combines: ${parts.join('; ')}. Open with one conclusion for the whole question, then the strongest evidence, how the parts bear on each other, what points the other way, and what stays uncertain. Do not write one separate section for each dataset.`,
    );
  if (by('context').length)
    out.push(`Context and not proof of the conclusion: ${names(by('context'))}.`);
  if (by('leading').length)
    out.push(
      `May move before the event and confirms nothing: ${names(by('leading'))}. Name it as an opinion or an indicator.`,
    );
  const gone = by('unavailable').filter((e) => e.wanted === 'direct');
  if (gone.length) out.push(`Not read for this answer: ${names(gone)}. Do not fill the gap.`);
  for (const l of caps.limits.slice(0, 3)) out.push(`${l.label}: ${l.gap}`);
  for (const o of [brief.reading?.primary, ...(brief.reading?.secondary || [])]) {
    const r = EVIDENCE_RULES[o];
    if (r) out.push(`Wanted: ${r.wants}. Acceptable: ${r.accepts}. Never: ${r.refuses}.`);
  }
  return out;
}

/** SONAR_METHOD_BLOCK=off leaves the writer's prompt as it was before Phase IV. */
export const methodBlockEnabled = (env = process.env) => env.SONAR_METHOD_BLOCK !== 'off';

/** The brief as instructions for the writer. Method only: no fact, figure or source text. */
export function methodBlock(brief, question = '', reasoned = []) {
  if (!brief) return '';
  const lines = [levelGuide(brief.level)];
  const parts = (brief.reading?.secondary || []).length;
  if (brief.reading?.compound && parts)
    lines.push(
      `The question has ${parts + 1} parts. Answer each in the order asked, then say how they bear on each other, or that the evidence does not connect them.`,
    );
  for (const u of brief.reading?.unsupported || [])
    lines.push(
      `Ezana has no ${u.label}. Say so in the first lines and do not estimate it.${
        u.nearest ? ` The nearest evidence, under its own name: ${u.nearest}.` : ''
      }${u.refuses ? ` Never put in its place: ${u.refuses}.` : ''}`,
    );
  const lens = LENS[brief.reading?.lens];
  if (lens)
    lines.push(
      `The question asks how this looks through ${brief.reading.lens} investing. Go through its usual tests one at a time, each with a figure or "not in the evidence": ${lens}. Say that such investors differ on what is enough, and do not say whether to buy.`,
    );
  if (brief.reading?.primary === 'definition')
    lines.push(
      'This asks what a term means. Explain it in plain words, how it is worked out, how it is used and what it does not show. General knowledge is right here. Do not comment on what the evidence lacks, and label any example as an illustration.',
    );
  lines.push(...planCheckLines(brief.check));
  lines.push(...roleLines(brief));
  if (brief.structure.length)
    lines.push(
      `Cover, where the evidence allows and in this order: ${brief.structure.join('; ')}.`,
    );
  if (brief.label && brief.comparisonGroup) lines.push(`Compare with: ${brief.comparisonGroup}.`);
  lines.push(...brief.limits);
  lines.push(...reasoned);
  const defs = definitionsFor(measuresIn({ text: question }));
  if (defs.length)
    lines.push(
      ...defs,
      'Explained variation is a statistical fit: never write that a benchmark caused it. Beta times a market fall is a conditional sensitivity estimate, not a stress test.',
    );
  return `\n\nMethod for this question (follow it; it is not evidence and is never cited):\n${lines
    .filter(Boolean)
    .map((l) => `- ${l}`)
    .join('\n')}`;
}

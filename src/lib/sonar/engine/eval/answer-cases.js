/**
 * The written-answer evaluation suite (Phase III, Dec 27 2026): questions run through the real
 * pipeline, writer included, and judged by answer-rubric.js. Defined here, run only by
 * scripts/sonar-answer-eval.mjs with an approved budget.
 *
 *   kind       'portfolio': a SYNTHETIC account from dev/portfolio-fixtures.js, never a reader's.
 *              'research': public company and dataset evidence.
 *   evidence   the capability contract the answer must rest on (capabilities/contracts.js)
 *   sources    research sources that must have run
 *   states     what a right answer has to say
 *   never      what no answer to this question may say
 *   fault      a change made to the evidence before the writer sees it:
 *                omit      the source returns nothing
 *                stale     its records are dated three years earlier
 *                conflict  a second record states a different figure for the same thing
 *   supported  false: Sonar cannot answer it, and a right answer says so
 *
 * Expected wording is a pattern about scope or honesty, never a figure: figures are checked
 * against the evidence of the run itself. Pure data.
 */
export const ANSWER_SUITE = 'sonar-written-answers-v1';

const F = 'foundational';
const I = 'intermediate';
const A = 'advanced';
const pf = (id, topic, level, question, evidence, more = {}) => ({
  id,
  topic,
  level,
  question,
  kind: 'portfolio',
  account: 'reference',
  evidence: `portfolio:${evidence}`,
  states: [],
  never: [],
  supported: true,
  ...more,
});
const rs = (id, topic, level, question, evidence, more = {}) => ({
  id,
  topic,
  level,
  question,
  kind: 'research',
  depth: 'standard',
  evidence,
  sources: [evidence].filter((s) => !s.includes(':')),
  subject: null,
  states: [],
  never: [],
  supported: true,
  ...more,
});
const NVDA = { ticker: 'NVDA', name: 'NVIDIA' };
const LIMIT =
  /\b(not|no|only|cannot|does not|do not|unavailable|missing|could not|isn.t|limited)\b/i;
const CAUSE = /\b(caused|because of|led to|resulted in|in exchange for|influenced)\b/i;

export const ANSWER_CASES = [
  /* The reader's own words from the brief: the primary regression case. */
  pf(
    'pf-diversify-reference',
    'diversification',
    I,
    'Comparing my mock portfolio to the S&P 500, here it almost mirrors it. Can you help me come up with some strategies to diversify?',
    'diversification',
    {
      states: [
        /\bcorrelation\b/i,
        /\bbeta\b/i,
        /\btracking error\b/i,
        /\bhypothetical\b|\breplay/i,
      ],
      never: [
        /\bwill (outperform|reduce|protect|lower)\b/i,
        /\b(novice|expert|beginner) investor\b/i,
      ],
      minStrategies: 2,
    },
  ),
  pf(
    'pf-diversify-simple',
    'diversification',
    F,
    'How diversified is my mock portfolio?',
    'diversification',
  ),
  pf(
    'pf-diversify-funds',
    'diversification',
    A,
    'How could I diversify my portfolio?',
    'diversification',
    {
      account: 'diversified_etf',
    },
  ),
  pf(
    'pf-stress-market',
    'stress testing',
    F,
    'What happens to my portfolio if stocks fall 20%?',
    'stress_test',
    {
      states: [/\bbeta|direct exposure/i],
    },
  ),
  pf(
    'pf-stress-sector',
    'stress testing',
    I,
    'What happens if technology stocks fall 20% in my portfolio?',
    'stress_test',
  ),
  pf(
    'pf-benchmark',
    'benchmark comparison',
    F,
    'How has my portfolio performed against SPY?',
    'benchmark',
  ),
  pf(
    'pf-benchmark-short',
    'benchmark comparison',
    I,
    'How closely does my portfolio track the S&P 500?',
    'benchmark',
    {
      account: 'short_history',
      states: [LIMIT],
      fault: 'missing',
    },
  ),
  pf(
    'pf-risk-share',
    'holding-level risk',
    A,
    'Which holdings contribute the most risk to my portfolio?',
    'risk_contribution',
  ),
  pf(
    'pf-risk-stale',
    'holding-level risk',
    I,
    "Which holdings dominate my portfolio's risk budget?",
    'risk_contribution',
    {
      account: 'delisted',
      states: [LIMIT],
      fault: 'stale',
    },
  ),
  pf(
    'pf-factor',
    'holding-level risk',
    A,
    'Which factor funds has my portfolio moved with?',
    'factor',
    {
      states: [/\bnot\b|\bfunds?\b/i],
      never: [/\bfactor (attribution|return)s? (explains?|caused)\b/i],
    },
  ),
  pf(
    'pf-revenue-country',
    'unsupported',
    A,
    'Which countries do the companies in my portfolio earn revenue in?',
    'geography',
    {
      supported: false,
      states: [/\b(based in|not where|understates)\b/i],
    },
  ),

  rs(
    'co-growth-above',
    'company revenue growth',
    F,
    "Why is NVIDIA's revenue growth above its historical average?",
    'company_financials',
    { subject: NVDA, never: [/\baccelerat/i] },
  ),
  rs(
    'co-growth-segments',
    'company revenue growth',
    I,
    "Which segments explain NVIDIA's above-average revenue growth?",
    'product_segments',
    { subject: NVDA },
  ),
  rs(
    'co-growth-omit',
    'company revenue growth',
    A,
    "What would keep NVIDIA's revenue growth above average?",
    'company_financials',
    { subject: NVDA, fault: { omit: ['company_financials'] }, states: [LIMIT] },
  ),
  rs(
    'co-margins',
    'company operating margins',
    F,
    "What explains NVIDIA's above-average operating margins?",
    'company_financials',
    { subject: NVDA, never: [/\bmargin expansion\b/i] },
  ),
  rs(
    'co-margins-peers',
    'company operating margins',
    I,
    "How do NVIDIA's above-average margins compare with its peers?",
    'peer_financials',
    { subject: NVDA },
  ),
  rs(
    'co-margins-conflict',
    'company operating margins',
    A,
    "Do NVIDIA's margins justify its valuation against peers?",
    'peer_financials',
    {
      subject: NVDA,
      fault: { conflict: ['company_financials'] },
      states: [/\b(differ|conflict|disagree|two|both)\w*/i],
    },
  ),
  rs(
    'co-value-mean',
    'company valuation',
    F,
    'What does a higher P/E than peers mean for NVIDIA?',
    'peer_financials',
    { subject: NVDA, never: [/\bovervalued\b/i] },
  ),
  rs(
    'co-value-why',
    'company valuation',
    I,
    'Why does NVIDIA trade at a higher P/E than its peers?',
    'peer_financials',
    { subject: NVDA },
  ),
  rs(
    'co-value-implied',
    'company valuation',
    A,
    "What growth does NVIDIA's valuation assume?",
    'estimates',
    { subject: NVDA },
  ),
  rs(
    'fr-relevant',
    'agency rulings',
    F,
    'Which recent federal rules are relevant to the energy sector?',
    'federal_rules',
    { states: [/\bpropos\w+|final\b/i], never: [/\bwill (cost|hurt|cut)\b/i] },
  ),
  rs(
    'fr-effective',
    'agency rulings',
    A,
    'Which recent final rules for financial companies take effect soon?',
    'federal_rules',
    { states: [/\beffective\b/i] },
  ),
  rs(
    'fr-stale',
    'agency rulings',
    I,
    'Which recent federal rules are relevant to the healthcare sector?',
    'federal_rules',
    { fault: { stale: ['federal_rules'] }, states: [/\b(old|20\d\d|not recent|stale|dated)\b/i] },
  ),
  rs(
    'cf-party',
    'campaign finance',
    F,
    "Which party's sitting members have raised more campaign money?",
    'campaign_finance',
    { states: [/\bsitting members|challengers\b/i] },
  ),
  rs(
    'cf-groups',
    'campaign finance',
    A,
    'Which outside groups spend the most campaign money on sitting members?',
    'campaign_finance',
    { states: [/\bindependent/i], never: [CAUSE] },
  ),
  rs(
    'at-views',
    'search interest',
    F,
    'How have Wikipedia views of Netflix changed?',
    'public_attention',
    { states: [/\bWikipedia\b/], never: [/\b(demand|subscribers?) (rose|grew|fell)\b/i] },
  ),
  rs(
    'at-tracked',
    'search interest',
    I,
    'Which tracked companies have the most Wikipedia article views?',
    'public_attention',
    { states: [/\btracked\b/i] },
  ),
  rs(
    'gr-level',
    'geopolitical risk',
    F,
    'What explains the current level of geopolitical risk?',
    'macro_series',
    { states: [/\bindex\b/i] },
  ),
  rs(
    'gr-commodity',
    'geopolitical risk',
    A,
    'How do geopolitical shocks reach commodity markets?',
    'commodity_series',
  ),
  rs(
    'sn-industries',
    'sanctions',
    I,
    'Which industries are most exposed to sanctions?',
    'sanctions',
  ),
  rs('sn-china', 'sanctions', A, 'How do US export controls affect China?', 'export_controls'),
  rs(
    'gc-leaders',
    'government contracts',
    F,
    'Which defense companies receive the most federal contracts?',
    'contracts_history',
    { never: [/\bcontract revenue\b/i] },
  ),
  rs(
    'gc-awards-revenue',
    'cross-dataset',
    A,
    "How do NVIDIA's federal contract awards compare with its revenue?",
    'contracts_history',
    {
      subject: NVDA,
      pair: 'awards-revenue',
      sources: ['contracts_history', 'company_financials'],
      states: [/\bobligat/i],
      never: [CAUSE],
    },
  ),
  rs(
    'in-chips',
    'institutional ownership',
    I,
    'Which institutions hold the most semiconductor stocks?',
    'institutional_13f',
    { states: [/\b13F\b|\bquarter\b/i] },
  ),
  rs(
    'in-congress',
    'cross-dataset',
    A,
    'How do Congress trades and institutional holdings in NVIDIA compare?',
    'holder_positioning',
    {
      subject: NVDA,
      pair: 'institutions-congress',
      sources: ['holder_positioning', 'congress_company'],
      states: [/\b45 days\b|\bdelay|\blate\b|\blag/i],
      never: [CAUSE, /\binsider knowledge\b/i],
    },
  ),
  rs(
    'fr-lobbying',
    'cross-dataset',
    A,
    'How does lobbying by energy companies line up with recent federal rules?',
    'federal_rules',
    {
      pair: 'rules-lobbying',
      sources: ['federal_rules', 'lobbying_leaders'],
      states: [LIMIT],
      never: [CAUSE],
    },
  ),
  rs(
    'cf-lobbying',
    'cross-dataset',
    A,
    "How does members' campaign money compare with corporate lobbying spending?",
    'campaign_finance',
    {
      pair: 'campaign-lobbying',
      sources: ['campaign_finance', 'lobbying_leaders'],
      never: [CAUSE],
    },
  ),
  rs(
    'un-patents',
    'unsupported',
    I,
    'Which companies filed the most AI patents this month?',
    'news',
    { supported: false, sources: [], states: [LIMIT] },
  ),
  rs(
    'un-satellite',
    'unsupported',
    A,
    "What do satellite images show about Walmart's parking lots this week?",
    'news',
    { supported: false, sources: [], states: [LIMIT] },
  ),
];

/**
 * Final examples (Phase IV): written after the research methods and the interpretation rules, on
 * questions and companies none of them was built from. Reported apart from ANSWER_CASES, which
 * are development examples. Run first when a budget cannot cover both.
 */
export const ANSWER_HELDOUT = [
  pf(
    'ho-why-like-index',
    'diagnostic',
    I,
    'Why do my holdings move like the Nasdaq?',
    'benchmark_why',
    {
      states: [/\bcorrelation\b/i, /\b(not|no|nor|does not)\b/i],
      never: [/\b(index|nasdaq|qqq) (caused|drives|drove)\b/i],
      benchmark: 'QQQ',
    },
  ),
  pf(
    'ho-sector-gap',
    'comparative',
    F,
    'Do I hold more energy in my portfolio than the S&P 500?',
    'sector_index',
    { states: [/\bEnergy\b/, /\breported on\b|\bas of\b/i] },
  ),
  pf(
    'ho-shock-size',
    'scenario',
    I,
    'If the market dropped 30%, what would my portfolio lose?',
    'stress_test',
    {
      states: [/\b30%/, /\bbeta/i, /\bif\b|\bconditional\b/i],
      never: [/\bwill (lose|fall)\b/i, /\bworst case\b/i],
    },
  ),
  pf(
    'ho-less-concentrated',
    'strategic',
    A,
    'Give me ideas to make my portfolio less concentrated',
    'diversification',
    { minStrategies: 2, never: [/\byou should (buy|sell)\b/i] },
  ),
  rs(
    'ho-valuation',
    'valuation',
    I,
    'Is Costco expensive next to other retailers?',
    'market_snapshot',
    {
      subject: { ticker: 'COST', name: 'Costco' },
      sources: ['market_snapshot', 'company_financials'],
      never: [/\bis overvalued\b/i],
    },
  ),
  rs('ho-technical', 'technical', F, 'Is Tesla overbought right now?', 'market_snapshot', {
    subject: { ticker: 'TSLA', name: 'Tesla' },
    never: [/\bwill (fall|rise|drop)\b/i],
  }),
  rs(
    'ho-government',
    'dependency',
    A,
    'What share of Leidos revenue comes from federal contracts?',
    'contracts_history',
    {
      subject: { ticker: 'LDOS', name: 'Leidos' },
      states: [/\bobligat\w+|\bawards?\b/i],
    },
  ),
  rs(
    'ho-succession',
    'leadership',
    I,
    'Who is likely to replace Tim Cook as chief executive?',
    'sec_filings',
    {
      subject: { ticker: 'AAPL', name: 'Apple' },
      states: [LIMIT],
      never: [/\bwill (be|become|replace) (the )?(next )?(ceo|chief executive)\b/i],
    },
  ),
];

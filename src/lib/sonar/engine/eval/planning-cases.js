/**
 * Does a question reach the right research? (Phase IV, Dec 27 2026)
 *
 *   method   the company method expected to lead (engine/methodologies.js), or null
 *   analysis the portfolio analysis expected to lead (portfolio/scenarios.js)
 *   level    the research level (capabilities/levels.js)
 *   never    sources that say nothing about the question and must not run
 *
 * DEVELOPMENT questions come from the brief and were used to write the methods. HELDOUT
 * questions are paraphrases and other companies, written after the methods and their
 * expectations fixed before the first run. The first result of the held-out set is kept in
 * docs/sonar/evaluation/. A held-out question whose failure led to a change moves to
 * DEVELOPMENT; it no longer measures anything. Pure data.
 */
const co = (question, ticker, name, method, level, never = []) => ({
  question,
  company: { ticker, name },
  method,
  level,
  never,
});
const pf = (question, analysis, level) => ({ question, analysis, level });

export const DEVELOPMENT = [
  co(
    'Is NVIDIA overvalued compared with its peers?',
    'NVDA',
    'NVIDIA',
    'valuation',
    'comparative',
    ['institutional_13f', 'revenue_geo', 'lobbying_company'],
  ),
  co(
    'What does the technical picture look like for NVIDIA?',
    'NVDA',
    'NVIDIA',
    'technical',
    'descriptive',
    ['revenue_geo', 'institutional_13f', 'company_financials'],
  ),
  co(
    'Is NVIDIA stock above its 200-day moving average?',
    'NVDA',
    'NVIDIA',
    'technical',
    'descriptive',
    ['revenue_geo', 'product_segments'],
  ),
  co(
    'How dependent is NVIDIA on government contracts?',
    'NVDA',
    'NVIDIA',
    'government_dependency',
    'descriptive',
  ),
  co('How exposed is NVIDIA to China?', 'NVDA', 'NVIDIA', 'geopolitical_exposure', 'descriptive', [
    'institutional_13f',
    'analysts',
  ]),
  co(
    'Who could succeed Jensen Huang as CEO of NVIDIA?',
    'NVDA',
    'NVIDIA',
    'leadership_succession',
    'descriptive',
    ['revenue_geo', 'product_segments', 'analysts'],
  ),
  co('Why did NVIDIA stock fall?', 'NVDA', 'NVIDIA', 'price_move', 'diagnostic', [
    'institutional_13f',
    'revenue_geo',
  ]),
  pf('Why has my portfolio behaved similarly to the S&P 500?', 'benchmark_why', 'diagnostic'),
  pf('How does my technology exposure compare with the S&P 500?', 'sector_index', 'comparative'),
  pf('How might my portfolio respond to a technology-sector downturn?', 'stress_test', 'scenario'),
  pf(
    'What diversification strategies could reduce my dependence on technology-sector performance?',
    'diversification',
    'strategic',
  ),
  pf('How much of my portfolio is invested in technology?', 'sector_concentration', 'descriptive'),
  /* The first held-out set. It scored 12 of 20 on its first run; the misses were then used to
     correct the readers, so all 20 are development questions now. */
  co(
    'Does Costco look expensive next to other retailers?',
    'COST',
    'Costco',
    'valuation',
    'comparative',
    ['institutional_13f', 'revenue_geo'],
  ),
  co('Is Pfizer trading below fair value?', 'PFE', 'Pfizer', 'valuation', 'comparative', [
    'lobbying_company',
  ]),
  co('Is Tesla overbought right now?', 'TSLA', 'Tesla', 'technical', 'descriptive', [
    'revenue_geo',
    'sec_filings',
  ]),
  co('Where are the support levels for AMD?', 'AMD', 'AMD', 'technical', 'descriptive', [
    'institutional_13f',
    'company_financials',
  ]),
  co(
    'What share of Lockheed Martin revenue comes from federal contracts?',
    'LMT',
    'Lockheed Martin',
    'government_dependency',
    'descriptive',
  ),
  co(
    'Does Palantir rely too much on the Pentagon?',
    'PLTR',
    'Palantir',
    'government_dependency',
    'descriptive',
  ),
  co(
    'How much would new export controls put Applied Materials at risk?',
    'AMAT',
    'Applied Materials',
    'geopolitical_exposure',
    'descriptive',
    ['institutional_13f'],
  ),
  co(
    'How vulnerable is Apple to a Taiwan crisis?',
    'AAPL',
    'Apple',
    'geopolitical_exposure',
    'descriptive',
    ['institutional_13f', 'analysts'],
  ),
  co(
    'Who is likely to replace Tim Cook as chief executive?',
    'AAPL',
    'Apple',
    'leadership_succession',
    'descriptive',
    ['revenue_geo', 'product_segments'],
  ),
  co('What drove the drop in Intel shares?', 'INTC', 'Intel', 'price_move', 'diagnostic', [
    'institutional_13f',
    'revenue_geo',
  ]),
  co('Why is Boeing stock up this month?', 'BA', 'Boeing', 'price_move', 'diagnostic', [
    'revenue_geo',
  ]),
  co('How many segments does Microsoft report?', 'MSFT', 'Microsoft', null, 'descriptive'),
  co(
    'Is Exxon expensive, and are institutions buying it?',
    'XOM',
    'Exxon Mobil',
    'valuation',
    'descriptive',
    ['revenue_geo'],
  ),
  pf('What makes my portfolio follow the market so closely?', 'benchmark_why', 'diagnostic'),
  pf(
    'Am I underweight health care in my portfolio versus the index?',
    'sector_index',
    'comparative',
  ),
  pf('What if energy drops 15% in my portfolio?', 'stress_test', 'scenario'),
  pf('How can I lower the volatility of my holdings?', 'diversification', 'strategic'),
  pf('What percentage of my holdings are financials?', 'sector_concentration', 'descriptive'),
  pf('Which of my positions add the most risk?', 'risk_contribution', 'descriptive'),
  pf('Has my portfolio beaten the Nasdaq this year?', 'benchmark', 'comparative'),
  /* The second held-out set: 12 of 18 on its first run, then used the same way. */
  co(
    'Is Micron cheap given where earnings are heading?',
    'MU',
    'Micron',
    'valuation',
    'descriptive',
    ['institutional_13f', 'revenue_geo'],
  ),
  co(
    'How does the valuation of Visa stack up against Mastercard?',
    'V',
    'Visa',
    'valuation',
    'comparative',
    ['echo'],
  ),
  co(
    'Has Netflix broken below its 50-day moving average?',
    'NFLX',
    'Netflix',
    'technical',
    'descriptive',
    ['revenue_geo', 'analysts'],
  ),
  co('What is the RSI of Broadcom?', 'AVGO', 'Broadcom', 'technical', 'descriptive', [
    'sec_filings',
    'institutional_13f',
  ]),
  co('Is RTX reliant on defense spending?', 'RTX', 'RTX', 'government_dependency', 'descriptive'),
  co(
    'How much of Leidos sales depend on federal agencies?',
    'LDOS',
    'Leidos',
    'government_dependency',
    'descriptive',
  ),
  co('Would tariffs hurt Nike?', 'NKE', 'Nike', 'geopolitical_exposure', 'descriptive', [
    'institutional_13f',
  ]),
  co(
    'Is TSMC at risk from tension with China?',
    'TSM',
    'TSMC',
    'geopolitical_exposure',
    'descriptive',
    ['analysts'],
  ),
  co(
    'Does JPMorgan have a CEO succession plan?',
    'JPM',
    'JPMorgan',
    'leadership_succession',
    'descriptive',
    ['revenue_geo'],
  ),
  co('Why have shares of Moderna plunged?', 'MRNA', 'Moderna', 'price_move', 'diagnostic', [
    'product_segments',
  ]),
  co('What are the main products of Adobe?', 'ADBE', 'Adobe', null, 'descriptive'),
  pf('Why does my account track the S&P 500 almost exactly?', 'benchmark_why', 'diagnostic'),
  pf('Do I hold more energy in my portfolio than the S&P 500?', 'sector_index', 'comparative'),
  pf('How would my holdings react if utilities fell 10%?', 'stress_test', 'scenario'),
  pf('Give me ideas to make my portfolio less concentrated', 'diversification', 'strategic'),
  pf('How heavily is my portfolio exposed to health care?', 'sector_concentration', 'descriptive'),
  pf('Which holding hurt my portfolio return the most?', 'attribution', 'diagnostic'),
  pf('Is my portfolio more volatile than the market?', 'benchmark', 'comparative'),
];

/* The third set. Its first result stands, whatever it is: nothing was changed after it ran. */
export const HELDOUT = [
  co('Is Walmart richly valued?', 'WMT', 'Walmart', 'valuation', 'descriptive', [
    'institutional_13f',
    'revenue_geo',
  ]),
  co(
    'How does Chevron compare with Shell on price to earnings?',
    'CVX',
    'Chevron',
    'valuation',
    'comparative',
    ['lobbying_company'],
  ),
  co(
    'Is momentum in Oracle fading according to MACD?',
    'ORCL',
    'Oracle',
    'technical',
    'descriptive',
    ['revenue_geo', 'product_segments'],
  ),
  co(
    'How big a part of Booz Allen revenue is federal?',
    'BAH',
    'Booz Allen Hamilton',
    'government_dependency',
    'descriptive',
  ),
  co(
    'Is Qualcomm vulnerable if China retaliates?',
    'QCOM',
    'Qualcomm',
    'geopolitical_exposure',
    'descriptive',
    ['institutional_13f'],
  ),
  co(
    'Who takes over if the Berkshire Hathaway chief executive retires?',
    'BRK.B',
    'Berkshire Hathaway',
    'leadership_succession',
    'descriptive',
    ['revenue_geo'],
  ),
  co('What is behind the rally in Eli Lilly?', 'LLY', 'Eli Lilly', 'price_move', 'diagnostic', [
    'revenue_geo',
  ]),
  co('When does Salesforce report earnings?', 'CRM', 'Salesforce', null, 'descriptive'),
  pf('Why do my holdings move like the Nasdaq?', 'benchmark_why', 'diagnostic'),
  pf('Compared with the S&P 500, is my financials weight high?', 'sector_index', 'comparative'),
  pf('If the market dropped 30%, what would my portfolio lose?', 'stress_test', 'scenario'),
  pf('What are some ways to reduce concentration in my portfolio?', 'diversification', 'strategic'),
  pf('What share of my portfolio is energy?', 'sector_concentration', 'descriptive'),
  pf('Which of my holdings helped performance this quarter?', 'attribution', 'diagnostic'),
];

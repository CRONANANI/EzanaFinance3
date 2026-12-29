/**
 * Financial terms Sonar can explain without research (Dec 27 2026).
 *
 * "What does free cash flow mean?" was run as a company study with no company. It found
 * unrelated news, and the answer said the evidence did not cover free cash flow. A definition
 * needs no evidence and no model: these entries are fixed copy (written Dec 27 2026, not yet
 * reviewed by a person), each with what the term is,
 * how it is worked out, how it is used and what it does not say. None carries a number for a
 * real company; the follow-up question asks for one.
 *
 * Pure and client-safe. Tested in scripts/check-sonar-routing.mjs.
 */
export const TERMS_VERSION = 'terms-2026-12-27';

const T = (id, label, re, is, how, use, not, next) => ({ id, label, re, is, how, use, not, next });

/* A more specific name comes before the one it contains. */
export const TERMS = [
  T(
    'free_cash_flow',
    'Free cash flow',
    /free cash ?flow|\bfcf\b/i,
    'Free cash flow is the cash a business has left after paying to run itself and to maintain or expand its assets.',
    'Cash from operations minus capital expenditure, both from the cash flow statement for the same period.',
    'Investors use it to see what a company could spend on dividends, buybacks, debt or acquisitions. It is harder to shape with accounting choices than net income.',
    'A low or negative figure is not always a bad sign: a company building capacity spends the cash now. One quarter can also be moved by when customers pay.',
    ['How has NVIDIA’s free cash flow changed?', 'What does operating cash flow mean?'],
  ),
  T(
    'operating_cash_flow',
    'Operating cash flow',
    /operating cash ?flow|cash (?:flow )?from operations/i,
    'Operating cash flow is the cash a company’s normal business brought in over a period.',
    'Net income, with non-cash costs such as depreciation added back and changes in working capital taken into account.',
    'Comparing it with net income shows whether reported profit is turning into cash.',
    'It is measured before capital expenditure, so it is not the cash left over for shareholders.',
    ['What does free cash flow mean?', 'Does Microsoft turn its profit into cash?'],
  ),
  T(
    'pe',
    'Price-to-earnings ratio',
    /\bp\/?e(?: ratio| multiple)?\b|price[- ]to[- ]earnings|earnings multiple/i,
    'The price-to-earnings ratio is the price of a share divided by the profit attached to it.',
    'Share price divided by earnings per share. Trailing uses the last twelve months reported; forward uses analysts’ estimates for the next twelve.',
    'It is a quick way to compare what investors pay for a dollar of profit at similar companies, or at one company over time.',
    'A high ratio does not prove a stock is too expensive and a low one does not prove it is cheap. It means little when profit is negative or unusually low.',
    ['Is Costco overvalued compared with Walmart?', 'What does EV/EBITDA mean?'],
  ),
  T(
    'ev_ebitda',
    'EV/EBITDA',
    /ev ?\/ ?ebitda|enterprise value to ebitda/i,
    'EV/EBITDA compares the value of a whole business, debt included, with its operating profit before depreciation.',
    'Enterprise value (market value plus debt, minus cash) divided by earnings before interest, tax, depreciation and amortization.',
    'It helps compare companies with different amounts of debt, where price-to-earnings can mislead.',
    'EBITDA leaves out capital expenditure, so it flatters businesses that must keep spending on equipment.',
    ['What does EBITDA mean?', 'Is Costco overvalued compared with Walmart?'],
  ),
  T(
    'ebitda',
    'EBITDA',
    /\bebitda\b/i,
    'EBITDA is profit before interest, tax, depreciation and amortization.',
    'Operating income with depreciation and amortization added back.',
    'It gives a rough view of operating profit before financing and accounting choices.',
    'It is not cash flow. It ignores capital expenditure, interest and tax, which are real costs.',
    ['What does free cash flow mean?', 'What does EV/EBITDA mean?'],
  ),
  T(
    'enterprise_value',
    'Enterprise value',
    /enterprise value/i,
    'Enterprise value is what it would take to buy a whole business, debts included.',
    'Market value of the shares plus debt, minus cash.',
    'It is compared with sales or operating profit, which belong to lenders and shareholders together.',
    'It moves with the share price, so it is a market price and not an estimate of worth.',
    ['What does EV/EBITDA mean?', 'What does market cap mean?'],
  ),
  T(
    'market_cap',
    'Market capitalization',
    /market cap(?:itali[sz]ation)?/i,
    'Market capitalization is the total price of a company’s shares.',
    'Share price multiplied by the number of shares outstanding.',
    'It is how companies are sorted by size and weighted in most stock indexes.',
    'It leaves out debt and cash, so it is not the full price of the business.',
    ['What does enterprise value mean?'],
  ),
  T(
    'eps',
    'Earnings per share',
    /earnings per share|\beps\b/i,
    'Earnings per share is the profit that belongs to each common share.',
    'Net income available to common shareholders divided by the average number of shares. Diluted figures count shares that options and convertibles could add.',
    'It is the figure analysts forecast and the bottom half of the price-to-earnings ratio.',
    'It can rise because the company bought back shares and not because it earned more.',
    ['What does a P/E ratio mean?'],
  ),
  T(
    'gross_margin',
    'Gross margin',
    /gross (?:profit )?margin/i,
    'Gross margin is the share of revenue left after the direct cost of what was sold.',
    'Revenue minus cost of goods sold, divided by revenue.',
    'It shows pricing power and the cost of making the product.',
    'It leaves out research, sales and administration, so a high gross margin can still end in a loss.',
    ['What does operating margin mean?', 'How do NVIDIA’s margins compare with peers?'],
  ),
  T(
    'operating_margin',
    'Operating margin',
    /operating (?:profit )?margin/i,
    'Operating margin is the share of revenue left after the costs of running the business.',
    'Operating income divided by revenue.',
    'It compares how efficiently companies in the same industry turn sales into profit.',
    'It is measured before interest and tax, and normal levels differ widely between industries.',
    ['What does gross margin mean?', 'How do NVIDIA’s margins compare with peers?'],
  ),
  T(
    'roic',
    'Return on invested capital',
    /return on invested capital|\broic\b/i,
    'Return on invested capital is the after-tax operating profit a company earns on the money put into it.',
    'After-tax operating profit divided by debt plus equity, usually with spare cash taken out.',
    'Compared with the cost of capital, it shows whether growth is creating value.',
    'Definitions vary, so two published figures for one company can differ.',
    ['What does return on equity mean?'],
  ),
  T(
    'roe',
    'Return on equity',
    /return on (?:shareholders?['’]? )?equity|\broe\b/i,
    'Return on equity is the profit a company earns on its shareholders’ money.',
    'Net income divided by average shareholders’ equity.',
    'It is widely used for banks and to compare profitability within an industry.',
    'More debt raises it without a better business, because debt shrinks the equity it is measured on.',
    ['What does return on invested capital mean?'],
  ),
  T(
    'dcf',
    'Discounted cash flow',
    /discounted cash ?flows?|\bdcf\b/i,
    'A discounted cash flow model estimates what a business is worth from the cash it may produce in future.',
    'Each year’s forecast cash is reduced by a discount rate for time and risk, and the results are added up.',
    'It makes assumptions explicit, so you can see what growth a price needs.',
    'Small changes to growth or the discount rate move the result a great deal. It is a range of outcomes and not one true value.',
    ['What does margin of safety mean?'],
  ),
  T(
    'margin_of_safety',
    'Margin of safety',
    /margin of safety/i,
    'Margin of safety is the gap between what an investor thinks a stock is worth and a lower price paid for it.',
    'Estimated value minus price, divided by estimated value.',
    'It leaves room for the estimate to be wrong, which is why value investors ask for one.',
    'It is only as good as the estimate of value behind it.',
    ['What does discounted cash flow mean?'],
  ),
  T(
    'beta',
    'Beta',
    /\bbetas?\b/i,
    'Beta is how far a stock or portfolio has tended to move when the market moved 1%.',
    'The slope of a straight-line fit between its daily returns and the market’s over a chosen period.',
    'A beta of 1.5 went with moves about one and a half times the market’s. It is a guide to market sensitivity.',
    'It describes past averages. It is not a loss limit or a forecast for any one day.',
    ['What does correlation mean?', 'What is my portfolio’s beta?'],
  ),
  T(
    'correlation',
    'Correlation',
    /correlations?/i,
    'Correlation is how consistently two investments move in the same direction.',
    'A number from -1 to 1 calculated from their returns on the same days.',
    'It helps show whether two holdings add different risks or the same one.',
    'It says nothing about how large the moves are, and it does not show that one causes the other.',
    ['What does beta mean?', 'Is my portfolio diversified?'],
  ),
  T(
    'volatility',
    'Volatility',
    /volatility/i,
    'Volatility is how widely an investment’s returns spread around their average.',
    'The standard deviation of daily returns, scaled to a year.',
    'It is the most common measure of how bumpy an investment has been.',
    'It counts rises and falls alike, and it is not the most you could lose.',
    ['What does drawdown mean?'],
  ),
  T(
    'drawdown',
    'Drawdown',
    /(?:max(?:imum)? )?draw-?downs?/i,
    'A drawdown is the fall from a previous high to a later low.',
    'The lowest value after a peak divided by that peak, minus one.',
    'The largest one in a period shows the worst stretch a holder sat through.',
    'A deeper fall than the past ones can still happen.',
    ['What does volatility mean?', 'What was my portfolio’s largest fall?'],
  ),
  T(
    'sharpe',
    'Sharpe ratio',
    /sharpe(?: ratio)?/i,
    'The Sharpe ratio is the return earned above a risk-free rate for each unit of volatility.',
    'Average return minus the risk-free rate, divided by the standard deviation of returns, on an annual basis.',
    'It lets you compare investments that took different amounts of risk.',
    'It treats rises and falls as equally risky, and a short period can make it look better or worse than it is.',
    ['What does volatility mean?'],
  ),
  T(
    'rsi',
    'Relative strength index',
    /relative strength index|\brsi\b/i,
    'The relative strength index compares the size of recent price gains with recent losses.',
    'A number from 0 to 100, usually over 14 days. Above 70 is often called overbought and below 30 oversold.',
    'Traders use it to see whether a move has been unusually one-sided.',
    'A strong trend can keep it above 70 for weeks. It does not say when a price will turn.',
    ['Is NVIDIA overbought right now?', 'What does MACD mean?'],
  ),
  T(
    'overbought',
    'Overbought and oversold',
    /over-?bought|over-?sold/i,
    'Overbought means a price has risen unusually fast for its recent history. Oversold means it has fallen unusually fast.',
    'Most often read from the 14-day relative strength index: above 70 for overbought, below 30 for oversold.',
    'It flags a stretched move that may pause.',
    'It describes the price and not the business. A stock can stay overbought or oversold for a long time.',
    ['What does RSI mean?', 'Is NVIDIA overbought right now?'],
  ),
  T(
    'macd',
    'MACD',
    /\bmacd\b/i,
    'MACD compares a shorter and a longer average of a price to show changes in momentum.',
    'The 12-day exponential average minus the 26-day one, shown beside its own 9-day average, the signal line.',
    'Crossing above the signal line is read as strengthening momentum and crossing below as weakening.',
    'It is built from past prices, so it reacts late and gives false signals in a sideways market.',
    ['What does RSI mean?', 'What does the technical picture look like for NVIDIA?'],
  ),
  T(
    'moving_average',
    'Moving average',
    /moving averages?/i,
    'A moving average is the average price over a set number of recent days, recalculated each day.',
    'The closing prices of the last 50 or 200 days added up and divided by that number.',
    'It smooths daily noise so the direction of a trend is easier to see.',
    'It follows the price. It cannot show a turn before the turn happens.',
    ['What does the technical picture look like for NVIDIA?'],
  ),
  T(
    'support_resistance',
    'Support and resistance',
    /support (?:and resistance|levels?|zones?)|resistance levels?/i,
    'Support is a price where a fall has stopped before. Resistance is a price where a rise has stopped before.',
    'Read from earlier lows and highs, often as a zone and not an exact price.',
    'Traders watch them to judge whether buyers or sellers are in control.',
    'They are patterns in past prices and break often.',
    ['What does the technical picture look like for NVIDIA?'],
  ),
  T(
    'short_interest',
    'Short interest',
    /short interest|short(?:ing)? (?:a stock|selling)|short squeeze/i,
    'Short interest is the number of shares that have been borrowed and sold by investors expecting a lower price.',
    'Shares sold short divided by the shares available to trade. Exchanges publish it twice a month.',
    'A high figure shows how many investors are positioned for a fall.',
    'It can also reflect hedging, and it is already dated when it is published. Ezana does not hold short interest data.',
    ['Which funds own the most Tesla shares?'],
  ),
  T(
    'thirteen_f',
    '13F filing',
    /\b13-?f(?: filings?)?s?\b/i,
    'A 13F is a quarterly report in which large investment managers list the US stocks they hold.',
    'Managers with more than $100 million of covered securities file it within 45 days of the quarter’s end.',
    'It shows which institutions own a stock and how that changed from the quarter before.',
    'It lists long positions only and is up to 45 days old when it arrives.',
    ['Which funds own the most NVIDIA shares?'],
  ),
  T(
    'capex',
    'Capital expenditure',
    /cap(?:ital )?ex(?:penditures?)?\b|capital spending/i,
    'Capital expenditure is money spent on things a business uses for years, such as buildings and equipment.',
    'Reported in the cash flow statement as purchases of property and equipment.',
    'Compared with revenue, it shows how much a business must invest to grow.',
    'The cost reaches profit slowly through depreciation, so heavy spending can take years to show up in earnings.',
    ['What does free cash flow mean?', 'How fast is NVIDIA’s capital spending growing?'],
  ),
  T(
    'dividend_yield',
    'Dividend yield',
    /dividend yield/i,
    'Dividend yield is a year of dividends as a share of the price.',
    'Annual dividends per share divided by the share price.',
    'It compares the income from different stocks.',
    'A very high yield often means the price has fallen because investors expect a cut.',
    ['What does free cash flow mean?'],
  ),
  T(
    'diversification',
    'Diversification',
    /diversification|diversified/i,
    'Diversification means holding investments that do not all depend on the same things.',
    'Judged from how money is spread, how the holdings move together and which ones account for most of the risk.',
    'It reduces the damage one company, sector or event can do.',
    'Owning many stocks is not enough. They can still share the same risk.',
    ['What does correlation mean?', 'Is my portfolio diversified?'],
  ),
  T(
    'contract_ceiling',
    'Contract ceiling',
    /(?:contract|award) ceilings?|ceiling (?:value|amount)|potential (?:award|contract) value/i,
    'A contract ceiling is the most the government could spend under an award if every option were used.',
    'Stated in the award itself. It is not worked out from what has been ordered.',
    'It shows how large the work could become.',
    'It is not money committed, and most awards do not reach it. It is not company revenue.',
    ['What does an obligation mean?', 'How dependent is Lockheed Martin on government contracts?'],
  ),
  T(
    'obligation',
    'Obligation',
    /(?:federal |contract |government )?obligat(?:ion|ed amount)s?|funds? obligated/i,
    'An obligation is money a government agency has legally committed to pay under a contract.',
    'Recorded for each award action. Money taken back later is recorded as a negative amount.',
    'It is the firmest public sign of what an agency will spend with a company.',
    'It becomes revenue only as the work is done, often over years, and the company’s own accounts say how much.',
    [
      'What does a contract ceiling mean?',
      'How dependent is Lockheed Martin on government contracts?',
    ],
  ),
  T(
    'yield_curve',
    'Yield curve',
    /yield curve/i,
    'The yield curve shows the interest rate on government bonds from short to long maturities.',
    'Often summed up as the 10-year Treasury yield minus the 2-year yield.',
    'When short rates are above long ones it is called inverted, which has come before many US recessions.',
    'The delay has varied widely, so it does not say when a recession starts or whether one will.',
    ['What is happening to US interest rates?'],
  ),
];

const POLITE = String.raw`^(?:hey |hi |so |ok(?:ay)? |sorry,? |quick question[:,]? )?(?:(?:can|could|would) (?:you|someone) )?(?:please )?`;
const ARTICLE = String.raw`(?:(?:an?|the|the term|the word|this idea of) )?["“'‘]?`;
/* "What does X mean?" says it is a definition; "What is X?" only when X is a term and nothing
   more ("What is the fed funds rate?" and "What is NVIDIA's P/E?" ask for a figure). */
const MEANS = [
  /\bwhat (?:does|do|did|is|are)\b.{2,60}\b(?:mean|stand for|refer to)\b(?! for)/i,
  /\b(?:meaning|definition) of\b/i,
  new RegExp(`${POLITE}(?:define|explain|describe)\\b`, 'i'),
  /\bhow (?:do|does|is|are) (?:you |i |we |they )?(?:calculate|work out|compute|measure)?.{2,50}\b(?:calculated|worked out|computed|measured|work)\b/i,
  /\bhow (?:do|does|would) (?:you|i|we|one) (?:calculate|work out|compute|measure|read|interpret)\b/i,
  /[.!;,] ?what(?: is|['’]?s| are) (?:it|that|this|they)\??$/i,
  /\bin (?:plain|simple) (?:english|terms|words)\b|\blike i'?m (?:five|5|new)\b|\bfor (?:a )?beginners?\b/i,
];
const BARE = (re) =>
  new RegExp(
    `${POLITE}(?:what(?:['’]?s| is| are| exactly is)|tell me what) ${ARTICLE}(?:${re.source})["”'’]?(?: (?:is|are|anyway|exactly|ratio|ratios|multiple))?\\s*[?.!]*$`,
    'i',
  );
const VERSUS =
  /\bdifference between\b|\bhow (?:is|are|does|do)\b.{2,40}\b(?:different|differ) (?:from|to|than)\b/i;
/* "What does the drawdown in Tesla mean for holders?" asks about an event. */
const EVENT = /\b(?:today|this (?:week|month|quarter|year)|right now|currently|latest|recent)\b/i;

/** The known terms a text uses, in the order they appear, each part of the text read once. */
export function termsIn(text) {
  let t = String(text || '');
  const out = [];
  for (const term of TERMS) {
    const m = t.match(term.re);
    if (!m) continue;
    out.push({ term, at: m.index });
    t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length);
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.term);
}

/**
 * Whether a question asks what a financial term means.
 * @returns {{ kind: 'definition'|'difference', terms: Array }|null}
 */
export function definitionAsked(question) {
  const q = String(question || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q || q.length > 160 || EVENT.test(q)) return null;
  const terms = termsIn(q);
  if (!terms.length) return null;
  if (VERSUS.test(q) && terms.length > 1) return { kind: 'difference', terms: terms.slice(0, 2) };
  if (MEANS.some((re) => re.test(q)) || BARE(terms[0].re).test(q))
    return { kind: 'definition', terms: terms.slice(0, 1) };
  return null;
}

/** The answer to a definition question, in the shape of a research report. */
export function definitionReport(asked, question = '') {
  const [a, b] = asked.terms;
  const at = (title, explanation, i) => ({
    id: `definition_${i + 1}`,
    title,
    explanation,
    classification: 'definition',
    markers: [],
    evidenceIds: [],
  });
  const two = asked.kind === 'difference' && b;
  return {
    question,
    definition: { version: TERMS_VERSION, terms: asked.terms.map((t) => t.id) },
    headline: two ? `${a.label} and ${b.label}` : a.label,
    summary: two ? `${a.is} ${b.is}` : a.is,
    executiveConclusion: { text: two ? `${a.is} ${b.is}` : a.is, markers: [], evidenceIds: [] },
    keyFindings: (two
      ? [
          [`How ${a.label} is worked out`, a.how],
          [`How ${b.label} is worked out`, b.how],
          [`What ${a.label} leaves out`, a.not],
          [`What ${b.label} leaves out`, b.not],
        ]
      : [
          ['How it is worked out', a.how],
          ['How investors use it', a.use],
          ['What it does not tell you', a.not],
        ]
    ).map(([t, x], i) => at(t, x, i)),
    analysis: [],
    takeaways: [],
    related: [],
    limitations: [
      'This is a general definition. It uses no company data and no source was read for it.',
    ],
    followOnResearch: [...new Set(asked.terms.flatMap((t) => t.next))].slice(0, 3),
    confidence: null,
    supportingFacts: [],
  };
}

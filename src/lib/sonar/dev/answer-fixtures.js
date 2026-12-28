/**
 * SYNTHETIC research answers for layout work and tests (Dec 27 2026). "Testco" (TCO) and every
 * figure here are invented. They have the shape of a finished run (research-state.js) and go
 * through the same view code as a real one. Never shown to readers, never a real company.
 */
import { technicalSnapshot, rsiReading } from '../adaptive/technical.js';
import { definitionAsked, definitionReport } from '../finance/terms.js';

const metric = (id, label, value, unit, period, method) => ({
  id,
  label,
  value,
  unit,
  period: { label: period },
  method,
});
const finding = (id, title, explanation, more = {}) => ({ id, title, explanation, ...more });
const src = (id, title) => ({ id, title, url: 'https://example.com/filing' });
const run = (question, intent, { subject = true, also = [], ...s }) => ({
  status: 'done',
  runId: '00000000-0000-4000-8000-000000000001',
  plan: {
    runId: '00000000-0000-4000-8000-000000000001',
    subject: subject ? { kind: 'company', id: 'TCO', label: 'Testco Holdings' } : null,
    spec: { question },
    plan: { brief: { intent, also } },
  },
  tasks: {},
  panels: {},
  evidence: { selected: [] },
  analysis: { metrics: [], visualizations: [] },
  ...s,
});

/* Weekday bars with a slow trend and a repeating wobble: no randomness, so shots repeat. */
export function bars(n = 380, start = 80) {
  const out = [];
  const d = new Date('2025-05-01T00:00:00Z');
  let p = start;
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd && wd !== 6) {
      const i = out.length;
      p *= 1 + 0.0009 + 0.011 * Math.sin(i / 9) * Math.cos(i / 23) + 0.004 * Math.sin(i * 1.7);
      out.push({
        date: d.toISOString().slice(0, 10),
        open: p * 0.997,
        high: p * 1.009,
        low: p * 0.99,
        close: p,
        volume: 1e6 + 2e5 * Math.sin(i),
      });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function technicalSection() {
  const s = technicalSnapshot(bars());
  return {
    symbol: 'TCO',
    label: 'Testco (TCO)',
    asOf: s.asOf,
    adjustment: 'Closing prices adjusted for splits.',
    series: s.series,
    capabilities: s.capabilities,
    rsi: { value: s.latest.rsi14, zone: rsiReading(s.latest.rsi14).zone },
    latest: s.latest,
    stale: false,
    staleNote: null,
  };
}

/* The panels a run sends, in the engine's own field names (engine/sources*.js), all invented. */
const year = (periodEnd, revenue, ocf, capex) => ({
  periodEnd,
  revenue,
  operating_income: revenue * 0.24,
  capex,
  operating_cash_flow: ocf,
  fcf: ocf - capex,
});
export const testcoPanels = () => {
  const years = [
    year('2026-09-30', 18.4e9, 5.6e9, 1.5e9),
    year('2025-09-30', 16.9e9, 5.0e9, 1.2e9),
    year('2024-09-30', 14.7e9, 4.1e9, 1.1e9),
    year('2023-09-30', 12.7e9, 3.4e9, 0.9e9),
  ];
  const q = {
    periodEnd: '2026-09-30',
    revenue: 4.8e9,
    net_income: 0.94e9,
    grossMargin: 0.462,
    operatingMargin: 0.243,
  };
  return {
    financials: { ticker: 'TCO', name: 'Testco Holdings', quarters: [q], years },
    capex: {
      ticker: 'TCO',
      years,
      quarters: [{ periodEnd: '2026-09-30', revenueYoy: 0.087, capexYoy: 0.2, ocfYoy: 0.1 }],
      rpo: null,
    },
    segments: {
      ticker: 'TCO',
      date: '2026-09-30',
      unit: 'quarter',
      segments: [
        { segment: 'Industrial systems', value: 2.6e9, share: 0.542, growth: 0.12 },
        { segment: 'Services', value: 1.5e9, share: 0.313, growth: 0.04 },
        { segment: 'Components', value: 0.7e9, share: 0.145, growth: -0.03 },
      ],
    },
    revenueGeo: [
      {
        ticker: 'TCO',
        fiscalYear: '2026',
        date: '2026-09-30',
        total: 18.4e9,
        chinaTaiwanShare: 0.14,
        chinaTaiwanRegions: ['Greater China'],
        regions: [
          { region: 'Americas Segment', value: 9.6e9, share: 0.522 },
          { region: 'Europe', value: 4.4e9, share: 0.239 },
          { region: 'Greater China', value: 2.6e9, share: 0.141 },
          { region: 'Rest of the world', value: 1.8e9, share: 0.098 },
        ],
      },
    ],
    peers: {
      ticker: 'TCO',
      rows: [
        ['TCO', 'Testco Holdings', 0.243, 0.089],
        ['PRA', 'Peer A', 0.19, 0.041],
        ['PRB', 'Peer B', 0.275, 0.132],
        ['PRC', 'Peer C', 0.08, -0.024],
      ].map(([ticker, name, operatingMargin, annualGrowth]) => ({
        ticker,
        name,
        subject: ticker === 'TCO',
        quarterEnd: '2026-09-30',
        yearEnd: '2026-09-30',
        operatingMargin,
        annualGrowth,
      })),
    },
    expectations: {
      ticker: 'TCO',
      asOf: '2026-12-24',
      pe: 27.4,
      evEbitda: 17.9,
      ps: 5.1,
      forward: [{ fiscalYearEnd: '2027-09-30', epsAvg: 9.42, analysts: 18 }],
    },
    performance: {
      asOf: '2026-12-24',
      count: 1,
      rows: [{ ticker: 'TCO', name: 'Testco', m1: 2.4, m3: -6.1, ytd: 11.8, y1: 13.2 }],
    },
    contractsProfile: {
      ticker: 'TCO',
      years: [
        [2022, 4.1e9],
        [2023, 4.9e9],
        [2024, 5.2e9],
        [2025, 6.1e9],
        [2026, 3.4e9],
      ].map(([fy, amount]) => ({ fy, amount, awards: 120, complete: fy < 2026 })),
      lastComplete: 2025,
      growth: 0.173,
      agencyWindow: { from: 2023, to: 2025, total: 16.2e9 },
      agencies: [
        { agency: 'Department of Defense', amount: 11.5e9, share: 0.71 },
        { agency: 'NASA', amount: 2.6e9, share: 0.16 },
        { agency: 'Department of Energy', amount: 2.1e9, share: 0.13 },
      ],
      awards: [],
    },
    positioning: {
      ticker: 'TCO',
      period: '2026-09-30',
      previous_period: '2026-06-30',
      holders: 812,
      filers_in_period: 6204,
      top10_share: 0.417,
      added: 301,
      reduced: 268,
      new_positions: 44,
      exits: 39,
      top: [
        ['Example Index Advisers', 4.4e9],
        ['Sample Asset Management', 3.1e9],
        ['Placeholder Capital', 2.2e9],
      ].map(([filer, value_usd]) => ({ filer, value_usd, shares: 1e7 })),
      trend: [
        ['2026-03-31', 790],
        ['2026-06-30', 804],
        ['2026-09-30', 812],
      ].map(([period, holders]) => ({ period, holders, filers: 6200 })),
    },
    disclosures: [{ kind: 'customers', label: 'customer concentration', quotes: [{ quote: 'x' }] }],
  };
};
const pick = (...keys) => {
  const p = testcoPanels();
  return Object.fromEntries(keys.map((k) => [k, p[k]]));
};
const written = (headline, text, more = {}) => ({
  headline,
  executiveConclusion: { text },
  keyFindings: [],
  limitations: [],
  related: [],
  ...more,
});

export const ANSWER_FIXTURES = {
  results: () =>
    run('Is Testco in good shape?', 'fundamentals', {
      panels: pick('financials', 'capex', 'segments', 'peers', 'disclosures'),
      report: written(
        'Testco is profitable and still growing',
        'Revenue rose in each of the last three fiscal years and the operating margin is above most peers.',
        {
          keyFindings: [
            finding('f1', 'Cash backs the profit', 'Free cash flow was $4.10B in fiscal 2026.', {
              comparison: 'It was $3.80B a year before.',
              implication: 'Growth has not needed new borrowing.',
            }),
            finding('f2', 'One segment leads', 'Industrial systems made 54.2% of the quarter.', {
              implication: 'A slowdown there would reach the whole company.',
            }),
          ],
          analysis: [{ text: 'Services grew more slowly than the rest [S2].' }],
          takeaways: ['Capital spending rose faster than revenue.'],
          followOnResearch: ['Which segment is growing fastest at Testco?'],
        },
      ),
    }),
  valuation: () =>
    run('Would a value investor touch Testco?', 'valuation', {
      also: ['fundamentals'],
      panels: pick('expectations', 'peers', 'financials', 'capex', 'performance'),
      report: written(
        'The price asks for growth that a strict value test would not pay for',
        'Testco trades at 27.4 times earnings. Its cash flow and margins pass the usual quality tests; its multiple does not.',
      ),
    }),
  dependency: () =>
    run(
      'How dependent is Testco on government contracts, and who owns it?',
      'government_dependency',
      {
        also: ['ownership'],
        panels: pick('contractsProfile', 'financials', 'positioning', 'performance'),
        report: written(
          'Federal obligations were a third the size of revenue',
          'The Department of Defense accounts for most of the obligations. Index managers are the largest holders.',
        ),
      },
    ),
  geography: () =>
    run('How much of Testco comes from overseas?', 'geopolitical_exposure', {
      panels: pick('revenueGeo', 'segments'),
      report: written(
        'About half of revenue is reported outside the Americas',
        'Testco reports 47.8% of revenue in Europe, Greater China and the rest of the world.',
      ),
    }),
  risk: () =>
    run('What should keep a Testco shareholder up at night?', 'company_risk', {
      panels: pick('segments', 'revenueGeo', 'financials', 'capex', 'expectations', 'disclosures'),
      report: written(
        'One segment and a full price are the largest documented exposures',
        'Industrial systems made 54.2% of revenue and the shares trade at 27.4 times earnings.',
      ),
    }),
  definition: () => {
    const q = 'What does free cash flow mean?';
    return run(q, 'definition', {
      subject: false,
      report: definitionReport(definitionAsked(q), q),
    });
  },
  fundamentals: () =>
    run('Is Testco financially healthy?', 'fundamentals', {
      report: {
        headline: 'Testco is profitable and funds itself, but growth has slowed',
        executiveConclusion: {
          text: 'Testco earned an operating margin of 24.0% in fiscal 2026 and generated more cash than it reported as profit. Revenue still grew, though more slowly than the year before.',
        },
        keyFindings: [
          finding(
            'f1',
            'Cash backs the reported profit',
            'Free cash flow was $4.10B against net income of $3.62B in fiscal 2026.',
            {
              implication:
                'Earnings that arrive as cash leave more room for debt payments and investment.',
            },
          ),
          finding(
            'f2',
            'Growth is slower than a year ago',
            'Revenue rose 9.0% in fiscal 2026 after 15.0% in fiscal 2025.',
            { caveat: 'One year of slower growth does not show how the next will go.' },
          ),
        ],
        limitations: ['Segment results were not reported for the latest quarter.'],
        related: [
          'What drives Testco’s operating margin?',
          'How does Testco’s debt compare with its earnings?',
        ],
      },
      analysis: {
        metrics: [
          metric(
            'revenue_fy',
            'TCO revenue',
            18.4e9,
            'USD',
            'fiscal 2026',
            'as reported in the annual filing',
          ),
          metric(
            'revenue_growth',
            'TCO revenue growth',
            9,
            'percent',
            'fiscal 2026',
            'change from the year before',
          ),
          metric(
            'operating_margin',
            'TCO operating margin',
            24,
            'percent',
            'fiscal 2026',
            'operating income over revenue',
          ),
          metric(
            'fcf_fy',
            'TCO free cash flow',
            4.1e9,
            'USD',
            'fiscal 2026',
            'operating cash flow less capital spending',
          ),
        ],
        visualizations: [
          {
            id: 'revenue_by_year',
            type: 'bars',
            title: 'Revenue by fiscal year',
            unit: 'USD',
            source: 'Company filings',
            rows: [
              { label: 'FY2023', value: 12.7e9 },
              { label: 'FY2024', value: 14.7e9 },
              { label: 'FY2025', value: 16.9e9 },
              { label: 'FY2026', value: 18.4e9 },
            ],
          },
        ],
      },
      evidence: {
        selected: [
          src('e1', 'Testco annual report, fiscal 2026'),
          src('e2', 'Testco quarterly report'),
        ],
      },
    }),
  technical: () => {
    const section = technicalSection();
    return run('Is Testco overbought right now?', 'technical', {
      panels: { technical: section },
      report: {
        headline: `Testco’s RSI is ${section.rsi.value}, in the ${section.rsi.zone} band`,
        executiveConclusion: {
          text: `The 14-day RSI is ${section.rsi.value}. Above 70 is conventionally called overbought and below 30 oversold. Readings describe past prices and do not forecast the next move.`,
        },
        keyFindings: [],
        limitations: [
          'Indicators are calculated from daily closes. Intraday moves are not covered.',
        ],
        related: ['How does Testco’s volatility compare with the market?'],
      },
      evidence: { selected: [src('e1', 'Daily prices, Testco')] },
    });
  },
  education: () =>
    run('What does free cash flow mean?', 'general', {
      subject: false,
      report: {
        executiveConclusion: {
          text: 'Free cash flow is the cash a company has left after running the business and paying for equipment and buildings. It is operating cash flow less capital spending. It matters because it pays debt, dividends and buybacks, and it can differ from reported profit, which includes items that are not cash.',
        },
        keyFindings: [],
        limitations: [],
        related: ['How is free cash flow different from net income?'],
      },
    }),
  contracts: () =>
    run('How dependent is Testco on government contracts?', 'government_dependency', {
      report: {
        headline: 'Federal awards equal about a third of a year’s revenue',
        executiveConclusion: {
          text: 'Testco was awarded $6.10B in fiscal 2026, against reported revenue of $18.40B. One department accounts for most of it.',
        },
        keyFindings: [],
        limitations: ['Subcontracts are not included.'],
        related: ['Which agencies award Testco the most?'],
      },
      analysis: {
        metrics: [
          metric(
            'contracts_total',
            'Federal contract obligations',
            6.1e9,
            'USD',
            'fiscal 2026',
            'sum of prime awards',
          ),
          metric(
            'contracts_share',
            'Contracts from the largest agency',
            0.71,
            'ratio',
            'fiscal 2026',
            'largest agency over all agencies',
          ),
        ],
        visualizations: [
          {
            id: 'contracts_leaders',
            type: 'leaderboard',
            title: 'Federal contract obligations by agency',
            unit: 'USD',
            source: 'USAspending',
            period: { label: 'Fiscal 2026' },
            rows: [
              { label: 'Department of Defense', value: 4.33e9 },
              { label: 'NASA', value: 0.98e9 },
              { label: 'Department of Energy', value: 0.52e9 },
              { label: 'Other agencies', value: 0.27e9 },
            ],
          },
        ],
      },
      evidence: { selected: [src('e1', 'USAspending prime awards, Testco')] },
    }),
  congress: () =>
    run('What has Congress been trading in Testco?', 'political_regulatory', {
      report: {
        headline: 'Members disclosed more purchases than sales in Testco',
        executiveConclusion: {
          text: 'Members reported 21 purchases and 14 sales over six months.',
        },
        keyFindings: [],
        limitations: [],
        related: [],
      },
      analysis: {
        metrics: [],
        visualizations: [
          {
            id: 'congress_monthly',
            type: 'timeline',
            title: 'Congressional purchases and sales by month',
            unit: 'transactions',
            source: 'STOCK Act disclosures',
            series: [
              { x: '2026-06', buys: 2, sells: 1 },
              { x: '2026-07', buys: 5, sells: 2 },
              { x: '2026-08', buys: 0, sells: 4 },
              { x: '2026-09', buys: 6, sells: 3 },
              { x: '2026-10', buys: 3, sells: 1 },
              { x: '2026-11', buys: 5, sells: 3 },
            ],
          },
        ],
      },
    }),
  /* The price panel failed: nothing is drawn in its place. */
  missing: () =>
    run('Is Testco overbought right now?', 'technical', {
      panels: {
        technical: {
          unavailable: true,
          symbol: 'TCO',
          reason:
            'Daily price history for TCO could not be loaded in full, so no price chart or indicator is shown; nothing is estimated in its place.',
        },
      },
      report: {
        headline: 'The indicators could not be calculated',
        executiveConclusion: {
          text: 'Prices for Testco did not load, so this question is not answered.',
        },
        keyFindings: [],
        limitations: [],
        related: [],
      },
    }),
};

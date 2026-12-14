/**
 * Development-only fixtures for the Sonar visual harness (/dev/sonar-visual).
 *
 * The fashion supply-chain report is composed by the real adaptive pipeline
 * (planAdaptive, runAdaptive, the industry executor and the layout planner) from fixed
 * inputs, so screenshots and the metric-height measurement are reproducible. The research
 * text is the same placeholder fixture the industry tests use (scripts/
 * check-sonar-industry-supply.mjs) and says "Fixture" wherever it appears. The input-price
 * series are synthetic. Nothing here is imported by a production route.
 */
import { planAdaptive } from '@/lib/sonar/adaptive/router';
import { runAdaptive } from '@/lib/sonar/adaptive/orchestrator';

export const FASHION_QUESTION =
  'Tell me more about the major bottlenecks the supply industry in fashion is facing.';
const NOW = new Date('2026-12-13T15:00:00Z');

const monthly = (from, values) => {
  let [y, m] = from.split('-').map(Number);
  return values.map((v) => {
    const p = { period: `${y}-${String(m).padStart(2, '0')}`, value: v };
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    return p;
  });
};

const WEB = [
  {
    url: 'https://www.usfashionindustry.org/research/benchmarking-2026',
    title: 'Benchmarking study (fixture)',
  },
  { url: 'https://wits.worldbank.org/trade/apparel-62', title: 'WITS HS 62 imports (fixture)' },
  { url: 'https://www.newyorkfed.org/research/policy/gscpi', title: 'GSCPI (fixture)' },
  {
    url: 'https://www.sec.gov/Archives/edgar/data/320187/nike-10k.htm',
    title: 'NIKE 10-K (fixture)',
  },
];

const REPLY = {
  headline: 'Fixture headline: fashion sourcing is costlier and more fragmented',
  answer: 'Fixture answer standing in for the live research.',
  takeaway: 'Fixture takeaway.',
  valueChain: [],
  bottlenecks: [
    {
      id: 'trade-policy',
      constraint: 'Trade policy and tariffs',
      stage: 'logistics',
      severity: 'Very high',
      trend: 'Rising',
      regions: ['China', 'Vietnam'],
      evidence: 'Fixture evidence.',
      why: 'Fixture why.',
      transmission: 'Fixture transmission.',
      sourceUrls: [WEB[0].url],
    },
    {
      id: 'supplier-concentration',
      constraint: 'Supplier concentration',
      stage: 'manufacturing',
      severity: '87%',
      trend: 'Sideways',
      regions: ['Bangladesh'],
      evidence: 'Fixture.',
      transmission: 'Fixture.',
      sourceUrls: [WEB[1].url],
    },
    {
      id: 'labor',
      constraint: 'Labor availability',
      stage: 'nowhere',
      severity: 'Region dependent',
      trend: 'Stable',
      evidence: 'Fixture.',
      transmission: 'Fixture.',
      sourceUrls: ['https://made-up.example.com/x'],
    },
  ],
  ranking: {
    title: 'US non-knitted apparel imports by supplier',
    measure: 'US general imports, customs value',
    classification: 'HS chapter 62 (non-knitted apparel)',
    period: '2025',
    unit: 'USD billions',
    rows: [
      { label: 'Vietnam', value: 7.18 },
      { label: 'Bangladesh', value: 5.23 },
      { label: 'China', value: 5.14 },
      { label: 'India', value: 2.69 },
      { label: 'Indonesia', value: 2.24 },
    ],
    total: 10,
    sourceUrl: WEB[1].url,
  },
  comparisons: [
    {
      title: 'Nearshoring adoption',
      measure: 'Share of surveyed companies sourcing from CAFTA-DR',
      basis: 'survey share',
      unit: '%',
      previous: { period: '2025', value: 64 },
      latest: { period: '2026', value: 76 },
      sourceUrl: WEB[0].url,
    },
    {
      title: 'Invented',
      measure: 'x',
      basis: 'other',
      unit: '%',
      previous: { period: '2025', value: 1 },
      latest: { period: '2026', value: 2 },
      sourceUrl: 'https://made-up.example.com/y',
    },
  ],
  indicator: {
    name: 'Global supply chain pressure',
    unit: 'standard deviations',
    note: 'From its historical average; not apparel-specific.',
    selected: true,
    observations: [
      { period: 'Nov 2025', value: -0.15 },
      { period: 'Oct 2026', value: 1.24 },
      { period: 'Nov 2026', value: 1.08 },
    ],
    baseline: 0,
    sourceUrl: WEB[2].url,
  },
  figures: [
    {
      label: 'Brands citing trade policy',
      value: '92%',
      period: '2026 survey',
      sourceUrl: WEB[0].url,
    },
    { label: 'Sourcing markets', value: '49', period: '2026 survey', sourceUrl: WEB[0].url },
    {
      label: 'Invented figure',
      value: '45%',
      period: '2026',
      sourceUrl: 'https://made-up.example.com/z',
    },
  ],
  findings: [
    {
      label: 'Sourcing',
      title: 'Fixture finding',
      text: 'Fixture text.',
      stage: 'manufacturing',
      bottlenecks: ['supplier-concentration', 'ghost'],
      regions: ['Vietnam'],
      sourceUrls: [WEB[1].url],
    },
  ],
  analysis: [
    {
      kind: 'relationship',
      heading: 'How tariffs and concentration interact',
      text: 'Fixture.',
      sourceUrls: [WEB[0].url],
    },
    { kind: 'counter', heading: 'Freight has eased', text: 'Fixture.', sourceUrls: [] },
  ],
  companies: [
    {
      name: 'NIKE, Inc.',
      ticker: 'nke',
      exchange: 'NYSE',
      channel: 'Fixture channel.',
      basis: 'disclosed',
      stages: ['manufacturing'],
      bottlenecks: ['trade-policy'],
      detail: 'Fixture detail.',
      sourceUrls: [WEB[3].url],
    },
    {
      name: 'H & M Hennes & Mauritz',
      ticker: 'HM B',
      exchange: 'STO',
      channel: 'Fixture.',
      basis: 'disclosed',
      stages: [],
      bottlenecks: [],
      sourceUrls: [],
    },
  ],
  watch: [
    { name: 'Tariff rulings', source: 'USTR, Federal Register', why: 'Could change landed costs.' },
    'Freight rates',
  ],
  followups: [],
};

const SERIES = {
  'pinksheet:PINK:Cotton, A Index': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 2.6 - i * 0.012),
  ),
  'pinksheet:PINK:Crude oil, Brent': monthly(
    '2021-12',
    [...Array(60).keys()].map((i) => 80 + Math.sin(i / 6) * 8),
  ),
  'epu:EPU.GEPU_current:WLD': monthly(
    '1997-01',
    [...Array(359).keys()].map((i) => 100 + (i % 40)),
  ),
};

/**
 * The fashion report. `research: false` is the research-down path: the key metrics are the
 * three dataset inputs (global policy uncertainty, Cotton A Index, Brent crude), the strip
 * the redesign brief measures.
 */
export async function fashionReport({ research = true } = {}) {
  const deps = {
    seriesHistory: async (source, key) => SERIES[`${source}:${key}`] || [],
    synthesize: research
      ? async () => ({ answer: JSON.stringify(REPLY), webResults: WEB, webUsed: true })
      : async () => null,
    news: async () => [],
  };
  return runAdaptive(planAdaptive(FASHION_QUESTION, { now: NOW }), deps, { now: NOW });
}

/**
 * Sonar 6.7 dashboard QA fixtures (Nov 29 2026). TEST AND DEVELOPMENT ONLY.
 *
 * Eight research results shaped exactly like a finished standard research run (the state
 * ResearchBoard renders), one per acceptance scenario in the 6.7 brief. They exist so the
 * composer can be tested and the dashboards rendered in a browser without a paid model call.
 * They are never imported by a production route: only scripts/check-sonar-6-7.mjs and the
 * gated development page /sonar/dev/dashboards (404 in production) use them.
 *
 * Figures are illustrative unless marked otherwise. The Palantir contract history uses the
 * production warehouse totals read on Nov 28 2026 (company_contract_history, FY2017 to FY2026).
 * Some candidates are deliberately invalid (a candlestick with no OHLC, a donut over
 * non-exclusive categories, a two-unit series) so the rejection paths are exercised.
 */

import { technicalSnapshot } from '../adaptive/technical.js';
import { buildScreenDetail } from '../composer/screen-detail.js';
import { correlationMatrix } from '../quant/correlation.js';
import { correlationProvenance } from '../engine/correlation-panel.js';

const ANSWERED = '2026-11-29T13:00:00.000Z';
const day = (i, start = Date.UTC(2026, 8, 1)) =>
  new Date(start + i * 86400000).toISOString().slice(0, 10);
/** A deterministic, smooth illustrative path (no randomness, identical every render). */
const path = (n, base, drift, wave, start) =>
  Array.from({ length: n }, (_, i) => ({
    x: day(i, start),
    y: +(base + drift * i + wave * Math.sin(i / 6) + (wave / 3) * Math.cos(i / 2.5)).toFixed(2),
  }));
const ev = (id, title, source, category = 'market') => ({
  id,
  title,
  source,
  category,
  sourceLabel: source,
  date: '2026-11-27',
  fixture: true,
});
const finding = (id, title, explanation, evidenceIds = []) => ({
  id,
  title,
  explanation,
  evidenceIds,
});
const metric = (id, label, value, unit, period = 'Sep 1 to Nov 27, 2026') => ({
  id,
  label,
  value,
  unit,
  period: { label: period },
  method: 'Computed by Ezana from the stored series (fixture)',
});

function runState({
  key,
  question,
  subject = null,
  domains = [],
  headline,
  summary,
  takeaways = [],
  findings = [],
  evidence = [],
  metrics = [],
  visualizations = [],
  intent = null,
  panels = {},
  confidence = 'medium',
  /* Nov 29 repair: the report and spec extras a memo run carries (format, memoKind, risks). */
  reportExtra = null,
  depth = 'standard',
  related = [],
  composition = null,
}) {
  return {
    status: 'done',
    fixture: true,
    ...(composition ? { composition } : {}),
    plan: {
      runId: `fixture-${key}`,
      spec: {
        question,
        depth,
        subject,
        timeHorizon: { kind: 'unspecified' },
        /* The engine's shape: [{ id, score }]. */
        domains: domains.map((d) => (typeof d === 'string' ? { id: d, score: 1 } : d)),
        equity: subject?.kind === 'company',
      },
    },
    run: {
      runId: `fixture-${key}`,
      researchQuestion: question,
      headline,
      summary,
      takeaways,
      answeredAt: ANSWERED,
      evidence,
      confidence,
      intent,
      related,
      /* The methodology block a finished run carries (ResearchReport reads it). */
      methodology: {
        plan: { tasks: [{ source: 'sec_filings' }], excluded: [] },
        evidence: { retrieved: evidence.length, selected: evidence.length },
      },
    },
    report: {
      headline,
      summary,
      takeaways,
      keyFindings: findings,
      analysis: [],
      ...(reportExtra || {}),
    },
    analysis: { metrics, visualizations, intent },
    panels,
    notices: [],
  };
}

const NVDA_PRICE = path(62, 196, -0.62, 6, Date.UTC(2026, 8, 1));
const NVDA_RSI = NVDA_PRICE.map((p, i) => ({
  x: p.x,
  y: +Math.max(18, Math.min(72, 58 - i * 0.48 + 6 * Math.sin(i / 5))).toFixed(1),
}));

/* Real-shaped OHLC built around the close path: open is the prior close, high and low
   bracket the body. Deterministic. */
const NVDA_OHLC = NVDA_PRICE.map((p, i) => {
  const open = i ? NVDA_PRICE[i - 1].y : +(p.y + 1.2).toFixed(2);
  const close = p.y;
  const span = 1.4 + 1.1 * Math.abs(Math.sin(i / 3));
  return {
    x: p.x,
    open,
    high: +(Math.max(open, close) + span).toFixed(2),
    low: +(Math.min(open, close) - span * 0.8).toFixed(2),
    close,
    volume: Math.round(1.9e8 + 6e7 * Math.abs(Math.cos(i / 4)) + (i > 50 ? 4e7 : 0)),
  };
});
/** The NVIDIA close against a benchmark path on the same dates. */
const SMH = path(62, 288, -0.35, 4, Date.UTC(2026, 8, 1));
const SPX = path(62, 6620, 1.1, 22, Date.UTC(2026, 8, 1));

/** Daily Form 4 filing counts for Tesla insiders: zero most days, bursts after earnings. */
const TSLA_FORM4 = Array.from({ length: 91 }, (_, i) => {
  const x = day(i, Date.UTC(2026, 7, 31));
  const dow = new Date(Date.parse(x)).getUTCDay();
  if (dow === 0 || dow === 6) return { x, y: 0 };
  const burst = (i >= 3 && i <= 7) || (i >= 61 && i <= 66) ? 2 + (i % 3) : i % 11 === 0 ? 1 : 0;
  return { x, y: burst };
});

/* Nov 29 refinement: the validated technical section a run would carry (the adaptive
   ohlcv_technical contract), computed from the OHLC bars above by the production indicator
   code (adaptive/technical.js technicalSnapshot). Nothing here is a hand-written indicator. */
const NVDA_TECH = (() => {
  const snap = technicalSnapshot(
    NVDA_OHLC.map((b, i) => ({
      date: b.x,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume ?? 2e8 + 1e7 * (i % 7),
    })),
  );
  return {
    symbol: 'NVDA',
    label: 'NVIDIA',
    asOf: snap.asOf,
    adjustment: 'Ezana price store (fixture bars; indicators computed by Ezana)',
    series: snap.series,
    capabilities: snap.capabilities || { ohlc: true, volume: true },
    rsi: {
      value: snap.latest?.rsi14 ?? null,
      zone: snap.latest?.rsi14 != null && snap.latest.rsi14 < 30 ? 'oversold' : 'neutral',
      oversold: 30,
      overbought: 70,
    },
    cites: ['e1'],
  };
})();

/* P1 (Nov 30 2026): a semiconductor-style margin and 13F breadth screen, through the real
   screen record (composer/screen-detail.js). Synthetic tickers and illustrative values only;
   nothing here is a real company figure. */
const SCREEN_CONDS = [
  { id: 'margin', metric: 'margin', label: 'Operating margin', op: '>', value: 0.25 },
  {
    id: 'institutional_breadth_change',
    metric: 'institutional_breadth_change',
    label: 'Change in 13F managers (comparable filers, QoQ)',
    op: '>',
    value: 0,
  },
];
const SCREEN_ROWS = [
  // ticker, name, margin, prior, now, prior holders, opened, closed, revenue, FY end, verdicts
  ['FXA', 'Fixture Semi A', 0.61, 0.34, 640, 610, 44, 14, 61e9, '2026-08-30', 'pp'],
  ['FXB', 'Fixture Semi B', 0.52, 0.55, 980, 964, 41, 25, 120e9, '2026-01-25', 'pp'],
  ['FXC', 'Fixture Semi C', 0.37, 0.27, 410, 398, 33, 21, 14e9, '2026-10-31', 'pp'],
  ['FXD', 'Fixture Semi D', 0.33, 0.12, 160, 154, 20, 14, 1.2e9, '2026-05-02', 'pp'],
  ['FXE', 'Fixture Semi E', 0.29, 0.28, 205, 203, 22, 20, 2.6e9, '2025-12-31', 'pp'],
  ['FXF', 'Fixture Semi F', 0.4, 0.27, 900, 911, 30, 41, 58e9, '2025-11-02', 'pf'],
  ['FXG', 'Fixture Semi G', 0.3, 0.29, 590, 640, 26, 76, 27e9, '2025-10-26', 'pf'],
  ['FXH', 'Fixture Semi H', 0.12, 0.15, 300, 290, 12, 2, 9e9, '2025-12-31', 'fu'],
];
const SCREEN_VALUES = Object.fromEntries(
  SCREEN_ROWS.map(([t, name, m, mp, now, pr, op, cl, rev, fy]) => [
    t,
    {
      name,
      operating_margin: m,
      operating_margin_prior: mp,
      margin_change: +(m - mp).toFixed(4),
      holders13f_now: now,
      holders13f_prior: pr,
      holders13f_change: now - pr,
      holders13f_opened: op,
      holders13f_closed: cl,
      revenue: rev,
      fiscalYearEnd: fy,
    },
  ]),
);
const CELL = { p: 'pass', f: 'fail', u: 'unknown' };
const SCREEN_DETAIL = buildScreenDetail({
  matrix: SCREEN_ROWS.map(([t, , , , , , , , , , v]) => ({
    ticker: t,
    cells: { margin: CELL[v[0]], institutional_breadth_change: CELL[v[1]] },
  })),
  conditions: SCREEN_CONDS,
  values: SCREEN_VALUES,
  matchOrder: ['FXA', 'FXB', 'FXC', 'FXD', 'FXE'],
  funnel: [
    { step: 'universe', label: 'Semiconductors (SIC 3674), fixture universe', count: 60 },
    {
      step: 'filings',
      label: 'With filed annual revenue and operating income',
      count: 52,
      noData: 8,
    },
    { step: 'filter:margin', label: 'Operating margin above 25%', count: 7 },
    { step: 'filter:institutional_breadth_change', label: 'Rising 13F managers', count: 5 },
  ],
  universeLabel: 'Semiconductors (SIC 3674)',
  period13f: '2026-09-30',
  prior13f: '2026-06-30',
  comparable13f: 1500,
  marginAboveRevenue: ['FXZ'],
  noFilings: [],
  coverage: { status: 'complete', eligibleUniverse: 60, evaluatedCount: 52, unchecked: 0 },
});

/* Sonar 6.7 repair (Nov 30 2026): the live semiconductor screen, captured from production run
   a9baf844 (Nov 29 2026) and its rendered page, so the regression test exercises the failure
   as it reached the reader: the computed screen plus the unrelated retrieval the plan added
   (federal contracts, revenue by region, price performance, generic holder rankings, Form 4
   filings), the writer's false "280 semiconductor companies" and "single quarter" sentences,
   and SMTK's filed 1841.5% margin. Figures are the run's own; opened/closed manager counts
   were not captured, so the flows chart states that instead of inventing them. */
const LIVE_SEMIS_CONDS = SCREEN_CONDS;
const LIVE_SEMIS_ROWS = [
  // Updated from the second live capture (Nov 30 2026, after the CRDO CUSIP mapping):
  // ticker, name as registered, margin, prior margin, holders now, change, revenue, FY end,
  // verdicts, managers opened, managers closed
  ['SMTK', 'SMARTKEM INC', 18.415, 127.61, 1, 1, 697e3, '2025-12-31', 'pp', null, null],
  ['MU', 'MICRON TECHNOLOGY INC', 0.746, 0.261, 773, 18, 133.19e9, '2026-09-03', 'pp', 66, 48],
  ['NVEC', 'NVE CORP /NEW/', 0.605, 0.618, 23, 3, 26e6, '2026-03-31', 'pp', 5, 2],
  ['NVDA', 'NVIDIA CORP', 0.604, 0.624, 1181, 15, 215.94e9, '2026-01-25', 'pp', 42, 27],
  ['ADI', 'ANALOG DEVICES INC', 0.386, 0.266, 403, 15, 15.18e9, '2026-10-31', 'pp', 37, 22],
  ['TXN', 'TEXAS INSTRUMENTS INC', 0.341, 0.349, 482, 9, 17.68e9, '2025-12-31', 'pp', 41, 32],
  [
    'CRDO',
    'Credo Technology Group Holding Ltd',
    0.333,
    0.085,
    164,
    6,
    1.34e9,
    '2026-05-02',
    'pp',
    28,
    22,
  ],
  [
    'MPWR',
    'MONOLITHIC POWER SYSTEMS, INC.',
    0.261,
    0.244,
    207,
    2,
    2.79e9,
    '2025-12-31',
    'pp',
    27,
    25,
  ],
  ['AVGO', 'Broadcom Inc.', 0.399, 0.261, 902, -9, 63.89e9, '2025-11-02', 'pf', 35, 44],
  ['RMBS', 'RAMBUS INC', 0.368, 0.329, 100, -6, 708e6, '2025-12-31', 'pf', 18, 24],
  ['FSLR', 'FIRST SOLAR, INC.', 0.306, 0.332, 162, -6, 5.22e9, '2025-12-31', 'pf', 16, 22],
  [
    'AMAT',
    'APPLIED MATERIALS INC /DE',
    0.292,
    0.289,
    592,
    -52,
    28.37e9,
    '2025-10-26',
    'pf',
    40,
    92,
  ],
];
const LIVE_SEMIS_DETAIL = buildScreenDetail({
  matrix: LIVE_SEMIS_ROWS.map(([t, , , , , , , , v]) => ({
    ticker: t,
    cells: { margin: CELL[v[0]], institutional_breadth_change: CELL[v[1]] },
  })),
  conditions: LIVE_SEMIS_CONDS,
  values: Object.fromEntries(
    LIVE_SEMIS_ROWS.map(([t, name, m, mp, now, ch, rev, fy, , op, cl]) => [
      t,
      {
        name,
        operating_margin: m,
        operating_margin_prior: mp,
        margin_change: +(m - mp).toFixed(4),
        holders13f_now: now,
        holders13f_prior: now - ch,
        holders13f_change: ch,
        holders13f_opened: op,
        holders13f_closed: cl,
        revenue: rev,
        fiscalYearEnd: fy,
      },
    ]),
  ),
  matchOrder: ['SMTK', 'MU', 'NVEC', 'NVDA', 'ADI', 'TXN', 'CRDO', 'MPWR'],
  funnel: [
    { step: 'universe', label: 'Semiconductors (SIC 3674)', count: 104 },
    {
      step: 'filings',
      label: 'With filed annual revenue and operating income',
      count: 90,
      noData: 14,
    },
    { step: 'filter:margin', label: 'Operating margin above 25%', count: 13, noData: 1 },
    {
      step: 'filter:institutional_breadth_change',
      label: 'Rising 13F managers',
      count: 8,
      noData: 1,
    },
  ],
  universeLabel: 'Semiconductors (SIC 3674)',
  period13f: '2026-09-30',
  prior13f: '2026-06-30',
  comparable13f: 1569,
  marginAboveRevenue: ['SMTK', 'NA'],
  noFilings: [],
  coverage: {
    status: 'bounded',
    eligibleUniverse: 104,
    evaluatedCount: 90,
    unchecked: 0,
    classification: {
      pending: true,
      listedUnclassified: 280,
      scope: 'listed companies in all industries',
    },
  },
});
const LIVE_SEMIS_EVIDENCE = [
  ['e1', 'Financial Screen', 'research_composer', 'analysis'],
  [
    'e2',
    'Largest institutional holders across Semiconductors companies',
    'institutional_13f',
    'institutional',
  ],
  ['e3', 'Share price performance, Semiconductors companies', 'price_performance', 'market'],
  [
    'e4',
    'Federal contract obligations to Semiconductors companies',
    'contracts_history',
    'government',
  ],
  ['e5', '4 filed for QCOM', 'sec_filings', 'filings'],
  ['e6', '4 filed for MRVL', 'sec_filings', 'filings'],
  ['e7', 'Semiconductors: value chain', 'industry_registry', 'industry'],
  ['e8', 'Disclosed revenue from China, Taiwan and Hong Kong segments', 'revenue_geo', 'geography'],
  ['e9', 'Top holders of MRVL', 'institutional_13f', 'institutional'],
  ['e10', 'Top holders of CDNS', 'institutional_13f', 'institutional'],
  ['e11', 'Top holders of AMD', 'institutional_13f', 'institutional'],
  ['e12', 'Top holders of AVGO', 'institutional_13f', 'institutional'],
  ['e13', 'KLAC revenue by region, FY2026', 'revenue_geo', 'geography'],
  ['e14', 'LRCX revenue by region, FY2026', 'revenue_geo', 'geography'],
  ['e15', 'Semiconductors: Wafer fabrication', 'industry_registry', 'industry'],
  ['e16', 'MRVL revenue by region, FY2026', 'revenue_geo', 'geography'],
  ['e17', 'Semiconductors: Chip design, EDA and IP', 'industry_registry', 'industry'],
].map(([id, title, source, category]) => ({
  ...ev(id, title, source, category),
  sourceLabel: source,
}));

export const LIVE_SEMIS_FIXTURE = {
  key: 'live-semis-screen',
  label: 'Live regression: semiconductor margin and 13F breadth screen (run a9baf844)',
  live: true,
  build: () => {
    const state = runState({
      key: 'live-semis-screen',
      question:
        'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?',
      domains: ['fundamentals', 'ownership', 'government', 'market'],
      intent: { family: 'multi_stage_screen', primary: 'screen', objectives: ['screen'] },
      /* The writer's text as stored (the claims the repair must keep off the page). */
      headline:
        'Seven semiconductor companies pass both bars, though 280 listed semiconductor companies were not checked',
      summary:
        'Seven companies (SMTK, MU, NVEC, NVDA, ADI, TXN, MPWR) report operating margins above 25% with rising 13F manager counts. 280 listed semiconductor companies lack SEC classification and were not checked. Ownership breadth rests on a single quarter of observation, so no trend can be established.',
      takeaways: [
        'Federal contract obligations to semiconductor companies are concentrated in the top three recipients.',
        'Disclosed China, Taiwan and Hong Kong revenue reaches the majority of sales for some names.',
      ],
      findings: [
        finding('f1', 'Federal contracts concentrate in three recipients', 'Contracts.', ['e4']),
        finding('f2', 'China and Taiwan revenue exposure is material', 'Revenue by region.', [
          'e8',
        ]),
      ],
      evidence: LIVE_SEMIS_EVIDENCE,
      metrics: [
        metric('contracts_top3_share', 'Top-3 share of federal obligations', 0.71, 'ratio'),
        metric('china_taiwan_revenue_share_max', 'Max China/Taiwan revenue share', 0.64, 'ratio'),
        metric('median_ytd_change', 'Median YTD price change', 0.31, 'ratio'),
      ],
      visualizations: [
        {
          id: 'contracts_rank',
          type: 'bars',
          title: 'Federal contract obligations to Semiconductors companies',
          metric: 'obligations',
          rows: [
            { label: 'Intel', value: 412e6 },
            { label: 'Microchip', value: 88e6 },
            { label: 'Analog Devices', value: 41e6 },
          ],
          source: 'USAspending.gov (public domain)',
          role: 'primary',
        },
        {
          id: 'revenue_exposure',
          type: 'bars',
          title: 'Disclosed revenue from China, Taiwan and Hong Kong segments',
          metric: 'revenue_by_region',
          rows: [
            { label: 'KLAC', value: 0.64 },
            { label: 'LRCX', value: 0.58 },
            { label: 'MRVL', value: 0.49 },
          ],
          source: 'SEC XBRL segment disclosures',
        },
        {
          id: 'holders_leaders',
          type: 'leaderboard',
          title: 'Largest institutional holders across Semiconductors companies',
          metric: 'holdings_value',
          rows: [
            { label: 'Vanguard Group', value: 412e9 },
            { label: 'BlackRock', value: 361e9 },
            { label: 'State Street', value: 178e9 },
          ],
          source: 'SEC Form 13F',
        },
        {
          id: 'performance_leaders',
          type: 'leaderboard',
          title: 'Share price performance, Semiconductors companies',
          metric: 'price_change',
          rows: [
            { label: 'MU', value: 1.12 },
            { label: 'AMD', value: 0.61 },
            { label: 'NVDA', value: 0.38 },
          ],
          source: 'Market data',
        },
      ],
      composition: {
        version: 5,
        subject: null,
        fulfillment: { state: 'complete', label: 'Complete', objectives: [] },
        plan: [],
        sets: [],
        analyses: [
          {
            key: 'financial-screen',
            capability: 'financial-screen',
            title: 'Financial Screen',
            status: 'done',
            columns: [],
            funnel: LIVE_SEMIS_DETAIL.funnel,
            table: [],
            screenDetail: LIVE_SEMIS_DETAIL,
            limitations: [
              'Bounded screen: SEC industry codes are still loading for 280 listed companies across all industries, so any member of Semiconductors (SIC 3674) among them is not in the universe. The ranking covers the companies checked, not the whole universe.',
              '14 companies have no filed annual revenue and operating income and are not evaluated.',
              'Fiscal years differ: the latest filed years end between Oct 2025 and Oct 2026.',
              'Breadth counts managers, not shares held: a manager adding to a position does not move it.',
            ],
          },
        ],
        failures: [],
      },
    });
    state.run.methodology.plan.tasks = [
      'research_composer',
      'institutional_13f',
      'industry_registry',
      'contracts_history',
      'revenue_geo',
      'price_performance',
      'sec_filings',
    ].map((source) => ({ source }));
    state.report.conclusionLimits =
      '280 listed semiconductor companies lack SEC classification; ownership rests on a single quarter.';
    return state;
  },
};

/* Benchmark 02 fixture: a deterministic correlation section computed by the real math from
   synthetic split-adjusted closes (a shared factor plus per-stock noise from a fixed LCG).
   Fixture values, not market data. */
const CORR_SECTION = (() => {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648 - 0.5;
  };
  const tickers = ['NVDA', 'AVGO', 'AMD', 'QCOM', 'TXN', 'INTC', 'MU', 'ADI'];
  const beta = [1.4, 1.2, 1.5, 1.0, 0.7, 0.9, 1.3, 0.75];
  const series = Object.fromEntries(tickers.map((t) => [t, []]));
  const px = tickers.map(() => 100);
  const d0 = Date.parse('2026-01-02');
  let day = 0;
  for (let k = 0; k < 230; k += 1) {
    let dt = new Date(d0 + day * 86400000);
    while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) {
      day += 1;
      dt = new Date(d0 + day * 86400000);
    }
    const f = rnd() * 0.03;
    tickers.forEach((t, i) => {
      px[i] *= Math.exp(beta[i] * f + rnd() * 0.022 + 0.0006);
      /* INTC has three sessions with no bar (a provider gap): they drop out of every pair
         that includes INTC, and the provenance table shows them as missing. */
      if (t === 'INTC' && (k === 40 || k === 41 || k === 120)) return;
      series[t].push({ date: dt.toISOString().slice(0, 10), close: Number(px[i].toFixed(4)) });
    });
    day += 1;
  }
  return {
    version: 'sonar-correlation-panel-1',
    universe: {
      id: 'large_us_semis',
      label: 'Large US-listed semiconductor stocks',
      tickers,
      definition:
        'Ezana basket: eight of the largest US-listed semiconductor companies by market capitalization (fixed membership: NVDA, AVGO, AMD, QCOM, TXN, INTC, MU, ADI).',
    },
    period: { from: '2026-01-01', to: '2026-11-27', label: '2026 to date' },
    basis: 'Daily log price returns of split-adjusted closes (dividends not included).',
    adjustments: Object.fromEntries(tickers.map((t) => [t, 'splits'])),
    excluded: [],
    provenance: correlationProvenance(
      series,
      Object.fromEntries(tickers.map((t) => [t, 'fmp'])),
      false,
    ),
    ...correlationMatrix(series),
  };
})();

export const DASHBOARD_FIXTURES = [
  {
    key: 'gov-coverage-states',
    label: 'Government contracts, every record state (synthetic fixture values)',
    build: () =>
      runState({
        key: 'gov-coverage-states',
        question: 'How dependent is Example Defense Corp on government contracts?',
        subject: { kind: 'company', ticker: 'EXDC', label: 'Example Defense Corp' },
        domains: ['government'],
        intent: { family: 'government', primary: 'government', objectives: ['trend'] },
        headline: 'Synthetic fixture: federal obligations with every record state.',
        summary:
          'Synthetic values that exercise each fiscal-year record state: recorded, recorded zero, no record, in progress and outside the dataset coverage.',
        findings: [
          finding(
            'f1',
            'Obligations are recorded for six of the eight fiscal years in the window',
            'FY2021 has no record (not zero), FY2023 is a recorded zero, FY2027 is in progress and FY2019 is before the dataset coverage (synthetic fixture).',
          ),
        ],
        visualizations: [
          {
            id: 'exdc_hist',
            type: 'line',
            title: 'Federal contract obligations by fiscal year',
            metric: 'obligations',
            unit: 'USD',
            source: 'company_contract_history (synthetic fixture)',
            /* The dataset covers FY2020 onward; the chart window starts at FY2019. */
            coverage: { from: 2020 },
            window: { from: 2019 },
            series: [
              ['FY2020', 84_000_000],
              ['FY2022', 121_500_000],
              ['FY2023', 0],
              ['FY2024', 96_200_000],
              ['FY2025', 143_800_000],
              ['FY2026', 151_000_000],
              ['FY2027', 22_400_000],
            ].map(([x, y]) => ({ x, y })),
          },
        ],
      }),
  },
  {
    key: 'corr-semis',
    label: 'Correlation, large chip stocks in 2026 (synthetic fixture series)',
    build: () =>
      runState({
        key: 'corr-semis',
        question: 'How closely did the big chip stocks move together in 2026?',
        domains: ['price'],
        intent: { family: 'correlation', primary: 'correlation', objectives: ['correlation'] },
        headline: 'Chip stocks were 0.93 correlated, driven by AI demand.',
        summary: 'The big chip stocks moved together with a 0.93 correlation all year.',
        takeaways: [],
        findings: [],
        panels: { correlation: CORR_SECTION },
      }),
  },
  LIVE_SEMIS_FIXTURE,
  {
    /* P1 (Nov 30 2026): the screening blueprint (ScreenDashboard), fixture values. */
    key: 'semis-screen',
    label: 'Semiconductor margin and 13F breadth screen (fixture values)',
    build: () =>
      runState({
        key: 'semis-screen',
        question:
          'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?',
        domains: ['fundamentals', 'ownership'],
        intent: { family: 'multi_stage_screen', primary: 'screen', objectives: ['screen'] },
        headline:
          'Five fixture companies clear both bars; two more pass on margin but lost 13F managers.',
        summary:
          'Of 52 fixture companies with filed figures, 7 report an operating margin above 25%. Of those, 5 added comparable 13F managers between Q2 and Q3 2026. Values are illustrative.',
        takeaways: [
          'The largest margin move among matches is +27 points (fixture).',
          'Breadth gains are modest relative to each base (fixture).',
        ],
        findings: [
          finding('f1', 'Five companies pass both conditions', 'Fixture values.', ['e1', 'e2']),
        ],
        evidence: [
          ev(
            'e1',
            'SEC XBRL financial data, latest annual filing (fixture)',
            'SEC EDGAR',
            'filings',
          ),
          ev('e2', 'SEC Form 13F holdings, Q2 and Q3 2026 (fixture)', 'SEC EDGAR', 'filings'),
        ],
        composition: {
          version: 5,
          subject: null,
          fulfillment: { state: 'complete', label: 'Complete', objectives: [] },
          plan: [],
          sets: [],
          analyses: [
            {
              key: 'financial-screen',
              capability: 'financial-screen',
              title: 'Financial Screen',
              status: 'done',
              columns: [],
              funnel: SCREEN_DETAIL.funnel,
              table: [],
              screenDetail: SCREEN_DETAIL,
              limitations: [
                'Fixture: 8 companies file outside US GAAP annual figures and are not evaluated.',
                'Fiscal years differ: the latest filed years end between Oct 2025 and Oct 2026.',
                'Breadth counts managers, not shares held: a manager adding to a position does not move it.',
              ],
            },
          ],
          failures: [],
        },
      }),
  },
  {
    key: 'nvda-technical',
    label: 'NVIDIA technical analysis',
    build: () =>
      runState({
        key: 'nvda-technical',
        question: 'Is NVIDIA technically oversold?',
        subject: { kind: 'company', id: 'NVDA', label: 'NVIDIA' },
        domains: ['market'],
        intent: { family: null, primary: 'trend', objectives: ['trend'] },
        headline:
          'NVIDIA is near oversold territory on its 14-day RSI, but momentum has not turned.',
        summary:
          'The 14-day relative strength index sits in the high 20s after a two-month decline, and the price is about 12% below its 50-day average. Oversold readings in a falling trend can persist; no reversal signal has printed yet.',
        takeaways: ['RSI (14) below 30', 'Price about 12% under the 50-day average'],
        findings: [
          finding(
            'f1',
            'RSI is in oversold territory',
            'The 14-day RSI fell below 30 on Nov 21 (fixture series).',
            ['e1'],
          ),
          finding(
            'f2',
            'The trend is still down',
            'The 50-day average remains above the price and is still falling.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'NVDA daily closes (fixture)', 'Ezana price store')],
        metrics: [
          metric('rsi14', 'RSI (14)', 28.4, 'index'),
          metric('vs50', 'Price versus 50-day average', -12.3, 'percent'),
        ],
        visualizations: [
          {
            id: 'nvda_price',
            type: 'line',
            title: 'NVIDIA daily close',
            metric: 'price',
            unit: 'USD',
            series: NVDA_PRICE,
            source: 'Ezana price store (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'nvda_rsi',
            type: 'line',
            title: 'RSI (14)',
            metric: 'rsi',
            unit: 'index',
            series: NVDA_RSI,
            source: 'Computed by Ezana (fixture)',
            evidenceIds: ['e1'],
          },
          { id: 'nvda_candles', type: 'candlestick', title: 'NVIDIA candles', series: NVDA_PRICE },
          {
            id: 'nvda_ohlc',
            type: 'candlestick',
            title: 'NVIDIA daily OHLC',
            metric: 'price',
            unit: 'USD',
            bars: NVDA_OHLC,
            source: 'Ezana price store (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'nvda_rel',
            type: 'relative_performance',
            title: 'NVIDIA against semiconductors and the S&P 500',
            metric: 'relative return',
            unit: 'index',
            series: [
              { key: 'NVDA', label: 'NVIDIA', role: 'subject', points: NVDA_PRICE },
              { key: 'SMH', label: 'Semiconductor ETF', role: 'benchmark', points: SMH },
              { key: 'SPX', label: 'S&P 500', role: 'benchmark', points: SPX },
            ],
            source: 'Ezana price store (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'nvda_holders',
            type: 'bars',
            title: 'Largest institutional holders',
            metric: 'shares',
            unit: 'shares',
            rows: [
              { label: 'Vanguard', value: 2.1e9 },
              { label: 'BlackRock', value: 1.8e9 },
              { label: 'State Street', value: 0.95e9 },
            ],
          },
        ],
        panels: { technical: NVDA_TECH },
      }),
  },
  {
    key: 'msft-dcf',
    label: 'Microsoft DCF valuation',
    needsValuation: true,
    build: (valuation) =>
      runState({
        key: 'msft-dcf',
        question: "What is Microsoft's intrinsic value?",
        subject: { kind: 'company', id: 'MSFT', label: 'Microsoft' },
        domains: ['fundamentals'],
        intent: {
          family: 'valuation_vs_earnings',
          primary: 'financial_statement',
          objectives: ['financial_statement'],
        },
        headline: "Microsoft's intrinsic value depends mostly on how fast elevated capex fades.",
        summary:
          'The deterministic model values Microsoft on an unlevered DCF. The result is sensitive to the capex path and to the discount rate; the scenarios and the sensitivity grid show how much.',
        takeaways: [
          'Capex fade is the largest driver',
          'Terminal assumptions move the value materially',
        ],
        findings: [
          finding(
            'f1',
            'Capex intensity drives the valuation',
            'Holding capex at its current share of revenue cuts the value sharply versus a fade to the historical median.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Microsoft 10-K and 10-Q (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [
          metric('rev', 'Revenue, trailing twelve months', 281.7e9, 'USD', 'TTM to Sep 30, 2026'),
        ],
        visualizations: [
          {
            id: 'msft_range',
            type: 'range',
            title: 'Share price against its 52-week range',
            metric: 'price range',
            unit: 'USD',
            low: 385.58,
            high: 555.45,
            value: 492.1,
            lowLabel: '52-week low',
            highLabel: '52-week high',
            valueLabel: 'Last close',
            asOf: '2026-11-27',
            source: 'Ezana price store (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'msft_fcf',
            type: 'line',
            title: 'Free cash flow, trailing twelve months',
            metric: 'free cash flow',
            unit: 'USD',
            series: path(12, 60e9, 1.1e9, 2e9, Date.UTC(2023, 9, 1)).map((p, i) => ({
              x: `Q${(i % 4) + 1} ${2023 + Math.floor((i + 3) / 4)}`,
              y: p.y,
            })),
            source: 'SEC EDGAR (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'msft_price',
            type: 'line',
            title: 'Microsoft daily close',
            metric: 'price',
            unit: 'USD',
            series: path(40, 470, 0.3, 8),
          },
        ],
        panels: valuation ? { valuation } : {},
      }),
  },
  {
    /* Nov 29 repair: the screenshot regression case. The engine classifies this question as a
       deep investment memo (risk kind), which before the repair skipped the board and the
       composer entirely and rendered as a long document. Same illustrative model as msft-dcf,
       built by the real 6.6 engine with this question. */
    key: 'msft-dcf-memo',
    label: 'Microsoft DCF and capex sensitivity (memo run)',
    needsValuation: true,
    valuationQuestion:
      'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
    valuationTicker: 'MSFT',
    build: (valuation) =>
      runState({
        key: 'msft-dcf-memo',
        question:
          'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
        subject: { kind: 'company', id: 'MSFT', label: 'Microsoft' },
        domains: ['fundamentals', 'analyst_views'],
        depth: 'deep',
        intent: {
          family: 'valuation_vs_earnings',
          primary: 'financial_statement',
          objectives: ['financial_statement'],
        },
        headline: "Microsoft's modelled value rests on how fast elevated capex fades.",
        summary:
          'The deterministic DCF holds capex at its trailing share of revenue. The capex grid shows how much the value moves if that intensity stays high or fades; the market comparison is withheld because the price has no verified source.',
        takeaways: [
          'Capex intensity is the largest driver',
          'Terminal value is most of enterprise value',
        ],
        findings: [
          finding(
            'f1',
            'Capex intensity drives the valuation',
            'Holding capex at its trailing share of revenue lowers the value against a fade to the historical median (illustrative model).',
            ['e1'],
          ),
          finding(
            'f2',
            'Terminal value dominates',
            'About three quarters of enterprise value comes from the terminal period.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Company filings (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [
          metric('rev', 'Revenue, trailing twelve months', 281.7e9, 'USD', 'TTM to Sep 30, 2026'),
        ],
        visualizations: [],
        panels: valuation ? { valuation } : {},
        reportExtra: {
          format: 'investment_memo',
          memoKind: 'risk',
          centralQuestion: 'Does the cash Microsoft generates justify its capital spending?',
          executiveConclusion: {
            text: "Microsoft's modelled value rests on how fast elevated capex fades.",
            classification: 'interpretation',
            markers: ['e1'],
          },
          risks: [
            {
              id: 'r1',
              title: 'Capex stays elevated beyond the forecast window',
              priority: 'high',
              analysis: 'Illustrative fixture risk.',
              markers: ['e1'],
              monitor: 'Quarterly capex guidance',
            },
            {
              id: 'r2',
              title: 'AI demand normalizes before capacity is absorbed',
              priority: 'medium',
              analysis: 'Illustrative fixture risk.',
              markers: ['e1'],
              monitor: 'Azure growth',
            },
          ],
          sections: [],
        },
      }),
  },
  {
    /* Nov 29 universal repair: the same DCF question on a standard run, which builds no
       model. The board must say so under the Desk Summary, never show nothing. */
    key: 'msft-dcf-standard',
    label: 'Microsoft DCF question, standard run (no model)',
    build: () =>
      runState({
        key: 'msft-dcf-standard',
        question:
          'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
        subject: { kind: 'company', id: 'MSFT', label: 'Microsoft' },
        domains: ['fundamentals'],
        intent: {
          family: 'valuation_vs_earnings',
          primary: 'financial_statement',
          objectives: ['financial_statement'],
        },
        headline:
          'A discounted cash flow model needs Deep Research; the reported figures are below.',
        summary:
          'The standard run gathered the filed figures but did not build the valuation model.',
        takeaways: ['Model not built on a standard run'],
        findings: [
          finding('f1', 'Reported revenue', 'Revenue over the trailing twelve months (fixture).', [
            'e1',
          ]),
        ],
        evidence: [ev('e1', 'Company filings (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [
          metric('rev', 'Revenue, trailing twelve months', 281.7e9, 'USD', 'TTM to Sep 30, 2026'),
        ],
        visualizations: [],
      }),
  },
  {
    /* Nov 29 refinement: a valuation sensitivity question. The model is the same illustrative
       large-cap history run through the real 6.6 engine with this question, so the plan's
       margin sensitivity and the composer's part selection are exercised. */
    key: 'amzn-sensitivity',
    label: 'Amazon valuation sensitivity',
    needsValuation: true,
    valuationQuestion: "What happens to Amazon's valuation if margins improve?",
    valuationTicker: 'AMZN',
    build: (valuation) =>
      runState({
        key: 'amzn-sensitivity',
        question: "What happens to Amazon's valuation if margins improve?",
        subject: { kind: 'company', id: 'AMZN', label: 'Amazon' },
        domains: ['fundamentals'],
        intent: {
          family: 'valuation_vs_earnings',
          primary: 'financial_statement',
          objectives: ['financial_statement'],
        },
        headline:
          'Wider operating margins raise the modelled value sharply; the growth and margin grid shows by how much.',
        summary:
          'The deterministic model holds the other assumptions and moves the operating margin. Margin paths are model assumptions, not company guidance.',
        takeaways: ['Margin is the largest single driver', 'Assumptions, not forecasts'],
        findings: [
          finding(
            'f1',
            'Margin sensitivity is high',
            'Each margin point moves the modelled value materially (illustrative model).',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Company filings (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [
          metric('rev', 'Revenue, trailing twelve months', 281.7e9, 'USD', 'TTM to Sep 30, 2026'),
        ],
        visualizations: [],
        panels: valuation ? { valuation } : {},
      }),
  },
  {
    key: 'pltr-government',
    label: 'Palantir government exposure',
    build: () =>
      runState({
        key: 'pltr-government',
        question: 'How dependent is Palantir on government spending?',
        subject: { kind: 'company', id: 'PLTR', label: 'Palantir' },
        domains: ['government'],
        intent: {
          family: 'government_contracts',
          primary: 'exposure',
          objectives: ['exposure', 'trend'],
        },
        headline:
          'Federal contract obligations to Palantir rose to $1.34B in FY2026, but they are not revenue.',
        summary:
          'The contract warehouse shows obligations growing every year since FY2021. Obligations are funding commitments, not recognized revenue, and the award-level table is a partial sample, so no contract-to-revenue ratio is shown.',
        takeaways: ['FY2026 obligations $1.34B (warehouse)', 'Award-level coverage is partial'],
        findings: [
          finding(
            'f1',
            'Obligations have grown since FY2021',
            'Warehouse totals rose from $229M in FY2021 to $1.34B in FY2026.',
            ['e1'],
          ),
          finding(
            'f2',
            'No revenue ratio is published',
            'Obligations and recognized revenue are different measures, and award-level coverage is incomplete.',
            ['e1'],
          ),
        ],
        evidence: [
          ev(
            'e1',
            'Company contract history (production warehouse)',
            'USAspending warehouse',
            'government',
          ),
        ],
        metrics: [
          metric('fy26', 'Federal obligations, FY2026', 1340027631, 'USD', 'FY2026 (warehouse)'),
        ],
        visualizations: [
          {
            id: 'pltr_hist',
            type: 'line',
            title: 'Federal contract obligations by fiscal year',
            metric: 'obligations',
            unit: 'USD',
            source: 'company_contract_history (production, Nov 28 2026)',
            evidenceIds: ['e1'],
            series: [
              ['FY2017', 137539811],
              ['FY2018', 129270286],
              ['FY2019', 162931108],
              ['FY2020', 268594162],
              ['FY2021', 228912826],
              ['FY2022', 376769754],
              ['FY2023', 348059527],
              ['FY2024', 541197885],
              ['FY2025', 1020566209],
              ['FY2026', 1340027631],
            ].map(([x, y]) => ({ x, y })),
          },
          {
            id: 'pltr_agency',
            type: 'bars',
            title: 'FY2026 obligations by awarding agency',
            metric: 'agency obligations',
            unit: 'USD',
            rows: [
              { label: 'Department of Defense', value: 812e6 },
              { label: 'Department of Homeland Security', value: 168e6 },
              { label: 'Department of Health and Human Services', value: 121e6 },
              { label: 'Department of State', value: 64e6 },
            ],
            source: 'warehouse (fixture split)',
          },
          {
            id: 'pltr_alloc',
            type: 'allocation',
            title: 'FY2026 obligations by award type',
            metric: 'award type split',
            unit: 'USD',
            exclusive: true,
            total: 1340027631,
            parts: [
              { label: 'Definitive contracts', value: 598e6 },
              { label: 'Delivery orders', value: 471e6 },
              { label: 'BPA calls', value: 166e6 },
              { label: 'Purchase orders', value: 105027631 },
            ],
            source: 'warehouse (fixture split)',
            evidenceIds: ['e1'],
          },
          {
            id: 'pltr_share',
            type: 'donut',
            title: 'Share of contracts',
            parts: [
              { label: 'Defense', value: 60 },
              { label: 'AI programs', value: 55 },
            ],
          },
        ],
      }),
  },
  {
    key: 'ai-lobbying',
    label: 'AI regulation lobbying',
    build: () =>
      runState({
        key: 'ai-lobbying',
        question: 'Who is lobbying hardest on AI regulation?',
        domains: ['lobbying'],
        intent: { family: 'lobbying', primary: 'ranking', objectives: ['ranking', 'trend'] },
        headline: 'Large platform companies report the most AI-related lobbying spend this year.',
        summary:
          'Ranked by reported spend on filings that list AI issues (fixture data). Spend is reported per filing, not per issue, so totals overstate AI-specific effort.',
        takeaways: ['Spend is per filing, not per issue'],
        findings: [
          finding(
            'f1',
            'Spend is concentrated',
            'The top three filers account for most reported spend on AI-tagged filings.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Senate LDA filings (fixture)', 'Senate LDA', 'lobbying')],
        metrics: [metric('filers', 'Filers reporting AI issues', 214, 'count', '2026 Q1 to Q3')],
        visualizations: [
          {
            id: 'lob_rank',
            type: 'leaderboard',
            title: 'Reported lobbying spend on AI-tagged filings',
            metric: 'lobbying spend',
            unit: 'USD',
            rows: [
              { label: 'Meta Platforms', value: 18.2e6 },
              { label: 'Alphabet', value: 11.4e6 },
              { label: 'Microsoft', value: 7.9e6 },
              { label: 'Amazon', value: 7.1e6 },
              { label: 'OpenAI', value: 1.8e6 },
            ],
            source: 'Senate LDA (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'lob_trend',
            type: 'line',
            title: 'AI-tagged lobbying spend by quarter',
            metric: 'quarterly spend',
            unit: 'USD',
            series: [
              ['2025 Q1', 31e6],
              ['2025 Q2', 34e6],
              ['2025 Q3', 38e6],
              ['2025 Q4', 41e6],
              ['2026 Q1', 47e6],
              ['2026 Q2', 52e6],
              ['2026 Q3', 55e6],
            ].map(([x, y]) => ({ x, y })),
          },
          {
            id: 'lob_filings',
            type: 'table',
            evidenceIds: ['e1'],
            source: 'Fixture source',
            title: 'Largest AI-tagged filings',
            columns: [
              { key: 'filer', label: 'Filer' },
              { key: 'period', label: 'Period' },
              { key: 'amount', label: 'Reported', type: 'money', currency: 'USD' },
            ],
            rows: [
              { filer: 'Meta Platforms', period: '2026 Q3', amount: 6.4e6 },
              { filer: 'Alphabet', period: '2026 Q3', amount: 3.9e6 },
              { filer: 'Microsoft', period: '2026 Q3', amount: 2.7e6 },
            ],
          },
          {
            id: 'lob_price',
            type: 'line',
            title: 'Meta daily close',
            metric: 'price',
            unit: 'USD',
            series: path(30, 610, 0.5, 9),
          },
        ],
      }),
  },
  {
    key: 'aapl-ownership',
    label: 'Apple institutional ownership',
    build: () =>
      runState({
        key: 'aapl-ownership',
        question: 'How has institutional ownership of Apple changed?',
        subject: { kind: 'company', id: 'AAPL', label: 'Apple' },
        domains: ['institutional'],
        intent: {
          family: 'institutional_flows',
          primary: 'trend',
          objectives: ['trend', 'ranking'],
        },
        headline: 'Reported institutional holdings of Apple were broadly flat over four quarters.',
        summary:
          '13F filings report positions at quarter end, filed up to 45 days later; they omit short positions and non-US securities (fixture data).',
        takeaways: ['13F data lags by up to 45 days'],
        findings: [
          finding(
            'f1',
            'Holdings were flat',
            'Shares held by 13F filers moved within 2% over four quarters.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', '13F-HR filings (fixture)', 'SEC EDGAR', 'institutional')],
        metrics: [metric('holders', '13F filers holding Apple', 5184, 'count', 'Q3 2026')],
        visualizations: [
          {
            id: 'aapl_held',
            type: 'line',
            title: 'Shares held by 13F filers',
            metric: 'shares held',
            unit: 'shares',
            series: [
              ['Q4 2025', 9.31e9],
              ['Q1 2026', 9.36e9],
              ['Q2 2026', 9.28e9],
              ['Q3 2026', 9.33e9],
            ].map(([x, y]) => ({ x, y })),
          },
          {
            id: 'aapl_top',
            type: 'bars',
            title: 'Largest holders, Q3 2026',
            metric: 'position',
            unit: 'shares',
            rows: [
              { label: 'Vanguard Group', value: 1.33e9 },
              { label: 'BlackRock', value: 1.04e9 },
              { label: 'Berkshire Hathaway', value: 0.3e9 },
              { label: 'State Street', value: 0.59e9 },
            ],
          },
          {
            id: 'aapl_changes',
            type: 'table',
            evidenceIds: ['e1'],
            source: 'Fixture source',
            title: 'Largest position changes, Q3 2026',
            columns: [
              { key: 'filer', label: 'Filer' },
              { key: 'change', label: 'Change', type: 'number', unit: 'shares' },
            ],
            rows: [
              { filer: 'Norges Bank', change: 12.4e6 },
              { filer: 'Fidelity', change: -9.1e6 },
              { filer: 'Geode Capital', change: 5.2e6 },
            ],
          },
        ],
      }),
  },
  {
    key: 'rates-dollar',
    label: 'Interest rates and the dollar',
    build: () =>
      runState({
        key: 'rates-dollar',
        question: 'How are interest rates affecting the dollar?',
        domains: ['macro'],
        intent: { family: null, primary: 'causal', objectives: ['causal', 'trend'] },
        headline:
          'The dollar index and the US 2-year yield both fell in Q4; co-movement is not causation.',
        summary:
          'Shown as two aligned series in their own units (fixture data). A correlation over a short window does not establish that rates moved the dollar.',
        takeaways: ['Two aligned series, separate units'],
        findings: [
          finding(
            'f1',
            'Both series declined',
            'Yields and the dollar index fell together since September.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'FRED series (fixture)', 'FRED', 'macro')],
        metrics: [metric('dy2', 'US 2-year yield change', -0.41, 'pp')],
        visualizations: [
          {
            id: 'mac_y2',
            type: 'line',
            title: 'US 2-year Treasury yield',
            metric: '2y yield',
            unit: 'percent',
            series: path(60, 4.1, -0.007, 0.06),
          },
          {
            id: 'mac_dxy',
            type: 'line',
            title: 'Dollar index',
            metric: 'dollar index',
            unit: 'index',
            series: path(60, 106, -0.05, 0.7),
          },
          {
            id: 'mac_board',
            type: 'spark_table',
            title: 'Related rates and currencies',
            metric: 'rates board',
            rows: [
              {
                id: 'y10',
                label: 'US 10-year yield',
                sublabel: 'DGS10',
                unit: 'percent',
                points: path(60, 4.35, -0.004, 0.05),
              },
              {
                id: 'y30m',
                label: '30-year mortgage rate',
                sublabel: 'MORTGAGE30US',
                unit: 'percent',
                points: path(60, 6.9, -0.006, 0.04),
              },
              {
                id: 'eur',
                label: 'Euro in dollars',
                sublabel: 'DEXUSEU',
                unit: 'index',
                points: path(60, 1.071, 0.0006, 0.006),
              },
              {
                id: 'jpy',
                label: 'Yen per dollar',
                sublabel: 'DEXJPUS',
                unit: 'index',
                points: path(60, 151.2, -0.04, 0.6),
              },
            ],
            source: 'FRED series (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'mac_dual',
            type: 'line',
            title: 'Yield and dollar on one axis',
            metric: 'combined',
            seriesUnits: ['percent', 'index'],
            series: path(60, 50, 0, 1),
          },
        ],
      }),
  },
  {
    key: 'tsla-insiders',
    label: 'Tesla insider filings',
    build: () =>
      runState({
        key: 'tsla-insiders',
        question: 'How active were Tesla insiders in Form 4 filings and trades this quarter?',
        subject: { kind: 'company', id: 'TSLA', label: 'Tesla' },
        domains: ['institutional'],
        intent: { family: null, primary: 'trend', objectives: ['trend'] },
        headline:
          'Tesla insider filings clustered in two bursts, and reported sales far exceeded purchases.',
        summary:
          'Form 4 filings by day and insider purchase and sale values by month (fixture data). Filing counts are counts of documents, not of distinct people.',
        takeaways: ['Two filing bursts', 'Sales exceeded purchases every month'],
        findings: [
          finding(
            'f1',
            'Filings came in two bursts',
            'Most Form 4 filings landed in two short windows.',
            ['e1'],
          ),
          finding(
            'f2',
            'Sales exceeded purchases',
            'Reported sale values exceeded purchases in every month.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'SEC Form 4 (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [metric('f4', 'Form 4 filings', 41, 'count', 'Aug 31 to Nov 29, 2026')],
        visualizations: [
          {
            id: 'tsla_insider',
            type: 'mirrored_flow',
            title: 'Insider purchases and sales by month',
            metric: 'insider value',
            unit: 'USD',
            upLabel: 'Purchases',
            downLabel: 'Sales',
            series: [
              ['2026-06', 0, 41.2e6],
              ['2026-07', 1.1e6, 12.5e6],
              ['2026-08', 0, 96.3e6],
              ['2026-09', 0.4e6, 18.9e6],
              ['2026-10', 0, 33.0e6],
              ['2026-11', 2.3e6, 71.8e6],
            ].map(([x, up, down]) => ({ x, up, down })),
            source: 'SEC Form 4 (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'tsla_form4_days',
            type: 'calendar',
            title: 'Form 4 filings by day',
            metric: 'form 4 filings',
            unit: 'count',
            eventLabel: 'filings',
            days: TSLA_FORM4,
            source: 'SEC EDGAR (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'tsla_feed',
            type: 'feed',
            title: 'Latest insider transactions',
            metric: 'insider transactions',
            unit: 'USD',
            asOf: '2026-11-29T16:00:00Z',
            items: [
              [
                'f1',
                '2026-11-26T21:04:00Z',
                'Sale',
                'Chief financial officer',
                'Form 4, 10b5-1 plan',
                18.4e6,
                'out',
              ],
              ['f2', '2026-11-25T20:41:00Z', 'Sale', 'Director', 'Form 4', 6.2e6, 'out'],
              [
                'f3',
                '2026-11-21T22:10:00Z',
                'Purchase',
                'Director',
                'Form 4, open market',
                1.3e6,
                'in',
              ],
              [
                'f4',
                '2026-11-18T21:55:00Z',
                'Sale',
                'Chief executive officer',
                'Form 4, 10b5-1 plan',
                31.7e6,
                'out',
              ],
              [
                'f5',
                '2026-11-12T20:30:00Z',
                'Option exercise',
                'General counsel',
                'Form 4',
                2.1e6,
                null,
              ],
              [
                'f6',
                '2026-11-04T21:12:00Z',
                'Purchase',
                'Director',
                'Form 4, open market',
                1.0e6,
                'in',
              ],
            ].map(([id, x, kind, title, detail, amount, direction]) => ({
              id,
              x,
              kind,
              title,
              detail,
              amount,
              direction,
            })),
            source: 'SEC Form 4 (fixture)',
            evidenceIds: ['e1'],
          },
        ],
      }),
  },
  {
    key: 'eth-network',
    label: 'Ethereum network',
    build: () =>
      runState({
        key: 'eth-network',
        question:
          'How busy is the Ethereum network right now: gas, staking yield and the latest blocks and transfers?',
        subject: { kind: 'asset', id: 'ETH', label: 'Ethereum' },
        domains: ['crypto'],
        intent: { family: null, primary: 'trend', objectives: ['trend'] },
        headline:
          'Ethereum gas sits in the low band of its 30-day range while staking still yields about 3.1%.',
        summary:
          'Gas price against its stated 30-day range, the staking yield, the latest blocks and the largest transfers (fixture data shaped like a chain data source). Gas is in gwei; the gauge scale is the stated 30-day low and high, not a guess.',
        takeaways: ['Gas in the low band', 'Staking yield near 3.1%'],
        findings: [
          finding(
            'f1',
            'Gas is cheap against its month',
            'The base fee sits in the low band of its 30-day range.',
            ['e1'],
          ),
          finding(
            'f2',
            'Staking yield is steady',
            'The staking yield has held between 3.0% and 3.3% for two months.',
            ['e1'],
          ),
        ],
        evidence: [
          ev('e1', 'Chain data (fixture)', 'Ethereum node and beacon chain (fixture)', 'market'),
        ],
        metrics: [metric('m1', 'Base fee', 9.4, 'gwei', 'Nov 29, 2026 16:00 UTC')],
        visualizations: [
          {
            id: 'eth_gas',
            type: 'gauge',
            title: 'Gas price against its 30-day range',
            metric: 'gas price',
            unit: 'gwei',
            label: 'Base fee',
            value: 9.4,
            min: 4.1,
            max: 61.0,
            bands: [
              { to: 15, label: 'Low', tone: 'good' },
              { to: 35, label: 'Normal', tone: null },
              { to: 61, label: 'High', tone: 'bad' },
            ],
            asOf: '2026-11-29',
            source: 'Ethereum node (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'eth_stake',
            type: 'yield',
            title: 'Staking yield',
            metric: 'staking yield',
            unit: 'ETH',
            rateLabel: 'Staking APR',
            rate: 3.12,
            amount: 32,
            amountLabel: 'One validator',
            accrued: 0.214,
            lastDate: '2026-11-01',
            nextDate: '2026-12-01',
            asOf: '2026-11-29',
            history: path(60, 3.2, -0.001, 0.05),
            source: 'Beacon chain (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'eth_blocks',
            type: 'block_stream',
            title: 'Latest blocks',
            metric: 'blocks',
            unit: 'count',
            sizeLabel: 'Transactions',
            asOf: '2026-11-29T16:00:00Z',
            items: Array.from({ length: 8 }, (_, i) => ({
              id: `#${24190412 - i}`,
              label: `#${24190412 - i}`,
              x: new Date(Date.parse('2026-11-29T15:59:48Z') - i * 12000).toISOString(),
              size: 140 + Math.round(90 * Math.abs(Math.sin(i * 1.7))),
              detail: `Gas used ${(48 + 30 * Math.abs(Math.cos(i))).toFixed(0)}% of limit`,
            })),
            source: 'Ethereum node (fixture)',
            evidenceIds: ['e1'],
          },
          {
            id: 'eth_feed',
            type: 'live_feed',
            title: 'Largest transfers',
            metric: 'transfers',
            unit: 'ETH',
            asOf: '2026-11-29T16:00:00Z',
            live: true,
            freshMinutes: 15,
            items: [
              [
                't1',
                '2026-11-29T15:57:10Z',
                'Exchange inflow',
                'Wallet to exchange',
                'Block #24190397',
                4200,
                'in',
              ],
              [
                't2',
                '2026-11-29T15:51:02Z',
                'Exchange outflow',
                'Exchange to wallet',
                'Block #24190366',
                6100,
                'out',
              ],
              [
                't3',
                '2026-11-29T15:44:30Z',
                'Staking deposit',
                'Deposit contract',
                'Block #24190333',
                1600,
                null,
              ],
              [
                't4',
                '2026-11-29T15:38:05Z',
                'Exchange inflow',
                'Wallet to exchange',
                'Block #24190301',
                2950,
                'in',
              ],
              [
                't5',
                '2026-11-29T15:20:41Z',
                'Exchange outflow',
                'Exchange to wallet',
                'Block #24190214',
                3800,
                'out',
              ],
            ].map(([id, x, kind, title, detail, amount, direction]) => ({
              id,
              x,
              kind,
              title,
              detail,
              amount,
              direction,
            })),
            source: 'Ethereum node (fixture)',
            evidenceIds: ['e1'],
          },
        ],
      }),
  },
  {
    key: 'nvda-succession',
    label: 'Leadership succession',
    build: () =>
      runState({
        key: 'nvda-succession',
        question: "Who could replace NVIDIA's CEO?",
        subject: { kind: 'company', id: 'NVDA', label: 'NVIDIA' },
        domains: ['leadership'],
        intent: { family: null, primary: 'event_driven', objectives: ['event_driven'] },
        headline:
          'NVIDIA has not named a successor; the public record lists its senior executives only.',
        summary:
          'No company disclosure names a successor (fixture data). No probability is shown because no reliable market observation exists for this question.',
        takeaways: ['No named successor', 'No candidate probabilities'],
        findings: [
          finding(
            'f1',
            'No disclosed succession plan',
            'Proxy statements describe board oversight of succession without naming candidates.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'DEF 14A proxy statement (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [],
        visualizations: [
          {
            id: 'lead_exec',
            type: 'table',
            evidenceIds: ['e1'],
            source: 'Fixture source',
            title: 'Named executive officers',
            columns: [
              { key: 'name', label: 'Name' },
              { key: 'role', label: 'Role' },
              { key: 'since', label: 'In role since' },
            ],
            rows: [
              { name: 'Executive A', role: 'Chief Financial Officer', since: '2013' },
              { name: 'Executive B', role: 'EVP, Operations', since: '2009' },
            ],
          },
        ],
      }),
  },
  {
    /* Nov 29 repair: two more research families for the cross-query matrix. Illustrative
       figures, labelled as fixtures. */
    key: 'aapl-supply-chain',
    label: 'Apple supply-chain risk',
    build: () =>
      runState({
        key: 'aapl-supply-chain',
        question: 'What are the supply chain risks for Apple?',
        subject: { kind: 'company', id: 'AAPL', label: 'Apple' },
        domains: ['supply_chain', 'filings'],
        intent: {
          family: null,
          primary: 'risk_assessment',
          objectives: ['risk_assessment', 'exposure'],
        },
        headline:
          'Apple reports concentrated final assembly in a few countries; the 10-K names this as a risk.',
        summary:
          'Risk factors in the annual report describe reliance on outsourcing partners in Asia and single-source components (fixture data). Supplier shares below are illustrative.',
        takeaways: ['Assembly concentration is disclosed', 'Supplier shares are illustrative'],
        findings: [
          finding(
            'f1',
            'Assembly is concentrated',
            'The 10-K says substantially all manufacturing is performed by outsourcing partners, primarily in Asia.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Form 10-K risk factors (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [
          metric('sup', 'Suppliers on the published list', 187, 'count', 'FY2025 (fixture)'),
        ],
        visualizations: [
          {
            id: 'aapl_sup_geo',
            type: 'bars',
            title: 'Supplier facilities by country (illustrative)',
            metric: 'facilities',
            unit: 'count',
            evidenceIds: ['e1'],
            source: 'Supplier list (fixture)',
            rows: [
              { label: 'China', value: 155 },
              { label: 'Japan', value: 64 },
              { label: 'United States', value: 52 },
              { label: 'Taiwan', value: 47 },
              { label: 'Vietnam', value: 28 },
            ],
          },
        ],
      }),
  },
  {
    key: 'geo-exposure',
    label: 'Geopolitical macro exposure',
    build: () =>
      runState({
        key: 'geo-exposure',
        question: 'Which countries is the semiconductor sector most exposed to geopolitically?',
        domains: ['macro', 'trade'],
        intent: {
          family: null,
          primary: 'macro_vulnerability',
          objectives: ['macro_vulnerability', 'ranking'],
        },
        headline:
          'Semiconductor revenue and capacity concentrate in Taiwan, China and South Korea.',
        summary:
          'Exposure is read from reported revenue by region and fab capacity shares (fixture data). Shares are illustrative.',
        takeaways: ['Capacity concentration', 'Illustrative shares'],
        findings: [
          finding(
            'f1',
            'Capacity is concentrated',
            'Most leading-edge capacity sits in Taiwan (fixture).',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', 'Industry capacity survey (fixture)', 'Fixture source', 'macro')],
        metrics: [],
        visualizations: [
          {
            id: 'geo_cap',
            type: 'bars',
            title: 'Share of leading-edge capacity (illustrative)',
            metric: 'share',
            unit: '%',
            evidenceIds: ['e1'],
            source: 'Fixture source',
            rows: [
              { label: 'Taiwan', value: 62 },
              { label: 'South Korea', value: 18 },
              { label: 'United States', value: 9 },
              { label: 'China', value: 7 },
            ],
          },
        ],
      }),
  },
  {
    key: 'megacap-compare',
    label: 'Microsoft, Alphabet and Amazon',
    build: () =>
      runState({
        key: 'megacap-compare',
        question: 'Compare Microsoft, Alphabet and Amazon as investments.',
        domains: ['fundamentals'],
        intent: {
          family: null,
          primary: 'relative_performance',
          objectives: ['relative_performance'],
        },
        headline: 'Microsoft has the highest margins, Amazon the fastest absolute revenue growth.',
        summary:
          'Compared on aligned trailing twelve-month periods to Sep 30 2026 (fixture data). No recommendation is made.',
        takeaways: ['Aligned TTM periods', 'Findings, not advice'],
        findings: [
          finding(
            'f1',
            'Margins differ widely',
            'Operating margin ranges from about 11% to 45% across the three.',
            ['e1'],
          ),
        ],
        evidence: [ev('e1', '10-Q filings (fixture)', 'SEC EDGAR', 'filings')],
        metrics: [],
        visualizations: [
          {
            id: 'cmp_margin',
            type: 'bars',
            title: 'Operating margin, TTM',
            metric: 'operating margin',
            unit: 'percent',
            rows: [
              { label: 'Microsoft', value: 45.4 },
              { label: 'Alphabet', value: 32.1 },
              { label: 'Amazon', value: 11.2 },
            ],
          },
          {
            id: 'cmp_growth',
            type: 'bars',
            title: 'Revenue growth, TTM',
            metric: 'revenue growth',
            unit: 'percent',
            rows: [
              { label: 'Microsoft', value: 15.1 },
              { label: 'Alphabet', value: 13.4 },
              { label: 'Amazon', value: 10.9 },
            ],
          },
          {
            id: 'cmp_table',
            type: 'table',
            evidenceIds: ['e1'],
            source: 'Fixture source',
            title: 'Peer comparison, TTM to Sep 30 2026',
            columns: [
              { key: 'co', label: 'Company' },
              { key: 'rev', label: 'Revenue', type: 'money', currency: 'USD' },
              { key: 'fcf', label: 'Free cash flow', type: 'money', currency: 'USD' },
            ],
            rows: [
              { co: 'Microsoft', rev: 281.7e9, fcf: 71e9 },
              { co: 'Alphabet', rev: 371e9, fcf: 72e9 },
              { co: 'Amazon', rev: 670e9, fcf: 48e9 },
            ],
          },
          {
            id: 'cmp_scatter',
            type: 'scatter',
            title: 'Valuation versus growth',
            series: [
              { x: 15.1, y: 33 },
              { x: 13.4, y: 24 },
              { x: 10.9, y: 38 },
            ],
          },
        ],
      }),
  },
];

export const fixtureByKey = (k) => DASHBOARD_FIXTURES.find((f) => f.key === k) || null;

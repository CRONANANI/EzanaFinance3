/**
 * Side-widget catalyst analysis (Nov 30 2026).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-catalysts.mjs
 *
 * Every price series and event below is SYNTHETIC test data, labelled as such, built to exercise
 * one rule each. The Disney regression uses the question and the page state the founder saw
 * (DIS, 3M, +19.96%) and checks structure and honesty, never specific real-world catalysts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  wantsCatalysts,
  parseWindow,
  statedReturn,
  requestedCount,
  pageHint,
} from '../src/lib/sonar/catalysts/intent.js';
import {
  buildCatalystAnalysis,
  windowCloses,
  reactionWindow,
  nameTokens,
  mentionsCompany,
} from '../src/lib/sonar/catalysts/analysis.js';
import { buildCatalystPanel } from '../src/lib/sonar/engine/catalyst-panel.js';
import { relevantView, askedDomains } from '../src/lib/sonar/companion/relevance.js';
import { mergeContext, composeQuestion } from '../src/lib/sonar/companion/page-context.js';
import { viewFromResearch } from '../src/lib/sonar/companion/view.js';

const NOW = new Date('2026-11-30T15:00:00Z');
const DIS_Q =
  'give me three catalysts as to why disney shares have risen 19.96% in the past 3 months';

/* SYNTHETIC: weekday closes from Aug 24 to Nov 27, flat drift, with chosen jumps. */
function sessions(from, to) {
  const out = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function synth(start, jumps = {}, drift = 0) {
  let p = start;
  return sessions('2026-08-24', '2026-11-27').map((date) => {
    p *= 1 + drift + (jumps[date] || 0);
    return { date, close: Number(p.toFixed(4)) };
  });
}

test('intent: catalyst questions, count, stated return, window', () => {
  assert.equal(wantsCatalysts(DIS_Q), true);
  assert.equal(wantsCatalysts('Why did NVDA fall this week?'), true);
  assert.equal(wantsCatalysts('What moved MSFT stock today'), true);
  assert.equal(wantsCatalysts('Is DIS overbought on RSI?'), false);
  assert.equal(wantsCatalysts('Summarize Disney 10-K risk factors'), false);
  assert.equal(requestedCount(DIS_Q), 3);
  assert.equal(requestedCount('two drivers behind AAPL rally'), 2);
  assert.equal(statedReturn(DIS_Q), 0.1996);
  assert.equal(statedReturn('why did TSLA drop 8% this week'), -0.08);
  const w = parseWindow(DIS_Q, NOW);
  assert.equal(w.to, '2026-11-30');
  assert.equal(w.from, '2026-08-30');
  assert.equal(w.source, 'question');
  const hinted = `${DIS_Q} [Page: DIS 3M window from 2026-08-27, displayed +19.96%]`;
  assert.deepEqual(
    { from: parseWindow(hinted, NOW).from, source: parseWindow(hinted, NOW).source },
    { from: '2026-08-27', source: 'page' },
  );
  assert.equal(statedReturn(hinted), 0.1996);
  assert.equal(parseWindow('why did it rise', NOW).source, 'default');
});

test('analysis: window return from closes, start on or before the window start', () => {
  const bars = synth(100, { '2026-09-01': 0.1 });
  const w = windowCloses(bars, '2026-08-30', '2026-11-30');
  assert.equal(w.start.date, '2026-08-28');
  assert.equal(w.end.date, '2026-11-27');
  assert.ok(Math.abs(w.return - 0.1) < 1e-9);
  const rw = reactionWindow(bars, '2026-11-04');
  assert.deepEqual(rw, { from: '2026-11-03', to: '2026-11-05' });
});

test('analysis: ranks dated events by excess reaction, labels strength, cites sources', () => {
  /* SYNTHETIC: earnings on Nov 13 (+6% next session), 8-K Oct 15 (+2.5%), news Sep 10 (+1.2%),
     an off-direction news day, and an unexplained jump on Oct 1. SPY flat. */
  const bars = synth(100, {
    '2026-11-16': 0.06,
    '2026-10-16': 0.025,
    '2026-09-11': 0.012,
    '2026-10-01': 0.03,
    '2026-10-21': -0.02,
  });
  const spy = synth(500, {}, 0);
  const r = buildCatalystAnalysis({
    ticker: 'TEST',
    company: 'Testco Holdings Inc',
    window: { from: '2026-08-30', to: '2026-11-30', label: '3 months' },
    bars,
    benchmarkBars: spy,
    earnings: [
      {
        date: '2026-11-13',
        epsActual: 1.2,
        epsEstimated: 1.0,
        revenueActual: 5e9,
        revenueEstimated: 4.8e9,
      },
    ],
    filings: [{ form: '8-K', date: '2026-10-15', url: 'https://www.sec.gov/x' }],
    news: [
      {
        date: '2026-09-10',
        title: 'Testco signs a new distribution deal',
        publisher: 'Wire',
        url: 'https://n/1',
      },
      { date: '2026-10-20', title: 'Testco faces a probe', publisher: 'Wire' },
      { date: '2026-10-05', title: 'Unrelated company news', publisher: 'Wire' },
    ],
    count: 3,
    coverage: { newsFrom: '2026-08-01' },
  });
  assert.equal(r.status, 'ok');
  assert.equal(r.catalysts.length, 3);
  assert.equal(r.catalysts[0].kind, 'earnings');
  assert.equal(r.catalysts[0].strength, 'Strong');
  assert.match(r.catalysts[0].title, /beat/);
  assert.equal(r.catalysts[1].kind, 'filing');
  assert.equal(r.catalysts[2].kind, 'news');
  assert.equal(r.catalysts[2].strength, 'Tentative');
  for (const c of r.catalysts) {
    assert.ok(c.observed.length && c.marketReaction && c.interpretation);
    assert.ok(c.sourceIds.every((id) => r.sources.some((s) => s.id === id)));
    assert.doesNotMatch(c.interpretation, /\bcaused\b(?! the move;)/);
  }
  /* The off-direction day is reported as offsetting, not as a catalyst. */
  assert.ok(r.offsetting.some((o) => o.date === '2026-10-20'));
  /* The unexplained jump is reported, never promoted. */
  assert.ok(r.unexplained.some((u) => u.date === '2026-10-01'));
  assert.ok(!r.catalysts.some((c) => c.date === '2026-10-01'));
  assert.ok(r.doesNotProve.some((d) => /no dated event/.test(d)));
  assert.equal(r.markers.length, 3);
  assert.doesNotMatch(JSON.stringify(r), /\u2014/);
});

test('analysis: no events means no catalysts, and the answer says so', () => {
  const r = buildCatalystAnalysis({
    ticker: 'TEST',
    company: 'Testco',
    window: { from: '2026-08-30', to: '2026-11-30' },
    bars: synth(100, { '2026-10-01': 0.05 }),
    benchmarkBars: synth(500),
    count: 3,
  });
  assert.equal(r.catalysts.length, 0);
  assert.match(r.answer, /no catalyst is named/);
  assert.ok(r.limitations.some((l) => /Fewer than 3/.test(l)));
});

test('analysis: a market-wide rally is called one', () => {
  const r = buildCatalystAnalysis({
    ticker: 'TEST',
    company: 'Testco',
    window: { from: '2026-08-30', to: '2026-11-30' },
    bars: synth(100, {}, 0.0015),
    benchmarkBars: synth(500, {}, 0.0014),
    count: 3,
  });
  assert.equal(r.marketWide, true);
  assert.match(r.answer, /broad market/);
});

test('analysis: stated return reconciled; unavailable without closes', () => {
  const bars = synth(100, { '2026-11-02': 0.177 });
  const r = buildCatalystAnalysis({
    ticker: 'DIS',
    company: 'The Walt Disney Company',
    window: { from: '2026-08-27', to: '2026-11-30' },
    statedReturn: 0.1996,
    bars,
    count: 3,
  });
  assert.equal(r.stated.agrees, false);
  assert.match(r.stated.note, /live or intraday/);
  const none = buildCatalystAnalysis({
    ticker: 'DIS',
    window: { from: '2026-08-27', to: '2026-11-30' },
    bars: [],
  });
  assert.equal(none.status, 'unavailable');
});

test('news matching: headlines must name the company', () => {
  const t = nameTokens('The Walt Disney Company', 'DIS');
  assert.deepEqual(t.brand, ['Disney']);
  assert.equal(mentionsCompany('Disney Taps Adobe as AI partner', t), true);
  assert.equal(mentionsCompany('Chipotle creates hoodie for movies', t), false);
  assert.equal(mentionsCompany('Royal Caribbean guests face checks', t), false);
  assert.equal(mentionsCompany('Why DIS stock is up', t), true);
});

test('Disney regression: the panel is honest about what it cannot see', async () => {
  /* SYNTHETIC closes shaped like the page (start near 106.8, end near 128.1); no earnings key,
     no 8-Ks, news only from Oct 2 (the stored coverage the founder's account had). */
  const bars = synth(106.82, { '2026-11-04': 0.04, '2026-11-18': 0.045 }, 0.0011);
  const fakeAdmin = {
    from: () => {
      const q = {
        select: () => q,
        overlaps: () => q,
        gte: () => q,
        lte: () => q,
        eq: () => q,
        ilike: () => q,
        order: () => q,
        limit: () => Promise.resolve({ data: [{ published_utc: '2026-10-02T12:00:00Z' }] }),
      };
      return q;
    },
  };
  const q = `DIS: ${DIS_Q} [Page: DIS 3M window from 2026-08-27, displayed +19.96%]`;
  const p = await buildCatalystPanel({
    question: q,
    ticker: 'DIS',
    company: 'The Walt Disney Company',
    now: NOW,
    admin: fakeAdmin,
    getOhlcv: async (t) =>
      t === 'SPY' ? { bars: synth(500, {}, 0.0004), source: 'test' } : { bars, source: 'test' },
    getEarnings: async () => [],
    ms: 2000,
  });
  assert.equal(p.status, 'ok');
  const s = p.section;
  assert.equal(s.window.from <= '2026-08-27', true);
  assert.equal(s.windowSource, 'page');
  assert.ok(s.catalysts.length <= 3);
  /* With no dated events available, nothing is named as a catalyst. */
  assert.equal(s.catalysts.length, 0);
  assert.ok(s.limitations.some((l) => /begins 2026-10-02/.test(l)));
  assert.ok(s.limitations.some((l) => /Earnings results/.test(l)));
  assert.ok(s.limitations.some((l) => /8-K/.test(l)));
  assert.ok(s.unexplained.length >= 1);
  assert.equal(
    s.followUps.every((f) => /DIS/.test(f)),
    true,
  );
});

test('widget relevance: a stock-move answer hides capex tiles and the congress chart', () => {
  const view = {
    question: `DIS: ${DIS_Q}`,
    metrics: [
      { id: 'capex', label: 'Capex' },
      { id: 'fcf', label: 'Free cash flow' },
      { id: 'ret_3m', label: '3M return' },
    ],
    visuals: [
      { id: 'congress_trades_by_month', title: 'Congressional purchases and sales by month' },
      { id: 'price_history', title: 'DIS price performance' },
    ],
  };
  const r = relevantView(view, view.question);
  assert.deepEqual(
    r.metrics.map((m) => m.id),
    ['ret_3m'],
  );
  assert.deepEqual(
    r.visuals.map((v) => v.id),
    ['price_history'],
  );
  assert.equal(r.suppressed, 3);
  assert.ok(askedDomains('Which senators traded DIS?').has('congress'));
  const cong = relevantView({ ...view, question: 'Which members of Congress traded DIS?' });
  assert.ok(cong.visuals.some((v) => v.id === 'congress_trades_by_month'));
  /* A catalyst analysis replaces the generic cards entirely. */
  const withCat = relevantView({ ...view, catalysts: { status: 'ok' } }, view.question);
  assert.equal(withCat.metrics.length + withCat.visuals.length, 0);
  assert.equal(
    viewFromResearch({ status: 'done', panels: { catalysts: { status: 'ok' } } }).catalysts.status,
    'ok',
  );
});

test('page context: window travels with its own company only', () => {
  const route = {
    workspace: 'personal',
    pageType: 'company',
    entity: { type: 'security', id: 'DIS', symbol: 'DIS' },
  };
  const ctx = mergeContext(route, {
    pageType: 'company',
    entity: { type: 'security', id: 'DIS', symbol: 'DIS' },
    view: { timeframe: '3M', from: '2026-08-27', displayedReturn: 19.96 },
  });
  assert.equal(ctx.view.symbol, 'DIS');
  const q = composeQuestion(DIS_Q, ctx);
  assert.match(q, /^DIS: /);
  assert.match(q, /\[Page: DIS 3M window from 2026-08-27, displayed \+19\.96%\]$/);
  /* A non-catalyst question gets no hint. */
  assert.doesNotMatch(composeQuestion('Summarize the latest 10-K', ctx), /\[Page:/);
  /* Navigated to AAPL: the DIS window must not leak. */
  const aapl = mergeContext(route, {
    pageType: 'company',
    entity: { type: 'security', id: 'AAPL', symbol: 'AAPL' },
    view: null,
  });
  assert.equal(aapl.view, null);
  assert.doesNotMatch(composeQuestion('why has it risen?', aapl), /\[Page:/);
  /* The reader removed the company chip: no hint either. */
  assert.doesNotMatch(composeQuestion(DIS_Q, ctx, ['entity']), /\[Page:/);
  assert.equal(pageHint(null, 'DIS'), '');
});

test('widget UI wiring: catalyst answer replaces generic cards, sources collapse', () => {
  const r = fs.readFileSync('src/components/sonar/companion/SonarCompanionRenderer.jsx', 'utf8');
  assert.match(r, /CompanionCatalystAnswer/);
  assert.match(r, /relevantView\(forMode/);
  /* Dec 27 2026: other answers draw through one component, which folds its sources. */
  assert.match(r, /<ResearchAnswer/);
  assert.match(
    fs.readFileSync('src/components/sonar/answer/ResearchAnswer.jsx', 'utf8'),
    /<Disclosure[\s\S]*Sources/,
  );
  assert.match(r, /LoadingStages/);
  const c = fs.readFileSync('src/components/sonar/companion/CompanionCatalystAnswer.jsx', 'utf8');
  for (const s of [
    'What the evidence does not prove',
    'Open in Full Sonar',
    'aria-expanded',
    /* Jan 2 2027 (owner): every line over time is the shared chart, which has the shared fill and can be read. */
    '<SonarTimeSeries',
  ])
    assert.ok(c.includes(s), s);
  assert.match(
    fs.readFileSync('src/components/sonar/charts/SonarTimeSeries.jsx', 'utf8'),
    /fillStops\(/,
  );
  const css = fs.readFileSync('src/components/sonar/companion/sonar-companion.css', 'utf8');
  const block = css.slice(css.indexOf('catalyst answer (Nov 30 2026)'));
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b/i);
  const page = fs.readFileSync('src/app/(dashboard)/company-research/page.js', 'utf8');
  assert.match(page, /useSonarPageContext\(/);
  const eng = fs.readFileSync('src/lib/sonar/engine/engine.js', 'utf8');
  assert.match(eng, /source: 'catalysts'/);
});

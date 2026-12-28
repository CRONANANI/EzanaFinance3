/**
 * The widget's answer layouts: which components an answer gets, that every figure is the
 * payload's own, and that nothing unknown, missing or gated is drawn. No model, no network.
 *   npm run test:sonar-answer-dashboard
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COMPONENT_TYPES,
  axisEnd,
  barsOf,
  compactVisual,
  drawable,
  portfolioDashboard,
  researchDashboard,
  technicalComponent,
} from '../src/lib/sonar/presentation/answer-dashboard.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { PORTFOLIOS, REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';
import { ANSWER_FIXTURES } from '../src/lib/sonar/dev/answer-fixtures.js';
import { PORTFOLIO_SCENARIOS } from '../src/lib/sonar/portfolio/scenarios.js';
import { forMode, viewFromResearch } from '../src/lib/sonar/companion/view.js';
import { relevantView } from '../src/lib/sonar/companion/relevance.js';
import { answerContext } from '../src/lib/sonar/companion/page-context.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ask = (q, acc = REFERENCE(), opts = {}) => runSynthetic(q, acc, opts).payload;
const CONC = 'How concentrated is my portfolio by sector?';
const view = (id) => {
  const v = viewFromResearch(ANSWER_FIXTURES[id]());
  return relevantView(forMode(v, 'compact'), v.question);
};

test('a concentration answer is the reference layout, from its own figures', () => {
  const p = ask(CONC);
  const d = portfolioDashboard(p);
  assert.equal(d.category, 'Portfolio intelligence');
  assert.equal(d.title, 'Portfolio concentration');
  const top = p.concentration.sectors.find((s) => s.sector === p.book.topSector);
  assert.equal(d.primary.type, 'share');
  assert.equal(d.primary.value, top.weight);
  assert.deepEqual(
    d.kpis.items.slice(0, 4).map((k) => k.id),
    ['largest', 'top5', 'effective', 'beta'],
  );
  for (const k of d.kpis.items)
    assert.equal(k.text, p.metrics.find((m) => m.id === k.id).text, 'unchanged by the layout');
  assert.ok(!d.kpis.items.some((k) => k.id === 'sector'), 'not said twice');
  assert.equal(d.drawn.holdings.type, 'bars');
  assert.equal(d.drawn.risk.type, 'pairs');
  assert.ok(d.insight && !/\d/.test(d.insight), 'the insight repeats no figure');
  assert.deepEqual(
    d.actions.map((a) => a.question),
    p.actions.map((a) => a.question),
    'the eligible follow-ups, word for word',
  );
});

test('no reference figure is written into the code', () => {
  for (const f of [
    'src/lib/sonar/presentation/answer-dashboard.js',
    'src/components/sonar/answer/AnswerParts.jsx',
    'src/components/sonar/portfolio/PortfolioAnswer.jsx',
  ])
    assert.doesNotMatch(read(f), /ORCL|62\.6|69\.8|1\.54|17\.2/, f);
});

test('a list that stops short says how many there are, and its axis holds every bar', () => {
  const d = portfolioDashboard(ask(CONC));
  const h = d.drawn.holdings;
  assert.ok(h.shown < h.total);
  assert.ok(h.rows.every((r) => Math.abs(r.value) <= h.end));
  assert.equal(axisEnd([0.172]), 0.2);
  assert.equal(axisEnd([0.36]), 0.5);
  assert.equal(axisEnd([null, 0]), null);
  assert.match(read('src/components/sonar/answer/AnswerParts.jsx'), /Bars share one scale/);
});

test('a missing figure is left out, never drawn as zero', () => {
  const b = barsOf({
    id: 'x',
    title: 'X',
    rows: [
      { label: 'A', value: 2, text: '2' },
      { label: 'B', value: null, text: 'N/A' },
    ],
  });
  assert.equal(b.rows.length, 1);
  assert.equal(barsOf({ id: 'x', title: 'X', rows: [] }), null);
  const c = compactVisual({
    id: 'c',
    type: 'timeline',
    title: 'C',
    series: [
      { x: '1', buys: 3, sells: null },
      { x: '2', buys: 0, sells: 1 },
    ],
  });
  assert.deepEqual(c.columns[0].values, [3, null]);
  assert.deepEqual(c.columns[1].values, [0, 1]);
  assert.equal(compactVisual({ id: 'l', type: 'line', series: [{ x: '1', y: null }] }), null);
});

test('a negative share of risk keeps its sign and its own side of the axis', () => {
  const p = structuredClone(ask(CONC));
  p.risk.holdings[2].riskShare = -0.04;
  const r = portfolioDashboard(p).drawn.risk;
  assert.equal(r.diverging, true);
  const row = r.rows.find((x) => x.b < 0);
  assert.equal(row.bText, '-4.0%');
  assert.match(r.note, /below zero lowered the measured variance/);
});

test('every kind of portfolio answer lays out, for every account', () => {
  const accounts = { reference: REFERENCE, ...PORTFOLIOS };
  for (const [name, make] of Object.entries(accounts))
    for (const s of PORTFOLIO_SCENARIOS) {
      const base = ask(CONC, make());
      if (base.status !== 'ok') continue;
      const p = { ...base, scenario: { ...base.scenario, primary: s.id } };
      const d = portfolioDashboard(p);
      assert.ok(d.title && d.conclusion, `${name}: ${s.id}`);
      for (const c of [d.primary, d.kpis, ...Object.values(d.drawn)].filter(Boolean))
        assert.ok(drawable(c), `${name}: ${s.id}: ${c.type}`);
      assert.doesNotMatch(JSON.stringify(d), /NaN|Infinity|undefined/);
    }
});

test('a plan without holding-level risk gets no risk picture', () => {
  const d = portfolioDashboard(ask(CONC, REFERENCE(), { risk: false }));
  assert.equal(d.drawn.risk, null);
  assert.equal(d.insight, null);
});

test('a stored answer from an older version still lays out', () => {
  const p = structuredClone(ask(CONC));
  for (const k of ['parts', 'unsupported', 'inside', 'riskLead', 'actions']) delete p[k];
  delete p.scenario.objective;
  p.metrics = p.metrics.filter((m) => m.id !== 'top5');
  const d = portfolioDashboard(p);
  assert.ok(d.primary && d.kpis);
  assert.deepEqual(d.actions, []);
});

test('a component type that is not ours is not drawn', () => {
  assert.equal(drawable({ id: 'x', type: 'iframe' }), false);
  assert.equal(drawable({ type: 'kpis' }), false);
  assert.equal(drawable(null), false);
  const jsx = read('src/components/sonar/answer/AnswerParts.jsx');
  for (const t of COMPONENT_TYPES) assert.match(jsx, new RegExp(`\\n  ${t}: `), t);
  for (const f of ['AnswerParts.jsx', 'ResearchAnswer.jsx', 'LibraryVisual.jsx'])
    assert.doesNotMatch(
      read(`src/components/sonar/answer/${f}`),
      /dangerouslySetInnerHTML|setInterval|Math\.random|fetch\(/,
      f,
    );
});

test('company research gets its figures, its chart and its findings', () => {
  const v = view('fundamentals');
  const d = researchDashboard(v);
  assert.equal(d.category, 'Company research');
  assert.equal(d.kpis.items.length, 4);
  assert.equal(d.primary.type, 'bars');
  assert.equal(d.findings.length, 2);
  assert.ok(d.findings[0].title && d.findings[0].text, 'title and explanation both shown');
  assert.equal(d.findings[1].caveat.length > 0, true, 'a caveat stays beside its finding');
  assert.equal(d.plain, false);
});

test('technical analysis draws only what was calculated', () => {
  const d = researchDashboard(view('technical'));
  assert.equal(d.primary.type, 'technical');
  const section = ANSWER_FIXTURES.technical().panels.technical;
  assert.equal(d.kpis.items.find((k) => k.id === 'rsi').text, section.rsi.value.toFixed(1));
  const bare = technicalComponent({
    ...section,
    series: section.series.map((b) => ({ ...b, sma200: null })),
    latest: { close: 10 },
    rsi: null,
  });
  assert.ok(!bare.chart.lines.some((l) => l.id === 'sma200'));
  assert.deepEqual(
    bare.kpis.items.map((k) => k.id),
    ['close'],
  );
  const none = researchDashboard(view('missing'));
  assert.equal(none.primary, null);
  assert.match(view('missing').unavailable, /could not be loaded/);
});

test('a simple explanation stays text', () => {
  const d = researchDashboard(view('education'));
  assert.deepEqual([d.plain, d.primary, d.kpis, d.insight], [true, null, null, null]);
  assert.ok(d.lead);
});

test('a limit that changes the reading stays beside the figures', () => {
  assert.match(researchDashboard(view('contracts')).beside, /not recognized revenue/);
  assert.match(researchDashboard(view('congress')).beside, /not influence/);
});

test('experience changes how much opens, not what is said', () => {
  const p = ask(CONC);
  const [a, b] = ['foundational', 'advanced'].map((level) => portfolioDashboard(p, { level }));
  assert.ok(a.kpis.shown < b.kpis.shown && a.explain && !b.explain);
  assert.deepEqual(a.kpis.items, b.kpis.items);
  assert.deepEqual(a.findings, b.findings);
  assert.deepEqual(a.drawn.risk.rows, b.drawn.risk.rows);
  assert.equal(a.drawn.risk.note, b.drawn.risk.note);
});

test('the context strip names what the open answer is about', () => {
  const v = view('fundamentals');
  assert.deepEqual(answerContext(v, []), {
    icon: 'bi-building',
    label: 'TCO',
    detail: 'Company research',
  });
  assert.equal(answerContext(v, [{ label: 'TCO' }]), null, 'not twice');
  assert.equal(answerContext(view('education'), []), null);
  const p = ask(CONC);
  assert.equal(answerContext({ portfolio: p }, []).label, 'Mock portfolio');
  assert.equal(answerContext({ portfolio: p }, [{ label: p.context.text }]), null);
});

test('a follow-up goes through the composer’s submission, once', () => {
  const jsx = read('src/components/sonar/answer/AnswerParts.jsx');
  assert.match(jsx, /if \(sent\) return;/);
  assert.match(jsx, /r\.ok === false\) setSent\(null\)/);
  const r = read('src/components/sonar/companion/SonarCompanionRenderer.jsx');
  assert.match(r, /onAsk=\{running \? null : c\.ask\}/);
  assert.match(r, /key=\{`answer-\$\{c\.activeId\}`\}/, 'each answer has its own rows');
});

test('colours come from the theme', () => {
  const css = read('src/components/sonar/answer/sonar-answer.css');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
  assert.doesNotMatch(css, /chart-blue/);
  assert.match(css, /prefers-reduced-motion/);
});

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
  shortLabel,
  technicalComponent,
} from '../src/lib/sonar/presentation/answer-dashboard.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { PORTFOLIOS, REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';
import { domainOf } from '../src/lib/sonar/presentation/answer-primitives.js';
import { stateFromRunRow } from '../src/lib/sonar/saved.js';
import { ANSWER_FIXTURES, testcoPanels } from '../src/lib/sonar/dev/answer-fixtures.js';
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
      { label: 'C', value: 1, text: '1' },
    ],
  });
  assert.equal(b.rows.length, 2);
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

/* ── what the run brought back ─────────────────────────────────────────── */

const kinds = (d) => [d.primary, ...d.secondary].filter(Boolean).map((c) => c.id);

test('the records behind an answer become its charts, by the kind of question', () => {
  for (const [id, charts, first] of [
    ['results', ['revenueYears', 'segments'], 'Revenue'],
    /* Jan 1 2027: what the company has sold comes before how peers compare. */
    ['valuation', ['revenueYears', 'peerMargins', 'results'], 'Price to earnings'],
    ['dependency', ['contractYears', 'holders', 'holderFacts'], 'Contract obligations'],
    ['geography', ['regions', 'segments'], null],
    ['risk', ['segments', 'regions', 'multiples'], 'Revenue'],
  ]) {
    const d = researchDashboard(view(id));
    assert.deepEqual(kinds(d), charts, id);
    assert.equal(d.kpis?.items[0].label ?? null, first, id);
    for (const c of [d.primary, d.kpis, ...d.secondary].filter(Boolean)) assert.ok(drawable(c), id);
    assert.doesNotMatch(JSON.stringify(d), /NaN|Infinity|undefined|null%/, id);
  }
});

test('a panel figure is the engine’s own, printed and not worked out again', () => {
  const p = testcoPanels();
  const d = researchDashboard(view('results'));
  const kpi = (id) => d.kpis.items.find((k) => k.id === id);
  assert.equal(kpi('operating').text, '24.3%');
  assert.equal(kpi('fcf').text, '$4.10B');
  assert.deepEqual(
    d.primary.columns.map((c) => c.values[0]),
    p.financials.years.map((y) => y.revenue).reverse(),
  );
});

test('Americas is never passed off as the United States', () => {
  const d = researchDashboard(view('geography'));
  assert.equal(d.primary.rows[0].label, 'Americas');
  assert.match(d.primary.note, /Americas is wider than the United States/);
});

test('a two-part question draws both parts, in the order asked', () => {
  const v = view('dependency');
  assert.deepEqual(v.objectives, ['government_dependency', 'ownership']);
  const d = researchDashboard(v);
  assert.ok(kinds(d).indexOf('contractYears') < kinds(d).indexOf('holders'));
  assert.equal(d.beside.length, 2, 'the caveat of each part');
});

test('what arrived and was not drawn is named, and nothing written is lost', () => {
  const v = view('results');
  const d = researchDashboard(v);
  assert.deepEqual(d.notDrawn, ['peer results', 'passages from company filings']);
  assert.equal(d.findings[0].comparison, 'It was $3.80B a year before.');
  assert.equal(d.findings[1].implication.length > 0, true);
  assert.deepEqual(d.analysis, [
    'Services grew more slowly than the rest.',
    'Capital spending rose faster than revenue.',
  ]);
  assert.deepEqual(
    d.actions.map((a) => a.question),
    ['Which segment is growing fastest at Testco?'],
    'an empty list of related questions falls back to the follow-on research',
  );
  assert.ok(researchDashboard(view('dependency')).notDrawn.includes('share price changes'));
});

test('every panel the engine sends is drawn, or has a name to be listed by', () => {
  const src = ['', '-memo', '-positioning', '-fund', '-native']
    .map((x) => read(`src/lib/sonar/engine/sources${x}.js`))
    .join('\n');
  const sent = new Set(
    [...src.matchAll(/layout: (?:items\.length\s*\? )?\{\s*(\w+):/g)].map((m) => m[1]),
  );
  sent.delete('styleMix'); /* merged into positioning */
  const known = read('src/lib/sonar/presentation/panel-components.js');
  assert.ok(sent.size > 15, [...sent].join());
  for (const k of sent) assert.match(known, new RegExp(`\\b${k}\\b`), k);
});

test('a broken or partial panel costs its own chart and never the answer', () => {
  for (const bad of [null, [], 'x', 5, { rows: null }, { years: [{}] }, { regions: 3 }]) {
    const keys = Object.keys(testcoPanels());
    const panels = Object.fromEntries(keys.map((k) => [k, bad]));
    for (const o of ['fundamentals', 'valuation', 'ownership', 'government_dependency', 'x'])
      assert.doesNotThrow(
        () => researchDashboard({ panels, objectives: [o], method: o }),
        String(o),
      );
  }
});

test('one row is a figure and not a chart, and a lone zero is neither', () => {
  const v = (value) => ({
    method: 'fundamentals',
    visuals: [
      {
        id: 'performance_leaders',
        type: 'leaderboard',
        title: 'YTD',
        unit: 'percent',
        rows: [{ label: 'TCO', value }],
      },
    ],
  });
  const d = researchDashboard(v(-24));
  assert.deepEqual([d.primary, d.library.length, d.kpis.items[0].text], [null, 0, '-24.00%']);
  assert.equal(researchDashboard(v(0)).kpis, null);
});

test('one small loss does not halve the other bars', () => {
  const a = domainOf([0.3, 0.172, -0.004]);
  assert.equal(a.end, 0.5);
  assert.ok(a.lo < 0 && a.lo >= -0.05, String(a.lo));
  const both = domainOf([-0.2, 0.2]);
  assert.deepEqual([both.lo, both.end], [-0.2, 0.2]);
});

test('money beside risk uses the same measure of money as the figures above it', () => {
  const p = ask(CONC);
  const d = portfolioDashboard(p);
  const top = d.drawn.risk.rows.find((r) => r.key === p.concentration.holdings[0].ticker);
  assert.equal(top.a, p.concentration.holdings[0].weight);
  assert.equal(d.drawn.risk.basis, 'invested value');
  assert.equal(d.drawn.risk.end, 1, 'both are parts of a whole');
});

test('a past answer keeps its sources, subject, headline and kind', () => {
  const st = stateFromRunRow({
    id: 'r',
    question: 'Is Testco cheap?',
    subject: { id: 'TCO', kind: 'company', label: 'Testco' },
    plan: { brief: { intent: 'valuation', also: [] } },
    report: {
      headline: 'H',
      executiveConclusion: { text: 'C' },
      keyFindings: [],
      evidence: [{ id: 'e', title: 'Filing', url: 'https://example.com' }],
      followOnResearch: ['Next?'],
    },
  });
  const v = viewFromResearch(st);
  assert.deepEqual(
    [v.headline, v.method, v.subject.id, v.citations.length, v.related.length, v.fromHistory],
    ['H', 'valuation', 'TCO', 1, 1, true],
  );
});

test('a definition is an answer in words', () => {
  const v = view('definition');
  const d = researchDashboard(v);
  assert.equal(d.category, 'Explained');
  assert.equal(d.title, 'Free cash flow');
  assert.match(d.lead, /cash a business has left/);
  assert.equal(d.findings.length, 3);
  assert.equal(d.primary, null);
});

test('a question about returns is answered with the return', () => {
  const p = ask('How has my portfolio performed against SPY?');
  assert.match(p.headline, /percentage points (?:behind|ahead of) SPY|^Level with SPY/);
  assert.doesNotMatch(ask('Does my portfolio move like SPY?').headline, /percentage points/);
});

test('a label does not repeat the company it is under', () => {
  assert.equal(shortLabel('Costco Wholesale revenue', ['Costco Wholesale', 'COST']), 'Revenue');
  assert.equal(shortLabel('COST net margin', ['Costco Wholesale', 'COST']), 'Net margin');
  assert.equal(shortLabel('Costly items', ['Costco', 'COST']), 'Costly items');
});

test('a simple explanation stays text', () => {
  const d = researchDashboard(view('education'));
  assert.deepEqual([d.plain, d.primary, d.kpis, d.insight], [true, null, null, null]);
  assert.ok(d.lead);
});

test('a limit that changes the reading stays beside the figures', () => {
  assert.match(researchDashboard(view('contracts')).beside.join(' '), /not recognized revenue/);
  assert.match(researchDashboard(view('congress')).beside.join(' '), /not influence/);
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

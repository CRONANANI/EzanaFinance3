/**
 * Phase IV-B: what a question means, whom a follow-up is about, what a plan covers and what it
 * does not. No model, no network, no database.
 *   npm run test:sonar-routing
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DEVELOPMENT } from '../src/lib/sonar/engine/eval/routing/development.js';
import { VALIDATION_SET } from '../src/lib/sonar/engine/eval/routing/validation.js';
import { HELDOUT_1 } from '../src/lib/sonar/engine/eval/routing/heldout-1.js';
import { HELDOUT_2 } from '../src/lib/sonar/engine/eval/routing/heldout-2.js';
import { HELDOUT_3 } from '../src/lib/sonar/engine/eval/routing/heldout-3.js';
import { HELDOUT_4 } from '../src/lib/sonar/engine/eval/routing/heldout-4.js';
import { INVESTOR_LANGUAGE } from '../src/lib/sonar/engine/eval/routing/investor-language.js';
import { routeQuestion, runSet } from '../src/lib/sonar/engine/eval/routing/run.js';
import {
  LIMITS,
  OBJECTIVES,
  readResearchIntent,
} from '../src/lib/sonar/semantic/research-intent.js';
import {
  inConversation,
  namesSomethingElse,
  properWords,
} from '../src/lib/sonar/semantic/conversation.js';
import { companiesNamed } from '../src/lib/sonar/semantic/companies-named.js';
import { intentFrame, namedDatasets } from '../src/lib/sonar/semantic/intent-frame.js';
import {
  OBJECTIVE_EXEMPLARS,
  nearestObjective,
  semanticMode,
} from '../src/lib/sonar/semantic/nearest-objective.js';
import { resetSemanticCache } from '../src/lib/sonar/insight/semantic.js';
import {
  methodologySupport,
  supportOf,
} from '../src/lib/sonar/capabilities/methodology-support.js';
import { TERMS, definitionAsked, definitionReport } from '../src/lib/sonar/finance/terms.js';
import { dollarTicker, providerSymbol } from '../src/lib/sonar/share-class.js';
import { companyByPerson } from '../src/lib/sonar/semantic/company-people.js';
import { checkPlan } from '../src/lib/sonar/engine/plan-check.js';
import { runResearch } from '../src/lib/sonar/engine/engine.js';
import { METHODOLOGY, methodBlock } from '../src/lib/sonar/engine/methodologies.js';
import { SOURCE_DATASET, planResearch } from '../src/lib/sonar/engine/planner.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { buildResearchSpec } from '../src/lib/sonar/engine/research-spec.js';
import { understandDeterministic } from '../src/lib/sonar/understand/index.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LMT = { ticker: 'LMT', name: 'Lockheed Martin' };
const plan = (q, { company = LMT, entitledDatasets = null, depth = 'standard' } = {}) => {
  const resolution = {
    company,
    companies: [company],
    subject: { kind: 'company', id: company.ticker, label: company.name },
    universe: { tickers: [company.ticker], names: {} },
    peers: [],
  };
  const spec = buildResearchSpec(understandDeterministic(q), {
    query: q,
    resolution,
    depth,
    now: new Date('2026-12-27'),
  });
  return planResearch(spec, resolution, { depth, entitledDatasets });
};

/* ── the benchmark ─────────────────────────────────────────────────────── */

test('the benchmark has at least 150 different questions', () => {
  const all = [
    ...DEVELOPMENT,
    ...VALIDATION_SET,
    ...HELDOUT_1,
    ...HELDOUT_2,
    ...HELDOUT_3,
    ...HELDOUT_4,
  ];
  assert.ok(all.length >= 150, String(all.length));
  /* One held-out question ("my biggest risk") turned out to be a development one too. It is left
     in place because the set is locked, and the report counts the result without it. */
  assert.equal(new Set(all.map((c) => c.q.toLowerCase())).size, all.length - 1);
  for (const c of all)
    for (const id of [...c.primary, ...c.also])
      assert.ok(id === 'general' || OBJECTIVES[id], `${c.q}: ${id}`);
});

test('questions already used keep their method, company and sources', () => {
  for (const [set, least] of [
    [DEVELOPMENT, 61],
    [VALIDATION_SET, 45],
    [HELDOUT_1, 65],
  ]) {
    const { rows, summary } = runSet(set);
    const bad = rows.filter((r) => !r.grade.method).map((r) => r.case.q);
    assert.ok(summary.methodology.ok >= least, bad.join(' | '));
    assert.equal(summary.requiredSources.ok, summary.requiredSources.n);
    assert.equal(summary.unsupportedDetected.ok, summary.unsupportedDetected.n);
  }
});

test('the investor-language record is the first run of a set that has not changed since', () => {
  const sha = (set) =>
    createHash('sha256')
      .update(JSON.stringify(set.map(({ q, primary, also }) => [q, primary, also])))
      .digest('hex')
      .slice(0, 16);
  const [a, b] = ['', '-2'].map((n) =>
    JSON.parse(read(`docs/sonar/evaluation/routing-investor-language${n}-2026-12-27.json`)),
  );
  assert.equal(a.sha, sha(HELDOUT_3));
  assert.equal(b.sha, sha(HELDOUT_4));
  assert.equal(b.sha, 'c72856cb6afd3a75', 'locked');
  assert.deepEqual(
    [a, b].map((x) => x.firstRun.methodology.ok),
    [27, 25],
  );
  const { summary } = runSet(HELDOUT_3);
  assert.ok(summary.methodology.ok >= 53, 'used once, now a regression set');
});

test('the locked set is unchanged and its first result is the one on record', () => {
  const record = JSON.parse(read('docs/sonar/evaluation/routing-2026-12-27.json'));
  const locked = record.sets.find((s) => s.id === 'heldout-2');
  assert.equal(locked.firstRun.questions, HELDOUT_2.length);
  assert.equal(record.target.met, false, 'the target was missed and the record says so');
  const sha = createHash('sha256')
    .update(JSON.stringify(HELDOUT_2.map(({ q, primary, also }) => [q, primary, also])))
    .digest('hex');
  assert.equal(sha.slice(0, 16), '54ff656422c6d23b');
});

/* ── ideas, not phrases ────────────────────────────────────────────────── */

test('one idea in several wordings gets one method', () => {
  const say = {
    valuation: ['Is Costco overvalued?', 'Is Costco too pricey?', 'Am I paying up for Costco?'],
    leadership: [
      'Who succeeds the Costco CEO?',
      'If the Costco chief executive retires, who takes over?',
    ],
    government_dependency: [
      'How dependent is Costco on government contracts?',
      'What part of Costco revenue is federal?',
    ],
  };
  for (const [id, qs] of Object.entries(say))
    for (const q of qs) assert.equal(routeQuestion({ q }).reading.primary, id, q);
});

test('a question it cannot read is reported as unread, never forced into a method', () => {
  const r = readResearchIntent('Tell me something interesting', {});
  assert.deepEqual([r.status, r.primary, r.secondary], ['unclear', null, []]);
});

test('odd input does not break it', () => {
  for (const q of ['', '   ', '???', 'a'.repeat(5000), '(', '\\', null, undefined])
    assert.doesNotThrow(() => {
      readResearchIntent(q);
      inConversation(q, { previous: { question: '(', ticker: 'A' } });
    });
});

/* ── investors' own words ──────────────────────────────────────────────── */

test('every investor-language question keeps its method, company, parts and sources', () => {
  const { rows, summary } = runSet(INVESTOR_LANGUAGE);
  const bad = rows.filter((r) => !r.grade.method || !r.grade.entity).map((r) => r.case.q);
  assert.deepEqual(bad, []);
  assert.equal(summary.requiredSources.ok, summary.requiredSources.n);
  assert.equal(summary.unnecessaryClarification.ok, 0);
});

test('the idea is read, not the company or the sentence it came in', () => {
  const say = {
    price_move: ['What lit a fire under Netflix shares?', 'What is behind the slide in Nike?'],
    valuation: ['Would Graham buy Pfizer at this price?', 'Is Adobe one for value investors?'],
    technical: ['Has Intel stopped falling?', 'Is Boeing putting in a bottom?'],
    company_risk: ['What are the red flags at Palantir?', 'What is the bear case for Uber?'],
    leadership: ['Is Apple ready for life after Tim Cook?', 'What happens once Dimon retires?'],
    geopolitical_exposure: [
      'What share of Coca-Cola sales are made outside the US?',
      'Which regions bring in the most money for Nike?',
    ],
  };
  for (const [id, qs] of Object.entries(say))
    for (const q of qs) assert.equal(routeQuestion({ q }).reading.primary, id, q);
});

test('a person stands for a company only when the question is about running or leaving it', () => {
  assert.equal(companyByPerson('What does life after Buffett look like?').ticker, 'BRK.B');
  assert.equal(companyByPerson('What is Buffett buying?'), null);
  assert.equal(companyByPerson('Who won the Tim Hortons bid?'), null);
  const m = METHODOLOGY.leadership_succession;
  assert.match(m.structure[0], /who holds the post now/);
  assert.match(m.limits, /Do not assume a change is still to come/);
});

test('a share class keeps its letter, here and at the provider', () => {
  assert.equal(dollarTicker('$BRK.B'), 'BRK.B');
  assert.equal(dollarTicker('$BRK-B'), 'BRK.B');
  assert.equal(dollarTicker('$NVDA. And then'), 'NVDA');
  assert.equal(dollarTicker('$MA.'), 'MA');
  assert.equal(providerSymbol('BRK.B'), 'BRK-B');
  assert.equal(providerSymbol('NVDA'), 'NVDA');
});

test('a question about Berkshire reaches its sources, even with the profile lookup down', async () => {
  const p = new Proxy(function () {}, {
    get: (_, k) => (k === 'then' ? (r) => r({ data: [], error: null }) : () => p),
    apply: () => p,
  });
  let plan = null;
  await runResearch('What does life after Buffett look like?', {
    admin: { from: () => p, rpc: () => p },
    runId: '00000000-0000-4000-8000-000000000010',
    emit: (t, d) => {
      if (t === 'plan') plan = d;
    },
  });
  assert.equal(plan.subject.id, 'BRK.B');
  assert.equal(plan.plan.brief.intent, 'leadership_succession');
  assert.ok(plan.plan.tasks.some((t) => t.source === 'sec_filings'));
});

test('a style of investing brings its tests and no verdict', () => {
  const p = plan('Would a value investor touch Lockheed Martin?');
  assert.equal(p.brief.reading.lens, 'value');
  const block = methodBlock(p.brief, 'Would a value investor touch Lockheed Martin?');
  assert.match(block, /free cash flow/);
  assert.match(block, /investors differ/);
  assert.match(block, /do not say whether to buy/);
  assert.match(block, /margin of safety only when a valuation model/);
});

test('a question about a term is a definition; a question about a figure is not', () => {
  for (const q of [
    'What does free cash flow mean?',
    'What is a P/E ratio?',
    'Explain beta to me',
    'How is ROIC calculated?',
    'what is ebitda',
    'What is the difference between free cash flow and operating cash flow?',
  ])
    assert.ok(definitionAsked(q), q);
  for (const q of [
    "What is NVIDIA's P/E ratio?",
    'What does the drawdown this month mean for me?',
    'Why is volatility rising?',
    'What does life after Buffett look like?',
    'What is the correlation between NVIDIA and AMD?',
  ])
    assert.equal(definitionAsked(q), null, q);
  for (const t of TERMS) {
    const r = definitionReport({ kind: 'definition', terms: [t] });
    assert.equal(r.keyFindings.length, 3, t.id);
    for (const n of t.next)
      assert.ok(routeQuestion({ q: n }).reading.primary, `${t.id}: ${n} can be answered`);
  }
});

test('a definition runs no source and no model', async () => {
  const p = new Proxy(function () {}, {
    get: (_, k) => (k === 'then' ? (r) => r({ data: [], error: null }) : () => p),
    apply: () => p,
  });
  const events = [];
  const run = await runResearch('What does free cash flow mean?', {
    admin: { from: () => p, rpc: () => p },
    runId: '00000000-0000-4000-8000-000000000009',
    emit: (t, d) => events.push([t, d]),
  });
  const { report } = events.find(([t]) => t === 'findings')[1];
  assert.match(report.executiveConclusion.text, /^Free cash flow is the cash/);
  assert.equal(run.researchMetadata.outcomes.calls, 0);
  assert.equal(events.filter(([t]) => t === 'task' || t === 'notice').length, 0);
  assert.doesNotMatch(JSON.stringify(report), /evidence pack|no analysis of/i);
});

/* ── a conversation ────────────────────────────────────────────────────── */

test('five turns about one company keep the company and change the method', () => {
  const turns = [
    ['Is NVIDIA oversold right now?', 'technical'],
    ['Why did the price move like that?', 'price_move'],
    ['How dependent is the company on Jensen Huang?', 'leadership'],
    ['Who would replace him?', 'leadership'],
    ['What would that do to its valuation?', 'valuation'],
  ];
  let after = null;
  for (const [q, primary] of turns) {
    const r = routeQuestion({ q, after });
    assert.deepEqual([r.entity, r.reading.primary], ['NVDA', primary], q);
    /* The engine finds its subject in the words, so the words must name it. */
    assert.match(r.question, /NVIDIA|NVDA/, q);
    after = { question: r.question, ticker: 'NVDA', subject: 'NVIDIA' };
  }
  assert.match(
    routeQuestion({
      q: 'Who would replace him?',
      after: {
        question: 'How dependent is NVIDIA on Jensen Huang?',
        ticker: 'NVDA',
        subject: 'NVIDIA',
      },
    }).question,
    /Jensen Huang at NVIDIA/,
  );
});

test('a new subject drops the old one', () => {
  const previous = { question: 'Is NVIDIA overvalued?', ticker: 'NVDA', subject: 'NVIDIA' };
  const go = (q) => inConversation(q, { companies: companiesNamed(q), previous });
  assert.equal(go('And Broadcom?').company.ticker, 'AVGO');
  assert.equal(go('And Broadcom?').carry.primary, 'valuation', 'the same question of another name');
  assert.equal(go('Is my portfolio diversified?').company, null);
  assert.equal(go('Is my portfolio diversified?').carry, null);
  assert.equal(go('Is inflation falling?').company, null);
  /* A name it does not know is still a name. */
  assert.equal(go('How is Zorbatech doing?').company, null);
  assert.ok(namesSomethingElse('How is Zorbatech doing?'));
  assert.equal(properWords("Zorbatech's margins?"), 'Zorbatech');
  assert.equal(properWords('Why is it down since the Fed met?'), '');
  const both = go('Compared with AMD?');
  assert.deepEqual(
    both.companies.map((c) => c.ticker),
    ['NVDA', 'AMD'],
  );
});

test('only the question and the subject of the turn before are read, for its owner', async () => {
  const source = read('src/lib/sonar/semantic/previous-turn.js');
  assert.match(source, /select\('user_id, org_id, question, subject'\)/, 'never the answer');
  assert.match(source, /\.eq\('user_id', userId\)/);
  assert.match(source, /runInScope\(data\.org_id, orgId\)/);
  const route = read('src/app/api/sonar/research/route.js');
  assert.match(route, /It is not evidence, and nothing it supposes has been established/);
});

/* ── a compound question ───────────────────────────────────────────────── */

test('each part of a question brings its own evidence, once', () => {
  const p = plan(
    'How much of Lockheed Martin comes from the Pentagon and which funds own most of it?',
  );
  const src = p.tasks.map((t) => t.source);
  assert.ok(src.includes('contracts_history') && src.includes('institutional_13f'), src.join());
  assert.equal(new Set(src).size, src.length);
  assert.deepEqual(
    p.brief.check.parts.map((x) => x.objective),
    ['government_dependency', 'ownership'],
  );
  assert.match(methodBlock(p.brief, ''), /The question has 2 parts/);
});

test('a portfolio question with two parts gets a line for each, in the order asked', () => {
  const { payload: p } = runSynthetic(
    'Am I beating the S&P 500, and which holding adds the most risk?',
    REFERENCE(),
    {},
  );
  assert.equal(p.scenario.primary, 'benchmark');
  assert.deepEqual(
    p.parts.map((x) => x.id),
    ['risk_contribution'],
  );
  assert.ok(p.summary.some((t) => t.startsWith(`${p.parts[0].label}:`)));
  const one = runSynthetic('Am I beating the S&P 500?', REFERENCE(), {}).payload;
  assert.deepEqual(one.parts, []);
});

/* ── the plan is checked ───────────────────────────────────────────────── */

test('a dataset asked for by name is read first', () => {
  assert.deepEqual(namedDatasets('Use the 13F filings and the lobbying records'), [
    'institutional_13f',
    'lobbying_company',
  ]);
  assert.deepEqual(namedDatasets('Does defence spending matter to it?'), [], 'a topic');
  const p = plan('Is Lockheed Martin expensive according to its SEC filings?');
  assert.equal(p.tasks[0].source, 'sec_filings');
});

test('a plan gate is named, and no plan passes it', () => {
  const free = ['echo', 'macro', 'sec-filings'];
  for (const q of [
    'Pull the lobbying records and 13F filings for Lockheed Martin',
    'Write an investment memo on Lockheed Martin and its government contracts and lobbying',
  ]) {
    const p = plan(q, { entitledDatasets: free, depth: 'deep' });
    for (const t of p.tasks) {
      const ds = SOURCE_DATASET[t.source];
      assert.ok(!ds || free.includes(ds), `${q}: ${t.source} needs ${ds}`);
    }
    assert.equal(p.brief.check.status, 'partial');
    assert.ok(p.brief.check.notices.some((n) => /Your plan does not include/.test(n)));
  }
});

test('the fuller readers of a memo carry the gate of the dataset they read', () => {
  const pairs = {
    contracts_profile: 'contracts_history',
    lobbying_profile: 'lobbying_company',
    lobbying_associations: 'lobbying_company',
    holder_positioning: 'institutional_13f',
  };
  for (const [a, b] of Object.entries(pairs)) {
    assert.ok(SOURCES[a] && SOURCE_DATASET[a], a);
    assert.equal(SOURCE_DATASET[a], SOURCE_DATASET[b]);
  }
});

test('what Ezana has no data for is named, with the nearest evidence', () => {
  const ask = {
    options: 'What is the options flow in Tesla?',
    short_interest: 'How heavily shorted is Tesla?',
    patents: 'How many patents did Tesla file?',
    hiring: 'What do job postings say about Tesla?',
  };
  for (const [id, q] of Object.entries(ask)) {
    const r = routeQuestion({ q });
    assert.equal(r.reading.limits[0]?.id, id, q);
    assert.ok(r.plan.brief.check.notices[0].includes(LIMITS[id].nearest), q);
    assert.match(methodBlock(r.plan.brief, q), /Ezana has no/);
  }
  const { payload } = runSynthetic('Run a Monte Carlo on my portfolio', REFERENCE(), {});
  assert.match(payload.summary[0], /Ezana has no simulation of a whole portfolio/);
  assert.match(payload.limitations[0], /Ezana has no simulation/, 'kept if a model rewrites it');
});

test('a price rule is understood and said not to be tested', () => {
  const r = routeQuestion({ q: 'Backtest a moving average crossover on Tesla' });
  assert.equal(r.reading.primary, 'quant_strategy');
  assert.equal(r.plan.brief.check.parts[0].state, 'not_covered');
  const again = checkPlan(r.plan, r.plan.brief.frame, {}, { composed: true });
  assert.deepEqual(again.notices, [], 'a strategy test that did run is not called missing');
});

test('the frame reports what the question says, and nothing it does not', () => {
  const read1 = readResearchIntent(
    'If rates rise 1%, how would Apple and Microsoft fare against the S&P 500 over the last two years?',
    { company: { ticker: 'AAPL', name: 'Apple' }, companies: [{ ticker: 'AAPL', name: 'Apple' }] },
  );
  const f = intentFrame(read1, {
    companies: [
      { ticker: 'AAPL', name: 'Apple' },
      { ticker: 'MSFT', name: 'Microsoft' },
    ],
  });
  assert.equal(f.horizon.asked, 'over the last two years');
  assert.equal(f.benchmark.asked, 'SPY');
  assert.deepEqual(f.comparisonGroup, ['MSFT']);
  assert.equal(f.assumptions.length, 1);
  const bare = intentFrame(readResearchIntent('Is Apple cheap?', {}), {});
  assert.deepEqual(
    [bare.horizon.asked, bare.benchmark.asked, bare.assumptions, bare.userLevel],
    [null, null, [], null],
  );
  assert.ok(!/confidence|probab/i.test(JSON.stringify(f)));
});

/* ── what is supported ─────────────────────────────────────────────────── */

test('seventeen methodologies, each with a state read from evidence', () => {
  const all = methodologySupport();
  assert.equal(all.length, 17);
  for (const m of all) assert.ok(['available', 'partial', 'unsupported'].includes(m.state), m.id);
  assert.equal(supportOf('quant_strategy').state, 'partial');
  for (const id of Object.keys(OBJECTIVES))
    if (
      ![
        'price_move',
        'portfolio_exposure',
        'portfolio_change',
        'portfolio_income',
        'definition',
      ].includes(id)
    )
      assert.ok(supportOf(id), id);
});

/* ── the second stage ──────────────────────────────────────────────────── */

test('the second stage only records, and can only choose a known objective', async () => {
  assert.equal(semanticMode({}), 'shadow');
  assert.equal(semanticMode({ SONAR_SEMANTIC_ROUTING: 'yes' }), 'shadow');
  for (const x of OBJECTIVE_EXEMPLARS) assert.ok(OBJECTIVES[x.id], x.id);
  const vec = (t) =>
    /worth/.test(t) ? [1, 0, 0] : /healthy/.test(t) ? [0, 1, 0] : [0.1, 0.1, 0.9];
  resetSemanticCache();
  const n = await nearestObjective('worth?', { embed: async (t) => vec(t) });
  assert.equal(n.id, 'valuation');
  resetSemanticCache();
  assert.equal(await nearestObjective('x', { embed: async () => null }), null);
  assert.equal(
    await nearestObjective('x', { embed: async () => [1, 1, 1] }),
    null,
    'a tie is no answer',
  );
  resetSemanticCache();
  const engine = read('src/lib/sonar/engine/engine.js');
  assert.match(engine, /reading\.status === 'unclear' && semMode !== 'off'/);
});

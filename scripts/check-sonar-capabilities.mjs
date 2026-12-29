/**
 * Capabilities that combine: the registry against the sources that run, routing by meaning on
 * scores measured in production, the model stage's limits, composed plans, unsupported data and
 * the checks on written figures. No network, no model.
 *   npm run test:sonar-capabilities
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULTS,
  RESEARCH_CAPABILITIES,
  RESEARCH_CAPABILITY,
  contractOf,
} from '../src/lib/sonar/capabilities/research-capabilities.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { RUNNERS } from '../src/lib/sonar/engine/sources.js';
import { PUBLIC_SOURCES } from '../src/lib/sonar/data-scope.js';
import { SOURCE_DATASET, planResearch } from '../src/lib/sonar/engine/planner.js';
import { composeCapabilities, evidenceRoles } from '../src/lib/sonar/engine/compose-plan.js';
import { methodBlock } from '../src/lib/sonar/engine/methodologies.js';
import { COMPOSED } from '../src/lib/sonar/engine/eval/routing/composed.js';
import { SCORED_SETS } from '../src/lib/sonar/engine/eval/routing/capability-scores.js';
import { PANEL_VIEWS } from '../src/lib/sonar/presentation/panel-components.js';
import { FIGURES, guardReport, guardText } from '../src/lib/sonar/finance/figure-contract.js';
import {
  LIMITS,
  OBJECTIVES,
  readResearchIntent,
} from '../src/lib/sonar/semantic/research-intent.js';
import { CALIBRATION } from '../src/lib/sonar/semantic/calibration.js';
import {
  descriptionsKey,
  forgetDescriptions,
  maskSubject,
  matchCapabilities,
} from '../src/lib/sonar/semantic/capability-match.js';
import {
  modelIntent,
  modelIntentMode,
  validateIntent,
} from '../src/lib/sonar/semantic/model-intent.js';
import {
  modelReason,
  resolveIntent,
  semanticMode,
} from '../src/lib/sonar/semantic/resolve-intent.js';
import { unsupportedReport } from '../src/lib/sonar/semantic/unsupported.js';
import { evaluate } from './sonar-meaning-eval.mjs';

const MSFT = { ticker: 'MSFT', name: 'Microsoft Corporation' };
const company = (c) => ({
  company: c,
  companies: [c],
  subject: { kind: 'company', id: c.ticker, label: c.name },
  universe: { tickers: [c.ticker], names: {} },
  peers: [],
});
const spec = (q) => ({ rawQuery: q, question: q, domains: [{ id: 'company', score: 1 }] });
const read = (q, c = null) =>
  readResearchIntent(q, { company: c, companies: c ? [c] : [], sector: null });

/* ── the registry ──────────────────────────────────────────────────────── */

const { CAPABILITY_OF } = await import('../src/lib/sonar/scenario/ask.js');
test('every capability names only sources that run, are public, and views that exist', () => {
  for (const c of RESEARCH_CAPABILITIES) {
    for (const s of [...c.required, ...c.context, ...c.leading]) {
      assert.ok(SOURCES[s], `${c.id}: ${s} is not a source`);
      assert.ok(RUNNERS[s], `${c.id}: ${s} has no runner`);
      assert.ok(PUBLIC_SOURCES.has(s), `${c.id}: ${s} is not public evidence`);
    }
    for (const v of c.views) assert.ok(PANEL_VIEWS[v], `${c.id}: no view ${v}`);
    for (const b of c.builds) assert.ok(RESEARCH_CAPABILITY[b], `${c.id} builds ${b}`);
    assert.ok(OBJECTIVES[c.objective], `${c.id}: ${c.objective}`);
    /* A forward-looking method is chosen by rules, so it has nothing for the meaning match to compare. */
    if (c.forward) assert.equal(CAPABILITY_OF[c.run], c.id);
    /* One recognised by rule says what it establishes, and never enters the calibrated match. */
    else if (c.byRule) assert.ok(c.establishes && !c.describes.length, c.id);
    else assert.ok(c.describes.length, c.id);
  }
  for (const ids of Object.values(DEFAULTS))
    for (const id of ids) assert.ok(RESEARCH_CAPABILITY[id]);
  for (const v of Object.keys(PANEL_VIEWS)) assert.ok(FIGURES[v], `${v} has no figure contract`);
});

test('a contract takes its restrictions and proof from the registries, never from itself', () => {
  const at = (id) => contractOf(id, { sourceDataset: SOURCE_DATASET, sources: SOURCES });
  assert.deepEqual(at('institutional_ownership').restrictions, ['13f']);
  assert.deepEqual(at('government_dependency').restrictions, ['gov-contracts']);
  assert.equal(at('strategy_test').state, 'unavailable');
  assert.equal(at('strategy_test').maturity, 0);
  /* Added today: no production run has used it, so it cannot be listed as available. */
  assert.ok(at('leadership').maturity < 2);
  assert.notEqual(at('leadership').state, 'available');
  for (const c of RESEARCH_CAPABILITIES) {
    const k = at(c.id);
    for (const f of ['entities', 'evidence', 'calculations', 'output', 'views', 'restrictions'])
      assert.ok(k[f], `${c.id}.${f}`);
  }
});

/* ── routing ───────────────────────────────────────────────────────────── */

test('the calibration belongs to the descriptions in force', () => {
  assert.equal(CALIBRATION.key, descriptionsKey());
  const kept = JSON.parse(
    readFileSync(
      new URL('../docs/sonar/evaluation/capability-scores-2026-12-28.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(kept.key, CALIBRATION.key);
  assert.deepEqual(kept.capabilities, CALIBRATION.capabilities);
});

test('meaning reads questions the rules cannot, and the recorded first results stand', async () => {
  const first = JSON.parse(
    readFileSync(
      new URL('../docs/sonar/evaluation/routing-meaning-2026-12-28.json', import.meta.url),
      'utf8',
    ),
  ).heldout5FirstRun;
  const h5 = await evaluate('h5');
  assert.equal(h5.n, first.questions);
  assert.ok(h5.withMeaning >= first.withMeaning, `${h5.withMeaning} < ${first.withMeaning}`);
  assert.equal(h5.lost.length, 0);
  const h4 = await evaluate('h4');
  assert.ok(h4.withMeaning > h4.rules);
  /* What the rules already read is not given up for it. */
  let lost = 0;
  for (const s of ['dev', 'val', 'h1', 'h2', 'h3', 'il']) lost += (await evaluate(s)).lost.length;
  assert.ok(lost <= 4, `${lost} questions lost`);
});

test('questions that need several capabilities find them by meaning', async () => {
  const { rows } = await evaluate('mix');
  for (const { k, now } of rows)
    for (const id of k.needs)
      assert.ok(now.capabilities.includes(id), `${k.q}: ${now.capabilities}`);
});

test('a sure reading, a slow embedder and the off switch all leave the rules in charge', async () => {
  const sure = read('Is Microsoft overvalued?', MSFT);
  const opts = { companies: [MSFT] };
  const plain = await resolveIntent(sure.question, sure, opts);
  assert.equal(plain.resolution.stage, 'rules');
  assert.equal(plain.primary, 'valuation');
  assert.deepEqual(plain.capabilities, ['valuation_multiples', 'growth_expectations']);
  let called = 0;
  const never = () => {
    called += 1;
    return new Promise(() => {});
  };
  const open = read('How deep are the pockets at Microsoft?', MSFT);
  assert.equal(open.primary, null);
  forgetDescriptions();
  const slow = await resolveIntent(open.question, open, { ...opts, embed: never, timeoutMs: 30 });
  assert.equal(slow.resolution.stage, 'rules');
  forgetDescriptions();
  called = 0;
  await resolveIntent(open.question, open, {
    ...opts,
    embed: never,
    env: { SONAR_SEMANTIC_ROUTING: 'off' },
  });
  assert.equal(called, 0);
  assert.equal(semanticMode({}), 'on');
  assert.equal(semanticMode({ SONAR_SEMANTIC_ROUTING: 'shadow' }), 'shadow');
});

test('scores from other descriptions are recorded and decide nothing', async () => {
  forgetDescriptions();
  const m = await matchCapabilities('How deep are the pockets?', {
    embed: async (t) => [t.length % 7, 1, 2],
    calibration: { ...CALIBRATION, key: 'old' },
  });
  assert.equal(m.calibrated, false);
  assert.deepEqual(m.objectives, []);
  forgetDescriptions();
});

test('the company is masked, whichever name is used, so its fame decides nothing', () => {
  assert.equal(
    maskSubject('Is Microsoft paying up? MSFT looks dear', [MSFT, { surface: 'Microsoft' }]),
    'Is the company paying up? the other company looks dear',
  );
});

test('the model stage is off, counted, and can only return what exists', async () => {
  assert.equal(modelIntentMode({}), 'off');
  let calls = 0;
  const call = async () => {
    calls += 1;
    return {
      answer:
        '```json\n{"primary":"valuation","secondary":["fundamentals","world_peace"],"capabilities":["valuation_multiples","mind_reading"],"entities":["Microsoft","Atlantis"],"relationships":[{"from":"Microsoft","to":"Atlantis","type":"competitor_of"}],"horizon":"someday","assumptions":["rates fall"],"unsupported":["options","ghosts"]}\n```',
    };
  };
  const q = 'Is Microsoft a fair deal?';
  assert.equal(await modelIntent(q, { call, env: {} }), null);
  assert.equal(calls, 0);
  const on = { SONAR_MODEL_INTENT: 'on', SONAR_MODEL_INTENT_ROLLOUT: 'everyone' };
  const m = await modelIntent(q, { call, companies: [MSFT], env: on });
  assert.equal(m.primary, 'valuation');
  assert.deepEqual(m.secondary, ['fundamentals']);
  assert.deepEqual(m.capabilities, ['valuation_multiples']);
  assert.deepEqual(m.entities, ['Microsoft']);
  assert.deepEqual(m.relationships, []);
  assert.equal(m.horizon, 'unspecified');
  assert.deepEqual(m.assumptions, []);
  assert.deepEqual(m.unsupported, ['options']);
  /* The count refuses inside the call (model-ledger.js), which then has no answer. */
  assert.equal(await modelIntent(q, { call: async () => ({ answer: null }), env: on }), null);
  const said = validateIntent(
    '{"primary":"valuation","entities":["Nvidia"],"context_entities":["Apple"],"premises":[{"claim":"profits are collapsing","check":"profitability"},{"claim":"never said","check":"profitability"}]}',
    {
      question: 'Why pay up for Microsoft when profits are collapsing?',
      companies: [MSFT],
      context: [{ ticker: 'AAPL', name: 'Apple' }],
    },
  );
  assert.deepEqual(said.entities, []);
  assert.deepEqual(said.contextEntities, [], 'the page never replaces a named company');
  assert.deepEqual(said.premises, [{ claim: 'profits are collapsing', check: 'profitability' }]);
  assert.equal(validateIntent('{"primary":"buy_it"}'), null);
  assert.equal(validateIntent('not json'), null);
});

test('a model is asked for a reason, by approved testers first, and never for a clear question', async () => {
  const on = { SONAR_MODEL_INTENT: 'on' };
  assert.equal(modelIntentMode(on), 'off', 'not everyone');
  assert.equal(modelIntentMode(on, { tester: true }), 'on');
  assert.equal(modelIntentMode({ SONAR_MODEL_INTENT: 'yes' }, { tester: true }), 'off');
  const reading = (primary, more = {}) => ({ primary, secondary: [], limits: [], ...more });
  const why = (q) =>
    modelReason({
      question: 'Is it worth it?',
      reading: reading(null),
      settled: reading(null),
      ...q,
    });
  const clear = reading('valuation');
  assert.equal(why({ reading: clear, settled: clear, facts: {} }), null);
  assert.equal(
    why({ reading: clear, settled: clear, facts: { verdict: { objective: 'leadership' } } }),
    'readings_conflict',
  );
  assert.equal(why({ facts: { unclear: { kind: 'objective' } } }), 'would_ask_the_reader');
  assert.equal(why({ facts: { unclear: { kind: 'general' } } }), null, 'an overview was asked for');
  const generic = reading('fundamentals');
  assert.equal(
    why({ reading: generic, settled: generic, facts: { why: 'generic' } }),
    'generic_answer_to_a_specific_question',
  );
  assert.equal(
    why({
      question: 'Acme revenue',
      reading: generic,
      settled: generic,
      facts: { why: 'generic' },
    }),
    null,
  );
  assert.equal(why({ reading: reading('definition'), settled: reading('definition') }), null);
  /* Shadow is asked, recorded and changes nothing; off is not asked and says what it would be. */
  const q = 'Is Microsoft deep enough in the pockets?';
  const open = { ...reading(null), question: q, subject: 'company', objectives: [] };
  let asked = 0;
  const call = async () => ((asked += 1), { answer: '{"primary":"valuation"}' });
  const at = (env, tester) =>
    resolveIntent(q, open, { companies: [MSFT], embed: async () => null, call, env, tester });
  const off = await at({}, true);
  assert.deepEqual([asked, off.primary, off.resolution.modelReason], [0, null, 'not_understood']);
  const shadow = await at({ SONAR_MODEL_INTENT: 'shadow' }, true);
  assert.deepEqual(
    [asked, shadow.primary, shadow.resolution.comparison.readings.model.primary],
    [1, null, 'valuation'],
  );
  await at(on, false);
  assert.equal(asked, 1);
  assert.equal((await at(on, true)).primary, 'valuation');
});

/* ── composition ───────────────────────────────────────────────────────── */

test('several capabilities become one plan: each source once, each part with a turn', () => {
  const c = composeCapabilities(['corporate_risk', 'capital_investment']);
  const ids = c.sources.map((s) => s.source);
  assert.equal(new Set(ids).size, ids.length);
  const direct = c.sources.filter((s) => s.role === 'direct').map((s) => s.source);
  assert.deepEqual(direct.slice(0, 2), ['disclosures', 'capex_monetization']);
  const shared = c.sources.find((s) => s.source === 'company_financials');
  assert.ok(shared.by.length > 1, 'read once for several parts');
  assert.ok(c.supporting.includes('growth_expectations'));
  const none = composeCapabilities(['strategy_test', 'portfolio_risk']);
  assert.deepEqual(none.sources, []);
  assert.equal(none.unavailable.length, 2);
});

test('the questions that need several parts get them, with no handler of their own', () => {
  for (const k of COMPOSED) {
    const c = k.entity
      ? company({ ticker: k.entity, name: k.entity })
      : { company: null, universe: null };
    const base = read(k.q, c.company);
    const reading = { ...base, primary: base.primary || k.primary[0], capabilities: k.needs };
    const plan = planResearch(spec(k.q), c, { reading });
    const ran = new Set(plan.tasks.map((t) => t.source));
    assert.equal(ran.size, plan.tasks.length, k.q);
    for (const id of k.needs) {
      const need = RESEARCH_CAPABILITY[id].required;
      assert.ok(
        need.some((s) => ran.has(s)),
        `${k.q}: nothing for ${id} in ${[...ran]}`,
      );
    }
    assert.ok(plan.tasks.length <= 10);
    assert.ok(!plan.tasks.some((t) => /portfolio/.test(t.source)));
  }
});

test('a market-wide question asks for no company and reads the whole record', () => {
  const r = read('Which companies would struggle if Washington stopped spending so freely?');
  assert.equal(r.scope, 'market');
  assert.equal(r.ambiguity, null);
  const plan = planResearch(spec(r.question), { company: null, universe: null }, { reading: r });
  assert.ok(plan.tasks.some((t) => t.source === 'contractor_exposure'));
  const gated = planResearch(
    spec(r.question),
    { company: null, universe: null },
    { reading: r, entitledDatasets: ['macro'] },
  );
  assert.ok(!gated.tasks.some((t) => t.source === 'contractor_exposure'));
  assert.ok(
    gated.excluded.some((x) => x.source === 'contractor_exposure' && x.reason === 'not_entitled'),
  );
});

test('a plan’s limits reach a source that reads several datasets', () => {
  const c = { ticker: 'BRK.B', name: 'Berkshire Hathaway' };
  const r = read('Who runs Berkshire Hathaway now?', c);
  const task = (datasets) =>
    planResearch(spec(r.question), company(c), {
      reading: r,
      entitledDatasets: datasets,
    }).tasks.find((t) => t.source === 'leadership_records').params;
  assert.deepEqual([task(['macro']).filings, task(['macro']).markets], [false, false]);
  assert.equal(task(['macro', 'sec-filings']).filings, true);
  assert.equal(task(null).filings, undefined);
});

test('the writer is told what each record is for and what may not stand in', () => {
  const c = composeCapabilities(['leadership']);
  const roles = evidenceRoles(
    c,
    [{ source: 'leadership_records' }, { source: 'prediction_markets' }],
    [{ source: 'news', reason: 'timeout' }],
  );
  assert.equal(roles.find((r) => r.source === 'prediction_markets').role, 'leading');
  assert.equal(roles.find((r) => r.source === 'news').role, 'unavailable');
  const r = read('Who runs Berkshire Hathaway now?', {
    ticker: 'BRK.B',
    name: 'Berkshire Hathaway',
  });
  const plan = planResearch(
    spec(r.question),
    company({ ticker: 'BRK.B', name: 'Berkshire Hathaway' }),
    { reading: r },
  );
  const block = methodBlock(plan.brief, r.question);
  assert.match(block, /confirms nothing: prediction markets/);
  assert.match(block, /Never: a prediction market price presented as a decision/);
});

/* ── data that does not exist ──────────────────────────────────────────── */

test('data Ezana does not have is named, with nothing put in its place', () => {
  const GME = { ticker: 'GME', name: 'GameStop' };
  const r = read('What is the short interest in GameStop?', GME);
  assert.equal(r.unsupportedOnly, true);
  const rep = unsupportedReport(r.limits, { question: r.question, company: GME });
  assert.match(rep.summary, /does not have short interest data/);
  assert.match(rep.keyFindings[0].explanation, /13F holdings, which list long positions only/);
  assert.equal(rep.confidence, null);
  assert.deepEqual(rep.followOnResearch, ['Which institutions reported owning GameStop?']);
  const both = read('How heavily shorted is GameStop, and is it overvalued?', GME);
  assert.equal(both.unsupportedOnly, false);
  assert.equal(both.limits[0].id, 'short_interest');
  assert.equal(read('Monte Carlo my portfolio').unsupportedOnly, false);
  for (const [id, l] of Object.entries(LIMITS)) assert.ok(l.nearest || l.refuses, id);
});

/* ── written figures ───────────────────────────────────────────────────── */

const AAPL = {
  revenueGeo: [
    {
      ticker: 'AAPL',
      fiscalYear: 2026,
      regions: [
        { region: 'Americas Segment', share: 0.43 },
        { region: 'Europe Segment', share: 0.27 },
      ],
    },
  ],
};

test('a complement of the Americas is never called overseas', () => {
  const facts = { outsideAmericas: 57, obligationShares: [] };
  const fix = (t) => guardText(t, facts).text;
  assert.equal(
    fix('About 57% of revenue comes from overseas.'),
    'About 57% of revenue comes from outside the Americas.',
  );
  assert.equal(
    fix('International revenue was 57.0% of the total. Europe was 27%.'),
    'Revenue outside the Americas was 57.0% of the total. Europe was 27%.',
  );
  const other = 'Overseas revenue grew 12% in the year.';
  assert.equal(guardText(other, facts).changed, false);
  const report = { executiveConclusion: { text: 'It sells 57% abroad.' }, keyFindings: [] };
  assert.equal(guardReport(report, { layout: AAPL, ticker: 'AAPL' }).length, 1);
  assert.match(report.executiveConclusion.text, /57% outside the Americas/);
  const us = structuredClone(AAPL);
  us.revenueGeo[0].regions.push({ region: 'United States', share: 0.36 });
  const kept = { executiveConclusion: { text: 'It sells 57% abroad.' } };
  assert.equal(guardReport(kept, { layout: us, ticker: 'AAPL' }).length, 0);
});

test('obligations over revenue are not written as a share of revenue', () => {
  const layout = {
    contractsProfile: { lastComplete: 2026, years: [{ fy: 2026, amount: 70 }] },
    financials: { years: [{ revenue: 100 }] },
  };
  const r = {
    executiveConclusion: {
      text: 'The government provides 70% of its revenue [S1].',
      markers: ['S1'],
    },
    keyFindings: [
      { id: 'a', explanation: 'Obligations equal 70% of revenue, a guide to size.' },
      { id: 'b', explanation: 'Operating margin was 70% of the federal average.' },
    ],
  };
  guardReport(r, { layout });
  assert.match(
    r.executiveConclusion.text,
    /^Federal contract obligations equal 70% of revenue \[S1\], which is a guide to size/,
  );
  assert.match(r.keyFindings[0].explanation, /^Obligations equal/);
  assert.match(r.keyFindings[1].explanation, /^Operating margin/);
});

test('a sentence resting only on a market price is marked as an opinion', () => {
  const r = {
    executiveConclusion: { text: 'Unsettled.', markers: ['S2'] },
    keyFindings: [
      { id: 'x', explanation: 'Jane Smith will succeed him.', markers: ['S1'] },
      { id: 'y', explanation: 'Jane Smith will succeed him.', markers: ['S1', 'S2'] },
    ],
  };
  guardReport(r, {
    evidence: [
      { marker: 'S1', source: 'prediction_markets' },
      { marker: 'S2', source: 'corporate_events' },
    ],
  });
  assert.match(r.keyFindings[0].explanation, /does not confirm it/);
  assert.equal(r.keyFindings[1].explanation, 'Jane Smith will succeed him.');
});

test('the held-out sets do not share a question', () => {
  const seen = new Map();
  for (const [set, list] of Object.entries(SCORED_SETS))
    if (/^h\d$/.test(set))
      for (const k of list) {
        const key = `${k.q}|${JSON.stringify(k.after || k.page || null)}`;
        assert.ok(!seen.has(key), `${key} in ${set} and ${seen.get(key)}`);
        seen.set(key, set);
      }
});

/**
 * The analysis step: relationships, explanations, gaps, the extra round, the timeline, how far each
 * part was answered, what is asked back, and what recurring weaknesses may be counted.
 * Fixture figures only. No model, no network.
 *   npm run test:sonar-reasoning
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RELATIONSHIPS, relate } from '../src/lib/sonar/reasoning/relationships.js';
import { aboutOf, testHypotheses } from '../src/lib/sonar/reasoning/hypotheses.js';
import { findGaps, nextSources, roundBudget } from '../src/lib/sonar/reasoning/gaps.js';
import { completenessOf, disclosures } from '../src/lib/sonar/reasoning/completeness.js';
import { timelineOf, wantsTimeline } from '../src/lib/sonar/reasoning/timeline.js';
import {
  assess,
  reasoningItems,
  reasoningLines,
  settle,
} from '../src/lib/sonar/reasoning/assess.js';
import { readResearchIntent } from '../src/lib/sonar/semantic/research-intent.js';
import { clarifyReport, uncertaintyOf } from '../src/lib/sonar/semantic/uncertainty.js';
import { learningCandidates, mayCount } from '../src/lib/sonar/learning/candidates.js';
import { panelComponents } from '../src/lib/sonar/presentation/panel-components.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { RESEARCH_CAPABILITY } from '../src/lib/sonar/capabilities/research-capabilities.js';

const quarter = (periodEnd, revenue, operatingMargin) => ({ periodEnd, revenue, operatingMargin });
const year = (periodEnd, x) => ({ periodEnd, ...x });
/* Sales up a fifth, margin down two points, capital spending up by half, free cash flow down, and
   the shares down a fifth in a flat market. */
const PANELS = {
  financials: {
    quarters: [quarter('2026-09-30', 120, 0.28), quarter('2025-09-30', 100, 0.3)],
    years: [
      year('2026-06-30', { revenue: 440, operating_income: 125, operatingMargin: 0.284 }),
      year('2025-06-30', { revenue: 380, operating_income: 118, operatingMargin: 0.31 }),
    ],
  },
  capex: {
    years: [
      year('2026-06-30', { revenue: 440, capex: 90, operating_cash_flow: 150, fcf: 60 }),
      year('2025-06-30', { revenue: 380, capex: 60, operating_cash_flow: 140, fcf: 80 }),
      year('2024-06-30', { revenue: 330, capex: 40, operating_cash_flow: 120, fcf: 80 }),
    ],
  },
  catalysts: {
    status: 'ok',
    return: -0.2,
    window: { from: '2026-10-01', to: '2026-12-01' },
    benchmark: { symbol: 'SPY', return: 0.01 },
    catalysts: [
      {
        kind: 'earnings',
        title: 'Quarterly results',
        date: '2026-10-28',
        reaction: -0.08,
        abnormal: -0.07,
        marketReaction: '-8.0% close to close',
      },
    ],
    sources: [{ kind: 'earnings' }],
  },
};
const Q = {
  question: 'Why did the shares fall when revenue grew?',
  objectives: ['price_move', 'fundamentals'],
  capabilities: ['price_catalysts', 'revenue_growth', 'profitability', 'capital_investment'],
  ticker: 'ACME',
};
const by = (xs, id) => xs.find((x) => x.id === id);

test('growth beside margin, cash and price: figures, periods, and never a cause', () => {
  const r = relate(PANELS, Q);
  const margin = by(r, 'revenue_vs_margin');
  assert.equal(margin.status, 'measured');
  assert.equal(margin.left.text, '+20.0%');
  assert.equal(margin.right.text, '-2.0 points');
  assert.equal(margin.reading, 'compressing');
  assert.equal(by(r, 'capex_vs_free_cash').reading, 'squeezed');
  assert.equal(by(r, 'capex_vs_free_cash').left.text, '+50.0%');
  assert.equal(by(r, 'growth_vs_price').reading, 'diverging');
  for (const x of r.filter((y) => y.status === 'measured')) {
    assert.ok(x.left.period && x.right.period, x.id);
    assert.ok(x.limitation.length > 20, x.id);
    assert.doesNotMatch(x.says, /\b(?:because|caused?|due to|led to)\b/i, x.id);
  }
});

test('periods that do not match are not compared, and a loss gives no growth rate', () => {
  const gap = {
    financials: {
      quarters: [],
      years: [PANELS.financials.years[0], year('2024-06-30', { revenue: 1, operating_income: 1 })],
    },
  };
  const at = (p, id, o = ['fundamentals']) => by(relate(p, { objectives: o }), id);
  assert.equal(at(gap, 'revenue_vs_operating_income').status, 'incompatible');
  const loss = structuredClone(PANELS);
  loss.financials.years[1].operating_income = -5;
  assert.equal(at(loss, 'revenue_vs_operating_income').status, 'incompatible');
  const gov = {
    contractsProfile: { years: [{ fy: 2025, amount: 50 }], lastComplete: 2025, agencies: [] },
    financials: { years: [year('2023-12-31', { revenue: 100 })] },
  };
  assert.equal(
    at(gov, 'obligations_vs_revenue', ['government_dependency']).status,
    'incompatible',
    'two fiscal years apart',
  );
  gov.financials.years.unshift(year('2025-12-31', { revenue: 100 }));
  assert.match(
    at(gov, 'obligations_vs_revenue', ['government_dependency']).says,
    /not the share of revenue earned/,
  );
  /* A year's price change arrives in percent. */
  const past = {
    financials: PANELS.financials,
    performance: { asOf: '2026-12-01', rows: [{ ticker: 'ACME', y1: -12.5 }] },
  };
  const year1 = by(relate(past, { objectives: ['price_move'], ticker: 'ACME' }), 'growth_vs_price');
  assert.equal(year1.right.text, '-12.5%');
});

test('every relationship names a real source and real capabilities', () => {
  for (const r of RELATIONSHIPS) {
    if (r.source) assert.ok(SOURCES[r.source], `${r.id}: ${r.source}`);
    for (const c of r.capabilities) assert.ok(RESEARCH_CAPABILITY[c], `${r.id}: ${c}`);
    const empty = r.calculate({}, {});
    /* One is asked for only by a question that gives its own multiple. */
    if (r.id !== 'multiple_at_stated_assumption') assert.equal(empty.status, 'missing', r.id);
    for (const s of empty.needs) assert.ok(SOURCES[s], `${r.id} needs ${s}`);
  }
});

test('competing explanations: for, against, and a status with no number on it', () => {
  const { hypotheses } = assess({ ...Q, panels: PANELS });
  const s = Object.fromEntries(hypotheses.map((h) => [h.id, h.status]));
  assert.equal(s.margins_disappointed, 'supported');
  assert.equal(s.spending_absorbed_cash, 'supported');
  assert.equal(s.market_wide, 'contradicted');
  assert.equal(s.price_led_expectations, 'unresolved');
  /* The same figures without a dated reaction are related, and no more than that. */
  const undated = structuredClone(PANELS);
  undated.catalysts.catalysts = [];
  const weak = by(assess({ ...Q, panels: undated }).hypotheses, 'margins_disappointed');
  assert.equal(weak.status, 'partially_supported', 'figures that only moved the expected way');
  assert.ok(weak.supporting.every((f) => f.grade === 'indirect'));
  assert.ok(weak.assumptions.length && weak.alternatives.length);
  const tiny = structuredClone(PANELS);
  tiny.financials.quarters[0].operatingMargin = 0.294;
  const small = by(assess({ ...Q, panels: tiny }).hypotheses, 'margins_disappointed');
  assert.equal(small.immaterial.length, 1, 'set aside and named');
  for (const h of hypotheses) {
    assert.ok(!('probability' in h) && !('confidence' in h));
    assert.ok(h.mechanism && h.limitation);
  }
  assert.match(by(hypotheses, 'price_led_expectations').unavailable.join(' '), /price to earnings/);
  /* Shares that moved with the market are not put down to the company. */
  const wide = structuredClone(PANELS);
  wide.catalysts.benchmark.return = -0.18;
  assert.equal(
    by(assess({ ...Q, panels: wide }).hypotheses, 'market_wide').status,
    'partially_supported',
  );
});

test('a simple question gets no explanations and no extra card', () => {
  const q = {
    question: 'How much revenue did Acme report?',
    objectives: ['fundamentals'],
    capabilities: ['revenue_growth'],
    ticker: 'ACME',
  };
  assert.equal(aboutOf({ ...q, relations: [], panels: {} }).size, 0);
  assert.deepEqual(testHypotheses(new Set(), {}), []);
  const bare = settle(assess({ ...q, panels: {} }), {
    ...q,
    panels: {},
    parts: [],
    outcomes: new Map(),
    depth: 'standard',
    rounds: [],
  });
  assert.equal(bare, null);
  assert.deepEqual(reasoningLines(null), []);
  assert.deepEqual(reasoningItems(null), []);
  assert.deepEqual(
    panelComponents({ financials: PANELS.financials }, ['fundamentals']).reasoned,
    [],
  );
});

test('a gap names its kind and asks only for a source that addresses it', () => {
  const p = { financials: PANELS.financials, catalysts: PANELS.catalysts };
  const { gaps } = assess({ ...Q, panels: p });
  const kinds = gaps.map((g) => g.kind);
  assert.ok(kinds.includes('missing_history'));
  const planned = new Set(['company_financials']);
  const next = nextSources(gaps, { planned, usable: () => null, max: 2 });
  assert.ok(next.run.length >= 1 && next.run.length <= 2);
  assert.ok(next.run.some((r) => r.source === 'capex_monetization'));
  assert.ok(next.run.every((r) => !planned.has(r.source) && r.gap));
  /* What the plan leaves out is not read in the second round either. */
  const no = nextSources(gaps, { planned, usable: () => 'not_entitled', max: 2 });
  assert.deepEqual(no.run, []);
  assert.ok(no.blocked.length && no.blocked.every((b) => b.reason === 'not_entitled'));
  const gov = findGaps({
    objectives: ['government_dependency'],
    relations: relate(
      { contractsProfile: { years: [{ fy: 2025, amount: 5 }], lastComplete: 2025 } },
      { objectives: ['government_dependency'] },
    ),
  });
  assert.equal(
    gov.find((g) => g.about.startsWith('Federal procurement')).kind,
    'missing_denominator',
  );
  const both = findGaps({
    objectives: [],
    companies: ['AAA', 'BBB'],
    panels: { peers: { rows: [{ ticker: 'AAA' }] } },
  });
  assert.equal(both[0].kind, 'entity_coverage');
  assert.match(both[0].detail, /BBB/);
});

test('rounds are bounded, and a setting can only lower a limit', () => {
  assert.deepEqual(roundBudget('quick', {}).rounds, 0);
  assert.deepEqual(roundBudget('standard', {}), { rounds: 1, sources: 2, ms: 6000 });
  assert.equal(roundBudget('deep', {}).rounds, 2);
  assert.equal(roundBudget('standard', { SONAR_RESEARCH_ROUNDS: '9' }).rounds, 1);
  assert.equal(roundBudget('deep', { SONAR_RESEARCH_ROUNDS: '0' }).rounds, 0);
  assert.equal(roundBudget('deep', { SONAR_ROUND_SOURCES: 'x' }).sources, 3);
  const src = readFileSync(new URL('../src/lib/sonar/engine/engine.js', import.meta.url), 'utf8');
  const at = src.slice(src.indexOf('Phase 2b'), src.indexOf('Company memo (Nov 2026): macro'));
  assert.match(at, /entitled && ds && !entitled\.has\(ds\)/, 'the plan still decides');
  assert.match(at, /narrowedTo && !narrowedTo\.has\(source\)/, 'so do the reader’s own controls');
  assert.match(at, /withPlanParts\(/);
  assert.doesNotMatch(at, /synthesizeWithFallback/);
});

test('each part says how far it was answered, in words', () => {
  const part = (objective, x = {}) => ({
    objective,
    label: objective,
    support: 'supported',
    state: 'covered',
    sources: ['a'],
    missing: [],
    locked: [],
    limit: null,
    ...x,
  });
  const state = (p, outcomes, more = {}) =>
    completenessOf({ parts: [p], outcomes: new Map(outcomes), ...more })[0];
  assert.equal(state(part('valuation'), [['a', 'read']]).state, 'complete');
  assert.equal(state(part('valuation'), [['a', 'failed']]).state, 'unavailable_provider');
  assert.equal(
    state(part('valuation', { sources: ['a', 'b'] }), [
      ['a', 'read'],
      ['b', 'failed'],
    ]).state,
    'partial',
  );
  assert.equal(
    state(part('valuation', { sources: [], locked: ['13f'] }), []).state,
    'restricted_dataset',
  );
  assert.equal(
    state(part('valuation', { support: 'unsupported' }), [['a', 'read']]).state,
    'unsupported',
  );
  assert.equal(
    state(part('price_move'), [['a', 'read']], { hypotheses: [{ status: 'unresolved' }] }).state,
    'unresolved',
    'reading everything is not the same as finding out why',
  );
  const all = completenessOf({ parts: [part('valuation')], outcomes: new Map([['a', 'read']]) });
  assert.deepEqual(disclosures(all), []);
  assert.doesNotMatch(JSON.stringify(all), /%|confidence/);
});

test('the timeline keeps each kind of date apart', () => {
  const p = {
    ...PANELS,
    corporateEvents: {
      events: [
        {
          type: 'leadership',
          label: 'Officer or director change',
          filedAt: '2026-11-05',
          eventDate: '2026-11-02',
          url: 'https://www.sec.gov/a',
          facts: [{ text: 'Jane Smith will become chief executive.', effective: '2027-01-01' }],
        },
        {
          type: 'agreement',
          label: 'Entered a material agreement',
          filedAt: '2026-09-02',
          facts: [],
        },
      ],
    },
  };
  const t = timelineOf(p);
  const lead = t.find((e) => e.type === 'leadership');
  assert.deepEqual(
    [lead.occurred, lead.filed, lead.effective, lead.at.kind],
    ['2026-11-02', '2026-11-05', '2027-01-01', 'occurred'],
  );
  assert.equal(t.find((e) => e.label === 'Latest reported quarter').at.kind, 'period');
  assert.deepEqual(
    t.map((e) => e.at.date),
    [...t.map((e) => e.at.date)].sort().reverse(),
  );
  assert.equal(wantsTimeline({ ...Q, entries: t }), true);
  assert.equal(
    wantsTimeline({ question: 'Is it expensive?', objectives: ['valuation'], entries: t }),
    false,
  );
});

const settled = (panels = PANELS) =>
  settle(assess({ ...Q, panels }), {
    ...Q,
    panels,
    parts: [],
    outcomes: new Map(),
    depth: 'standard',
    rounds: [],
  });

test('the writer gets tested findings, their sources and no licence to claim a cause', () => {
  const r = settled();
  const items = reasoningItems(r, 'ACME');
  assert.ok(items.length >= 4 && items.length <= 8);
  assert.ok(items.every((i) => i.restsOn.length && /Limit:/.test(i.text)));
  assert.ok(items.some((i) => i.restsOn.includes('price_performance')));
  const lines = reasoningLines(r).join('\n');
  assert.match(lines, /never write that one side caused the other/);
  assert.match(lines, /State each figure once/);
  assert.match(lines, /Do not add a probability/);
  const filed = structuredClone(PANELS);
  filed.catalysts.sources.push({ kind: 'filing' });
  assert.ok(
    settled(filed).hypotheses.some((h) => h.sources.includes('corporate_events')),
    'a price panel that holds a filing names that source too',
  );
});

test('the reader sees them as components, after the first chart', () => {
  const c = panelComponents({ ...PANELS, reasoning: settled() }, Q.objectives, { ticker: 'ACME' });
  const ids = c.reasoned.map((x) => x.id);
  assert.deepEqual(ids.slice(0, 2), ['explanations', 'comparisons']);
  assert.ok(ids.length <= 3);
  for (const x of c.reasoned) {
    assert.equal(x.type, 'records');
    assert.ok(Array.isArray(x.sources), x.id);
    assert.ok(x.meta?.definition, x.id);
    assert.doesNotMatch(JSON.stringify(x), /[\u2014]/);
  }
  const why = c.reasoned[0].rows.find((r) => r.key === 'market_wide');
  assert.ok(why.points.some((x) => x.kind === 'against'));
});

test('a price that disagrees with results is a question about the price', () => {
  const ctx = { company: { ticker: 'MSFT', name: 'Microsoft' } };
  const at = (q) => readResearchIntent(q, ctx);
  const why = at('Why did Microsoft fall while revenue grew?');
  assert.deepEqual([why.primary, why.secondary], ['price_move', ['fundamentals']]);
  assert.equal(at('Why did Microsoft margins fall while revenue grew?').primary, 'fundamentals');
});

/* ── what is asked back ────────────────────────────────────────────────── */

test('unclear is not one thing: general, tentative, several, or a question back', () => {
  const at = (objectives, ranked) =>
    uncertaintyOf({
      match: { calibrated: true, objectives, ranked },
      masked: 'what about the pockets of the company',
      subject: 'company',
      named: true,
    });
  const o = (id, share) => ({ id, share });
  const c = (id, objective, lift) => ({ id, objective, lift });
  assert.equal(
    uncertaintyOf({
      match: null,
      masked: 'tell me about the company',
      subject: 'company',
      named: true,
    }).kind,
    'general',
  );
  assert.equal(
    uncertaintyOf({ match: null, masked: 'x', subject: 'unknown', named: false }).kind,
    'entity',
  );
  const t = at([o('valuation', 0.4)], [c('valuation_multiples', 'valuation', 1.5)]);
  assert.deepEqual([t.kind, t.objective], ['tentative', 'valuation']);
  const open = at(
    [o('valuation', 0.22), o('leadership', 0.2), o('technical', 0.05)],
    [c('valuation_multiples', 'valuation', 0.4), c('leadership', 'leadership', 0.3)],
  );
  assert.deepEqual([open.kind, open.options], ['objective', ['valuation', 'leadership']]);
  const r = clarifyReport(open.options, { question: 'q', company: { name: 'Acme' } });
  assert.equal(r.followOnResearch.length, 2);
  assert.ok(r.followOnResearch.every((x) => /Acme/.test(x) && x.endsWith('?')));
  assert.equal(r.keyFindings.length, 0);
  assert.doesNotMatch(JSON.stringify(r), /0\.\d|%/, 'a similarity is never shown');
  const route = readFileSync(
    new URL('../src/app/api/sonar/research/route.js', import.meta.url),
    'utf8',
  );
  assert.match(route, /answered && !run\.clarification/, 'and it is not counted as a question');
});

/* ── learning candidates ───────────────────────────────────────────────── */

test('weaknesses are counted from public personal runs, as ids, and activate nothing', () => {
  const run = (x = {}) => ({
    org_id: null,
    attachment_name: null,
    scope: 'public',
    depth: 'standard',
    question: 'SECRET',
    plan: {
      outcome: {
        sources: { news: 'failed', capex_monetization: 'read' },
        rounds: [
          { read: [{ source: 'capex_monetization', gap: 'missing_history', outcome: 'read' }] },
        ],
        gaps: ['missing_peer_comparison'],
        parts: [{ objective: 'price_move', state: 'unresolved' }],
        corrections: ['market_odds', 'wrong_denominator'],
        unlike: ['ownership_matched'],
        cohort: 'no_match',
        asked: false,
        unsupported: ['short_interest'],
        unopened: ['corporate_events'],
      },
      brief: {
        reading: {
          primary: 'valuation',
          resolution: { stage: 'tentative', modelReason: 'several_readings' },
        },
      },
      writer: { truncated: true, failure: null },
    },
    ...x,
  });
  const six = Array.from({ length: 6 }, () => run());
  const out = learningCandidates(six);
  assert.deepEqual(
    new Set(out.candidates.map((c) => c.category)),
    new Set([
      'deterministic_safeguard',
      'semantic_routing',
      'planning',
      'evidence_acquisition',
      'presentation',
    ]),
  );
  assert.ok(out.candidates.every((c) => c.state === 'candidate' && c.look));
  const signals = new Set(out.candidates.map((c) => c.signal));
  for (const s of [
    'ambiguous',
    'wrong_capability',
    'not_offered',
    'unlike_periods',
    'unmatched_managers',
    'wrong_denominator',
    'not_opened',
  ])
    assert.ok(signals.has(s), s);
  const again = Array.from({ length: 6 }, () => {
    const r = run();
    r.plan.outcome.asked = true;
    r.plan.outcome.rounds[0].read[0].outcome = 'empty';
    return r;
  });
  const more = new Set(learningCandidates(again).candidates.map((c) => c.signal));
  assert.ok(more.has('asked_back') && more.has('wasted_request') && !more.has('wrong_capability'));
  assert.ok(!JSON.stringify(out).includes('SECRET'));
  assert.deepEqual(learningCandidates(six.slice(0, 4)).candidates, [], 'four runs are an incident');
  for (const x of [
    { org_id: 'o' },
    { attachment_name: 'a' },
    { scope: 'user_private' },
    { scope: null },
    { scope: 'unknown' },
  ]) {
    assert.equal(mayCount(run(x)), false, JSON.stringify(x));
    assert.equal(learningCandidates(six.map((r) => ({ ...r, ...x }))).counted, 0);
  }
  const src = readFileSync(
    new URL('../src/lib/sonar/learning/candidates.js', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(src, /\.(?:insert|update|upsert|rpc)\(|SNAPSHOT/);
});

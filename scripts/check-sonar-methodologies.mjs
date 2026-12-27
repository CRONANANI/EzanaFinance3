/**
 * Phase IV: the method a question gets, the level of answer it asks for, how a measure may be
 * described, how far a capability is proven, and the reads corrected from production records.
 * No model, no network. The database function runs on a throwaway local Postgres.
 *   npm run test:sonar-methodologies
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import {
  MEASURES,
  explainedVariation,
  misreading,
  sensitivityAssumptions,
} from '../src/lib/sonar/finance/interpretation.js';
import {
  METHODOLOGIES,
  methodBlock,
  methodologiesFor,
  sourcePreferences,
} from '../src/lib/sonar/engine/methodologies.js';
import { LEVELS, levelOf } from '../src/lib/sonar/capabilities/levels.js';
import { allContracts, contractFor } from '../src/lib/sonar/capabilities/contracts.js';
import {
  MATURITY,
  PRODUCTION,
  INDEPENDENT,
  evaluationPriority,
  maturityOf,
} from '../src/lib/sonar/capabilities/maturity.js';
import { RETURNED_NOTHING } from '../src/lib/sonar/capabilities/validation.js';
import { SOURCES } from '../src/lib/sonar/engine/domains.js';
import { DEVELOPMENT, HELDOUT } from '../src/lib/sonar/engine/eval/planning-cases.js';
import { checkPlanning } from '../src/lib/sonar/engine/eval/planning-check.js';
import { ANSWER_CASES, ANSWER_HELDOUT } from '../src/lib/sonar/engine/eval/answer-cases.js';
import {
  CATEGORIES,
  categoryScores,
  judge,
  summarizeCategories,
} from '../src/lib/sonar/engine/eval/answer-rubric.js';
import { portfolioAnswer } from '../src/lib/sonar/engine/eval/answer-suite.js';
import {
  LDA_ISSUES,
  codesForBuckets,
  companyLobbying,
  countReports,
} from '../src/lib/sonar/engine/lobbying-read.js';
import { runSynthetic } from '../src/lib/sonar/dev/portfolio-run.js';
import { REFERENCE } from '../src/lib/sonar/dev/portfolio-fixtures.js';
import { checkSentence, synthesisInput } from '../src/lib/sonar/portfolio/synthesis.js';
import { sectorsBesideIndex } from '../src/lib/sonar/portfolio/lookthrough.js';
import { SYNTHESIS_SYSTEM } from '../src/lib/sonar/engine/findings.js';
import { startPg } from './lib/pg-harness.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ask = (q, page) => runSynthetic(q, REFERENCE(), page ? { page } : {}).payload;

/* ── the method ─────────────────────────────────────────────────────────── */

test('questions used to write the methods all reach the right research', () => {
  for (const c of DEVELOPMENT) {
    const r = checkPlanning(c);
    assert.ok(r.ok, `${c.question}: got ${r.got}, want ${r.want}, extra ${r.extra}`);
  }
});

test('held-out questions: the recorded first result is what the code does, and is not tuned', () => {
  const kept = JSON.parse(read('docs/sonar/evaluation/planning-heldout-2026-12-27.json'));
  const third = kept.rounds.at(-1);
  assert.equal(third.of, HELDOUT.length);
  const missed = HELDOUT.map(checkPlanning)
    .filter((r) => !r.ok)
    .map((r) => r.question);
  /* Better is welcome; a new miss is a regression. */
  for (const q of missed) assert.ok(third.missed.includes(q), `now missed: ${q}`);
  const used = new Set(DEVELOPMENT.map((c) => c.question));
  for (const c of HELDOUT) assert.ok(!used.has(c.question), c.question);
});

test('a source the reader names is kept, and a method never applies without a company', () => {
  const co = { company: { ticker: 'SYN' } };
  const q = 'Is it overvalued, and are institutions buying it?';
  const off = sourcePreferences(methodologiesFor(q, co), q).off;
  assert.ok(!off.includes('institutional_13f'));
  assert.ok(off.includes('lobbying_company'));
  assert.deepEqual(methodologiesFor('Which bonds are overvalued?', {}), []);
  for (const m of METHODOLOGIES) {
    for (const s of [...m.needs, ...m.supplementary, ...m.off]) assert.ok(SOURCES[s], s);
    assert.ok(!m.needs.some((s) => m.off.includes(s)), m.id);
    assert.ok(m.limits && m.structure.length && m.horizon && m.compare, m.id);
  }
});

test('the writer gets method and definitions, never a figure or a source text', () => {
  const brief = {
    level: 'comparative',
    structure: ['a', 'b'],
    label: 'Valuation',
    comparisonGroup: 'peers',
    limits: ['A high multiple is not proof of overvaluation.'],
  };
  const t = methodBlock(brief, 'What is its beta and correlation?');
  assert.match(t, /not evidence and is never cited/);
  assert.match(t, /Beta \(percent move/);
  assert.equal(methodBlock(null), '');
  assert.ok(!/\$\d|\[\d/.test(t));
  assert.ok(SYNTHESIS_SYSTEM.length > 0);
  assert.match(read('src/lib/sonar/engine/engine.js'), /methodBlockEnabled\(\)/);
});

/* ── the level ──────────────────────────────────────────────────────────── */

test('five levels, each with the evidence it needs and what to do without it', () => {
  assert.deepEqual(
    Object.values(LEVELS).map((l) => l.n),
    [1, 2, 3, 4, 5],
  );
  for (const l of Object.values(LEVELS)) assert.ok(l.requires.length && l.without && l.answer);
  assert.match(LEVELS.diagnostic.without, /hypotheses/);
  assert.equal(levelOf('What is the P/E of Apple?'), 'descriptive');
  assert.equal(levelOf('Why did it fall?'), 'diagnostic');
  assert.equal(levelOf('What happens if rates rise?'), 'scenario');
  /* Every kind of question has a portfolio analysis that can support it. */
  const pf = allContracts().filter((c) => c.kind === 'portfolio');
  for (const l of Object.keys(LEVELS))
    assert.ok(
      pf.some((c) => c.levels[l].ok),
      l,
    );
  /* No source of records claims to explain on its own or to offer options. */
  for (const c of allContracts().filter((x) => x.kind === 'source')) {
    assert.equal(c.levels.strategic.ok, false);
    if (c.levels.diagnostic.ok) assert.match(c.levels.diagnostic.why, /beside other dated/);
  }
});

/* ── what a measure means ───────────────────────────────────────────────── */

test('correlation 0.78 is 61% of past variation, as a model and not as a cause', () => {
  assert.equal(
    explainedVariation(0.78 ** 2, 'SPY'),
    'a straight-line model on SPY explains about 61% of its past daily return variation',
  );
  const text = ask('How closely does my portfolio track the S&P 500?').summary.join(' ');
  assert.match(text, /statistical fit, a straight-line model on SPY explains about 61%/);
  assert.doesNotMatch(text, /how often they move/);
});

test('misreadings are caught, and saying that something is not the case is fine', () => {
  const id = (s) => misreading(s)?.id || null;
  assert.equal(id('The index caused 61% of its return variation.'), 'explained_is_not_caused');
  assert.equal(id('SPY drives most of the variance.'), 'explained_is_not_caused');
  assert.equal(id('Its returns were driven by the market.'), 'explained_is_not_caused');
  assert.equal(
    id('Correlation 0.78 means they agree 78% of the time.'),
    'correlation_is_not_frequency',
  );
  assert.equal(
    id('A correlation of 0.78 means the index explains 78% of its variation.'),
    'r2_is_correlation_squared',
  );
  assert.equal(
    id('A tracking error of 13% means it underperformed.'),
    'tracking_error_is_not_a_loss',
  );
  assert.equal(
    id('A low correlation with the index means the portfolio is diversified.'),
    'diversified_is_not_uncorrelated',
  );
  assert.equal(
    id('With a beta of 1.3 the worst case is a loss of 26%.'),
    'sensitivity_is_not_a_stress_test',
  );
  for (const ok of [
    'This does not mean the index caused the variation.',
    'Its correlation is 0.78, and a straight-line model explains about 61% of its variation.',
    'Beta was 1.33 over the period.',
    'Tracking error was 12.9% a year.',
    'The market fell 5% and the portfolio returned less.',
  ])
    assert.equal(id(ok), null, ok);
  for (const m of Object.values(MEASURES))
    assert.ok(m.unit && m.window && m.says && m.assumes && m.not, m.id);
});

test('a market fall is a conditional estimate with every assumption stated', () => {
  const a = sensitivityAssumptions({ size: 0.2, benchmark: 'SPY', observations: 269 });
  assert.equal(a.alphaIncluded, false);
  assert.equal(a.companySpecificRisk, 'excluded');
  for (const re of [
    /269 trading days/,
    /SPY/,
    /today’s weights/,
    /beta stays the same/,
    /alpha/,
    /company-specific/,
    /extreme market/,
    /not a full stress test/,
  ])
    assert.match(a.note, re);
  const p = ask('What happens to my portfolio if the market falls 20%?');
  assert.match(p.headline, /^If past betas held/);
  assert.equal(p.stress.assumptions.window.observations > 200, true);
  assert.ok(p.limitations.includes(p.stress.assumptions.note));
  /* The size in the question is used, whatever the tense. */
  assert.equal(ask('If the market dropped 30%, what would my portfolio lose?').stress.size, 0.3);
});

test('recorded, replayed and hypothetical figures are told apart, and mixing them is refused', () => {
  const p = ask('How could I diversify my mock portfolio away from the S&P 500?');
  const basis = new Set(p.facts.map((f) => f.basis));
  for (const b of ['practice', 'replay', 'hypothetical', 'holdings']) assert.ok(basis.has(b), b);
  const after = p.facts.find(
    (f) => f.basis === 'replay' && f.kind === 'volatility' && /after/.test(f.label),
  );
  const tickers = new Set(['SPY']);
  assert.match(
    checkSentence(`Your portfolio had a volatility of ${after.text}.`, [after], { tickers }),
    /not what the account did/,
  );
  assert.equal(
    checkSentence(`That mix would have had a volatility of ${after.text}.`, [after], { tickers }),
    null,
  );
  assert.match(checkSentence('SPY caused the variation.', [], { tickers }), /not a cause/);
  const sent = JSON.parse(synthesisInput(p, { level: 'strategic' }));
  assert.ok(sent.facts.every((f) => f.basis));
  assert.match(sent.basisMeans.replay, /not the account’s history/);
  assert.match(sent.questionLevel, /strategic question/);
  assert.ok(sent.definitions.some((d) => d.startsWith('Correlation')));
});

test('sector weights beside the index: worked by hand, and refused when the index is unknown', () => {
  const look = {
    status: 'ok',
    sectors: [
      { sector: 'Tech', weight: 0.6 },
      { sector: 'Energy', weight: 0.4 },
    ],
    coverage: { sector: 1 },
  };
  const fund = {
    reportDate: '2026-09-30',
    rows: [
      ['A', 50],
      ['B', 30],
      ['C', 12],
      ['D', 8],
    ].map(([ticker, pct]) => ({ ticker, pct })),
  };
  const sectorOf = { A: 'Tech', B: 'Health', C: 'Energy' };
  const positions = [
    { ticker: 'A', type: 'stock', value: 60 },
    { ticker: 'Z', type: 'stock', value: 40 },
  ];
  const x = sectorsBesideIndex({ look, fund, sectorOf, proxy: 'IDX', positions });
  const of = Object.fromEntries(x.rows.map((r) => [r.sector, r]));
  assert.deepEqual([of.Tech.own, of.Tech.index, of.Tech.gap], [0.6, 0.5, 0.1]);
  assert.deepEqual([of.Health.own, of.Health.index, of.Health.gap], [0, 0.3, -0.3]);
  assert.equal(x.coverage.index, 0.92);
  assert.equal(x.inIndex, 0.6);
  assert.equal(
    sectorsBesideIndex({ look, fund, sectorOf: { A: 'Tech' }, proxy: 'IDX' }).status,
    'none',
  );
  assert.equal(sectorsBesideIndex({ look, fund, sectorOf, proxy: null }).status, 'none');
  assert.match(
    ask('How does my technology exposure compare with the Russell 2000?').headline,
    /cannot be shown/,
  );
});

test('why it moves like an index: the similarity is measured, the reasons are not called causes', () => {
  const p = ask('Why has my portfolio behaved similarly to the S&P 500?');
  const t = p.summary.join(' ');
  assert.equal(p.scenario.primary, 'benchmark_why');
  assert.match(t, /measures the similarity, it does not explain it/);
  assert.match(t, /To test an explanation/);
  for (const s of p.summary) assert.equal(misreading(s), null, s);
  assert.ok(p.limitations.some((l) => /do not prove what caused it/.test(l)));
});

/* ── how far it is proven ───────────────────────────────────────────────── */

test('maturity comes from records and independent figures, not from tests passing', () => {
  const all = allContracts();
  for (const c of all) assert.ok(MATURITY[c.maturity.level] && c.maturity.next, c.id);
  assert.ok(
    all.every((c) => c.maturity.level <= 3),
    'no written evaluation has run',
  );
  assert.equal(contractFor('product_segments').maturity.level, 0, 'nothing in 24 runs');
  assert.equal(contractFor('lobbying_company').maturity.level, 1, 'a new read proves nothing yet');
  assert.equal(contractFor('market_snapshot').maturity.level, 3);
  assert.equal(contractFor('portfolio:benchmark').maturity.level, 2);
  assert.equal(contractFor('portfolio:sector_index').maturity.level, 1);
  for (const [s, [runs, ok, some]] of Object.entries(PRODUCTION)) {
    assert.ok(SOURCES[s], s);
    assert.ok(runs >= ok && ok >= some, s);
  }
  for (const f of new Set(Object.values(INDEPENDENT))) assert.match(read(f), /independent/);
  /* A person has to sign, and an authenticated run has to exist, for the last level. */
  const id = 'market_snapshot';
  const of = (v) => maturityOf({ id, kind: 'source' }, { validation: { [id]: v } }).level;
  assert.equal(of({ written: 'passed' }), 4);
  assert.equal(of({ written: 'passed', reviewed: { by: 'x', at: '2027-01-01' } }), 4);
  assert.equal(
    of({
      written: 'passed',
      reviewed: { by: 'x', at: '2027-01-01' },
      authenticated: { at: '2027-01-01' },
    }),
    5,
  );
});

test('a level says nothing about a plan, and only a source that returned nothing holds questions back', () => {
  assert.doesNotMatch(
    read('src/lib/sonar/capabilities/maturity.js'),
    /entitlement|isPro\b|subscription/,
  );
  for (const id of RETURNED_NOTHING) assert.equal(contractFor(id).maturity.level, 0, id);
  const order = evaluationPriority(
    [contractFor('news'), contractFor('council')],
    new Map([['council', new Set([1, 2])]]),
  );
  assert.equal(order[0].id, 'council');
});

/* ── the evaluation ─────────────────────────────────────────────────────── */

test('ten categories, final examples kept apart, and the first answers preserved', () => {
  assert.equal(Object.keys(CATEGORIES).length, 10);
  const dev = new Set(ANSWER_CASES.map((c) => c.question));
  for (const c of ANSWER_HELDOUT) {
    assert.ok(!dev.has(c.question), c.id);
    assert.ok(contractFor(c.evidence), c.id);
  }
  const rows = ANSWER_HELDOUT.filter((c) => c.kind === 'portfolio').map((c) => {
    const a = portfolioAnswer(ask(c.question));
    const verdict = judge(a, c);
    assert.deepEqual(verdict.hard, [], c.id);
    assert.equal(verdict.status, 'needs_review', 'only a person passes an answer');
    return { verdict };
  });
  const sum = summarizeCategories(rows);
  assert.equal(sum.numerical_accuracy.mean, 1);
  assert.equal(sum.answer_completeness.mean, 1);
  assert.equal(sum.research_depth.n, 0, 'code does not score depth');
  const wrong = { text: 'SPY caused the variation.', evidence: [], figures: [], ran: [] };
  assert.equal(categoryScores(wrong, ANSWER_CASES[0]).financial_interpretation, 0);
  const base = JSON.parse(read('docs/sonar/evaluation/baseline-2026-12-27.json'));
  assert.equal(base.rubric, 'answer-rubric-v1');
  assert.ok(base.cases.length >= 11);
  assert.match(JSON.stringify(base), /variance to the index/, 'the wording before the change');
});

/* ── corrected reads ────────────────────────────────────────────────────── */

const F = (o) => ({
  client_key: 'C',
  firm_key: 'X',
  year: 2026,
  quarter: 'q1',
  amount: 100,
  posted: '2026-04-20',
  issue_codes: ['TAX'],
  ...o,
});

test('lobbying: an amendment replaces, and a client’s own report already holds its firms’ fees', () => {
  const r = countReports([
    F({ firm_key: 'C', amount: 1000 }),
    F({ firm_key: 'C', amount: 1200, posted: '2026-05-01' }),
    F({ firm_key: 'X', amount: 100 }),
    F({ firm_key: 'X', quarter: 'q2', amount: 50, issue_codes: ['TRD'] }),
    F({ firm_key: 'Y', quarter: 'q2', amount: 70 }),
    F({ firm_key: 'Y', quarter: 'q3', amount: 0 }),
  ]);
  assert.equal(r.total, 1200 + 50 + 70);
  assert.equal(r.filings, 3);
  assert.deepEqual(r.byYear, { 2026: 1320 });
  assert.deepEqual(codesForBuckets(['energy']).sort(), ['CAW', 'ENG', 'ENV', 'FUE', 'NAT', 'WAS']);
  assert.equal(Object.keys(LDA_ISSUES).length, 79);
});

test('lobbying: read by indexed key, all pages, and a failed read is not "no lobbying"', async () => {
  const pages = [];
  const admin = (facts, error = null) => ({
    from: (t) => {
      const q = {
        select: () => q,
        in: () => q,
        eq: () => q,
        gte: () => q,
        lte: () => q,
        order: () => q,
      };
      q.limit = async () => ({ data: [{ client_name: 'SYN INC', client_key: 'C' }], error: null });
      q.range = async (a, b) => {
        pages.push(a);
        return error ? { data: null, error } : { data: facts.slice(a, b + 1), error: null };
      };
      if (t === 'lobbying_client_tickers')
        q.then = (ok) => ok({ data: [{ client_name: 'SYN INC', ticker: 'syn' }], error: null });
      return q;
    },
  });
  const many = Array.from({ length: 1500 }, (_, i) => F({ uuid: i, firm_key: `F${i}`, amount: 1 }));
  const r = await companyLobbying(admin(many), {
    tickers: ['SYN'],
    years: { from: 2024, to: 2026 },
  });
  assert.deepEqual(pages, [0, 1000]);
  assert.equal(r.rows[0].ticker, 'SYN');
  assert.equal(r.rows[0].total_amount, 1500);
  assert.equal(r.truncated, false);
  await assert.rejects(
    companyLobbying(admin([], { message: 'timeout' }), {
      tickers: ['SYN'],
      years: { from: 2024, to: 2026 },
    }),
    /timeout/,
  );
  for (const f of ['sources', 'sources-memo', 'sources-positioning'])
    assert.doesNotMatch(
      read(`src/lib/sonar/engine/${f}.js`),
      /if \(error \|\|[^)]*\)+ return \{ items: \[\] \}/,
      `${f}: a failed read must not look empty`,
    );
});

test('segments: the fiscal year stands in when no quarter is returned, and is called one', () => {
  const src = read('src/lib/sonar/engine/sources-memo.js');
  assert.match(src, /read\('quarter'\), read\('annual'\)/);
  assert.match(src, /quarterly \? 'quarter' : 'fiscal year'/);
});

const dir = new URL('../supabase/migrations', import.meta.url).pathname;
const pg = await startPg({ migrations: [] });
after(() => pg?.stop());
test(
  'the lobbying leaders function follows the same rules and is closed to browsers',
  { skip: pg ? false : 'no local Postgres' },
  () => {
    pg.sql(`do $$ begin
      if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
      if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
      if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
    end $$;
    create table lobbying_page_fact(uuid int, client_name text, client_key text, firm_key text, year int, quarter text, amount numeric, posted timestamptz, paid boolean, issue_codes text[]);
    create table lobbying_client_tickers(client_name text primary key, ticker text, verified boolean);
    insert into lobbying_client_tickers values ('SYN INC','syn',true),('OTHER','oth',false);
    insert into lobbying_page_fact values
     (1,'SYN INC','C','C',2026,'q1',1000,'2026-04-20',true,'{TAX}'),
     (2,'SYN INC','C','C',2026,'q1',1200,'2026-05-01',true,'{TAX}'),
     (3,'SYN INC','C','X',2026,'q1',100,'2026-04-20',true,'{TAX}'),
     (4,'SYN INC','C','X',2025,'q4',50,'2026-01-20',true,'{TAX}'),
     (5,'OTHER','O','X',2026,'q1',900,'2026-04-20',true,'{TAX}'),
     (6,'OTHER','O','X',2026,'q2',900,'2026-07-20',true,'{TRD}'),
     (7,'OTHER','O','X',2020,'q2',900,'2020-07-20',true,'{TAX}');`);
    pg.file(path.join(dir, '20261227190000_sonar_lobbying_leaders_fast.sql'));
    pg.file(path.join(dir, '20261227190000_sonar_lobbying_leaders_fast.sql'));
    const q = (args) =>
      pg.sql(
        `select string_agg(client_name||':'||coalesce(ticker,'-')||':'||total_amount||':'||filings||':'||by_year::text, ' ') from sonar_lobbying_leaders_fast(${args})`,
      );
    assert.equal(
      q("array['TAX'],2024,2026,5"),
      'SYN INC:SYN:1250:2:{"2025": 50, "2026": 1200} OTHER:-:900:1:{"2026": 900}',
    );
    assert.match(q('null,2024,2026,1'), /^OTHER:-:1800:2/);
    assert.equal(
      pg.sql(
        "select has_function_privilege('anon','sonar_lobbying_leaders_fast(text[],int,int,int)','execute')",
      ),
      'f',
    );
    assert.equal(
      pg.sql(
        "select has_function_privilege('service_role','sonar_lobbying_leaders_fast(text[],int,int,int)','execute')",
      ),
      't',
    );
  },
);

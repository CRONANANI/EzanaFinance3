/**
 * Links between datasets: evidence, entities in time, disclosed trades, first reported figures, statistics, what is
 * missing from 13F quarters, and notifications that stay off (Phase VII, Dec 29 2026). Expected figures are worked
 * out by hand. SQL 17 and SQL 18 run exactly as written on a throwaway local Postgres. No network, no model.
 *   npm run test:sonar-cross
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const at = (f) => import(`../src/lib/${f}.js`);
const { RELATIONS, conclude, distinct, observe } = await at('sonar/cross/evidence');
const { THEMES, crossAsks } = await at('sonar/cross/themes');
const { crossStudy, crossFigures } = await at('sonar/cross/study');
const { OBSERVERS, commitmentsBesideGrowth } = await at('sonar/cross/observations');
const { ruleEvents, ruleBears } = await at('sonar/cross/rules');
const { disclosureStudy } = await at('sonar/cross/disclosures');
const { attentionBesideSales } = await at('sonar/cross/attention');
const { acrossNames, correlation, lagged, rolling, shifted } = await at('sonar/cross/stats');
const { clientLinks, entityLink, matchOn, namesOf, successionLinks } =
  await at('sonar/entities/timeline');
const { asKnownOn, versionsOf } = await at('sec/fact-versions');
const { STUDIES, STUDY_CLASS, studyReady } = await at('sonar/signals/studies');
const { SIGNALS } = await at('sonar/signals/registry');
const { DATASET } = await at('sonar/readiness/contracts');
const { STATES, readinessOf, suitability } = await at('sonar/readiness/state');
const { checkStudy } = await at('sonar/scenario/figures');
const { CAPABILITY_OF, forwardAsk, withLinks } = await at('sonar/scenario/ask');
const { runForward, forwardItems, forwardLines } = await at('sonar/scenario/run');
const { RESEARCH_CAPABILITY } = await at('sonar/capabilities/research-capabilities');
const { SOURCES } = await at('sonar/engine/domains');
const { RELATIONSHIP } = await at('sonar/reasoning/relationships');
const { panelComponents } = await at('sonar/presentation/panel-components');
const { drawable } = await at('sonar/presentation/answer-dashboard');
const { gateFor, limitPanels } = await at('sonar/presentation/stored-access');
const { PANEL_SOURCE } = await at('sonar/presentation/panel-source');
const { SOURCE_DATASET } = await at('sonar/engine/planner');
const capitol = await at('notifications/capitol-trades');

const near = (a, b, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const B = 1e9;
const NOW = new Date('2026-12-29T00:00:00Z');
const doc = (f) => readFileSync(new URL(`../docs/security/sql/${f}`, import.meta.url), 'utf8');
const block = (d, head) =>
  d
    .split(`\n## ${head}\n`)[1]
    .split('\n## ')[0]
    .match(/```sql\n([\s\S]*?)```/)[1];

const PANELS = {
  financials: {
    ticker: 'TEST',
    years: [
      [2025, 110],
      [2024, 100],
      [2023, 80],
    ].map(([y, r]) => ({ periodEnd: `${y}-12-31`, revenue: r * B, operating_income: r * B * 0.1 })),
    quarters: [],
  },
  disclosures: [
    {
      kind: 'customer_concentration',
      form: '10-K',
      filedAt: '2026-02-10',
      quotes: [
        {
          quote: 'In 2025, sales to the U.S. Government represented 60% of our total net sales.',
          period: '2025',
        },
      ],
    },
  ],
  contractsProfile: {
    ticker: 'TEST',
    lastComplete: 2025,
    takenBack: 0,
    agencyWindow: { from: 2023, to: 2025, total: 150 * B },
    agencies: [{ agency: 'Department of Defense', share: 0.8 }],
    years: [
      [2023, 40],
      [2024, 50],
      [2025, 60],
    ].map(([fy, a]) => ({ fy, amount: a * B, takenBack: 0, complete: true })),
    awards: [
      {
        agency: 'Department of Defense',
        recipient: 'Test Co',
        obligated: 2 * B,
        ceiling: 9 * B,
        date: '2025-03-01',
        piid: 'P1',
      },
    ],
  },
};

test('every theme is whole: capability, sources, calculations and datasets exist, and no company is named', () => {
  for (const t of THEMES) {
    const c = RESEARCH_CAPABILITY[CAPABILITY_OF[t.id]];
    assert.ok(c?.forward && c.run === t.id, t.id);
    for (const s of [...c.required, ...c.context]) assert.ok(SOURCES[s], `${t.id}: ${s}`);
    for (const r of t.calculations) assert.ok(RELATIONSHIP[r], r);
    for (const d of t.datasets) assert.ok(DATASET[d], `${t.id}: ${d}`);
    for (const k of ['mechanism', 'alternatives', 'confounders', 'limits'])
      assert.ok(t[k].length, `${t.id} ${k}`);
    assert.ok(OBSERVERS[t.id] && t.temporal && t.matching && t.contradictory);
  }
  for (const f of ['themes', 'observations', 'study'])
    assert.doesNotMatch(
      readFileSync(new URL(`../src/lib/sonar/cross/${f}.js`, import.meta.url), 'utf8'),
      /\b(?:NVDA|Nvidia|Boeing|Lockheed|Apple|Tesla)\b/i,
    );
});

test('a link is found from what the question was read to need, not from a dataset alone', () => {
  const ask = (q, capabilities) => crossAsks(q, { capabilities, ticker: 'TEST' });
  assert.deepEqual(
    ask('Do government contracts affect its margins?', ['government_dependency', 'profitability']),
    ['cross_procurement'],
  );
  assert.deepEqual(
    ask('How do institutional positions compare with its earnings?', [
      'institutional_ownership',
      'financial_statements',
    ]),
    ['cross_positioning'],
  );
  assert.deepEqual(ask('Does search interest relate to its revenue?', ['revenue_growth']), [
    'cross_consumer',
  ]);
  assert.deepEqual(ask('Who owns the shares?', ['institutional_ownership']), []);
  assert.deepEqual(ask('How strong is the business?', ['financial_statements']), []);
  assert.deepEqual(
    crossAsks('Do contracts affect margins?', {
      capabilities: ['government_dependency'],
      ticker: null,
    }),
    [],
  );
  const both = withLinks(forwardAsk('What if revenue falls 10%?', { company: 'TEST' }), [
    'cross_procurement',
  ]);
  assert.deepEqual(both.asks, ['cross_procurement', 'earnings_scenarios']);
  assert.equal(withLinks(null, []), null);
});

test('evidence: exposure is not an effect, repeats are one, and more records are not more proof', () => {
  const o = (relation, id, x = {}) => observe(relation, { id, text: 'x', ...x });
  assert.equal(conclude([o('exposure', 'a'), o('context', 'b')]).state, 'exposure_only');
  assert.equal(conclude([o('direct', 'a'), o('against', 'b')]).state, 'mixed');
  assert.equal(conclude([o('association', 'a')]).state, 'indirect_only');
  assert.equal(
    conclude(Array.from({ length: 20 }, (_, i) => o('context', `c${i}`))).state,
    'not_established',
  );
  const d = distinct([
    o('indirect', 'a', { origin: 'filing-1' }),
    o('indirect', 'b', { origin: 'filing-1' }),
    o('indirect', 'c'),
  ]);
  assert.deepEqual([d.kept.length, d.repeats], [2, 1]);
  assert.throws(() => o('proves', 'a'));
  assert.ok(!Object.values(RELATIONS).some((x) => /\d|score|confidence/i.test(x)));
});

test('procurement: commitments are not revenue, years line up, and a cut works on the stated share only', () => {
  const rows = commitmentsBesideGrowth(PANELS);
  const r24 = rows.find((r) => r.fy === 2024);
  near(r24.change, 0.25);
  /* The company year that ends 2 to 14 months after September 2024: December 2024, 100 on 80. */
  near(r24.next, 0.25);
  const s = crossStudy('cross_procurement', { panels: PANELS, ticker: 'TEST', now: NOW });
  assert.deepEqual(checkStudy(s), []);
  assert.equal(s.links.state, 'exposure_only');
  assert.match(JSON.stringify(s.links.evidence), /possible \$9\.0 billion|possible \$9 billion/);
  assert.match(s.limits.join(' '), /commitment is not revenue/);
  assert.equal(
    s.links.evidence.find((e) => e.id === 'commitments_then_revenue').relation,
    'insufficient',
    'two years show nothing',
  );
  const cut = crossFigures('cross_procurement', {
    panels: PANELS,
    ticker: 'TEST',
    question: 'What if the government cuts spending?',
  });
  assert.deepEqual(checkStudy(cut), []);
  near(cut.outputs[1].value, -0.06);
  assert.equal(cut.outputs[1].kind, 'hypothetical');
  const { disclosures: _, ...bare } = PANELS;
  assert.equal(
    crossFigures('cross_procurement', {
      panels: bare,
      ticker: 'TEST',
      question: 'What if the government cuts spending?',
    }).id,
    'commitments_and_revenue',
    'no stated share, no scenario',
  );
});

test('rules: a proposal is not a rule, publication is not effect, and no company is said to be affected', () => {
  const data = {
    documents: [
      {
        id: '2026-1',
        documentType: 'PRORULE',
        title: 'Proposed',
        primaryAgency: 'EPA',
        publicationDate: '2026-12-01',
        effectiveDate: null,
        sectors: ['energy'],
      },
      {
        id: '2026-2',
        documentType: 'RULE',
        title: 'Final',
        primaryAgency: 'FDA',
        publicationDate: '2026-11-01',
        effectiveDate: '2027-01-15',
        sectors: ['healthcare'],
      },
      {
        id: '2026-3',
        documentType: 'NOTICE',
        title: 'Notice',
        publicationDate: '2026-12-02',
        sectors: ['energy'],
      },
    ],
  };
  const rules = ruleEvents(data);
  assert.deepEqual(
    rules.map((r) => [r.number, r.status, r.final, r.effective]),
    [
      ['2026-1', 'Proposed rule', false, null],
      ['2026-2', 'Final rule', true, '2027-01-15'],
    ],
  );
  assert.ok(rules.every((r) => r.applies === null));
  assert.ok(
    ruleBears(rules[0], { issues: ['Energy/Nuclear'] }) &&
      !ruleBears(rules[1], { issues: ['Energy/Nuclear'] }),
  );
  const s = crossStudy('cross_regulation', {
    ticker: 'TEST',
    now: NOW,
    panels: {
      federalRules: { rules },
      lobbyingProfile: {
        issues: [{ issue: 'Energy/Nuclear', reports: 4 }],
        byYear: [
          { year: 2024, amount: 1e6 },
          { year: 2025, amount: 2e6 },
          { year: 2026, amount: 1e5 },
        ],
      },
    },
  });
  assert.deepEqual(checkStudy(s), []);
  const text = JSON.stringify(s);
  assert.match(text, /A proposal binds nobody yet/);
  assert.match(text, /not established/);
  assert.match(text, /in 2025, \+100/, 'the year in progress is not compared');
  assert.equal(s.links.state, 'not_established');
  assert.doesNotMatch(text, /influenced|because of its lobbying/i);
});

const sessions = Array.from({ length: 200 }, (_, i) =>
  new Date(Date.UTC(2026, 0, 1) + i * 864e5).toISOString().slice(0, 10),
);
test('disclosed trades: returns start after the disclosure, one day is one event, few events are no test', () => {
  /* The share doubles the day after the trade and is flat after that. Only a study that peeks would see it. */
  const trade = sessions[10];
  const closes = sessions.map((date, i) => ({ date, close: i <= 10 ? 100 : 200 }));
  const market = sessions.map((date) => ({ date, close: 50 }));
  const s = disclosureStudy({
    ticker: 'TEST',
    closes,
    market,
    trades: [
      { type: 'purchase', transaction_date: trade, disclosure_date: sessions[40], member: 'A' },
      { type: 'purchase', transaction_date: trade, disclosure_date: sessions[40], member: 'B' },
      { type: 'sale', transaction_date: trade, disclosure_date: null, member: 'C' },
    ],
    events: [{ filedAt: sessions[12], label: 'Reported results' }],
  });
  const h = s.purchases.horizons.find((x) => x.horizon === 21);
  assert.deepEqual([h.n, h.average, h.enough], [1, 0, false]);
  assert.deepEqual([s.withoutDisclosure, s.medianLag, s.nearCount], [1, 30, 2]);
  const x = crossStudy('cross_congress', {
    panels: { congressEvents: s, corporateEvents: {} },
    ticker: 'TEST',
    now: NOW,
  });
  assert.deepEqual(checkStudy(x), []);
  assert.equal(x.links.evidence.find((e) => e.id === 'after_purchases').relation, 'insufficient');
  assert.doesNotMatch(JSON.stringify(x), /insider|illegal|profited|earned \$/i);
  assert.deepEqual(
    checkStudy(crossFigures('cross_congress', { panels: { congressEvents: s }, ticker: 'TEST' })),
    [],
  );
});

test('attention: whole quarters against a year before, and no figure from too few', () => {
  const day0 = Date.UTC(2024, 0, 1);
  const points = Array.from({ length: 731 }, (_, i) => ({
    date: new Date(day0 + i * 864e5).toISOString().slice(0, 10),
    views: i < 366 ? 100 : 150,
  }));
  const q = (periodEnd, revenue) => ({ periodEnd, revenue });
  const a = attentionBesideSales({
    topics: [{ label: 'Brand', points }],
    quarters: [
      q('2025-12-31', 120),
      q('2025-09-30', 110),
      q('2024-12-31', 100),
      q('2024-09-30', 100),
    ],
  });
  const last = a.rows.at(-1);
  near(last.viewsGrowth, 0.5);
  near(last.salesGrowth, 0.2);
  assert.deepEqual([a.compared, a.correlation], [2, null]);
  const s = crossStudy('cross_consumer', {
    panels: { attention: a, financials: PANELS.financials },
    ticker: 'TEST',
    now: NOW,
  });
  assert.deepEqual(checkStudy(s), []);
  assert.equal(s.links.evidence.find((e) => e.id === 'attention_sales').relation, 'insufficient');
});

test('events: a filing confirms, a market does not, and its price is no probability', () => {
  const panels = {
    corporateEvents: {
      events: [
        {
          accession: 'a',
          label: 'Officer or director change',
          filedAt: '2026-12-01',
          eventDate: '2026-11-28',
          facts: [],
        },
      ],
    },
    predictionMarkets: {
      markets: [
        { title: 'Will the CEO leave by March?', date: '2026-12-20', url: 'https://example.com/m' },
      ],
    },
  };
  const s = crossStudy('cross_events', { panels, ticker: 'TEST', now: NOW });
  assert.deepEqual(checkStudy(s), []);
  const m = s.links.evidence.find((e) => /^market_/.test(e.id));
  assert.equal(m.relation, 'context');
  assert.match(m.text, /not an established probability/);
  const only = crossStudy('cross_events', {
    panels: { predictionMarkets: panels.predictionMarkets },
    ticker: 'TEST',
    now: NOW,
  });
  assert.equal(only.links.state, 'not_established');
});

test('entities: a record belongs to a company only on dates the link covers', () => {
  const links = [
    entityLink({
      from: 'Acme Systems LLC',
      to: 'BIG',
      type: 'subsidiary',
      evidence: 'filed',
      start: '2024-03-01',
    }),
    entityLink({ from: 'Undated Labs', to: 'BIG', type: 'subsidiary', evidence: 'reviewed' }),
    entityLink({
      from: 'Big Holdings Group',
      to: 'BIG',
      type: 'contractor',
      evidence: 'name_only',
    }),
    ...namesOf(
      {
        name: 'Big Corp',
        formerNames: [
          { name: 'Small Inc', from: '2010-01-01T00:00:00Z', to: '2020-06-30T00:00:00Z' },
        ],
      },
      'BIG',
    ),
  ];
  const s = (n, d) => matchOn(n, d, links).status;
  assert.equal(s('ACME SYSTEMS, L.L.C.'.replace(/\./g, ''), '2025-01-01'), 'matched');
  assert.equal(s('Acme Systems', '2020-01-01'), 'outside_period', 'before it was bought');
  assert.equal(s('Undated Labs', '2020-01-01'), 'undated');
  assert.equal(s('Big Holdings Group', '2025-01-01'), 'unmatched', 'a look-alike is not joined');
  assert.equal(s('Small Inc.', '2015-01-01'), 'matched');
  assert.equal(s('Small Inc.', '2023-01-01'), 'outside_period');
  assert.equal(
    entityLink({
      from: 'a',
      to: 'b',
      type: 'subsidiary',
      evidence: 'filed',
      start: '2025-01-01',
      end: '2020-01-01',
    }),
    null,
  );
  assert.equal(successionLinks([{ verified: false, ticker: 'X', predecessor_cik: 1 }]).length, 0);
  assert.equal(
    clientLinks([{ client_name: 'X', ticker: 'X', status: 'name_identity' }])[0].evidence,
    'legal_name',
  );
});

test('awards: only those under a name in use on the day are tied for certain', async () => {
  const { crossPanels } = await at('sonar/engine/cross-panels');
  const p = crossPanels(
    { links: namesOf({ name: 'Big Corp', formerNames: [] }, 'BIG') },
    {
      ticker: 'BIG',
      awards: [
        { recipient: 'BIG CORPORATION', date: '2025-01-01' },
        { recipient: 'ACME LLC', date: '2025-01-01' },
      ],
    },
  );
  assert.deepEqual(
    [p.entity.awards.total, p.entity.awards.matched, p.entity.awards.unmatched],
    [2, 1, 1],
  );
  const s = crossStudy('cross_procurement', {
    panels: { ...PANELS, ...p },
    ticker: 'BIG',
    now: NOW,
  });
  assert.match(JSON.stringify(s.links.evidence), /Of the 2 largest awards read, 1 were/);
});

test('first reported figures: a restatement is a later version, and a past day does not see it', () => {
  const f = (val, filed, form, accn) => ({
    start: '2024-01-01',
    end: '2024-12-31',
    val,
    filed,
    form,
    accn,
  });
  const facts = {
    facts: {
      'us-gaap': {
        Revenues: {
          units: {
            USD: [
              f(100, '2025-02-10', '10-K', 'a'),
              f(100, '2025-05-01', '10-Q', 'b'),
              f(95, '2025-06-01', '10-K/A', 'c'),
              f(97, '2026-02-10', '10-K', 'd'),
              {
                start: '2024-01-01',
                end: '2024-09-30',
                val: 70,
                filed: '2024-11-01',
                form: '10-Q',
                accn: 'n',
              },
              f(1, '2025-02-01', '8-K', 'x'),
            ],
          },
        },
      },
    },
  };
  const v = versionsOf(facts, { metrics: ['revenue'] });
  assert.deepEqual(
    v.map((r) => [r.version, r.value, r.change]),
    [
      [1, 100, 'original'],
      [2, 95, 'amended'],
      [3, 97, 'restated'],
    ],
  );
  const on = (d) => asKnownOn(v, d).map((r) => r.value);
  assert.deepEqual(
    [on('2025-01-31'), on('2025-03-01'), on('2025-07-01'), on('2026-12-01')],
    [[], [100], [95], [97]],
  );
});

test('statistics: known answers, a refused look ahead, and overlapping stretches not compared', () => {
  near(correlation([1, 2, 3, 4], [2, 4, 6, 8]), 1);
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const x = Array.from({ length: 400 }, rnd);
  const rows = x.map((v, i) => ({ date: String(i), x: v, y: (x[i - 1] ?? 0) * 2 + rnd() / 10 }));
  const l = lagged(rows, { lags: [-1, 0, 1, 2] });
  assert.ok(!l.tests.some((t) => t.lag < 0));
  near(l.tests.find((t) => t.lag === 1).value, 2, 0.02);
  assert.ok(l.tests.find((t) => t.lag === 1).stands && !l.tests.find((t) => t.lag === 0).stands);
  const flip = rolling(
    x.map((v, i) => ({ date: String(i), x: v, y: i < 200 ? v : -v })),
    { window: 63, step: 21 },
  );
  assert.ok(flip.changesSign && flip.low < -0.9 && flip.high > 0.9);
  assert.equal(rolling(rows.slice(0, 50)).status, 'none');
  assert.ok(shifted({ value: 1, se: 0.1 }, { value: 0, se: 0.1 }).clear);
  assert.ok(!shifted({ value: 1, se: 1 }, { value: 0, se: 1 }).clear);
  assert.equal(acrossNames(rows.slice(0, 5)).status, 'none');
});

test('studies: none is reviewed or a signal, and one is held back for what is not stored', () => {
  for (const s of STUDIES) {
    assert.ok(STUDY_CLASS[s.class] && !['reviewed', 'out_of_sample'].includes(s.class), s.id);
    for (const k of [
      'hypothesis',
      'mechanism',
      'universe',
      'period',
      'outcome',
      'lag',
      'sample',
      'method',
      'coverage',
    ])
      assert.ok(s[k], `${s.id} ${k}`);
    for (const n of s.needs) assert.ok(DATASET[n.dataset], `${s.id}: ${n.dataset}`);
    if (s.signal) assert.equal(SIGNALS.find((x) => x.id === s.signal)?.status, 'exploratory');
  }
  const by = Object.fromEntries(STUDIES.map((s) => [s.id, s]));
  assert.ok(studyReady(by.congress_disclosures_one_company, []).ready);
  const a = studyReady(by.awards_and_returns, []);
  assert.ok(!a.ready && a.blockers.some((b) => /cannot be rebuilt/.test(b)));
  const gone = studyReady(by.congress_disclosures_one_company, [
    {
      id: 'congress',
      label: 'Congressional trades',
      state: 'provider_unavailable',
      says: STATES.provider_unavailable,
    },
  ]);
  assert.ok(!gone.ready);
});

test('readiness: good for today is not good for the past, and one missing giant is not 2% missing', () => {
  const f = suitability({ id: 'fundamentals', state: 'current', says: '' });
  assert.deepEqual([f.descriptive.ok, f.history.ok, f.predictive.ok], [true, true, false]);
  assert.ok(suitability({ id: 'congress', state: 'current', says: '' }).predictive.ok);
  assert.ok(!suitability({ id: 'congress', state: 'not_checked' }).descriptive.ok);
  const q = (share, prior) =>
    readinessOf(
      DATASET['13f'],
      {
        checked: true,
        exists: true,
        latest: '2026-09-30',
        runs: [{ status: 'ok', finished_at: '2026-12-28' }],
        quarters: [
          {
            period: '2026-09-30',
            status: 'complete',
            completeness: {
              eligible: 100,
              processed: 99,
              complete: true,
              significance: {
                matched_value_share: share,
                prior_managers: prior,
                largest: 100,
                largest_missing: [{ cik: '1' }],
              },
            },
          },
        ],
      },
      { now: NOW },
    );
  assert.equal(q(0.995).state, 'current');
  assert.equal(q(0.9).state, 'partially_ingested');
  assert.match(q(0.9).why, /about 10% of last quarter/);
  /* Against a quarter that is itself hardly loaded, the share says nothing either way. */
  assert.equal(q(0.9, 90).state, 'partially_ingested');
  assert.equal(q(0.9, 10).state, 'current');
});

test('answers: evidence, instructions, drawing and plan limits all carry the link', () => {
  const question = 'Do government contracts affect its revenue?';
  const f = runForward(withLinks(null, ['cross_procurement']), {
    panels: PANELS,
    ticker: 'TEST',
    question,
    now: NOW,
  });
  assert.deepEqual(
    f.studies.map((s) => s.id),
    ['cross_procurement', 'commitments_and_revenue'],
  );
  assert.match(forwardItems(f)[0].text, /\[Shows exposure\][\s\S]*What would settle it/);
  assert.match(forwardLines(f).join(' '), /do not count sources as strength/);
  const drawn = panelComponents({ ...PANELS, forward: f }, ['government_dependency'], {
    ticker: 'TEST',
  });
  const map = drawn.forward.find((c) => c.type === 'links');
  assert.ok(drawable(map) && map.steps.length > 2 && map.rows.every((r) => r.status));
  assert.ok(drawn.forward.every(drawable));
  const cut = limitPanels({ forward: f }, gateFor(['congress'], { sourceDataset: SOURCE_DATASET }));
  assert.equal(cut.forward, undefined, 'no contracts in the plan, no figure from them anywhere');
  for (const p of ['congressEvents', 'attention', 'federalRules', 'predictionMarkets'])
    assert.ok(PANEL_SOURCE[p]);
});

test('Capitol notifications: old records are never news, followers only, and off unless turned on', () => {
  const r = (x) => ({
    ticker: 'AAA',
    type: 'purchase',
    member: 'M',
    transaction_date: '2026-12-01',
    disclosure_date: '2026-12-28',
    created_at: '2026-12-28T10:00:00Z',
    ...x,
  });
  const now = new Date('2026-12-29T00:00:00Z');
  assert.equal(capitol.freshDisclosures([r(), r()], { now }).length, 1);
  assert.equal(
    capitol.freshDisclosures([r({ disclosure_date: '2024-01-01' })], { now }).length,
    0,
    'a backfill stores old ones today',
  );
  assert.equal(
    capitol.freshDisclosures([r({ created_at: '2026-12-01T00:00:00Z' })], { now }).length,
    0,
  );
  assert.equal(
    capitol.freshDisclosures(
      Array.from({ length: 50 }, (_, i) => r({ ticker: `A${i}` })),
      { now },
    ).length,
    5,
  );
  const people = [
    { user_id: 1, ticker_scores: { AAA: 2 } },
    { user_id: 2, ticker_scores: { AAA: 2 }, notification_prefs: { congressional_trades: false } },
    { user_id: 3, ticker_scores: {} },
  ];
  assert.deepEqual(
    capitol.readersOf(people, 'aaa').map((p) => p.user_id),
    [1],
  );
  assert.deepEqual(
    [
      capitol.capitolDelivery({}),
      capitol.capitolDelivery({ CAPITOL_NOTIFICATIONS: 'true' }),
      capitol.capitolDelivery({ CAPITOL_NOTIFICATIONS: 'on' }),
    ],
    [false, false, true],
  );
  const route = readFileSync(
    new URL('../src/app/api/notifications/generate-capitol/route.js', import.meta.url),
    'utf8',
  );
  assert.ok(
    route.indexOf('if (!capitolDelivery())') > 0 &&
      route.indexOf('if (!capitolDelivery())') < route.indexOf('await claimDeliveries('),
    'nothing is claimed while it is off',
  );
});

test('SQL 17 and SQL 18: server only, no figure known before its period ends, large managers named', async (t) => {
  const pg = await startPg();
  if (!pg) return t.skip('no local Postgres');
  try {
    const a = doc('17_FACT_VERSIONS.md');
    assert.equal(pg.sql(block(a, 'Before')), '0');
    pg.sql(block(a, 'Run'));
    pg.sql(block(a, 'Run'));
    assert.equal(pg.sql(block(a, 'Check')), 't|f|t');
    const put = (end, filed, v, change) =>
      pg.sql(
        `insert into public.company_fact_versions (cik, ticker, concept, taxonomy_concept, period_type, period_start, period_end, unit, version, value, form, accession_no, filed_at, change) values ('1', 'T', 'revenue', 'us-gaap:Revenues', 'annual', '2024-01-01', '${end}', 'USD', ${v}, 5, '10-K', 'a', '${filed}', '${change}')`,
      );
    put('2024-12-31', '2025-02-01', 1, 'original');
    assert.throws(() => put('2024-12-31', '2024-06-01', 2, 'restated'), /check constraint/);
    assert.throws(() => put('2024-12-31', '2025-06-01', 2, 'original'), /check constraint/);
    pg.sql(`drop table if exists public.titans_13f_filers, public.sec_13f_holdings, public.sec_filings cascade;
      create table public.titans_13f_filers (period date, cik text, filer_name text, book numeric);
      create table public.sec_filings (accession_no text, cik text, form_family text, period_of_report date, parse_state text);
      create table public.sec_13f_holdings (accession_no text);
      insert into public.titans_13f_filers values ('2026-06-30', '1', 'Giant', 900), ('2026-06-30', '2', 'Small', 60), ('2026-06-30', '3', 'Empty now', 40);
      insert into public.sec_filings values ('x1', '1', 'institutional', '2026-09-30', 'retry'), ('x2', '2', 'institutional', '2026-09-30', null), ('x3', '3', 'institutional', '2026-09-30', 'empty');
      insert into public.sec_13f_holdings values ('x2');`);
    const b = doc('18_13F_SIGNIFICANCE.md');
    assert.equal(pg.sql(block(b, 'Before')), '0');
    pg.sql(block(b, 'Run'));
    pg.sql(block(b, 'Run'));
    assert.equal(pg.sql(block(b, 'Check')), 't|f');
    const r = JSON.parse(pg.sql(`select public.sec_13f_quarter_significance('2026-09-30', 2)`));
    assert.deepEqual(
      [r.prior_managers, r.matched_managers, r.matched_value_share, r.largest_read],
      [3, 2, 0.1, 1],
    );
    assert.deepEqual(
      [r.largest_missing[0].name, r.largest_missing[0].share, r.largest_missing[0].filed_not_read],
      ['Giant', 0.9, true],
    );
  } finally {
    pg.stop?.();
  }
});

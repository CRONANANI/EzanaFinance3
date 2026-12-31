/**
 * Data reliability and the links between datasets added on Dec 31 2026: the parts of the repaired jobs that can
 * be run without a network, the health of a dataset, two new sources and five new links. Synthetic data only.
 *   npm run test:sonar-research-integration
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const at = (p) => import(`../src/lib/${p}.js`);
const { readGuidance } = await at('filings/guidance');
const { saveRead } = await at('filings/store');
const { actionIds, parseActionPage, parseRecentActions } = await at('sanctions/actions');
const USA = await at('ingest/chips/usaspending');
const { healthOf, jobHealth, HEALTH } = await at('sonar/readiness/health');
const { DATASET } = await at('sonar/readiness/contracts');
const L = await at('sonar/engine/live-datasets');
const { insiderStudy, bothBought, payStudy, stakeStudy } = await at('sonar/cross/people');
const { retailBesideSales, retailKind, monthsOf } = await at('sonar/cross/retail');
const { crossStudy, crossFigures } = await at('sonar/cross/study');
const { crossAsks } = await at('sonar/cross/themes');
const { checkStudy } = await at('sonar/scenario/figures');
const { forwardAsk } = await at('sonar/scenario/ask');

const NOW = new Date('2026-12-31T12:00:00Z');
const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`);
const whole = (s) => assert.deepEqual(checkStudy(s), [], s.id);

/* ── repaired jobs ─────────────────────────────────────────────────────────────── */

test('guidance: one refused row does not lose the filing, and a fault in every row is not hidden', async () => {
  const db = (bad) => {
    const calls = [];
    const upsert = async (rows, o) => {
      calls.push({ rows, o });
      const list = [rows].flat();
      return { error: list.some(bad) ? { code: '23514', message: 'check' } : null };
    };
    return { calls, from: (t) => ({ upsert: (r, o) => (t === 'company_guidance' ? upsert(r, o) : (calls.push({ t, r }), { error: null })) }) }; // prettier-ignore
  };
  const row = (metric) => ({ metric, low: 1, high: 2, unit: 'USD', period: 'Q1', quote: 's', resolved: true }); // prettier-ignore
  const q = (metrics) => ({
    ticker: 'T',
    cik: 1,
    filing: { accession: 'a', kind: 'release', form: '8-K', filedAt: '2026-12-01' },
    got: { rows: metrics.map(row), facts: [] },
  });
  const one = db((r) => r.metric === 'bad');
  const refused = await saveRead(one, q(['revenue', 'bad', 'eps']));
  assert.deepEqual(
    refused.map((r) => r.metric),
    ['bad'],
  );
  assert.ok(one.calls.some((c) => c.t === 'company_outlook_reads' && c.r.kept === 2));
  const all = db(() => true);
  await assert.rejects(saveRead(all, q(['revenue', 'eps'])), /check/);
  assert.ok(!all.calls.some((c) => c.t === 'company_outlook_reads'), 'read again next time');
});

test('guidance: one figure said for GAAP and non-GAAP is kept unresolved, never as a third basis', () => {
  const rows = readGuidance(
    'For the first quarter of 2027, we expect GAAP and non-GAAP gross margin of approximately 34.5%.',
  );
  assert.ok(rows.length);
  for (const r of rows) {
    assert.ok([null, 'gaap', 'non_gaap'].includes(r.basis));
    if (!r.basis) assert.equal(r.resolved, false);
  }
});

test('sanctions: a notice is read from its own page, and only when that page states its date', () => {
  assert.deepEqual(parseRecentActions('<div id="list">Loading actions…</div>'), []);
  const page = (d) =>
    `<title>Somalia General License | Office of Foreign Assets Control</title><h1><span>Issuance of Somalia General License</span></h1><div>Release Date ${d}</div>`;
  const a = parseActionPage(page('12/30/2026'), '20261230');
  assert.equal(a.date, '2026-12-30');
  assert.equal(a.title, 'Issuance of Somalia General License');
  assert.equal(parseActionPage(page('12/30/2026'), '20261230_33').id, '20261230_33');
  assert.equal(parseActionPage(page('12/29/2026'), '20261230'), null, 'another day’s page');
  assert.equal(parseActionPage('<h1>Page not found</h1> 12/30/2026', '20261230'), null);
  assert.deepEqual(actionIds('2026-12-24', '2026-12-28'), ['20261228', '20261225', '20261224']);
});

test('semiconductor awards: a loan is asked for by its own fields, and one kind failing keeps the other', async () => {
  const b = USA.buildBody({ codes: ['07'], page: 1, endDate: '2026-12-31', amount: 'Loan Value' });
  assert.equal(b.sort, 'Loan Value');
  assert.ok(b.fields.includes('Issued Date') && !b.fields.includes('Award Amount'));
});

/* ── health ────────────────────────────────────────────────────────────────────── */

test('health: a missing key, a late publisher and a broken job are three things', () => {
  const run = (source, status, note = null, day = '2026-12-31') => ({ source, status, note, started_at: `${day}T00:00:00Z`, finished_at: `${day}T00:01:00Z` }); // prettier-ignore
  const c = { ...DATASET.patents, jobs: ['a'] };
  const h = (f, x = c) => healthOf(x, { checked: true, exists: true, ...f }, { now: NOW }).state;
  assert.equal(
    h({ attempts: [run('a', 'skipped', 'not configured: SOME_KEY')] }),
    'credential_blocked',
  );
  assert.equal(
    h({ latest: '2026-12-29', attempts: [run('a', 'failed', 'timeout')] }),
    'failing',
    'rows from before do not make a job work',
  );
  assert.equal(h({ attempts: [run('a', 'ok')] }), 'empty');
  assert.equal(h({ latest: '2026-10-01', attempts: [run('a', 'ok')] }), 'stale');
  assert.equal(h({ latest: '2026-12-29', attempts: [run('a', 'ok')] }), 'healthy');
  assert.equal(
    h({ latest: '2026-10-15', attempts: [run('a', 'ok')] }, { ...c, lag: 100 }),
    'delayed_by_design',
  );
  assert.equal(
    h(
      { latest: '2026-12-29', attempts: [run('a', 'ok'), run('b', 'failed', 'x')] },
      { ...c, jobs: ['a', 'b'] },
    ),
    'partial',
  );
  assert.equal(healthOf(c, { checked: false }).state, 'not_checked');
  assert.equal(jobHealth('index-polymarket', []).state, 'retired');
  /* A run with nothing to do says nothing. The one before it does. */
  assert.equal(
    jobHealth('a', [run('a', 'skipped', 'Last full pass'), run('a', 'ok')]).state,
    'healthy',
  );
  assert.ok(HEALTH.credential_blocked);
});

/* ── sources ───────────────────────────────────────────────────────────────────── */

test('consumer spending: a year ago is the same month, and prices are named', () => {
  const s = (v) => [
    { period: '2025-11', value: 100 },
    { period: '2026-10', value: 104 },
    { period: '2026-11', value: v },
  ];
  const d = {
    series: { '44X72': s(105), 722: s(110), 448: s(98) },
    cpi: [
      { period: '2025-11', value: 200 },
      { period: '2026-11', value: 206 },
    ],
  };
  const items = L.consumerEvidence(d, null, 'Are people spending less at restaurants?');
  assert.match(items[0].text, /\+5\.0% on a year earlier/);
  assert.match(items[0].text, /Consumer prices changed by \+3\.0%/);
  assert.match(items[1].title, /Restaurants/);
  assert.ok(items.every((i) => /before inflation|households/.test(i.text)));
  assert.deepEqual(L.consumerEvidence(null, null), []);
});

test('legislation: a topic finds its bills, coverage is stated, a model’s estimate is not shown', () => {
  const bill = (number, title, x = {}) => ({ congress: 119, type: 'hr', number, title, latest_action_date: '2026-12-10', latest_action_text: 'Referred to committee.', introduced_date: '2026-12-01', model_probability: 0.42, ...x }); // prettier-ignore
  const d = {
    bills: [bill(1, 'Semiconductor Supply Act'), bill(2, 'Postal Naming Act')],
    meetings: [{ title: 'Semiconductor exports', meeting_date: '2027-01-14', chamber: 'House' }],
  };
  const items = L.legislationEvidence(d, 'What bills about semiconductors are moving?', {
    now: NOW,
  });
  assert.match(items[0].title, /^H\.R\. 1/);
  assert.match(items[0].url, /119th-congress\/house-bill\/1$/);
  assert.match(items[0].text, /not every bill/);
  assert.match(items[1].text, /Scheduled for 2027-01-14/);
  assert.ok(items.every((i) => !/42|Postal/.test(i.text)));
  assert.deepEqual(L.legislationEvidence(d, 'What bills about fisheries are there?'), []);
});

test('a crowd and a market are set side by side only on one event', () => {
  const c = {
    question: 'Will the Fed cut rates in March 2027?',
    probability: 0.4,
    close_date: '2027-03-31',
    indexed_at: '2026-12-31',
  };
  const m = (question, end_date) => ({
    question,
    end_date,
    probability: 0.55,
    indexed_at: '2026-12-31',
  });
  const yes = L.crowdBesideMarkets([c], [m('Will the Fed cut rates in March 2027', '2027-03-20')]);
  assert.match(yes[0].text, /40%.*55%.*15 points apart/);
  assert.deepEqual(
    L.crowdBesideMarkets(
      [c],
      [
        m('Will the Fed cut rates in March 2028?', '2027-03-20'),
        m('Will the Fed cut rates in March 2027?', '2027-12-20'),
        m('Will the ECB raise rates in March 2027?', '2027-03-20'),
      ],
    ),
    [],
  );
});

/* ── links ─────────────────────────────────────────────────────────────────────── */

test('questions reach the new links by what they mean', () => {
  const ask = (q, capabilities = []) => crossAsks(q, { capabilities, ticker: 'TEST' });
  for (const [q, want] of [
    ['Did insiders buy before its results?', 'cross_insider'],
    ['Have directors been selling shares around earnings?', 'cross_insider'],
    ['Is the CEO’s pay consistent with shareholder returns?', 'cross_pay'],
    ['Did the activist stake affect the company?', 'cross_activist'],
    ['How exposed are ETFs to a fall in its share price?', 'cross_funds'],
  ])
    assert.equal(ask(q)[0], want, q);
  assert.deepEqual(
    ask('Did insiders and members of Congress both buy the stock?', ['congressional_trading']),
    ['cross_congress', 'cross_insider'],
  );
  for (const q of [
    'Is there insider trading in the company?',
    'What does the company sell?',
    'Has management bought back stock, and does it help earnings?',
  ])
    assert.deepEqual(ask(q), [], q);
  assert.equal(forwardAsk('Did insiders buy?', { company: 'TEST' }), null);
});

const T = (code, date, filed, who, value, officer = true) => ({ code, date, filed, who, value, officer }); // prettier-ignore
test('insiders: a repeated form is one trade, agreement needs three people, a sale is not a view', () => {
  const rows = [
    T('P', '2026-11-02', '2026-11-04', 'a', 100),
    T('P', '2026-11-02', '2026-11-20', 'a', 100),
    T('P', '2026-11-10', '2026-11-11', 'b', 50),
    T('P', '2026-11-12', '2026-11-13', 'c', 25),
    T('S', '2026-12-01', '2026-12-02', 'd', 900),
  ];
  const insider = insiderStudy({ ticker: 'TEST', rows, since: '2026-09-30' });
  assert.deepEqual(
    [insider.bought.people, insider.bought.value, insider.bought.together, insider.sold.value],
    [3, 175, 3, 900],
  );
  const s = crossStudy('cross_insider', { panels: { insider }, ticker: 'TEST', now: NOW });
  whole(s);
  const by = Object.fromEntries(s.links.evidence.map((e) => [e.id, e]));
  assert.equal(by.insider_purchases.relation, 'indirect');
  assert.equal(by.insider_sales.relation, 'context');
  assert.equal(s.links.state, 'indirect_only', 'never more than an indirect sign');
  const none = crossStudy('cross_insider', { panels: {}, ticker: 'TEST', now: NOW });
  assert.equal(none.status, 'none');
  const both = bothBought(rows, [
    { type: 'purchase', transaction_date: '2026-11-15' },
    { type: 'sale', transaction_date: '2026-11-02' },
  ]);
  assert.deepEqual(both, { insiders: 4, members: 1, days: 3 });
});

test('pay: one year’s return is a ratio of two, and two years prove nothing', () => {
  const y = (fiscalYear, total, tsr, netIncome, x = {}) => ({ fiscalYear, total, tsr, peerTsr: 100, netIncome, name: 'A', filedAt: `${fiscalYear + 1}-04-01`, ...x }); // prettier-ignore
  const rows = [
    y(2021, 10, 100, 5),
    y(2022, 12, 120, 6),
    y(2023, 15, 150, -1),
    y(2023, 4, 150, -1, { name: 'B' }),
    y(2024, 18, 165, 3),
    y(2025, 20, 200, 9),
  ];
  const pay = payStudy(rows);
  near(pay.steps[0].shares, 0.2);
  near(pay.steps[2].shares, 0.1);
  assert.equal(pay.years.find((r) => r.fiscalYear === 2023).total, 15);
  assert.deepEqual([pay.returns.same, pay.returns.n], [4, 4]);
  assert.deepEqual([pay.profit.same, pay.profit.n], [3, 4]);
  const s = crossStudy('cross_pay', { panels: { pay }, ticker: 'TEST', now: NOW });
  whole(s);
  assert.equal(s.links.evidence.find((e) => e.id === 'pay_return').relation, 'association');
  whole(crossFigures('cross_pay', { panels: { pay }, ticker: 'TEST' }));
  const two = payStudy(rows.slice(0, 2));
  const few = crossStudy('cross_pay', { panels: { pay: two }, ticker: 'TEST', now: NOW });
  assert.equal(few.links.evidence.find((e) => e.id === 'pay_return').relation, 'insufficient');
  assert.equal(payStudy([]), null);
});

test('large holders: what followed counts from the filing and is never called its effect', () => {
  const bars = (f) => [1, 2, 3, 4].map((i) => ({ date: `2026-06-0${i}`, close: f(i) }));
  const stakes = stakeStudy({
    rows: [
      { accession: 'x1', holder: 'Fund', form: '13D', percent: 6, eventDate: '2026-05-28', filedAt: '2026-06-01', amendment: false }, // prettier-ignore
      { accession: 'x2', holder: 'Fund', form: '13D', percent: 8, eventDate: '2026-06-03', filedAt: '2026-06-03', amendment: true }, // prettier-ignore
    ],
    events: [
      { accession: 'e0', label: 'Before', filedAt: '2026-05-30' },
      { accession: 'e1', label: 'New director', filedAt: '2026-09-01', eventDate: '2026-08-30' },
      { accession: 'e2', label: 'Too late', filedAt: '2027-07-01' },
    ],
    closes: bars((i) => 100 + 10 * i),
    market: bars(() => 100),
  });
  assert.deepEqual([stakes.holders.length, stakes.holders[0].percent], [1, 8]);
  assert.deepEqual(
    stakes.followed.map((e) => e.accession),
    ['e1'],
  );
  /* From the session after the filing: 120 to 140. */
  near(stakes.since.shares, 140 / 120 - 1);
  const s = crossStudy('cross_activist', { panels: { stakes }, ticker: 'TEST', now: NOW });
  whole(s);
  assert.equal(s.links.state, 'exposure_only');
  assert.match(s.links.evidence.find((e) => e.relation === 'precedes').text, /does not show/);
});

test('funds: the effect of a move is the weight times the move', () => {
  const funds = [
    { ticker: 'BIG', fund: 'Big', pct: 8, value: 8e9, reportDate: '2026-09-30' },
    { ticker: 'SML', fund: 'Small', pct: 0.2, value: 1e8, reportDate: '2026-08-31' },
  ];
  whole(crossStudy('cross_funds', { panels: { funds }, ticker: 'TEST', now: NOW }));
  const f = crossFigures('cross_funds', { panels: { funds }, ticker: 'TEST' });
  whole(f);
  near(f.outputs[0].value, -0.008);
});

test('stores: the kind follows from the industry code, and quarters line up', () => {
  assert.equal(retailKind('5331'), '452');
  assert.equal(retailKind('7372'), null);
  assert.deepEqual(monthsOf('2026-01-31'), ['2026-01', '2025-12', '2025-11']);
  assert.deepEqual(monthsOf('2026-02-01'), ['2026-01', '2025-12', '2025-11'], 'a 52-week year');
  const months = [];
  for (let y = 2023; y <= 2026; y += 1)
    for (let m = 1; m <= 12; m += 1)
      months.push({ period: `${y}-${String(m).padStart(2, '0')}`, value: 100 * 1.1 ** (y - 2023) });
  const quarters = ['2024-03-31', '2025-03-31', '2026-03-31'].map((periodEnd, i) => ({
    periodEnd,
    revenue: [100, 120, 126][i],
  }));
  const retail = retailBesideSales({ sic: '5812', series: { 722: months }, quarters });
  near(retail.rows[0].category, 0.1, 1e-6);
  near(retail.rows[0].company, 0.2);
  assert.equal(retail.ahead, 1);
  assert.equal(retail.correlation, null, 'two quarters are no pattern');
  const s = crossStudy('cross_consumer', { panels: { retail }, ticker: 'TEST', now: NOW });
  whole(s);
  whole(crossFigures('cross_consumer', { panels: { retail }, ticker: 'TEST' }));
  assert.equal(retailBesideSales({ sic: '7372', series: {}, quarters }), null);
});

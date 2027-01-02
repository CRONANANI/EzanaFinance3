/**
 * What past events did to commodity prices (Jan 2 2027): the arithmetic, which questions it answers, what a
 * missing price costs, and that the page and the assistant draw one result.
 *
 * The prices in SPECIMEN are published monthly averages used to check the arithmetic. They are not production
 * content, and no test expects a sentence for a question.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  correlateMonthly,
  eventStudyDaily,
  eventStudyMonthly,
  extremesMonthly,
  monthIndex,
  monthOf,
  monthlyLogChanges,
  monthlyMap,
  rollingCorrelation,
} from '../src/lib/sonar/finmodel/event-study.js';
import { shockAsk } from '../src/lib/sonar/commodity/ask.js';
import { EPISODES, episodesFor } from '../src/lib/sonar/commodity/episodes.js';
import { COMMODITIES, COMMODITY, commoditiesIn } from '../src/lib/sonar/commodity/universe.js';
import { shockReferences, shockStudies } from '../src/lib/sonar/commodity/studies.js';
import { readShocks } from '../src/lib/sonar/commodity/read.js';
import { checkStudy } from '../src/lib/sonar/scenario/figures.js';
import { forwardAsk, withShocks } from '../src/lib/sonar/scenario/ask.js';
import { forwardItems, forwardLines, runForward } from '../src/lib/sonar/scenario/run.js';
import { forwardComponents } from '../src/lib/sonar/presentation/forward-components.js';
import { LEADING_FIGURES, WHOLE_ANSWERS } from '../src/lib/sonar/presentation/board-panels.js';
import { drawable } from '../src/lib/sonar/presentation/answer-dashboard.js';
import { runAdaptive } from '../src/lib/sonar/adaptive/orchestrator.js';
import { planAdaptive } from '../src/lib/sonar/adaptive/router.js';

const near = (a, b, d = 0.05) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const row = (o) => Object.entries(o).map(([period, price]) => ({ period, price }));
const NOW = new Date('2027-01-02T12:00:00Z');

/* US EIA, Europe Brent spot price, monthly averages. */
const SPECIMEN = {
  '1990-08': [17.17, 27.17, 34.9, 33.07, 19.54],
  '2003-03': [32.77, 30.61, 25.0, 27.65, 27.11],
  '2011-02': [96.52, 103.72, 114.64, 114.99, 110.22],
  '2022-02': [86.51, 97.13, 117.25, 113.34, 100.45],
  '2023-10': [93.72, 90.6, 82.94, 80.12, 89.94],
};
const EXPECTED = {
  '1990-08': [58.2, 103.3, 92.6, 13.8],
  '2003-03': [-6.6, -23.7, -15.6, -17.3],
  '2011-02': [7.5, 18.8, 19.1, 14.2],
  '2022-02': [12.3, 35.5, 31.0, 16.1],
  '2023-10': [-3.3, -11.5, -14.5, -4.0],
};
const shift = (m, n) => monthOf(monthIndex(m) + n);
const brentRows = () =>
  Object.entries(SPECIMEN).flatMap(([m, v]) =>
    [-1, 0, 1, 3, 6].map((o, i) => ({ period: shift(m, o), price: v[i] })),
  );

/* ── the arithmetic ────────────────────────────────────────────────────── */

test('changes from the month before the event match the published averages, rises and falls alike', () => {
  for (const [m, want] of Object.entries(EXPECTED)) {
    const s = eventStudyMonthly(brentRows(), m, [0, 1, 3, 6]);
    assert.equal(s.status, 'complete');
    assert.equal(s.baselinePeriod, shift(m, -1));
    s.points.forEach((p, i) => near(p.changePct, want[i], 0.06));
    near(s.points[0].index, 100 + want[0], 0.06);
  }
});

test('a missing month stays missing, and no baseline means no study', () => {
  const s = eventStudyMonthly(brentRows(), '2022-02', [1, 2, 12]);
  assert.equal(s.status, 'partial');
  assert.equal(s.points[1].price, null);
  assert.equal(s.points[1].changePct, null);
  assert.equal(eventStudyMonthly(row({ '2022-02': 97 }), '2022-02').status, 'missing-baseline');
  assert.equal(
    eventStudyMonthly(row({ '2022-01': 0, '2022-02': 97 }), '2022-02').status,
    'missing-baseline',
  );
  assert.throws(() => eventStudyMonthly(brentRows(), '2022-02-24'));
  assert.throws(() => eventStudyMonthly(brentRows(), '2022-02', [0.5]));
});

test('two prices for one month are an error in the data and never averaged', () => {
  const twice = [...brentRows(), { period: '2022-02', price: 99 }];
  assert.throws(() => monthlyMap(twice), /Duplicate month/);
  assert.throws(() => eventStudyMonthly(twice, '2022-02'), /Duplicate month/);
  assert.throws(() => correlateMonthly(twice, brentRows(), { from: '2022-01', to: '2022-12' }));
});

test('the highest month is the highest average on record, with the months not on record counted', () => {
  const x = extremesMonthly(brentRows(), '2003-03', 6);
  assert.equal(x.high.period, '2003-03');
  assert.equal(x.low.period, '2003-04');
  assert.equal(x.missing, 3);
});

test('a log change needs two months in a row and two positive prices', () => {
  const c = monthlyLogChanges(
    row({ '2020-01': 10, '2020-02': 11, '2020-04': 12, '2020-05': -3, '2020-06': 5, '2020-07': 0 }),
  );
  assert.deepEqual([...c.keys()].map(monthOf), ['2020-02']);
  near(c.get(monthIndex('2020-02')), Math.log(1.1), 1e-12);
});

const walk = (n, f, from = '2015-01') =>
  Array.from({ length: n }, (_, i) => ({ period: shift(from, i), price: f(i) }));
const wave = (k, a = 0.1) => {
  let p = 50;
  return (i) => (p = i ? p * Math.exp(a * Math.sin(i * k)) : 50);
};

test('correlation is of changes and not of levels', () => {
  /* Two prices that both rise every month, in opposite rhythm. Their levels look alike and their changes do not. */
  let a = 10;
  let b = 10;
  const up = walk(61, (i) => (a = i ? a * (i % 2 ? 1.05 : 1.01) : 10));
  const other = walk(61, (i) => (b = i ? b * (i % 2 ? 1.01 : 1.05) : 10));
  const r = correlateMonthly(up, other, { from: '2015-02', to: '2020-01' });
  assert.equal(r.n, 60);
  near(r.r, -1, 1e-9);
  assert.equal(r.status, 'descriptive');
});

test('a sample that is small, constant or broken gives no coefficient or says it is small', () => {
  const x = walk(40, wave(1.3));
  assert.deepEqual(correlateMonthly(x, x, { from: '2015-02', to: '2015-11' }), {
    r: null,
    n: 10,
    missing: 0,
    status: 'insufficient-sample',
  });
  assert.equal(
    correlateMonthly(
      x,
      walk(40, () => 7),
      { from: '2015-02', to: '2018-04' },
    ).status,
    'constant-series',
  );
  assert.equal(
    correlateMonthly(x, walk(40, wave(0.7)), { from: '2015-02', to: '2017-01' }).status,
    'limited-sample',
  );
  assert.throws(() => correlateMonthly(x, x, { from: '2018-01', to: '2015-01' }), /Invalid range/);
  assert.throws(() => correlateMonthly(x, x, { from: '2015-02', to: '2018-01', minN: 2 }));
});

test('months one series lacks are left out of both and counted', () => {
  const x = walk(60, wave(1.3));
  const gap = walk(60, wave(1.3)).filter((_, i) => i !== 20);
  const r = correlateMonthly(x, gap, { from: '2015-02', to: '2019-12' });
  /* A month that is missing takes its own change and the next one with it. */
  assert.equal(r.n, 57);
  assert.equal(r.missing, 2);
  near(r.r, 1, 1e-9);
});

test('nothing after the day of the study is used', () => {
  const rows = brentRows();
  const s = eventStudyMonthly(rows, '2022-02', [0, 1, 3], { asOf: '2022-03' });
  assert.equal(s.points[1].price, 117.25);
  assert.equal(s.points[2].price, null);
  const x = walk(60, wave(1.3));
  const y = walk(60, wave(0.7));
  const cut = correlateMonthly(x, y, { from: '2015-02', to: '2019-12', asOf: '2016-12' });
  assert.equal(cut.n, 23);
  near(cut.r, correlateMonthly(x, y, { from: '2015-02', to: '2016-12' }).r, 1e-12);
  const before = episodesFor({ kinds: ['war'], group: 'oil', asOf: '2012-01' });
  assert.ok(before.main.every((e) => e.month <= '2012-01'));
});

test('rolling windows end in the same month and keep their own count', () => {
  const r = rollingCorrelation(walk(80, wave(1.3)), walk(80, wave(0.7)), { to: '2021-08' });
  assert.deepEqual(
    r.map((x) => [x.months, x.n, x.to]),
    [
      [24, 24, '2021-08'],
      [36, 36, '2021-08'],
      [60, 60, '2021-08'],
    ],
  );
  const short = rollingCorrelation(walk(30, wave(1.3)), walk(30, wave(0.7)), { to: '2017-06' });
  assert.equal(short[2].missing, 31);
});

test('by day: the last close before the event, then trading days and not calendar days', () => {
  const days = ['2023-10-04', '2023-10-05', '2023-10-06', '2023-10-09', '2023-10-10', '2023-10-11'];
  const rows = days.map((date, i) => ({ date, price: [80, 82, 84, 88, 87, null][i] }));
  const s = eventStudyDaily(rows, '2023-10-07', [1, 2, 3]);
  assert.equal(s.baselineDate, '2023-10-06');
  assert.equal(s.points[0].date, '2023-10-09');
  near(s.points[0].changePct, 100 * (88 / 84 - 1), 1e-9);
  assert.equal(s.points[2].price, null);
  assert.equal(s.priorPct, null);
  assert.equal(eventStudyDaily(rows, '2023-10-01').status, 'missing-baseline');
  assert.equal(
    eventStudyDaily(rows, '2023-10-07', [1, 2], { asOf: '2023-10-09' }).points[1].price,
    null,
  );
});

/* ── which questions ───────────────────────────────────────────────────── */

test('a general question about events and markets needs no event, whatever its wording', () => {
  for (const [q, lead, kind] of [
    ['How does war affect oil prices globally?', 'brent', 'war'],
    ['What do armed conflicts usually do to crude?', 'brent', 'war'],
    ['How do wars impact gold?', 'gold', 'war'],
    ['How do geopolitical sanctions affect global natural gas?', 'gas_eu', 'sanctions'],
    ['What happens to copper during recessions?', 'copper', 'recession'],
    ['Why did oil fall during a conflict?', 'brent', 'war'],
    ['How do oil price shocks affect airlines?', 'brent', 'supply'],
    ['How did wheat behave after trade disruptions?', 'wheat', 'trade'],
    ['What happens if global oil supply declines?', 'brent', 'supply'],
  ]) {
    const a = shockAsk(q);
    assert.equal(a?.lead, lead, q);
    assert.ok(a.kinds.includes(kind), q);
    assert.deepEqual(a.named, [], q);
  }
});

test('markets, named events, periods and who pays are kept as they were asked', () => {
  const two = shockAsk(
    'How did Brent react during the Gulf War compared with the Russia–Ukraine war?',
  );
  assert.equal(two.objective, 'comparison');
  assert.deepEqual([...two.named].sort(), ['gulf_1990', 'ukraine_2022']);
  const e = episodesFor({ ...two, group: 'oil' });
  assert.equal(e.main.length, 2);
  assert.equal(
    shockAsk('Which commodities are most correlated with energy?').objective,
    'relationship',
  );
  assert.equal(shockAsk('Which commodities are most correlated with energy?').events, false);
  const many = shockAsk(
    'How have past wars affected oil and wheat, and what does that mean for inflation?',
  );
  assert.deepEqual([many.lead, many.compare, many.reach], ['brent', ['wheat'], ['inflation']]);
  assert.deepEqual(shockAsk('How do wars affect WTI crude oil?').lead, 'wti');
  assert.deepEqual(shockAsk('What did wars do to oil between 2000 and 2012?').years, {
    from: '2000',
    to: '2012',
  });
  assert.deepEqual(commoditiesIn('sunflower oil'), ['sunflower']);
  assert.deepEqual(commoditiesIn('palm oil and olive oil'), []);
});

test('one recent event, a price now, a stated percentage, a company and what to buy are not this', () => {
  for (const q of [
    'Why did oil rise after this recent announcement?',
    'What is happening to oil today?',
    'What has Brent done this week?',
    'What if oil prices rise by 20%?',
    'Economic impact on the US economy after involvement with the Iran war',
    'What is the gold price?',
    'Should I buy oil stocks because of the war?',
    'How do wars affect stocks?',
    'Who produces the most oil?',
    'How does the Fed respond to an oil price spike?',
    'Which countries depend most on the Strait of Hormuz for oil?',
    '',
  ])
    assert.equal(shockAsk(q), null, q);
  assert.equal(shockAsk('How does war affect it?', { company: 'XOM' }), null);
  assert.equal(shockAsk('How does war affect oil at Exxon?', { companies: 1 }), null);
});

test('a short follow-up keeps what it does not change, and never turns another subject into this', () => {
  const previous = 'How does war affect oil prices globally?';
  assert.equal(shockAsk('And gold?', { previous }).lead, 'gold');
  assert.deepEqual(shockAsk('What about recessions?', { previous }).kinds, ['recession']);
  assert.equal(shockAsk('What about recessions?', { previous }).lead, 'brent');
  assert.equal(shockAsk('And gold?', { previous: 'Is NVIDIA overvalued?' }), null);
  assert.equal(shockAsk('What is the gold price today?', { previous }), null);
  assert.equal(shockAsk('Who runs Exxon?', { previous }), null);
});

/* ── the record of events and markets ──────────────────────────────────── */

test('every event has a month, a source and a mechanism, and no price outcome is written down', () => {
  const ids = new Set();
  for (const e of EPISODES) {
    assert.ok(!ids.has(e.id));
    ids.add(e.id);
    monthIndex(e.month);
    assert.match(e.source.url, /^https:\/\//);
    assert.ok(e.source.title && e.source.publisher && e.mechanism && e.region);
    assert.doesNotMatch(e.mechanism, /\d+(?:\.\d+)?\s?%|\$\d/);
    if (e.day) assert.ok(e.day.slice(0, 7) <= e.month);
    assert.ok(e.match instanceof RegExp);
  }
});

test('events are chosen by market and kind in a fixed order, and never by how far prices went', () => {
  const a = episodesFor({ kinds: ['war'], group: 'oil' });
  assert.ok(a.main.length >= 5);
  assert.deepEqual(a.main, episodesFor({ kinds: ['war'], group: 'oil' }).main);
  assert.doesNotMatch(
    readFileSync(new URL('../src/lib/sonar/commodity/episodes.js', import.meta.url), 'utf8'),
    /changePct|event-study/,
  );
  /* After two of these, published averages fell. */
  const ids = a.main.map((e) => e.id);
  assert.ok(ids.includes('iraq_2003') && ids.includes('gaza_2023'));
});

test('three gas markets and two crude benchmarks are never one', () => {
  const keys = COMMODITIES.map((c) => c.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const id of ['gas_eu', 'gas_us', 'lng_jp', 'brent', 'wti']) assert.ok(COMMODITY[id]);
  assert.ok(COMMODITY.brent.from >= '1987');
  assert.ok(COMMODITY.arab_light.until < COMMODITY.brent.from);
});

/* ── the studies ───────────────────────────────────────────────────────── */

const SERIES = (() => {
  const out = {};
  const given = new Map(brentRows().map((r) => [r.period, r.price]));
  COMMODITIES.forEach((c, k) => {
    let p = 60;
    const rows = [];
    for (let i = monthIndex('1972-01'); i <= monthIndex('2026-11'); i += 1) {
      p = Math.max(
        5,
        p * Math.exp(0.05 * Math.sin(i * (0.9 + k * 0.13)) + 0.03 * Math.cos(i * 1.7)),
      );
      const period = monthOf(i);
      rows.push({ period, value: c.id === 'brent' && given.has(period) ? given.get(period) : p });
    }
    out[c.id] = { rows };
  });
  return out;
})();
const studies = (q, x = {}) => shockStudies({ ask: shockAsk(q), series: SERIES, now: NOW, ...x });
const WAR = 'How does war affect oil prices globally?';
const ids = (s) => s.map((x) => x.id);

test('every study passes the checks a figure has to pass', () => {
  for (const q of [
    WAR,
    'Which commodities are most correlated with energy?',
    'How do wars impact gold?',
    'What happens to copper during recessions?',
    'How did wheat behave after trade disruptions?',
    'What did the 1973 oil embargo do to prices?',
    'How did Brent and WTI react differently across historical supply shocks?',
  ])
    for (const s of studies(q)) assert.deepEqual(checkStudy(s), [], `${q}: ${s.id}`);
});

test('the chart of events leads, then the cases, the other markets and how they move together', () => {
  /* Jan 2 2027 (owner): the price itself, with the events on it, comes before the comparison of them. */
  assert.deepEqual(ids(studies(WAR)).slice(0, 8), [
    'shock_figures',
    'shock_price',
    'shock_lines',
    'shock_history',
    'shock_commodities',
    'shock_correlation',
    'shock_peaks',
    'shock_stability',
  ]);
  assert.equal(
    ids(studies('Which commodities are most correlated with energy?'))[1],
    'shock_correlation',
  );
  assert.equal(
    ids(studies('Which commodities had the largest 2022 energy crisis price increases?'))[1],
    'shock_commodities',
  );
});

test('falls are shown beside rises, in the figures and in the table', () => {
  const s = studies(WAR);
  const facts = s.find((x) => x.id === 'shock_figures').facts;
  assert.equal(facts.find((f) => f.id === 'most').text, '+103.3%');
  assert.equal(facts.find((f) => f.id === 'least').text, '-23.7%');
  const t = s.find((x) => x.id === 'shock_history').table;
  const gaza = t.rows.find((r) => r.id === 'gaza_2023');
  assert.deepEqual(
    gaza.cells.slice(0, 3).map((c) => c.text),
    ['$93.72', '-3.3%', '-11.5%'],
  );
  const lines = s.find((x) => x.id === 'shock_lines').lines;
  for (const l of lines.lines) assert.equal(l.points[2].y, 100, 'the month before is 100');
});

test('the two rankings are two studies with their own sample, and each says what it is not', () => {
  const s = studies(WAR);
  const moved = s.find((x) => x.id === 'shock_commodities');
  const linked = s.find((x) => x.id === 'shock_correlation');
  assert.notDeepEqual(
    moved.bars.rows.map((r) => r.key),
    linked.bars.rows.map((r) => r.key),
  );
  assert.ok(linked.bars.rows.every((r) => r.value >= -1 && r.value <= 1));
  assert.match(linked.limits.join(' '), /not one causing the other/);
  assert.match(linked.limits.join(' '), /does not measure what happens in a war/);
  assert.match(moved.limits.join(' '), /does not mean it follows oil/);
  assert.ok(
    !linked.bars.rows.some((r) => r.key === 'brent'),
    'a market is not compared with itself',
  );
});

test('the years before Brent are measured on the benchmark of the time and kept apart', () => {
  const s = studies('What did the 1973 Arab oil embargo and the Gulf War do to oil prices?');
  const old = s.find((x) => x.id === 'shock_older');
  assert.equal(old.entity, 'Arabian Light crude');
  assert.match(old.limits.join(' '), /Saudi Arabian Light/);
  assert.ok(
    !s.find((x) => x.id === 'shock_lines').lines.lines.some((l) => l.id === 'embargo_1973'),
  );
  assert.ok(
    !s.find((x) => x.id === 'shock_history').table.rows.some((r) => r.id === 'embargo_1973'),
  );
});

test('one market without prices costs its own row and is named; the rest stands', () => {
  const series = { ...SERIES };
  delete series.gas_eu;
  const s = studies(WAR, { series, outcomes: { gas_eu: 'timeout' } });
  const m = s.find((x) => x.id === 'shock_commodities');
  assert.ok(!m.bars.rows.some((r) => r.key === 'gas_eu'));
  assert.match(m.limits.join(' '), /European gas/);
  assert.equal(ids(s).length, ids(studies(WAR)).length);
  /* Only Brent answered: the history is whole, and nothing is drawn for what is missing. */
  const alone = studies(WAR, { series: { brent: SERIES.brent } });
  assert.ok(ids(alone).includes('shock_lines') && ids(alone).includes('shock_history'));
  for (const id of ['shock_commodities', 'shock_correlation', 'shock_stability', 'shock_supply'])
    assert.ok(!ids(alone).includes(id), id);
});

test('without the market itself the answer says why, and a read that failed is not "no data"', () => {
  const [late] = studies(WAR, { series: {}, outcomes: { brent: 'timeout' } });
  assert.equal(late.status, 'none');
  assert.match(late.why, /did not answer in time/);
  const [none] = studies(WAR, { series: {}, outcomes: { brent: 'empty' } });
  assert.match(none.why, /No stored price/);
});

test('oil output is compared only where every country has both months', () => {
  const output = { LBY: { '2011-01': 1670, '2011-05': 220 }, RUS: { '2022-01': 10598 } };
  const s = studies(WAR, { output }).find((x) => x.id === 'shock_supply');
  assert.deepEqual(
    s.records.map((r) => r.id),
    ['libya_2011'],
  );
  assert.match(s.records[0].text, /-1\.45m/);
  assert.ok(!ids(studies('How do wars impact gold?', { output })).includes('shock_supply'));
});

test('daily prices have their own table and are never mixed with monthly averages', () => {
  const points = [];
  for (let d = Date.parse('2023-08-01'); d < Date.parse('2024-06-01'); d += 864e5)
    if (![0, 6].includes(new Date(d).getUTCDay()))
      points.push({ d: new Date(d).toISOString().slice(0, 10), v: 80 + points.length / 10 });
  const s = studies(WAR, { daily: { points } }).find((x) => x.id === 'shock_daily');
  assert.deepEqual(
    s.table.rows.map((r) => r.id),
    ['gaza_2023'],
  );
  assert.match(s.limits.join(' '), /not the monthly average/);
  assert.match(s.method, /futures/);
});

/* ── reading ───────────────────────────────────────────────────────────── */

const fakeDb = (answer) => ({
  from: () => {
    const q = { f: {} };
    const self = {
      select: () => self,
      eq: (k, v) => ((q.f[k] = v), self),
      gte: () => self,
      lte: () => self,
      order: () => self,
      limit: () => Promise.resolve(answer(q.f.series_key, q.f.source)),
    };
    return self;
  },
});

test('each price has its own outcome, a failure is tried once more, and an empty one is not', async () => {
  const calls = {};
  const db = fakeDb((key) => {
    calls[key] = (calls[key] || 0) + 1;
    if (/Copper/.test(key)) return { data: null, error: { message: 'x' } };
    if (/Gold/.test(key)) return { data: [] };
    if (/Maize/.test(key) && calls[key] === 1) return { data: null, error: { message: 'x' } };
    return {
      data: [
        { period: '2022-01', value: '10' },
        { period: 'bad', value: 1 },
        { period: '2022-02', value: null },
      ],
    };
  });
  const r = await readShocks(db, shockAsk(WAR), { now: NOW });
  assert.equal(r.outcomes.copper, 'failed');
  assert.equal(r.outcomes.gold, 'empty');
  assert.equal(r.outcomes.maize, 'ok');
  assert.equal(calls['PINK:Copper'], 2);
  assert.equal(calls['PINK:Gold'], 1);
  assert.deepEqual(r.series.brent.rows, [
    { period: '2022-01', value: 10 },
    { period: '2022-02', value: null },
  ]);
  assert.equal(r.daily, null);
});

test('the second daily source and a stand-in fund are not taken for the contract', async () => {
  const db = fakeDb(() => ({ data: [] }));
  const daily = async (feed, proxy) =>
    (
      await readShocks(db, shockAsk(WAR), {
        now: NOW,
        getDaily: async () => ({ feed, proxy, points: [] }),
      })
    ).daily;
  assert.ok(await daily('primary', null));
  assert.equal(await daily('fallback', null), null);
  assert.equal(await daily('primary', 'fund'), null);
});

/* ── one result for the page and the assistant ─────────────────────────── */

const run = (q, x = {}) => {
  const ask = shockAsk(q);
  return runForward(withShocks(forwardAsk(q, {}), ask), {
    panels: {},
    shocks: { ask, series: SERIES, output: null, outcomes: {}, ...x },
    now: NOW,
    ticker: null,
    question: q,
  });
};

test('the panel draws every study, with the event chart as lines and correlations on -1 to +1', () => {
  const f = run(WAR);
  assert.deepEqual(f.problems, []);
  const { components, hypothetical } = forwardComponents(f);
  assert.equal(hypothetical, false);
  assert.ok(components.every(drawable));
  const lines = components.find((c) => c.id === 'shock_lines');
  assert.equal(lines.type, 'lines');
  assert.ok(lines.lines.every((l) => l.points.length === lines.lines[0].points.length));
  const r = components.find((c) => c.id === 'shock_correlation');
  assert.deepEqual([r.lo, r.end, r.diverging], [-1, 1, true]);
  assert.ok(LEADING_FIGURES.includes('shock_figures') && WHOLE_ANSWERS.includes('shock_lines'));
  assert.ok(components.every((c) => c.sources.includes('macro_series')));
});

test('a part with no data leaves no empty component', () => {
  const { components } = forwardComponents(run(WAR, { series: { brent: SERIES.brent } }));
  assert.ok(components.length >= 4);
  for (const c of components) assert.ok((c.rows || c.items || c.lines || c.points).length, c.id);
});

test('the evidence names a public source for each event and the writer may not call it unverified', () => {
  const f = run(WAR);
  const items = forwardItems(f);
  const refs = items.filter((i) => i.kind === 'article');
  assert.equal(refs.length, shockReferences({ ask: shockAsk(WAR), now: NOW }).length);
  assert.ok(refs.every((r) => /^https:/.test(r.url) && r.text));
  const lines = forwardLines(f).join(' ');
  assert.match(lines, /No event had to be confirmed/);
  assert.match(lines, /never that the event caused it/);
  assert.doesNotMatch(lines, /scenario figures in the evidence/);
  /* The correlation question names no event, so it cites none. */
  assert.ok(
    !forwardItems(run('Which commodities are most correlated with energy?')).some((i) => i.url),
  );
});

test('engine, landing route and research route all ask the one reader', () => {
  const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  for (const p of [
    'lib/sonar/engine/engine.js',
    'app/api/sonar/landing-query/route.js',
    'app/api/sonar/research/route.js',
    'lib/sonar/adaptive/geo-economic.js',
  ])
    assert.match(src(p), /shockAsk\(/, p);
  assert.match(
    src('lib/sonar/engine/engine.js'),
    /!shocksAsked &&\s+depth !== 'quick' &&\s+wantsCorrelation/,
  );
});

/* ── the live-event path keeps what it read ────────────────────────────── */

const plan = (q) => planAdaptive(q, {});
const days = Array.from({ length: 30 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
const nothing = async () => ({ answer: '{}', webSources: [] });

test('a general question on the adaptive path calls no model and answers from the prices on record', async () => {
  let asked = 0;
  const r = await runAdaptive(
    plan(WAR),
    {
      synthesize: async () => ((asked += 1), nothing()),
      shocks: async () => ({ series: SERIES, output: null, outcomes: {} }),
    },
    { now: NOW },
  );
  assert.equal(asked, 0);
  const types = r.sections.map((s) => s.type);
  for (const t of ['lead', 'kpi_strip', 'market_comparison', 'data_table', 'limitations'])
    assert.ok(types.includes(t), t);
  assert.doesNotMatch(JSON.stringify(r.sections), /could not verify/i);
});

test('a question about one event keeps the prices it read when the search finds nothing', async () => {
  const r = await runAdaptive(
    plan('Economic impact on the US economy after involvement with the Iran war'),
    {
      synthesize: nothing,
      commodity: async (id) => ({
        points: days.map((d, i) => ({ d, v: (id === 'brent' ? 80 : 75) + i })),
      }),
    },
    { now: new Date('2027-02-01T12:00:00Z') },
  );
  const chart = r.sections.find((s) => s.type === 'market_comparison');
  assert.ok(chart.chart.cites.length);
  assert.match(r.sections[0].text, /not stated here/);
});

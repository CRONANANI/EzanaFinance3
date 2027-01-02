/**
 * What the owner corrected on the oil, gold and valuation answers of January 2, 2027, kept as rules for every answer:
 * the question stays the reader's, no internal name is shown, a figure has its unit, one finding is drawn once, a map
 * is small, answers for every country and never invents one, and a chart reads out only what was observed.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-refinement.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveReferences, resolveReport } from '../src/lib/sonar/references.js';
import { readable } from '../src/lib/sonar/research-state.js';
import { briefOf, conciseHeadline } from '../src/lib/sonar/answer-extras.js';
import { valueParts, valueText, basisOf } from '../src/lib/sonar/presentation/value-text.js';
import { formatFigure } from '../src/lib/sonar/presentation/contracts.js';
import {
  identityOf,
  newInText,
  onlyNew,
  saidAlready,
} from '../src/lib/sonar/presentation/identity.js';
import { countryAt, countryFacts, geographyOf } from '../src/lib/sonar/geography.js';
import * as T from '../src/lib/sonar/time-series.js';
import {
  composeDashboard,
  geographyRole,
  validateDashboardSpec,
} from '../src/lib/sonar/dashboard/compose.js';
import { onPlan } from '../src/lib/sonar/engine/planner.js';
import { buildResearchSpec } from '../src/lib/sonar/engine/research-spec.js';
import { shockAsk } from '../src/lib/sonar/commodity/ask.js';
import { shockStudies } from '../src/lib/sonar/commodity/studies.js';
import { checkStudy } from '../src/lib/sonar/scenario/figures.js';
import { runForward } from '../src/lib/sonar/scenario/run.js';
import { forwardAsk, withShocks } from '../src/lib/sonar/scenario/ask.js';
import { forwardComponents } from '../src/lib/sonar/presentation/forward-components.js';
import { monthIndex, monthOf } from '../src/lib/sonar/finmodel/event-study.js';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const NOW = new Date('2027-01-02T12:00:00Z');

/* ── the question ──────────────────────────────────────────────────────── */

test('the question is kept as it was asked, and its reading stands beside it', () => {
  const text = 'How does a shortage affect the price of a raw material?';
  const spec = buildResearchSpec(
    { intent: 'industry_layout', display: 'Materials industry', entities: [], raw: text },
    { query: text, resolution: { subject: null }, now: NOW },
  );
  assert.equal(spec.question, text);
  assert.equal(spec.reading, 'Materials industry');
});

/* ── references ────────────────────────────────────────────────────────── */

const KNOWN = {
  metrics: [
    { id: 'price_yoy', value: 49.84, unit: 'percent', inputs: ['e1'] },
    { id: 'price_yoy', value: -12.1, unit: 'percent', inputs: ['e2'] },
    { id: 'share', value: 0.211, unit: 'ratio', inputs: ['e3'] },
  ],
  evidence: [
    { id: 'e1', marker: 'S1' },
    { id: 'e2', marker: 'S2' },
    { id: 'e3', marker: 'S3' },
  ],
};

test('an internal reference becomes the source of the figure the sentence states', () => {
  assert.equal(
    resolveReferences('It rose 49.8% in a year [M:price_yoy].', KNOWN),
    'It rose 49.8% in a year[S1].',
  );
  /* One id, two figures: the one that is said is meant. */
  assert.match(resolveReferences('It fell 12.1% [M:price_yoy].', KNOWN), /\[S2\]/);
  assert.match(resolveReferences('It is 21.1% of sales [M:share].', KNOWN), /\[S3\]/);
});
test('one that is unknown, or whose figure is not the one stated, goes, and the sentence stays whole', () => {
  assert.equal(
    resolveReferences('It fell 16.9% [M:price_yoy], for other reasons too.', KNOWN),
    'It fell 16.9%, for other reasons too.',
  );
  assert.equal(
    resolveReferences('Output may be lower [M:nothing_known].', KNOWN),
    'Output may be lower.',
  );
  assert.equal(resolveReferences('Cut off here [M:macro_rank_x', {}), 'Cut off here');
  assert.equal(resolveReferences('Prices rose [S1][S4][M:x].', KNOWN), 'Prices rose [S1][S4].');
});
test('real citations and ordinary brackets are not touched', () => {
  const t = 'Sales rose [S1], as filed [note 4], in the M: segment.';
  assert.equal(resolveReferences(t, KNOWN), t);
});
test('a stored answer, a draft and a saved one read without them, and a headline has no marks', () => {
  const s = readable({
    analysis: { metrics: KNOWN.metrics },
    run: {
      evidence: KNOWN.evidence,
      headline: 'It rose [M:price_yoy] [S1]',
      summary: 'Up 49.8% [M:price_yoy].',
    },
    report: {
      keyFindings: [{ title: 'A [M:x]', explanation: 'B [M:x].' }],
      analysis: [{ text: 'C [M:x].' }],
      takeaways: ['D [M:x].'],
      limitations: ['E [M:x].'],
    },
    draft: { report: { summary: 'F [M:x].' } },
  });
  assert.equal(s.run.headline, 'It rose');
  assert.match(s.run.summary, /\[S1\]/);
  assert.doesNotMatch(JSON.stringify([s.report, s.draft, s.run.summary, s.run.headline]), /M:/);
});
test('the engine, the page and the assistant all pass through it', () => {
  assert.match(src('lib/sonar/engine/engine.js'), /Object\.assign\(report, resolveReport\(report/);
  assert.match(src('components/sonar/research/ResearchBoard.jsx'), /readable\(given\)/);
  assert.match(src('lib/sonar/companion/view.js'), /readable\(given\)/);
  /* Stored, saved and shared answers are read by people too. */
  assert.match(src('components/sonar/research/ResearchReport.jsx'), /readable\(given\)/);
  for (const f of ['SavedAnswerView', 'SharedResearchView'])
    assert.match(src(`components/sonar/workspace-pages/${f}.jsx`), /resolveReferences\(/, f);
  assert.equal(resolveReport(null), null);
});

/* ── the summary ───────────────────────────────────────────────────────── */

test('a headline is one statement, and what qualifies it is kept', () => {
  const h = conciseHeadline(
    'A strike tightens supply at the largest mine and its port; prices reflect it, though stock figures are missing.',
  );
  assert.equal(h.headline, 'A strike tightens supply at the largest mine and its port.');
  assert.equal(h.rest, 'Prices reflect it, though stock figures are missing.');
  const why = conciseHeadline(
    'Margins at the company fell for a third quarter in a row, because its largest customer paid less for each unit.',
  );
  assert.match(why.rest, /^This is because/);
  const list = conciseHeadline(
    'Seven companies pass both conditions with verified figures: Alpha, Beta, Gamma, Delta and Epsilon, in that order of size',
  );
  assert.match(list.rest, /^These are Alpha/);
});
test('a short headline, a one-word lead and one with nowhere to divide are left as they are', () => {
  assert.deepEqual(conciseHeadline('Supply risk rises, but prices do not always.'), {
    headline: 'Supply risk rises, but prices do not always.',
    rest: null,
  });
  assert.match(
    conciseHeadline(
      'No. The price assumes growth far above what the company has reported in any year; the filings do not support it.',
    ).headline,
    /^No\. The price/,
  );
  const whole =
    'The company has raised its dividend in each of the past nineteen years without one exception on record anywhere';
  assert.equal(conciseHeadline(whole).headline, whole);
});
test('the text under it is short, is cut between sentences and loses nothing', () => {
  const s = (n) =>
    Array.from({ length: n }, (_, i) => `Sentence ${i} says something about the market here.`).join(
      ' ',
    );
  const b = briefOf([s(8), s(8), s(3)]);
  assert.ok(b.shown.length <= 2);
  assert.ok(b.shown.join(' ').split(' ').length <= 96);
  assert.equal([...b.shown, ...b.more].join(' ').split('Sentence').length - 1, 19);
  assert.deepEqual(briefOf([]), { shown: [], more: [] });
});
test('headline, text and sources share one width', () => {
  const css = src('components/sonar/sonar-desk-summary.css');
  const rule = (sel) =>
    css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
  assert.match(rule('.sds .sds-body'), /max-width: 1100px/);
  for (const s of ['.sds .sds-headline', '.sds .sds-summary', '.sds .sds-main'])
    assert.doesNotMatch(rule(s), /max-width/, s);
});

/* ── figures ───────────────────────────────────────────────────────────── */

test('a price, a place in a range, a change and an amount never look alike', () => {
  assert.equal(valueText(95.3, 'US$ per barrel'), '$95.30 per barrel');
  assert.equal(valueText(3821, 'US$ per troy ounce'), '$3,821 per troy ounce');
  assert.equal(valueText(79.66, 'percentile'), '80th percentile');
  assert.equal(valueText(2, 'rank'), '#2');
  assert.equal(valueText(1.2, 'percentage points'), '+1.20 pp');
  assert.equal(valueText(13964.7, 'thousand barrels per day'), '13.96 million barrels per day');
  assert.equal(valueParts(null, 'percentile'), null);
  assert.equal(valueText(12, 'percent'), null);
  assert.equal(formatFigure(95.3, 'US$ per barrel'), '$95.30 per barrel');
  assert.deepEqual(
    [111, 112, 113, 21, 22, 23].map((n) => valueText(n, 'percentile').split(' ')[0]),
    ['111th', '112th', '113th', '21st', '22nd', '23rd'],
  );
});
test('a chart says what one observation is', () => {
  assert.equal(
    basisOf({ title: 'x', source: 'Pink Sheet', points: [{ x: '2026-11' }] }),
    'Monthly average',
  );
  assert.equal(
    basisOf({ title: 'Front-month futures', points: [{ x: '2026-11-03' }] }),
    'Futures, daily close',
  );
  assert.equal(
    basisOf({ title: 'Spot price', points: [{ x: '2026-11-03' }] }),
    'Spot price, daily',
  );
  assert.equal(basisOf({ title: 'Revenue', points: [{ x: '2025' }] }), 'Yearly figure');
});
test('four figures turn to the middle of the strip, each with one alignment', () => {
  const css = src('components/sonar/sonar-shell.css');
  const at = css.indexOf('@container sfig');
  const block = css.slice(at, css.indexOf('\n}\n', at));
  assert.match(block, /:first-child \{\s*align-items: flex-end;\s*text-align: right;/);
  assert.match(block, /:last-child \{\s*align-items: flex-start;\s*text-align: left;/);
  assert.match(
    block,
    /:has\(> :nth-child\(4\)\) > \* \{\s*align-items: center;\s*text-align: center;/,
  );
});

/* ── one finding, once ─────────────────────────────────────────────────── */

const points = (n, from = '2020-01') =>
  Array.from({ length: n }, (_, i) => ({ x: monthOf(monthIndex(from) + i), y: 50 + i }));
const monthly = (title) => ({
  id: title,
  type: 'line',
  title,
  unit: 'US$ per barrel',
  source: 'Pink Sheet',
  series: points(40),
});
const days = {
  id: 'd',
  type: 'line',
  title: 'Brent crude futures',
  unit: 'US$ per barrel',
  series: [
    { x: '2026-01-02', y: 70 },
    { x: '2026-01-05', y: 71 },
  ],
};

test('one history of one market is one finding, and a daily close is another', () => {
  assert.ok(
    saidAlready(monthly('Crude oil, Brent'), [
      {
        ...monthly('Brent crude, with the events marked'),
        type: 'series',
        basis: 'Monthly average',
      },
    ]),
  );
  assert.ok(saidAlready(monthly('Crude oil, WTI'), [monthly('Crude oil, Brent')]));
  assert.ok(!saidAlready(days, [monthly('Crude oil, Brent')]));
  assert.ok(!saidAlready(monthly('Gold'), [monthly('Crude oil, Brent')]));
  assert.notEqual(
    identityOf(monthly('Crude oil, Brent')).finding,
    identityOf(monthly('Crude oil, Brent: change on a year earlier')).finding,
  );
});
const ranking = (id, type = 'bars', x = {}) => ({
  id,
  type,
  title: 'Highest crude oil production',
  unit: 'thousand barrels per day',
  period: { label: 'latest data: Aug 2026 for 215 countries' },
  source: 'A statistics office',
  rows: [
    ['United States', 'USA', 13964],
    ['Russia', 'RUS', 9281],
    ['Saudi Arabia', 'SAU', 6510],
    ['Canada', 'CAN', 5142],
    ['Brazil', 'BRA', 4614],
    ['Iraq', 'IRQ', 2100],
  ].map(([label, iso3, value]) => ({ label, iso3, value, note: '2026-08' })),
  ...x,
});
test('a table and bars of the same leaders are one finding, whatever the count', () => {
  const few = { ...ranking('b', 'leaderboard'), rows: ranking('b').rows.slice(0, 5) };
  assert.ok(saidAlready(few, [ranking('a')]));
  assert.ok(
    !saidAlready({ ...ranking('c'), title: 'Highest natural gas production' }, [ranking('a')]),
  );
});
const compose = (question, vis, extra = []) =>
  composeDashboard({
    question,
    intent: { primary: 'trend' },
    candidates: [
      { id: 'exec', type: 'desk_summary' },
      ...extra,
      ...vis.map((v) => ({
        id: `chart:${v.id}`,
        type: 'visual',
        vis: v,
        role: 'primary',
        title: v.title,
        ...(geographyOf(v)
          ? { geographic: true, preferSpan: { wide: 12, min: 8, mid: 6 }, estHeight: 430 }
          : {}),
      })),
    ],
  });
test('the composer draws one of them, and a snapshot never repeats a ranking', () => {
  const spec = compose(
    'Which countries produce the most crude oil?',
    [ranking('a'), { ...ranking('b', 'leaderboard'), rows: ranking('b').rows.slice(0, 5) }],
    [{ id: 'snapshot', type: 'ranking_snapshot', sourceVisId: 'a' }],
  );
  assert.ok(validateDashboardSpec(spec).ok);
  assert.equal(
    spec.cards.filter((c) => c.type === 'visual' || c.type === 'ranking_snapshot').length,
    1,
  );
});
test('words already on the page are not said again, and a limit always is', () => {
  const said = [
    'Lost exports raise prices because buyers compete for fewer barrels. Output fell by 2 million barrels.',
  ];
  assert.equal(
    newInText('Prices rise when exports are lost, because buyers compete for fewer barrels.', said),
    '',
  );
  assert.match(
    newInText(
      'Buyers compete for fewer barrels, but lost exports did not always raise prices.',
      said,
    ),
    /did not always/,
  );
  assert.match(
    newInText('Lost exports raise prices because buyers compete for 40% fewer barrels.', said),
    /40%/,
  );
  assert.equal(
    onlyNew(
      [
        { id: 1, text: 'Buyers compete for fewer barrels, so lost exports raise prices.' },
        { id: 2, text: 'Refiners in Asia switched to other grades within weeks.' },
      ],
      said,
    ).length,
    1,
  );
});

/* ── maps ──────────────────────────────────────────────────────────────── */

const GEO = ranking('a', 'bars', {
  countries: [
    ...ranking('a').rows.map((r, i) => ({
      rank: i + 1,
      iso3: r.iso3,
      name: r.label,
      value: r.value,
      period: '2026-08',
      change: i ? -3.1 : 1.2,
      changeKind: 'pct',
    })),
    { rank: 7, iso3: 'JPN', name: 'Japan', value: 0, period: '2026-08', change: null },
  ],
  world: { value: 79841, period: '2026-08' },
});
test('a country has its own figure by code, a zero is a zero, and nothing is invented for the rest', () => {
  const g = geographyOf(GEO);
  assert.equal(g.rows.length, 5);
  const us = countryFacts(g, 'USA');
  assert.deepEqual(
    us.facts.map(([k]) => k),
    ['Crude oil production', 'Rank', 'Share of the world', 'Change on the year', 'As of'],
  );
  assert.equal(us.facts[2][1], '17.5%');
  assert.equal(countryFacts(g, 'JPN').zero, true);
  assert.equal(countryFacts(g, 'JPN').none, null);
  const none = countryFacts(g, 'FRA');
  assert.deepEqual([none.name, none.none, none.facts.length], ['France', 'No figure on record', 0]);
});
test('no share without a whole world, for a rate, or from another month', () => {
  assert.equal(geographyOf({ ...GEO, world: null }).hasShare, false);
  assert.equal(geographyOf({ ...GEO, unit: 'percent' }).hasShare, false);
  assert.equal(geographyOf({ ...GEO, world: { value: 79841, period: '2025-12' } }).hasShare, false);
  assert.match(src('lib/sonar/macro/series-store.js'), /sum >= value \* 0\.9/);
});
test('companies are not places, and open water is no country', () => {
  assert.equal(
    geographyOf({
      ...GEO,
      countries: null,
      rows: [
        { label: 'Apple', value: 2 },
        { label: 'Nvidia', value: 1 },
      ],
    }),
    null,
  );
  assert.equal(countryAt(0, 55), null);
  assert.equal(countryAt(42, 14) != null, true);
});
test('a map leads only a question about places, and has no place in one about a company', () => {
  assert.equal(geographyRole({ question: 'Which countries produce the most copper?' }), 'lead');
  assert.equal(geographyRole({ question: 'How do sanctions affect gas?' }), 'context');
  assert.equal(
    geographyRole({ question: 'Which countries matter for oil in a war?', leads: true }),
    'context',
  );
  assert.equal(geographyRole({ question: 'Is this company overvalued?' }), 'none');
  const spec = compose('Is this company overvalued?', [ranking('a')]);
  assert.ok(!spec.cards.some((c) => c.type === 'visual'));
});
test('behind a study the map follows it, at two thirds of a row or more', () => {
  const spec = compose(
    'How does a blockade affect oil prices?',
    [ranking('a'), days],
    [
      {
        id: 'panel:study',
        type: 'answer_panel',
        leads: true,
        title: 'Study',
        estHeight: 400,
        span: { wide: 12, min: 8, mid: 6 },
      },
    ],
  );
  const at = (id) => spec.cards.findIndex((c) => c.id === id);
  assert.ok(at('panel:study') < at('chart:a'));
  assert.ok(at('chart:d') < at('chart:a'));
  assert.ok(spec.cards[at('chart:a')].span.wide >= 8);
});
test('a map is never taller than a chart, sits beside its table, and can be used without a mouse', () => {
  const css = src('components/sonar/charts/sonar-geography.css');
  assert.match(css, /max-width: 874px/);
  assert.match(css, /minmax\(0, 7\.5fr\) minmax\(0, 4\.5fr\)/);
  const jsx = src('components/sonar/charts/SonarGeography.jsx');
  for (const re of [
    /onFocus=/,
    /aria-pressed=/,
    /aria-live="polite"/,
    /onClick=\{tap\}/,
    /pointerType !== 'mouse'/,
  ])
    assert.match(jsx, re);
});

/* ── charts over time ──────────────────────────────────────────────────── */

test('the pointer lands on an observation and never between two', () => {
  const p = T.placed([
    { x: '2026-01', y: 1 },
    { x: '2026-02', y: null },
    { x: '2026-03', y: 3 },
  ]);
  assert.equal(
    T.nearest(p, Date.UTC(2026, 1, 1)).y === 1 || T.nearest(p, Date.UTC(2026, 1, 1)).y === 3,
    true,
  );
  assert.equal(T.nearest([], 0), null);
  assert.equal(T.periodText('2026-11'), 'Nov 2026');
  assert.equal(T.periodText('2026-11-03'), 'Nov 3, 2026');
  assert.equal(T.periodText('2026-Q3'), 'Q3 2026');
});
test('a missing period breaks the line, and weekends do not', () => {
  const p = T.placed([...points(3), ...points(3, '2020-08')]);
  assert.equal(T.stretches(p).length, 2);
  const week = T.placed(
    ['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07'].map((x, i) => ({ x, y: i })),
  );
  assert.equal(T.stretches(week).length, 1);
});
test('periods to choose from fit the history, and a short one has none', () => {
  assert.deepEqual(
    T.rangesOf(T.placed(points(440, '1990-04'))).map((r) => r.id),
    ['5Y', '10Y', '20Y', 'All'],
  );
  assert.deepEqual(T.rangesOf(T.placed(points(12))), []);
});
test('marks too close to read are gathered, and none is lost', () => {
  const g = T.gathered([{ t: 0 }, { t: 5 }, { t: 9 }, { t: 90 }], (t) => t, 10);
  assert.deepEqual(
    g.map((m) => m.events.length),
    [3, 1],
  );
});
test('the axis holds every value and its ticks are round', () => {
  const a = T.axisOf([9.8, 133.9]);
  assert.ok(a.lo <= 9.8 && a.hi >= 133.9 && a.ticks.every((t) => t % a.step < 1e-9));
  assert.equal(T.axisOf([]), null);
});
test('page and assistant use the one chart, by pointer, touch and keyboard', () => {
  for (const f of [
    'components/sonar/research/ResearchBoard.jsx',
    'components/sonar/answer/AnswerParts.jsx',
  ])
    assert.match(src(f), /<SonarTimeSeries/, f);
  /* The adaptive report, a stored report and a price move with its catalysts read the same way. */
  for (const f of [
    'components/sonar/adaptive/SonarSeriesChart.jsx',
    'components/sonar/research/ResearchReport.jsx',
    'components/sonar/companion/CompanionCatalystAnswer.jsx',
  ])
    assert.match(src(f), /<SonarTimeSeries/, f);
  const jsx = src('components/sonar/charts/SonarTimeSeries.jsx');
  for (const re of [
    /role="slider"/,
    /aria-valuetext=/,
    /ArrowLeft/,
    /onPointerDown=/,
    /aria-expanded=\{isOn\}/,
  ])
    assert.match(jsx, re);
});

/* ── history for a market question ─────────────────────────────────────── */

test('a public statistic is on every plan, and a dataset only on its own', () => {
  assert.equal(onPlan('macro_series', ['congress']), true);
  assert.equal(onPlan('congress_sector', ['lobbying']), false);
  assert.equal(onPlan('congress_sector', ['congress']), true);
  assert.equal(onPlan('congress_sector', null), true);
  /* Written by hand it went wrong once: every check uses the one function. */
  assert.doesNotMatch(src('lib/sonar/engine/engine.js'), /\.includes\(SOURCE_DATASET\[source\]\)/);
});
const wave = (k, b) =>
  Array.from({ length: 475 }, (_, i) => ({
    period: monthOf(monthIndex('1987-05') + i),
    value: +(b * (1 + 0.3 * Math.sin(i / k) + i / 900)).toFixed(2),
  }));
const SERIES = {
  brent: { rows: wave(7, 40) },
  wti: { rows: wave(7.3, 38) },
  gold: { rows: wave(19, 900) },
  copper: { rows: wave(11, 4000) },
};
const DRIVERS = {
  dollar: { rows: wave(23, 100).slice(150) },
  policy: { rows: wave(40, 3).slice(150) },
  cpi: {
    rows: Array.from({ length: 325 }, (_, i) => ({
      period: monthOf(monthIndex('1999-11') + i),
      value: 70 * 1.002 ** i,
    })),
  },
};
const ask = (q) => shockAsk(q);

test('the price leads, with each event in its month, what the price did, its source and its limit', () => {
  const s = shockStudies({ ask: ask('How do wars move oil?'), series: SERIES, now: NOW });
  const p = s.find((x) => x.id === 'shock_price');
  assert.deepEqual(checkStudy(p), []);
  assert.ok(s.indexOf(p) < s.findIndex((x) => x.id === 'shock_lines'));
  assert.equal(p.series.basis, 'Monthly average');
  for (const e of p.series.events) {
    assert.ok(e.id && e.title && /^\d{4}-\d{2}$/.test(e.x) && e.source.url && e.limit);
    assert.equal(e.rows[0].label, 'Month before');
  }
});
test('what was behind an event is told once: from its mark, and not in a list as well', () => {
  const q = 'How do wars move oil?';
  const f = runForward(withShocks(forwardAsk(q, {}), ask(q)), {
    panels: {},
    now: NOW,
    ticker: null,
    question: q,
    shocks: { ask: ask(q), series: SERIES, outcomes: {} },
  });
  const ids = forwardComponents(f).components.map((c) => c.id);
  assert.ok(ids.includes('shock_price') && !ids.includes('shock_cases'));
  /* The writer still has them to cite. */
  assert.ok(f.studies.some((s) => s.id === 'shock_cases'));
});
test('gold is read against the dollar and real rates, and oil is not', () => {
  const gold = shockStudies({
    ask: ask('How do wars move gold?'),
    series: SERIES,
    drivers: DRIVERS,
    now: NOW,
  });
  const d = gold.find((x) => x.id === 'shock_drivers');
  assert.deepEqual(checkStudy(d), []);
  assert.deepEqual(
    d.bars.rows.map((r) => r.key),
    ['dollar', 'real'],
  );
  assert.match(d.limits.join(' '), /central banks buy/);
  assert.ok(gold.find((x) => x.id === 'shock_figures').facts.some((f) => f.id === 'dollar'));
  const oil = shockStudies({
    ask: ask('How do wars move oil?'),
    series: SERIES,
    drivers: DRIVERS,
    now: NOW,
  });
  assert.ok(!oil.some((x) => x.id === 'shock_drivers'));
  /* Without them, gold still has its history. */
  assert.ok(
    shockStudies({ ask: ask('How do wars move gold?'), series: SERIES, now: NOW }).some(
      (x) => x.id === 'shock_price',
    ),
  );
});
test('a source the reader left out is not said to have been slow', () => {
  const q = 'How do wars move oil?';
  const f = (x) =>
    runForward(withShocks(forwardAsk(q, {}), ask(q)), {
      panels: {},
      now: NOW,
      ticker: null,
      question: q,
      shocks: null,
      ...x,
    }).studies.find((s) => s.status === 'none').why;
  assert.match(f({ shocksLeftOut: true }), /sources chosen/);
  assert.match(f({}), /did not answer in time/);
});

/* ── a price that was there ────────────────────────────────────────────── */

test('a commodity answer reads the feed as it is written, and has the months on record when no day answered', async () => {
  const { runAdaptive } = await import('../src/lib/sonar/adaptive/orchestrator.js');
  const { planAdaptive } = await import('../src/lib/sonar/adaptive/router.js');
  const plan = planAdaptive('What is the gold price outlook?', {});
  const pts = Array.from({ length: 250 }, (_, i) => ({
    d: new Date(Date.UTC(2026, 0, 2) + i * 864e5).toISOString().slice(0, 10),
    v: 3000 + i,
  }));
  const lead = (r) => r.sections.find((s) => s.type === 'lead');
  const day = await runAdaptive(
    plan,
    { commodity: async () => ({ points: pts, proxy: null }) },
    { now: NOW },
  );
  assert.match(lead(day).headline, /Gold is at \$/);
  const month = await runAdaptive(
    plan,
    {
      commodity: async () => ({ points: [] }),
      seriesHistory: async () => wave(19, 900).slice(-60),
    },
    { now: NOW },
  );
  assert.match(lead(month).headline, /Gold averaged \$.* in Nov 2026/);
  assert.match(JSON.stringify(month.sections), /Today's price could not be read/);
});

/* ── alignment ─────────────────────────────────────────────────────────── */

test('a limitation starts where its heading starts', () => {
  const css = src('components/sonar/research/research-board.css');
  const at = css.indexOf('.srb .srb-gaps {');
  const rule = css.slice(at, css.indexOf('}', at));
  assert.match(rule, /padding: 0;/);
  assert.match(rule, /list-style: none;/);
});

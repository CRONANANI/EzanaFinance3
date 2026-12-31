/**
 * The period a question asks about (Dec 31 2026): it wins over the one a page has selected, in a
 * portfolio answer and in a company answer. Synthetic data, no network, no model.
 *   npm run test:sonar-portfolio-period
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  coverageOf,
  isPeriod,
  overPeriod,
  periodWords,
  readPeriod,
  windowStart,
} from '../src/lib/sonar/portfolio/period.js';
import { portfolioIntent } from '../src/lib/sonar/portfolio/intent.js';
import { askedReturn, rankAsked } from '../src/lib/sonar/engine/asked-return.js';
import { analyze } from '../src/lib/sonar/engine/analysis.js';

const NOW = Date.parse('2026-12-31T15:00:00Z');
const code = (q) => readPeriod(q, NOW)?.code ?? null;

test('a period is read however it is said', () => {
  for (const [q, want] of [
    ['why is my portfolio up so strong in the past week?', '1W'],
    ['How did I do today?', '1D'],
    ['What drove my return over the last 10 days?', '10D'],
    ['What moved my portfolio this month?', 'MTD'],
    ['How have I done year to date?', 'YTD'],
    ['Why did I lag over the past three months?', '3M'],
    ['How has it done since March 1, 2026?', 'FROM:2026-03-01'],
  ])
    assert.equal(code(q), want, q);
  assert.ok(isPeriod('1W') && isPeriod('FROM:2026-03-01') && !isPeriod('soon'));
});

test('words that hold a length of time but ask for no period are left alone', () => {
  for (const q of [
    'What is my beta?',
    'Where will my portfolio be in the next five years?',
    'What is my worst one-day loss?',
    'How sensitive am I to the 10-year Treasury yield?',
    'Which holdings are above their 200-day moving average?',
  ])
    assert.equal(readPeriod(q, NOW), null, q);
});

test('a period with no date is named, not guessed', () => {
  const p = readPeriod('How have I done since earnings?', NOW);
  assert.equal(p?.code ?? null, null);
  assert.ok(p?.words);
});

test('the question wins over the page, and the page stands when the question names none', () => {
  const asked = portfolioIntent(
    'why is my portfolio up so strong in the past week?',
    { period: '6M' },
    null,
    NOW,
  );
  assert.equal(asked.period, '1W');
  assert.equal(asked.basePeriod, '6M');
  assert.equal(portfolioIntent('What drove my return?', { period: '6M' }, null, NOW).period, '6M');
});

test('the first day of a window comes from the sessions that exist', () => {
  const days = Array.from({ length: 30 }, (_, i) =>
    new Date(Date.parse('2026-12-01T00:00:00Z') + i * 86400000).toISOString().slice(0, 10),
  );
  const start = windowStart(days, '1W');
  assert.ok(start != null);
  assert.match(overPeriod('1W'), /past week/);
  assert.match(periodWords('1W'), /week/);
  assert.equal(typeof coverageOf, 'function');
});

test('a company question gets its own period, and one the source lacks is said to be missing', () => {
  assert.equal(askedReturn('How have chip stocks done this past week?', NOW).column, '5D');
  assert.equal(askedReturn('How did Apple do over the last 10 days?', NOW).column, null);
  assert.equal(askedReturn('Is Apple expensive?', NOW), null);
  const rows = rankAsked([
    { ticker: 'A', asked: 1, ytd: 90 },
    { ticker: 'B', asked: 4, ytd: 2 },
    { ticker: 'C', asked: null, ytd: 50 },
  ]);
  assert.deepEqual(
    rows.map((r) => r.ticker),
    ['B', 'A'],
  );
  const out = analyze([
    {
      id: 'E1',
      date: '2026-12-30',
      data: {
        metric: 'price_change',
        rows,
        asked: { words: 'the past week', over: 'over the past week' },
      },
    },
  ]);
  assert.match(out.visualizations[0].title, /past week/);
  assert.deepEqual(
    out.visualizations[0].rows.map((r) => r.value),
    [4, 1],
  );
  assert.ok(!out.metrics.some((m) => m.id === 'median_ytd_change'));
});

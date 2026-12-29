/**
 * Which price move a question with no stated period means. Pure, no network.
 *   npm run test:sonar-time-windows
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalystPanel } from '../src/lib/sonar/engine/catalyst-panel.js';
import { directionAsked, legsOf, readMoves } from '../src/lib/sonar/catalysts/windows.js';

/* Weekday closes that pass through the given levels, with a small regular wobble. */
export function path(points, { end = '2026-12-24', volume = () => 1e6 } = {}) {
  const closes = [];
  for (let k = 1; k < points.length; k += 1) {
    const [a, b, n] = [points[k - 1][0], points[k][0], points[k][1]];
    for (let i = closes.length ? 1 : 0; i <= n; i += 1)
      closes.push(a + ((b - a) * i) / n + (i % 2 && i < n ? a * 0.004 : 0));
  }
  const dates = [];
  const d = new Date(`${end}T00:00:00Z`);
  while (dates.length < closes.length) {
    if (d.getUTCDay() % 6) dates.unshift(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return closes.map((close, i) => ({ date: dates[i], close, volume: volume(i, closes.length) }));
}

test('direction comes from the wording; weakness in a rally asks about the weakness', () => {
  assert.deepEqual(directionAsked('Why did Oracle fall?'), { dir: -1, mixed: false });
  assert.deepEqual(directionAsked('What drove the rally in Oracle?'), { dir: 1, mixed: false });
  assert.deepEqual(directionAsked("Why has Oracle's rally weakened?"), { dir: -1, mixed: true });
  assert.deepEqual(directionAsked('What moved Oracle?'), { dir: 0, mixed: false });
});

test('a fall after a long rise is found although three months and a year are up', () => {
  const bars = path([[100], [105, 120], [180, 130], [158, 14]], {
    volume: (i, n) => (i >= n - 14 ? 2e6 : 1e6),
  });
  const r = readMoves(bars, { question: "Why has Oracle's rally weakened?" });
  assert.equal(r.premise, 'seen');
  assert.equal(r.chosen.dir, -1);
  assert.ok(Math.abs(r.chosen.return + 0.122) < 0.02, String(r.chosen.return));
  assert.equal(r.pattern, 'pullback_in_advance');
  assert.ok(r.windows.find((w) => w.label === 'past year')?.return > 0);
  assert.ok(r.volume > 1.8);
  assert.match(r.note, /No period was stated/);
});

test('a rise inside a longer decline is not called a sustained advance', () => {
  const bars = path([[200], [198, 80], [110, 110], [130, 25]]);
  const r = readMoves(bars, { question: 'Why is the stock rallying?' });
  assert.equal(r.pattern, 'rally_in_decline');
  const back = readMoves(path([[200], [198, 80], [110, 90], [190, 60]]), { question: 'Why up?' });
  assert.equal(back.pattern, 'recovery');
});

test('a move that never happened is said to be unseen, with the periods checked', () => {
  const r = readMoves(path([[100], [140, 250]]), { question: 'Why did it crash?' });
  assert.equal(r.premise, 'not_seen');
  assert.equal(r.chosen, null);
  assert.match(r.note, /past month \+/);
});

test('a larger earlier fall is offered as the other reading', () => {
  const bars = path([[100], [100, 120], [70, 20], [90, 12], [82, 8]]);
  const r = readMoves(bars, { question: 'Why did it fall?' });
  assert.ok(r.other && r.other.return < r.chosen.return, JSON.stringify(r.other));
});

test('legs alternate and too little data gives no reading', () => {
  const legs = legsOf(path([[100], [130, 30], [100, 30], [125, 30]]), 0.08);
  assert.deepEqual(
    legs.map((l) => l.dir),
    [1, -1, 1],
  );
  assert.equal(readMoves(path([[100], [90, 12]])), null);
});

const panel = (question, bars, more = {}) =>
  buildCatalystPanel({
    question,
    ticker: 'ORCL',
    company: 'Oracle Corporation',
    now: new Date('2026-12-26T12:00:00Z'),
    asked: true,
    getOhlcv: async (t, from) => ({
      bars: (t === 'SPY' ? path([[100], [102, 260]]) : bars).filter((b) => b.date >= from),
      source: 'test',
    }),
    getEarnings: async () => [],
    ...more,
  });

test('the panel ties events to the move it found, and a stated period is kept', async () => {
  const bars = path([[100], [105, 100], [180, 130], [158, 14]]);
  const inside = bars.at(-6).date;
  const events = async () => ({
    events: [
      {
        filedAt: inside,
        label: 'Officer or director change',
        type: 'leadership',
        url: 'https://www.sec.gov/x',
        items: [{ item: '5.02' }],
      },
      {
        filedAt: bars.at(-80).date,
        label: 'Reported results',
        type: 'earnings',
        url: null,
        items: [{ item: '2.02' }],
      },
    ],
  });
  const p = await panel("Why has Oracle's rally weakened?", bars, { getEvents: events });
  assert.equal(p.status, 'ok');
  assert.ok(p.section.return < 0);
  assert.equal(p.section.horizon.chosen.dir, -1);
  assert.equal(p.section.windowSource, 'found');
  assert.ok(p.section.window.sessions < 30);
  assert.match(JSON.stringify(p.section.sources), /Officer or director change/);
  const dates = p.section.sources.filter((s) => s.kind === 'filing').map((s) => s.date);
  assert.ok(!dates.includes(bars.at(-80).date), 'an event before the move is not its catalyst');
  const kept = await panel('Why did Oracle fall over the past month?', bars, { getEvents: events });
  assert.equal(kept.section.windowSource, 'question');
  assert.equal(kept.section.window.label, 'the past month');
  const day = await panel('Why is Oracle down today?', bars, { getEvents: events });
  assert.equal(day.section.window.sessions, 1);
  assert.match(day.section.limitations.join(' '), /close to close/);
});

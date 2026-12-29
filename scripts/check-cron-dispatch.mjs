/* Tests for the ingestion dispatcher (src/lib/cron/dispatch.js). */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  cronMatches,
  dueJobs,
  dispatchDue,
  neverDue,
  parseCron,
  validateRegistry,
  summarize,
} from '../src/lib/cron/dispatch.js';
import { DISPATCH_JOBS } from '../src/lib/cron/dispatch-registry.js';

let n = 0;
const t = (name, fn) =>
  Promise.resolve(fn()).then(() => {
    n += 1;
    console.log('ok', name);
  });

await t('cron matching', () => {
  const d = new Date('2026-11-28T14:00:00Z'); // Saturday
  assert.equal(cronMatches('0 * * * *', d), true);
  assert.equal(cronMatches('5 * * * *', d), false);
  assert.equal(cronMatches('*/15 14 * * *', d), true);
  assert.equal(cronMatches('0 9-17 * * 1-5', d), false);
  assert.equal(cronMatches('0 14 * * 6', d), true);
  assert.equal(cronMatches('0 14 * * 7', new Date('2026-11-29T14:00:00Z')), true);
  assert.equal(cronMatches('0 14 1 * 6', d), true); // dom OR dow when both restricted
  assert.throws(() => cronMatches('0 * *', d));
  assert.throws(() => cronMatches('61 * * * *', d));
});

await t('registry is valid; benchmark lanes are unscheduled (credits exhausted)', () => {
  assert.deepEqual(validateRegistry(DISPATCH_JOBS), []);
  const due = dueJobs(DISPATCH_JOBS, new Date('2026-11-28T14:07:00Z'));
  assert.equal(DISPATCH_JOBS.filter((j) => j.path.includes('sonar-model-bench')).length, 0);
  assert.ok(!due.some((j) => j.id === 'sync-company-industry'));
  assert.ok(
    dueJobs(DISPATCH_JOBS, new Date('2026-11-28T15:00:00Z')).some(
      (j) => j.id === 'sync-company-industry',
    ),
  );
});

await t('vercel.json stays under the limit and no job is scheduled twice', () => {
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.ok(v.crons.length <= 100, `${v.crons.length} crons`);
  const paths = new Set(v.crons.map((c) => c.path));
  for (const j of DISPATCH_JOBS) assert.ok(!paths.has(j.path), `${j.path} also in vercel.json`);
  assert.ok(paths.has('/api/cron/dispatch'));
});

await t('fan-out: retries fast failures, started on ack timeout, group limits', async () => {
  const calls = [];
  let inSec = 0;
  let maxSec = 0;
  const fetchImpl = async (url, { signal, headers }) => {
    calls.push(url);
    assert.equal(headers.authorization, 'Bearer s3cret');
    if (url.includes('flaky') && calls.filter((u) => u.includes('flaky')).length === 1)
      return { status: 503, json: async () => ({}) };
    if (url.includes('slow')) {
      return new Promise((_, rej) =>
        signal.addEventListener('abort', () =>
          rej(Object.assign(new Error('x'), { name: 'AbortError' })),
        ),
      );
    }
    if (url.includes('sec')) {
      inSec += 1;
      maxSec = Math.max(maxSec, inSec);
      await new Promise((r) => setTimeout(r, 20));
      inSec -= 1;
    }
    if (url.includes('locked'))
      return { status: 200, json: async () => ({ ok: true, skipped: 'locked' }) };
    if (url.includes('bad')) return { status: 500, json: async () => ({ error: 'boom' }) };
    return { status: 200, json: async () => ({ ok: true }) };
  };
  const jobs = [
    { id: 'flaky', path: '/api/cron/flaky', retries: 1 },
    { id: 'slow', path: '/api/cron/slow' },
    { id: 'sec-a', path: '/api/cron/sec-a', group: 'sec', groupLimit: 1 },
    { id: 'sec-b', path: '/api/cron/sec-b', group: 'sec', groupLimit: 1 },
    { id: 'locked', path: '/api/cron/locked' },
    { id: 'bad', path: '/api/cron/bad', retries: 1 },
  ];
  const r = await dispatchDue(jobs, {
    origin: 'https://x',
    secret: 's3cret',
    fetchImpl,
    ackMs: 50,
    backoffMs: 1,
  });
  const by = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(by.flaky.state, 'completed');
  assert.equal(by.flaky.attempts, 2);
  assert.equal(by.slow.state, 'started');
  assert.equal(by.locked.state, 'skipped');
  assert.equal(by.bad.state, 'failed');
  assert.equal(by.bad.attempts, 2);
  assert.equal(maxSec, 1);
  assert.deepEqual(
    r.map((x) => x.id),
    jobs.map((j) => j.id),
  );
  const s = summarize(r);
  assert.equal(s.errors.length, 1);
});

console.log(`\n${n} dispatcher tests passed`);

/* Two jobs were once set to minutes the dispatcher never looks at, and had never run. Every schedule is now
   played through a year of the dispatcher's own runs, and every other schedule through a year of its own. */
const crons = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url))).crons;
const dispatcher = crons.find((c) => c.path === '/api/cron/dispatch').schedule;
assert.deepEqual(
  neverDue(DISPATCH_JOBS, dispatcher).filter((j) => j.broken),
  [],
  'a dispatched job that can never run',
);
assert.deepEqual(
  neverDue(
    [
      { id: 'minute', schedule: '20 * * * *' },
      { id: 'hour', schedule: '0 1 * * *' },
      { id: 'date', schedule: '0 0 30 2 *' },
      { id: 'over', schedule: '0 0 * * *', until: '2020-01-01T00:00:00Z' },
      { id: 'fine', schedule: '0 */3 * * *' },
    ],
    '0 */3 * * *',
  ).map((j) => [j.id, j.broken]),
  [
    ['minute', true],
    ['hour', true],
    ['date', true],
    ['over', false],
  ],
);
for (const c of crons) {
  const { sets } = parseCron(c.schedule);
  const [, , dom, mon] = sets;
  const longest = Math.max(...[...mon].map((m) => new Date(Date.UTC(2028, m, 0)).getUTCDate()));
  assert.ok(Math.min(...dom) <= longest, `${c.path} is set to a date that does not exist`);
}
/* Every scheduled path has a route behind it. */
for (const path of [...crons.map((c) => c.path), ...DISPATCH_JOBS.map((j) => j.path)]) {
  const route = `../src/app${path.split('?')[0]}/route.js`;
  assert.ok(existsSync(new URL(route, import.meta.url)), `${path} has no route`);
}
console.log('every scheduled job has a route and a time at which it runs');

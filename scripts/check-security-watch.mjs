#!/usr/bin/env node
/* The security watch alerts when it should, once a day for each kind, says when it cannot see, and never
   carries a person, an address or a word of research. Usage: npm run test:security-watch */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALERTS, collect, judge, readChecks, runWatch } from '../src/lib/security/watch.js';
import { DISPATCH_JOBS } from '../src/lib/cron/dispatch-registry.js';

/** A stand-in for Supabase. counts: (table, filters) => number or an error. */
function stand({ count = () => 0, gaps = [], sent = [], sentError = null, facts = {} } = {}) {
  const wrote = [];
  return {
    wrote,
    rpc: async (name) =>
      name === 'security_watch_facts'
        ? facts.code
          ? { error: facts }
          : { data: facts }
        : Array.isArray(gaps)
          ? { data: gaps }
          : { error: gaps },
    from(table) {
      const f = {};
      const q = {
        select: (c, o) => ((f.head = Boolean(o?.head)), q),
        eq: (k, v) => ((f[k] = v), q),
        neq: (k, v) => ((f[`not ${k}`] = v), q),
        in: (k, v) => ((f[k] = v), q),
        gte: (k, v) => ((f.since = v), q),
        limit: () => q,
        insert: async (rows) => (wrote.push(...rows), {}),
        then: (ok) => {
          if (!f.head) return ok(sentError ? { error: sentError } : { data: sent });
          const n = count(table, f);
          return ok(typeof n === 'number' ? { count: n } : { count: null, error: n });
        },
      };
      return q;
    },
  };
}
const watch = async (db, checks) => {
  const seen = [];
  const out = await runWatch({ admin: db, report: (a) => seen.push(a), checks });
  return { ...out, seen: seen.map((a) => a.kind).sort() };
};

test('a quiet three hours: nothing is sent and nothing is written', async () => {
  const db = stand();
  const r = await watch(db);
  assert.deepEqual([r.seen, db.wrote, r.unanswered], [[], [], []]);
});

test('one change of an administrator role is always an alert', async () => {
  const db = stand({ count: (t, f) => (Array.isArray(f['details->>operation']) ? 1 : 0) });
  assert.deepEqual((await watch(db)).seen, ['admin_roles']);
  assert.deepEqual(db.wrote[0].details, { kind: 'admin_roles', count: 1 });
  assert.equal(db.wrote[0].severity, 'critical');
});

test('a few refusals are ordinary, many are not', () => {
  assert.equal(judge({ admin_refused: 9 }).length, 0);
  assert.equal(judge({ admin_refused: 10 })[0].kind, 'admin_refused');
});

test('a table open wider than decided is told apart from unfinished work', async () => {
  const gaps = [{ problem: 'rule missing' }, { problem: 'not in the list' }];
  const r = await watch(stand({ gaps }));
  assert.deepEqual(r.seen, ['database_open', 'database_unfinished']);
});

test('the same kind is sent once a day, and sent again when that cannot be read', async () => {
  const gaps = [{ problem: 'not in the list' }];
  const before = [{ details: { kind: 'database_open', count: 1 } }];
  assert.deepEqual((await watch(stand({ gaps, sent: before }))).seen, []);
  const r = await watch(stand({ gaps, sent: before, sentError: { code: 'x' } }));
  assert.deepEqual(r.seen, ['database_open']);
});

test('much more of the same is sent again, a little more is not', () => {
  assert.equal(judge({ admin_refused: 25 }, { admin_refused: 10 }).length, 0);
  assert.equal(judge({ admin_refused: 30 }, { admin_refused: 10 }).length, 1);
});

test('a red gate or scan on main is an alert; a stopped run is passed over; GitHub down is said', async () => {
  const answer =
    (...c) =>
    async () => ({
      ok: true,
      json: async () => ({ workflow_runs: c.map((conclusion) => ({ conclusion })) }),
    });
  assert.deepEqual(await readChecks(answer('success')), { gate_red: 0, scan_red: 0 });
  assert.deepEqual(await readChecks(answer('cancelled', 'success')), { gate_red: 0, scan_red: 0 });
  assert.deepEqual(await readChecks(answer('cancelled', 'failure')), { gate_red: 1, scan_red: 2 });
  assert.deepEqual((await watch(stand(), () => readChecks(answer('failure')))).seen, [
    'gate_red',
    'scan_red',
  ]);
  const down = () => readChecks(async () => ({ ok: false, status: 502 }));
  assert.deepEqual((await watch(stand(), down)).seen, ['watch_blind']);
});

test('waiting sessions and failed jobs inside the database are counted', async () => {
  const r = await watch(stand({ facts: { waiting: 4, jobs_failed: 1 } }));
  assert.deepEqual(r.seen, ['database_jobs_failed', 'database_waiting']);
  assert.deepEqual((await watch(stand({ facts: { code: 'PGRST202' } }))).seen, []);
});

test('not being able to look is an alert; a table that is not there yet is not', async () => {
  assert.deepEqual((await watch(stand({ gaps: { code: '42501' } }))).seen, ['watch_blind']);
  assert.deepEqual((await watch(stand({ gaps: { code: 'PGRST202' } }))).seen, []);
  const { unanswered } = await collect(stand({ count: () => ({ code: '57014' }) }));
  assert.equal(unanswered.length, 12);
});

test('an alert carries a kind, a count and where to look, and nothing else', () => {
  const all = judge(Object.fromEntries(Object.keys(ALERTS).map((k) => [k, 999])));
  assert.equal(all.length, Object.keys(ALERTS).length);
  for (const a of all)
    assert.deepEqual(Object.keys(a).sort(), ['count', 'kind', 'level', 'look', 'text']);
  /* Rows are counted (head: true); the only column ever read back is our own alert. */
  const s = readFileSync('src/lib/security/watch.js', 'utf8');
  assert.deepEqual(
    [...s.matchAll(/\.select\('([^']+)'(, \{ count: 'exact', head: true \})?/g)]
      .filter((m) => !m[2])
      .map((m) => m[1]),
    ['details'],
  );
});

test('it runs every three hours, behind the key for scheduled jobs', () => {
  const j = DISPATCH_JOBS.find((x) => x.id === 'security-watch');
  assert.equal(j.schedule, '0 */3 * * *');
  assert.match(readFileSync('src/app/api/cron/security-watch/route.js', 'utf8'), /cronRoute\(/);
});

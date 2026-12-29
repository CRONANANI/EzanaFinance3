/**
 * The shared count of requests to model providers: docs/security/sql/9_SONAR_MODEL_USAGE.md, run
 * exactly as written on a throwaway local Postgres, and the code that uses it. No model, no network.
 *   npm run test:sonar-model-usage
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import {
  ModelLimitError,
  claimSubmission,
  endSubmission,
  holdsSubmission,
  ledgerRequired,
  operationKey,
  reserveMicros,
  resetLedger,
  sendModelRequest,
  setLedgerClient,
  submissionKey,
  submissionRunId,
  usageOf,
  withModelContext,
  withModelOperation,
} from '../src/lib/sonar/model-ledger.js';
import { cleanControl } from '../src/lib/sonar/model-controls.js';

const root = new URL('../', import.meta.url);
const DOC = readFileSync(new URL('docs/security/sql/9_SONAR_MODEL_USAGE.md', root), 'utf8');
const block = (head) =>
  DOC.split(`\n## ${head}\n`)[1]
    .split('\n## ')[0]
    .match(/```sql\n([\s\S]*?)```/)[1];
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'aaaaaaaa-0000-4000-8000-000000000002';
const ORG = 'cccccccc-0000-4000-8000-000000000001';
let pg = null;
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
const q = (v) => (v == null ? 'null' : `'${v}'`);
const as = (role, s) => `set role ${role}; ${s}`;
const srv = (s) => pg.sql(as('service_role', s));
let n = 0;
const key = (s = `op${(n += 1)}`) => Buffer.from(s).toString('hex').padEnd(64, '0').slice(0, 64);
const ask = (
  purpose,
  { op = key(), attempt = 1, user = A, org = null, cost = 1000, lease = 60, exempt = false } = {},
) =>
  `select coalesce(reason, 'ok:' || id) from public.reserve_sonar_model_attempt('${op}', ${attempt}, '${purpose}', ${q(user)}, ${q(org)}, null, 'p', 'm', ${cost ?? 'null'}, ${lease}, ${exempt})`;
const reserve = (...a) => {
  const r = srv(ask(...a));
  return r.startsWith('ok:') ? r.slice(3) : r;
};
const isId = (r) => /^[0-9a-f-]{36}$/.test(r);
const ok = (r, why) => assert.ok(isId(r), why || r);
const send = (id) => srv(`select public.dispatch_sonar_model_attempt('${id}')`);
const finish = (id, status, cost = 'null') =>
  srv(
    `select public.finish_sonar_model_attempt('${id}', '${status}', 's', 100, 20, 0, 0, 0, ${cost})`,
  );
const cancel = (id) => srv(`select public.cancel_sonar_model_attempt('${id}')`);
const status = (id) => pg.sql(`select status from public.sonar_model_attempts where id = '${id}'`);
const set = (purpose, s) =>
  pg.sql(`update public.sonar_model_controls set ${s} where purpose = '${purpose}'`);
const clear = () => {
  pg.sql('delete from public.sonar_model_attempts');
  pg.sql(
    `update public.sonar_model_controls set enabled = purpose <> 'intent', daily_requests = null,
      user_daily = null, org_daily = null, daily_cost_micros = null, max_in_flight = null, max_attempts = 6`,
  );
};

test.before(async () => {
  pg = await startPg();
  if (!pg) return;
  pg.sql(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  assert.equal(pg.sql(block('Before')), '0');
  pg.sql(block('Run'));
});
test.after(() => {
  resetLedger();
  pg?.stop?.();
});

test('SQL 9: it installs counting and no limit nobody approved, with intent off', (t) => {
  if (need(t)) return;
  assert.equal(pg.sql(block('Check')), '5|f|0|f|f|t');
  assert.equal(reserve('intent'), 'disabled');
  ok(reserve('research'));
  assert.equal(reserve('made_up'), 'unknown_purpose');
  clear();
});

test('SQL 9: people cannot reserve, read, change a limit or edit the record', (t) => {
  if (need(t)) return;
  const fns = [
    ask('research'),
    `select public.claim_sonar_run('${key()}', gen_random_uuid(), null)`,
    'select public.dispatch_sonar_model_attempt(gen_random_uuid())',
    'select public.cancel_sonar_model_attempt(gen_random_uuid())',
    "select public.finish_sonar_model_attempt(gen_random_uuid(), 'failed', null, null, null, null, null, null, null)",
    'select * from public.sonar_model_usage(current_date)',
  ];
  const tables = ['attempts', 'leases', 'controls', 'runs'].map(
    (x) => `select * from public.sonar_model_${x}`,
  );
  for (const role of ['anon', 'authenticated'])
    for (const s of [...fns, ...tables, 'update public.sonar_model_controls set enabled = true'])
      assert.throws(() => pg.sql(as(role, s)), /permission denied/, `${role}: ${s}`);
  for (const s of [
    'delete from public.sonar_model_attempts',
    'update public.sonar_model_attempts set confirmed_micros = 0',
    'delete from public.sonar_model_leases',
    'select * from public.sonar_model_runs',
    "insert into public.sonar_model_controls (purpose) values ('all')",
  ])
    assert.throws(() => srv(s), /permission denied/, s);
});

test('SQL 9: twenty copies at once cannot take more than the last five places', async (t) => {
  if (need(t)) return;
  set('all', 'daily_requests = 5');
  const out = await pg.parallel(
    Array.from({ length: 20 }, () => as('service_role', ask('research'))),
  );
  assert.ok(out.every((x) => x.code === 0));
  assert.equal(out.filter((x) => x.out.startsWith('ok:')).length, 5);
  assert.equal(out.filter((x) => x.out === 'global').length, 15);
  clear();
});

test('SQL 9: a retry is counted, bounded and never passes a limit', (t) => {
  if (need(t)) return;
  const op = key();
  set('all', 'daily_requests = 3, max_attempts = 2');
  const first = reserve('research', { op });
  assert.equal(reserve('research', { op, attempt: 2 }), 'in_progress', 'the first is still open');
  assert.equal(send(first), 't');
  assert.equal(finish(first, 'failed'), 't');
  assert.equal(reserve('research', { op, attempt: 1 }), 'duplicate');
  assert.equal(reserve('research', { op, attempt: 3 }), 'duplicate', 'attempts are taken in order');
  const second = reserve('research', { op, attempt: 2 });
  ok(second);
  send(second);
  finish(second, 'unknown');
  assert.equal(reserve('research', { op, attempt: 3 }), 'attempts');
  ok(reserve('research'));
  assert.equal(reserve('research'), 'global', 'both attempts counted, and the failed one too');
  clear();
});

test('SQL 9: a finished answer is not bought twice, ever', (t) => {
  if (need(t)) return;
  const op = key();
  const id = reserve('research', { op });
  send(id);
  finish(id, 'completed', 500);
  for (const attempt of [1, 2]) assert.equal(reserve('research', { op, attempt }), 'already_done');
  /* Not only for two minutes: the next day as well. */
  pg.sql('alter table public.sonar_model_attempts disable trigger sonar_model_attempt_rules');
  pg.sql(
    `update public.sonar_model_attempts set day = day - 9, created_at = now() - interval '9 days'`,
  );
  pg.sql('alter table public.sonar_model_attempts enable trigger sonar_model_attempt_rules');
  assert.equal(reserve('research', { op }), 'already_done');
  clear();
});

test('SQL 9: money limits count what is reserved, and an unknown price is refused', (t) => {
  if (need(t)) return;
  ok(reserve('research', { cost: null }), 'counted without a limit, as unpriced');
  assert.match(
    srv(`select unpriced from public.sonar_model_usage((now() at time zone 'utc')::date)`),
    /^1$/,
  );
  clear();
  set('all', 'daily_cost_micros = 5000');
  set('review', 'daily_cost_micros = 1500');
  assert.equal(reserve('research', { cost: null }), 'unpriced');
  assert.equal(reserve('review', { cost: 1600 }), 'cost', 'the purpose has its own');
  const a = reserve('review', { cost: 1500 });
  const b = reserve('research', { cost: 3500 });
  assert.equal(reserve('research', { cost: 1 }), 'cost', 'and all of them share one');
  assert.equal(reserve('research', { cost: 1, exempt: true }), 'cost', 'a tester too');
  send(b);
  finish(b, 'completed', 400);
  ok(reserve('research', { cost: 3000 }), 'the unused part is given back');
  assert.equal(cancel(a), 't');
  ok(reserve('review', { cost: 100 }));
  assert.throws(
    () => pg.sql('update public.sonar_model_controls set daily_cost_micros = -1'),
    /check/,
  );
  assert.equal(reserve('research', { cost: -5 }), 'bad_request');
  clear();
});

test('SQL 9: what was sent and lost still costs; what was never sent does not', (t) => {
  if (need(t)) return;
  set('all', 'daily_cost_micros = 2000');
  const lost = reserve('research', { lease: 10 });
  send(lost);
  const never = reserve('research', { lease: 10 });
  assert.equal(reserve('research'), 'cost');
  pg.sql(`update public.sonar_model_leases set expires_at = now() - interval '1 second'`);
  ok(reserve('research'), 'the one never sent is given back');
  assert.equal(status(never), 'expired');
  assert.equal(status(lost), 'unknown');
  assert.equal(reserve('research'), 'cost', 'the lost one is not');
  assert.equal(send(never), 'f', 'and it cannot be sent afterwards');
  /* The answer arrives late. */
  assert.equal(finish(lost, 'completed', 300), 't');
  assert.equal(finish(lost, 'completed', 1), 'f', 'recorded once');
  assert.equal(
    srv(
      `select completed, unknown, never_sent, confirmed_micros, estimated_micros from public.sonar_model_usage((now() at time zone 'utc')::date)`,
    ),
    '1|0|1|300|1000',
  );
  clear();
});

test('SQL 9: only the steps that exist, for the owner of the tables too', (t) => {
  if (need(t)) return;
  const id = reserve('research');
  const to = (s) => pg.sql(`update public.sonar_model_attempts set ${s} where id = '${id}'`);
  assert.throws(() => to("status = 'completed', dispatched_at = now()"), /cannot go from reserved/);
  assert.equal(finish(id, 'completed', 5), 'f', 'not sent yet');
  send(id);
  assert.throws(() => to("status = 'reserved'"), /cannot go/);
  assert.throws(() => to('reserved_micros = 0'), /keeps what it was reserved with/);
  assert.throws(() => to('input_tokens = -1'), /check/);
  assert.equal(cancel(id), 'f', 'a sent request cannot be taken back');
  assert.throws(() => finish(id, 'free'), /Unknown outcome/);
  clear();
});

test('SQL 9: requests open at midnight still count as open, and an unknown one keeps its place', (t) => {
  if (need(t)) return;
  set('research', 'max_in_flight = 2, daily_requests = 2');
  const a = reserve('research');
  const b = reserve('research');
  send(a);
  send(b);
  pg.sql('alter table public.sonar_model_attempts disable trigger sonar_model_attempt_rules');
  pg.sql('update public.sonar_model_attempts set day = day - 1');
  pg.sql('alter table public.sonar_model_attempts enable trigger sonar_model_attempt_rules');
  assert.equal(reserve('research'), 'busy', 'a new day, and still two open');
  finish(a, 'unknown');
  assert.equal(reserve('research'), 'busy', 'the provider may still be working on it');
  finish(b, 'completed', 1);
  ok(reserve('research'));
  clear();
});

test('SQL 9: the off switch stops every purpose, and what is reserved and not sent', (t) => {
  if (need(t)) return;
  const id = reserve('research');
  set('all', 'enabled = false');
  assert.equal(send(id), 'f');
  assert.equal(status(id), 'cancelled');
  for (const p of ['research', 'review', 'other', 'intent'])
    assert.equal(reserve(p, { exempt: true }), 'disabled', p);
  clear();
});

test('SQL 9: reading a question with a model needs its switch and its limits', (t) => {
  if (need(t)) return;
  set('intent', 'enabled = true');
  assert.equal(reserve('intent'), 'no_budget');
  set('all', 'daily_cost_micros = 100000');
  set('intent', 'daily_cost_micros = 5000');
  assert.equal(reserve('intent'), 'no_budget', 'a number of requests as well');
  set('intent', 'daily_requests = 9, user_daily = 1, org_daily = 2');
  ok(reserve('intent', { org: ORG }));
  assert.equal(reserve('intent', { org: ORG }), 'user');
  ok(reserve('intent', { user: B, org: ORG }));
  assert.equal(reserve('intent', { user: null, org: ORG }), 'org');
  ok(reserve('intent', { exempt: true }), 'a tester passes the personal limit');
  clear();
});

test('SQL 9: one submission is one run, and another person’s is never named', async (t) => {
  if (need(t)) return;
  const k = key('submission');
  const claim = (user, run = 'gen_random_uuid()') =>
    `select claimed from public.claim_sonar_run('${k}', ${run}, ${q(user)})`;
  const out = await pg.parallel(Array.from({ length: 8 }, () => as('service_role', claim(A))));
  assert.equal(out.filter((x) => x.out === 't').length, 1);
  assert.equal(srv(claim(A)), 'f');
  assert.equal(srv(claim(B)), '', 'nothing is said about it');
  assert.throws(
    () => srv(`select public.claim_sonar_run('short', gen_random_uuid(), null)`),
    /key/,
  );
});

test('SQL 9: recovery stops requests and keeps the record; nothing is dropped', () => {
  const back = DOC.split('\n## If something breaks\n')[1];
  assert.doesNotMatch(back, /```sql[\s\S]*drop /i);
  assert.match(back, /Do not drop/);
  assert.match(DOC, /Approved by the owner: none yet/);
  assert.match(DOC, /not a guarantee of the provider's\s+bill/);
});

/* ── SQL 11, on top of SQL 9 as it was installed ───────────────────────── */

const NEXT = readFileSync(
  new URL('docs/security/sql/11_SONAR_MODEL_USAGE_FORWARD.md', root),
  'utf8',
);
const next = (head) =>
  NEXT.split(`\n## ${head}\n`)[1]
    .split('\n## ')[0]
    .match(/```sql\n([\s\S]*?)```/)[1];
const open = (id, exempt = false) =>
  srv(`select public.open_sonar_model_attempt('${id}', ${exempt})`);
const run4 = (i) => `dddddddd-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`;
const free = (s) => {
  pg.sql('alter table public.sonar_model_attempts disable trigger sonar_model_attempt_rules');
  pg.sql(s);
  pg.sql('alter table public.sonar_model_attempts enable trigger sonar_model_attempt_rules');
};

test('SQL 11: it goes on top of SQL 9, twice, and changes no row', (t) => {
  if (need(t)) return;
  clear();
  const kept = reserve('research');
  pg.sql('delete from public.sonar_model_runs');
  pg.sql(
    `create table if not exists public.sonar_research_runs (id uuid primary key, status text, report jsonb)`,
  );
  /* Four earlier submissions: answered, failed, never stored, and one still running. */
  for (const [i, st, age] of [
    [1, 'complete', '9 days'],
    [2, 'failed', '9 days'],
    [3, null, '9 days'],
    [4, null, '1 minute'],
    [5, 'partial', '1 minute'],
  ]) {
    pg.sql(`insert into public.sonar_model_runs (request_key, run_id, user_id, created_at)
      values ('${key(`old${i}`)}', '${run4(i)}', '${A}', now() - interval '${age}')`);
    if (st) pg.sql(`insert into public.sonar_research_runs values ('${run4(i)}', '${st}', '{}')`);
  }
  assert.equal(pg.sql(next('Before')), '4|0');
  pg.sql(next('Run'));
  pg.sql(next('Run'));
  assert.equal(pg.sql(next('Check')), 't|t|f|f|f|0|0|O');
  assert.equal(status(kept), 'reserved');
  assert.equal(
    pg.sql(`select string_agg(state, ',' order by run_id) from public.sonar_model_runs`),
    'done,failed,legacy,running,done',
  );
  const again = (i) =>
    srv(
      `select taken, state from public.take_sonar_run('${key(`old${i}`)}', gen_random_uuid(), '${A}')`,
    );
  assert.equal(again(1), 'f|done', 'answered research is never repeated');
  assert.equal(again(3), 'f|legacy', 'and what was not stored is not called abandoned');
  assert.equal(again(2), 't|running');
  assert.equal(again(4), 'f|running');
  for (const role of ['anon', 'authenticated'])
    for (const s of [
      `select public.open_sonar_model_attempt('${kept}', false)`,
      `select * from public.take_sonar_run('${key()}', gen_random_uuid(), null)`,
      `select public.end_sonar_run(gen_random_uuid(), 'done', 1)`,
      `select public.holds_sonar_run(gen_random_uuid(), 1)`,
      'select public.sweep_sonar_model_usage()',
    ])
      assert.throws(() => pg.sql(as(role, s)), /permission denied/, s);
  assert.throws(
    () =>
      srv("select public.sonar_model_refusal(current_date, 'all', 1, null, null, 1, false, null)"),
    /permission denied/,
  );
  clear();
});

test('SQL 11: a place that ran out, or belongs to yesterday, is not used', (t) => {
  if (need(t)) return;
  const late = reserve('research');
  pg.sql(`update public.sonar_model_leases set expires_at = now() - interval '1 second'`);
  assert.equal(open(late), 'expired');
  assert.equal(status(late), 'expired');
  const before = reserve('research');
  free(`update public.sonar_model_attempts set day = day - 1 where id = '${before}'`);
  assert.equal(open(before), 'expired');
  assert.equal(open(before), 'expired', 'and never later');
  assert.equal(send(before), 'f', 'the earlier way in checks the same');
  const now = reserve('research');
  assert.equal(open(now), 'sent');
  assert.equal(open(now), 'not_reserved', 'once');
  clear();
});

test('SQL 11: limits are read again when a request is sent', (t) => {
  if (need(t)) return;
  const cases = [
    ['disabled', 'enabled = false'],
    ['global', 'daily_requests = 0'],
    ['cost', 'daily_cost_micros = 999'],
    ['user', 'user_daily = 0'],
    ['busy', 'max_in_flight = 0'],
  ];
  for (const [why, s] of cases) {
    const id = reserve('research');
    set('all', s);
    assert.equal(open(id), why);
    assert.equal(status(id), 'cancelled');
    clear();
  }
  /* It does not stand in its own way: the last place can be used. */
  set('all', 'daily_requests = 1, daily_cost_micros = 1000, max_in_flight = 1, user_daily = 1');
  assert.equal(open(reserve('research')), 'sent');
  clear();
  /* Nothing that disappears in between lets a request through. */
  set('intent', 'enabled = true, daily_requests = 5, daily_cost_micros = 9000');
  set('all', 'daily_cost_micros = 9000');
  const budget = reserve('intent');
  set('intent', 'daily_cost_micros = null');
  assert.equal(open(budget), 'no_budget');
  clear();
  const second = reserve('research');
  pg.sql(`update public.sonar_model_attempts set status = 'reserved' where false`);
  pg.sql(`delete from public.sonar_model_controls where purpose = 'research'`);
  assert.equal(open(second), 'unknown_purpose');
  pg.sql(`insert into public.sonar_model_controls (purpose) values ('research')`);
  clear();
  /* The place is held for the provider's whole time, counted from the sending. */
  const slow = reserve('research', { lease: 100 });
  pg.sql(
    `update public.sonar_model_attempts set created_at = now() - interval '60 seconds' where id = '${slow}'`,
  );
  pg.sql(`update public.sonar_model_leases set expires_at = now() + interval '40 seconds'`);
  open(slow);
  assert.equal(
    pg.sql(
      `select extract(epoch from expires_at - now()) > 95 from public.sonar_model_leases where attempt_id = '${slow}'`,
    ),
    't',
  );
  clear();
  const id = reserve('research');
  set('all', 'user_daily = 0');
  assert.equal(open(id, true), 'sent', 'a tester passes the personal limit only');
  clear();
});

test('SQL 11: an unknown cost is never zero', (t) => {
  if (need(t)) return;
  const lost = reserve('research', { cost: null });
  open(lost);
  finish(lost, 'completed');
  set('all', 'daily_cost_micros = 10000');
  assert.equal(reserve('research'), 'unpriced_usage', 'a limit set after it');
  assert.equal(reserve('research', { cost: null }), 'unpriced', 'and no price is assumed');
  assert.equal(
    pg.sql(`select count(*) from public.sonar_model_attempts where confirmed_micros is not null`),
    '0',
    'what is not known stays not known',
  );
  clear();
  /* Refused, and nobody said that it cost nothing. */
  set('all', 'daily_cost_micros = 1500');
  const a = reserve('research');
  open(a);
  finish(a, 'failed');
  assert.equal(reserve('research'), 'cost');
  clear();
  set('all', 'daily_cost_micros = 1500');
  const b = reserve('research');
  open(b);
  finish(b, 'failed', 0);
  ok(reserve('research'), 'known to be free');
  clear();
});

test('SQL 11: a submission that was cut off can be sent again, a finished one never', async (t) => {
  if (need(t)) return;
  const k = key('cut-off');
  const run = 'dddddddd-0000-4000-8000-000000000001';
  const take = (user = A) =>
    `select taken, run_id, try, state from public.take_sonar_run('${k}', '${run}', ${q(user)})`;
  const end = (s, at) => srv(`select public.end_sonar_run('${run}', '${s}', ${at})`);
  const first = await pg.parallel(Array.from({ length: 8 }, () => as('service_role', take())));
  assert.equal(first.filter((x) => x.out.startsWith('t|')).length, 1);
  assert.equal(srv(take()), `f|${run}|1|running`);
  assert.equal(srv(take(B)), 'f|||', 'nothing is said to another person');
  pg.sql(`update public.sonar_model_runs set lease_until = now() - interval '1 second'`);
  const again = await pg.parallel(Array.from({ length: 8 }, () => as('service_role', take())));
  assert.equal(
    again.filter((x) => x.out === `t|${run}|2|running`).length,
    1,
    'one copy of the app',
  );
  /* The first copy comes back late. It is not the one that has the run any more. */
  const holds = (at) => srv(`select public.holds_sonar_run('${run}', ${at})`);
  assert.deepEqual([holds(1), holds(2)], ['f', 't']);
  assert.equal(end('done', 1), 'f');
  const store = (at, text) =>
    srv(`insert into public.sonar_research_runs (id, status, report, execution)
      values ('${run}', 'failed', '{"by":"${text}"}', ${at})
      on conflict (id) do update set report = excluded.report, execution = excluded.execution`);
  pg.sql('grant all on public.sonar_research_runs to service_role');
  assert.throws(() => store(1, 'late'), /superseded/);
  store(2, 'newer');
  assert.throws(() => store(1, 'late'), /superseded/);
  assert.match(
    pg.sql(`select report from public.sonar_research_runs where id = '${run}'`),
    /newer/,
  );
  const late = reserve('research');
  pg.sql(`update public.sonar_model_attempts set run_id = '${run}' where id = '${late}'`);
  assert.equal(srv(`select public.open_sonar_model_attempt('${late}', true, 1)`), 'superseded');
  assert.equal(status(late), 'cancelled', 'nothing was sent, so nothing is counted');
  assert.equal(end('failed', 2), 't');
  assert.equal(srv(take()), `t|${run}|3|running`);
  pg.sql(
    `update public.sonar_model_runs set lease_until = now() - interval '1 second' where run_id = '${run}'`,
  );
  const over = reserve('research');
  pg.sql(`update public.sonar_model_attempts set run_id = '${run}' where id = '${over}'`);
  assert.equal(
    srv(`select public.open_sonar_model_attempt('${over}', true, 3)`),
    'superseded',
    'its time is over',
  );
  assert.equal(end('failed', 3), 't');
  assert.equal(srv(take()), `f|${run}|3|failed`, 'three times and no more');
  const done = key('finished');
  srv(`select * from public.take_sonar_run('${done}', '${ORG}', ${q(A)})`);
  srv(`select public.end_sonar_run('${ORG}', 'done', 1)`);
  assert.match(
    srv(`select * from public.take_sonar_run('${done}', '${ORG}', ${q(A)})`),
    /^f\|.*done$/,
  );
  assert.equal(
    srv(`select public.end_sonar_run('${ORG}', 'failed', 1)`),
    'f',
    'an end stays an end',
  );
  /* Stored, and then the copy stopped before it said that it was done. */
  const half = key('stored');
  srv(`select * from public.take_sonar_run('${half}', '${run4(9)}', ${q(A)})`);
  pg.sql(`insert into public.sonar_research_runs (id, status) values ('${run4(9)}', 'complete')`);
  pg.sql(`update public.sonar_model_runs set lease_until = now() - interval '1 second'`);
  assert.match(
    srv(`select * from public.take_sonar_run('${half}', '${run4(9)}', ${q(A)})`),
    /^f\|.*done$/,
  );
  clear();
});

test('SQL 11: twenty copies at once cannot pass a limit between taking and sending', async (t) => {
  if (need(t)) return;
  const ids = Array.from({ length: 12 }, () => reserve('research'));
  set('all', 'daily_requests = 12, daily_cost_micros = 5000');
  const out = await pg.parallel(
    ids.map((id) => as('service_role', `select public.open_sonar_model_attempt('${id}', false)`)),
  );
  assert.equal(out.filter((x) => x.out === 'sent').length, 5);
  const spent = pg.sql(
    "select sum(reserved_micros) from public.sonar_model_attempts where status = 'dispatched'",
  );
  assert.equal(spent, '5000');
  clear();
});

test('SQL 11: recovery stops requests and drops nothing', () => {
  const back = NEXT.split('\n## If something breaks\n')[1];
  assert.doesNotMatch(back, /drop /i);
  assert.doesNotMatch(
    next('Run'),
    /\b(?:drop (?!trigger if exists sonar_run_execution)|delete from public\.sonar_model_(?:attempts|runs|controls)|truncate)\b/i,
  );
});

/* ── the code ──────────────────────────────────────────────────────────── */

const reply = (o, init) => new Response(JSON.stringify(o), init);
const GOOD = () =>
  reply({ model: 'claude-haiku-4-5', usage: { input_tokens: 10, output_tokens: 5 } });
const BODY = {
  model: 'claude-haiku-4-5',
  max_tokens: 100,
  messages: [{ role: 'user', content: 'SECRET' }],
};
const init = (b = BODY) => ({ method: 'POST', body: JSON.stringify(b) });
/** A stand-in count that writes down every step beside the requests that go out. */
function fake(t, { rpc = {}, table = null, answers = [GOOD] } = {}) {
  const steps = [];
  const said = {
    reserve_sonar_model_attempt: () => ({ data: [{ id: `r${steps.length}`, reason: null }] }),
    open_sonar_model_attempt: () => ({ data: 'sent' }),
    dispatch_sonar_model_attempt: () => ({ data: true }),
    finish_sonar_model_attempt: () => ({ data: true }),
    cancel_sonar_model_attempt: () => ({ data: true }),
    ...rpc,
  };
  setLedgerClient(() => ({
    rpc: async (name, args) => {
      steps.push([name.split('_')[0].replace('open', 'dispatch'), args]);
      return said[name](args);
    },
    from: () => ({ select: () => ({ limit: async () => ({ error: table }) }) }),
  }));
  let i = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    steps.push(['SENT']);
    return answers[Math.min(i++, answers.length - 1)]();
  });
  return { steps, order: () => steps.map((s) => s[0]).join(' ') };
}
const go = (purpose = 'research', args = { system: 's', user: 'u' }, times = 1) =>
  withModelContext({ userId: A, runId: B, purpose }, () =>
    withModelOperation(args, async () => {
      let r;
      for (let i = 0; i < times; i += 1) r = await sendModelRequest('https://x', init());
      return r;
    }),
  );

test('each request is reserved and marked before it is sent, each retry again', async (t) => {
  const f = fake(t, { answers: [() => reply({}, { status: 400 }), GOOD] });
  const res = await go('research', undefined, 2);
  assert.equal((await res.json()).usage.input_tokens, 10, 'the caller still reads the body');
  assert.equal(f.order(), 'reserve dispatch SENT finish reserve dispatch SENT finish');
  const [one, two] = f.steps.filter((s) => s[0] === 'reserve').map((s) => s[1]);
  assert.equal(one.p_operation, two.p_operation);
  assert.deepEqual([one.p_attempt, two.p_attempt], [1, 2]);
  const [bad, good] = f.steps.filter((s) => s[0] === 'finish').map((s) => s[1]);
  assert.equal(bad.p_status, 'failed');
  assert.deepEqual([good.p_status, good.p_cost_micros], ['completed', 35]);
  assert.ok(!JSON.stringify(f.steps).includes('SECRET'));
});

test('no place, no mark, no answer from the count: nothing is sent', async (t) => {
  const cases = {
    cost: { reserve_sonar_model_attempt: () => ({ data: [{ id: null, reason: 'cost' }] }) },
    unavailable: { reserve_sonar_model_attempt: () => ({ error: { code: '57014' } }) },
    disabled: { open_sonar_model_attempt: () => ({ data: 'disabled' }) },
    global: { open_sonar_model_attempt: () => ({ data: 'global' }) },
  };
  for (const [reason, rpc] of Object.entries(cases)) {
    const f = fake(t, { rpc });
    await assert.rejects(go(), (e) => e instanceof ModelLimitError && e.reason === reason, reason);
    assert.ok(!f.order().includes('SENT'), reason);
    t.mock.restoreAll();
  }
  const f = fake(t);
  process.env.SONAR_MODEL_CALLS = 'off';
  try {
    await assert.rejects(go(), /disabled/);
  } finally {
    delete process.env.SONAR_MODEL_CALLS;
  }
  assert.equal(f.order(), '');
});

test('a lost answer and an error on their side are unknown, never free', async (t) => {
  const lost = fake(t, {
    answers: [
      () => {
        throw Object.assign(new Error('gone'), { name: 'TimeoutError' });
      },
    ],
  });
  await assert.rejects(go(), /gone/);
  assert.equal(lost.steps.at(-1)[1].p_status, 'unknown');
  t.mock.restoreAll();
  const down = fake(t, { answers: [() => reply({}, { status: 529 })] });
  await go();
  assert.equal(down.steps.at(-1)[1].p_status, 'unknown');
  t.mock.restoreAll();
  const silent = fake(t, { answers: [() => reply({ model: 'claude-haiku-4-5' })] });
  await go();
  assert.equal(silent.steps.at(-1)[1].p_cost_micros, null, 'no usage, so no confirmed cost');
});

test('a place that ran out before it was used is taken once more, and no further', async (t) => {
  let n2 = 0;
  const late = { open_sonar_model_attempt: () => ({ data: (n2 += 1) === 1 ? 'expired' : 'sent' }) };
  const f = fake(t, { rpc: late });
  await go();
  assert.equal(f.order(), 'reserve dispatch reserve dispatch SENT finish');
  assert.deepEqual(
    f.steps.filter((s) => s[0] === 'reserve').map((s) => s[1].p_attempt),
    [1, 2],
  );
  t.mock.restoreAll();
  const always = fake(t, { rpc: { open_sonar_model_attempt: () => ({ data: 'expired' }) } });
  await assert.rejects(go(), /expired/);
  assert.ok(!always.order().includes('SENT'));
});

test('only refusals a provider does not bill are recorded as free', async (t) => {
  for (const [code, status_, cost] of [
    [401, 'failed', 0],
    [429, 'failed', 0],
    [408, 'unknown', null],
    [499, 'unknown', null],
    [500, 'unknown', null],
  ]) {
    const f = fake(t, { answers: [() => reply({}, { status: code })] });
    await go();
    const last = f.steps.at(-1)[1];
    assert.deepEqual([last.p_status, last.p_cost_micros], [status_, cost], String(code));
    t.mock.restoreAll();
  }
});

test('an execution that lost its run is told so, and an unanswered check is not a yes', async () => {
  const say = (a) => setLedgerClient(() => ({ rpc: async () => a }));
  say({ data: false });
  assert.equal(await holdsSubmission('r', 1), false);
  say({ data: true });
  assert.equal(await holdsSubmission('r', 1), true);
  say({ error: { code: '57014' } });
  assert.equal(await holdsSubmission('r', 1), null);
  say({ error: { code: 'PGRST202' } });
  assert.equal(await holdsSubmission('r', 1), true, 'before SQL 11 there is no newer one');
  resetLedger();
});

test('production counts every request or sends none', async () => {
  assert.equal(ledgerRequired({ VERCEL_ENV: 'production' }), true);
  assert.equal(
    ledgerRequired({ VERCEL_ENV: 'production', SONAR_MODEL_LEDGER: 'optional' }),
    true,
    'no setting turns it off there',
  );
  assert.equal(ledgerRequired({ VERCEL_ENV: 'preview' }), false);
  assert.equal(ledgerRequired({ SONAR_MODEL_LEDGER: 'required' }), true);
  setLedgerClient(() => {
    throw new Error('down');
  });
  await endSubmission('x', 'done');
  resetLedger();
});

test('a function that was removed does not bring back uncounted requests', async (t) => {
  const gone = { reserve_sonar_model_attempt: () => ({ error: { code: 'PGRST202' } }) };
  const f = fake(t, { rpc: gone, table: null });
  await assert.rejects(go(), /unavailable/, 'its tables are still there');
  assert.ok(!f.order().includes('SENT'));
  t.mock.restoreAll();
  const never = fake(t, { rpc: gone, table: { code: 'PGRST205' } });
  await go();
  assert.ok(never.order().endsWith('SENT'), 'never installed: as before');
  await assert.rejects(go('intent'), /not_counted/);
  process.env.SONAR_MODEL_LEDGER = 'required';
  try {
    await assert.rejects(go(), /unavailable/);
  } finally {
    delete process.env.SONAR_MODEL_LEDGER;
  }
});

test('a limit stops the whole chain, and the reader gets no error', async (t) => {
  const env = { ...process.env };
  Object.assign(process.env, {
    ANTHROPIC_API_KEY: 'x',
    SONAR_FALLBACK_DEEPSEEK: 'true',
    DEEPSEEK_API_KEY: 'x',
  });
  const { streamSynthesis, synthesizeWithFallback } =
    await import('../src/lib/sonar/llm-providers.js').catch(() => ({}));
  if (!synthesizeWithFallback) return t.skip('needs the alias loader');
  try {
    const rpc = { reserve_sonar_model_attempt: () => ({ data: [{ id: null, reason: 'cost' }] }) };
    for (const fn of [synthesizeWithFallback, streamSynthesis]) {
      const f = fake(t, { rpc });
      const out = await fn({ system: 's', user: 'u', maxTokens: 10, model: 'claude-haiku-4-5' });
      assert.deepEqual([out.answer, out.degraded, out.refused], [null, 'model_limit', 'cost']);
      assert.equal(f.order(), 'reserve', 'no second provider is tried');
      t.mock.restoreAll();
    }
  } finally {
    process.env = env;
  }
  return null;
});

test('the reserved cost is the highest expected one, and an unknown model has none', () => {
  const small = reserveMicros(BODY);
  /* 100 output tokens at $5 a million, and the input at the cache-write price. */
  assert.ok(small >= 500 && small < 600, small);
  const web = reserveMicros({ ...BODY, tools: [{ name: 'web_search', max_uses: 2 }] });
  assert.ok(web > small + 20_000 + 50_000, 'searches and the pages they bring');
  assert.equal(reserveMicros({ ...BODY, model: 'who-knows' }), null);
  assert.equal(reserveMicros({ model: BODY.model }), null, 'no output cap, no bound');
  const long = { ...BODY, model: 'claude-haiku-5-5', messages: [{ content: 'x'.repeat(400_000) }] };
  assert.ok(reserveMicros(long) > 130_000 * 0.5 * 1.25, 'the long-prompt price');
  assert.deepEqual(usageOf({ usage: { prompt_tokens: 3, completion_tokens: 4 } }).outputTokens, 4);
});

test('keys never meet across people, runs or purposes, and a submission names its own run', async () => {
  const at = (x) => operationKey({ system: 's', user: 'u', model: 'm' }, x);
  const base = { userId: A, runId: ORG, purpose: 'research' };
  assert.equal(at(base), at({ ...base }));
  for (const x of [{ userId: B }, { runId: B }, { purpose: 'review' }])
    assert.notEqual(at(base), at({ ...base, ...x }));
  assert.notEqual(at({}), at({}), 'no run, nothing to repeat');
  assert.equal(submissionRunId('user:a', '1'), submissionRunId('user:a', '1'));
  assert.notEqual(submissionRunId('user:a', '1'), submissionRunId('user:b', '1'));
  assert.notEqual(submissionKey('user:a', '1'), submissionKey('user:b', '1'));
  assert.match(
    submissionRunId('user:a', '1'),
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  /* The first version of the count, which knows no second try. */
  setLedgerClient(() => ({
    rpc: async (name) =>
      name === 'claim_sonar_run'
        ? { data: [{ claimed: false, run_id: 'x' }] }
        : { error: { code: 'PGRST202' } },
  }));
  assert.deepEqual(await claimSubmission({ key: 'k', runId: 'y' }), {
    claimed: false,
    runId: 'x',
    counted: true,
    try: 1,
    state: null,
  });
  assert.notEqual(at(base), at({ ...base, runTry: 2 }), 'a second try asks again');
  assert.equal(at(base), at({ ...base, runTry: 1 }));
  setLedgerClient(() => ({ rpc: async () => ({ data: [] }) }));
  assert.equal((await claimSubmission({ key: 'k', runId: 'y' })).claimed, false);
  resetLedger();
});

test('Sonar reaches a provider through the count and nowhere else', () => {
  const files = [];
  const walk = (d) => {
    for (const e of readdirSync(new URL(d, root), { withFileTypes: true }))
      if (e.isDirectory()) walk(`${d}${e.name}/`);
      else if (e.name.endsWith('.js')) files.push(`${d}${e.name}`);
  };
  ['src/lib/sonar/', 'src/lib/rag/', 'src/app/api/sonar/'].forEach(walk);
  for (const f of files) {
    const s = readFileSync(new URL(f, root), 'utf8');
    assert.doesNotMatch(s, /\bfetch\(\s*['"`][^'"`]*(?:api\.anthropic\.com|chat\/completions)/, f);
    assert.doesNotMatch(s, /@anthropic-ai\/sdk/, f);
  }
  const route = readFileSync(new URL('src/app/api/sonar/research/route.js', root), 'utf8');
  assert.ok(
    route.indexOf('claimSubmission({') < route.indexOf('const memberReserve'),
    'before any charge',
  );
});

test('a limit is changed one purpose at a time, and intent needs its own yes', () => {
  assert.equal(cleanControl({ purpose: 'all', enabled: false }).ok, true);
  assert.equal(cleanControl({ purpose: 'intent', enabled: true }).ok, false);
  assert.equal(cleanControl({ purpose: 'intent', enabled: true, confirm: 'intent' }).ok, true);
  assert.deepEqual(cleanControl({ purpose: 'all', user_daily: null }).patch, { user_daily: null });
  for (const b of [
    null,
    {},
    { purpose: 'all' },
    { purpose: 'x', enabled: true },
    { purpose: 'all', enabled: 'yes' },
    { purpose: 'all', user_daily: -1 },
    { purpose: 'all', user_daily: 1.5 },
    { purpose: 'all', max_attempts: null },
  ])
    assert.equal(cleanControl(b).ok, false, JSON.stringify(b));
});

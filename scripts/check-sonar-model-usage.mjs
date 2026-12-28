/**
 * The shared count of model calls: docs/security/sql/9_SONAR_MODEL_USAGE.md, run exactly as written
 * on a throwaway local Postgres, and the code that uses it. No model and no network.
 *   npm run test:sonar-model-usage
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import {
  estimateMicros,
  finishModelCall,
  requestKey,
  reserveModelCall,
  resetLedger,
  setLedgerClient,
  withModelContext,
  withModelPurpose,
} from '../src/lib/sonar/model-ledger.js';
import { cleanControl } from '../src/lib/sonar/model-controls.js';

const DOC = readFileSync(
  new URL('../docs/security/sql/9_SONAR_MODEL_USAGE.md', import.meta.url),
  'utf8',
);
const block = (head, n = 0) =>
  [
    ...DOC.split(`\n## ${head}\n`)[1]
      .split('\n## ')[0]
      .matchAll(/```sql\n([\s\S]*?)```/g),
  ][n][1];
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'aaaaaaaa-0000-4000-8000-000000000002';
const ORG = 'cccccccc-0000-4000-8000-000000000001';
let pg = null;
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
const q = (v) => (v == null ? 'null' : `'${v}'`);
const call = (purpose, { user = A, org = null, key = null, est = 1000, exempt = false } = {}) =>
  `select coalesce(reason, 'ok') from public.reserve_sonar_model_call('${purpose}', ${q(user)}, ${q(org)}, null, ${q(key)}, 'm', ${est}, ${exempt})`;
const as = (role, s) => `set role ${role}; ${s}`;
const reserve = (...a) => pg.sql(as('service_role', call(...a)));
const set = (purpose, s) =>
  pg.sql(`update public.sonar_model_controls set ${s} where purpose = '${purpose}'`);
const clear = () => pg.sql('delete from public.sonar_model_calls');

test.before(async () => {
  pg = await startPg();
  if (!pg) return;
  pg.sql(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  assert.equal(pg.sql(block('Before')), '0');
  pg.sql(block('Run'));
});
test.after(() => pg?.stop?.());

test('the check gives what the file says, and reading intent starts off', (t) => {
  if (need(t)) return;
  assert.equal(pg.sql(block('Check')), '5|f|f|f|t');
  assert.equal(reserve('intent'), 'disabled');
  assert.equal(reserve('research'), 'ok');
  assert.equal(reserve('made_up'), 'unknown_purpose');
  clear();
});

test('people cannot reserve, read, change a limit or lower a count', (t) => {
  if (need(t)) return;
  for (const role of ['anon', 'authenticated'])
    for (const s of [
      call('research'),
      'select * from public.sonar_model_calls',
      'select * from public.sonar_model_controls',
      'update public.sonar_model_controls set enabled = true',
      'select * from public.sonar_model_usage(current_date)',
    ])
      assert.throws(() => pg.sql(as(role, s)), /permission denied/, `${role}: ${s}`);
  for (const s of [
    'delete from public.sonar_model_calls',
    'update public.sonar_model_calls set cost_micros = 0',
    "insert into public.sonar_model_calls (purpose) values ('research')",
    "insert into public.sonar_model_controls (purpose) values ('all')",
  ])
    assert.throws(() => pg.sql(as('service_role', s)), /permission denied/, s);
});

test('twenty copies at once cannot take more than the last five places', async (t) => {
  if (need(t)) return;
  set('all', 'daily_requests = 5');
  const out = await pg.parallel(
    Array.from({ length: 20 }, () => as('service_role', call('research'))),
  );
  assert.ok(out.every((x) => x.code === 0));
  assert.equal(out.filter((x) => x.out === 'ok').length, 5);
  assert.equal(out.filter((x) => x.out === 'global').length, 15);
  set('all', 'daily_requests = 5000');
  clear();
});

test('person, council, cost and in-flight limits each refuse by name', (t) => {
  if (need(t)) return;
  set('intent', 'enabled = true, user_daily = 1, org_daily = 2, daily_cost_micros = 5000');
  assert.equal(reserve('intent', { org: ORG }), 'ok');
  assert.equal(reserve('intent', { org: ORG }), 'user');
  assert.equal(reserve('intent', { user: B, org: ORG }), 'ok');
  assert.equal(reserve('intent', { user: null, org: ORG }), 'org');
  assert.equal(reserve('intent', { exempt: true }), 'ok', 'a tester passes the personal limit');
  assert.equal(reserve('intent', { exempt: true, est: 9000 }), 'cost', 'and never the shared one');
  set('intent', 'max_in_flight = 3');
  assert.equal(reserve('intent', { exempt: true }), 'busy');
  /* Intent and research are counted apart. */
  assert.equal(reserve('research'), 'ok');
  set('all', 'enabled = false');
  assert.equal(reserve('research', { exempt: true }), 'disabled', 'the emergency switch');
  set('all', 'enabled = true');
  clear();
});

test('a double click is one call; a failed call counts; yesterday does not', (t) => {
  if (need(t)) return;
  set('intent', 'user_daily = 2, max_in_flight = 10, daily_cost_micros = 1000000');
  assert.equal(reserve('intent', { key: 'k' }), 'ok');
  assert.equal(reserve('intent', { key: 'k' }), 'duplicate');
  const id = pg.sql('select id from public.sonar_model_calls');
  const fin = (ok, cost) =>
    pg.sql(
      as(
        'service_role',
        `select public.finish_sonar_model_call('${id}', ${ok}, 2, 'p', 's', 100, 20, 0, 0, ${cost})`,
      ),
    );
  assert.equal(fin(false, 700), 't');
  assert.equal(fin(true, 1), 'f', 'recorded once');
  assert.equal(reserve('intent', { key: 'k' }), 'ok', 'a retry is a second call');
  assert.equal(reserve('intent'), 'user');
  assert.equal(
    pg.sql(
      as(
        'service_role',
        `select calls, failed, open_calls, attempts, recorded_micros, estimated_micros from public.sonar_model_usage((now() at time zone 'utc')::date)`,
      ),
    ),
    '2|1|1|3|700|1000',
  );
  pg.sql('update public.sonar_model_calls set day = day - 1');
  assert.equal(reserve('intent'), 'ok', 'a new UTC day');
  clear();
});

test('undo removes the functions, and the app counts that as not set up', (t) => {
  if (need(t)) return;
  pg.sql(block('If something breaks'));
  assert.throws(() => reserve('research'), /does not exist/);
});

/* ── the code ──────────────────────────────────────────────────────────── */

const db = (reply) => ({ rpc: async (name, args) => reply(name, args) });
const ARGS = { system: 's', user: 'u', model: 'm', maxTokens: 100 };
const at = (reply, purpose, env = {}) => {
  setLedgerClient(() => (reply ? db(reply) : null));
  return withModelContext({ userId: A }, () =>
    withModelPurpose(purpose, () => reserveModelCall(ARGS, { env })),
  );
};

test('no count, no call', async () => {
  const down = () => ({ error: { code: '57014', message: 'timeout' } });
  for (const p of ['intent', 'research']) {
    const r = await at(down, p);
    assert.deepEqual([r.ok, r.reason], [false, 'unavailable'], p);
  }
  const threw = await at(() => {
    throw new Error('down');
  }, 'research');
  assert.equal(threw.ok, false);
  const empty = await at(() => ({ data: [] }), 'research');
  assert.equal(empty.ok, false);
  resetLedger();
});

test('before the SQL is run answers go on and reading intent does not', async () => {
  const none = () => ({ error: { code: 'PGRST202', message: 'no function' } });
  assert.deepEqual(await at(none, 'research'), {
    ok: true,
    id: null,
    reason: null,
    counted: false,
  });
  assert.equal((await at(none, 'intent')).reason, 'not_counted');
  assert.equal((await at(null, 'intent')).ok, false);
  assert.equal((await at(none, 'research', { SONAR_MODEL_CALLS: 'off' })).reason, 'disabled');
  resetLedger();
});

test('the count gets ids, sizes and cost, and never a word of the question', async () => {
  const sent = [];
  const ok = (name, args) => {
    sent.push([name, args]);
    return { data: name === 'reserve_sonar_model_call' ? [{ id: 'x', reason: null }] : true };
  };
  setLedgerClient(() => db(ok));
  const args = { ...ARGS, user: 'SECRET QUESTION' };
  const slot = await withModelContext({ userId: A, purpose: 'intent' }, () =>
    reserveModelCall(args, { price: { input: 1, output: 5 }, env: {} }),
  );
  await finishModelCall(
    slot,
    [{ inputTokens: 10, outputTokens: 5, served: 'm', fellBackFrom: 'n', provider: 'p' }],
    { ok: true, costOf: () => 0.000035 },
  );
  assert.ok(!JSON.stringify(sent).includes('SECRET'));
  assert.equal(sent[0][1].p_key, requestKey(args, { userId: A, purpose: 'intent' }));
  assert.notEqual(sent[0][1].p_key, requestKey(args, { userId: B, purpose: 'intent' }));
  assert.equal(sent[1][1].p_attempts, 2, 'a quiet retry is a second request');
  assert.equal(sent[1][1].p_cost_micros, 35);
  assert.equal(estimateMicros({ input: 1, output: 5 }, 100, 10), 150);
  resetLedger();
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
  ])
    assert.equal(cleanControl(b).ok, false, JSON.stringify(b));
});

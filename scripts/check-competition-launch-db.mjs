#!/usr/bin/env node
/* Hosted competitions: registration, invitations, approvals, orders, the start of trading and the outbox, run on a
   throwaway local Postgres with connections that really compete. Skips when no Postgres is installed.
   Usage: npm run test:competition-launch-db */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startPg } from './lib/pg-harness.mjs';

let pg = null;
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
const M = (f) => new URL(`../supabase/migrations/${f}`, import.meta.url).pathname;
const one = (s) => pg.sql(s).split('\n').filter(Boolean).pop() ?? '';
const json = (s) => JSON.parse(one(s));
const fails = (s) => {
  try {
    pg.sql(s);
  } catch (e) {
    return String(e.stderr || e.message);
  }
  return '';
};
let n = 0;
const person = (email = `p${(n += 1)}@example.test`, verified = true) => {
  const id = one(
    `insert into auth.users (id, email) values (gen_random_uuid(), '${email}') returning id`,
  );
  pg.sql(
    `insert into public.profiles (id, email, email_verified) values ('${id}', '${email}', ${verified})
     on conflict (id) do update set email_verified = ${verified}`,
  );
  return id;
};
const game = (over = {}) => {
  const o = {
    status: "'published'",
    registration_starts_at: "now() - interval '1 day'",
    trading_starts_at: "now() + interval '1 day'",
    trading_ends_at: "now() + interval '9 days'",
    ...over,
  };
  return one(
    `insert into public.hosted_competitions (host_user_id, slug, name, starting_cash, ${Object.keys(o).join(',')})
     values ('${host}', 'g${(n += 1)}', 'G', 100000, ${Object.values(o).join(',')}) returning id`,
  );
};
const link = (g, over = {}) => {
  const o = { token_hash: `'h${(n += 1)}'`, ...over };
  const id = one(
    `insert into public.hosted_competition_invites (competition_id, ${Object.keys(o).join(',')}) values ('${g}', ${Object.values(o).join(',')}) returning id`,
  );
  return { id, hash: o.token_hash };
};
const reg = (g, u, { name = `N${(n += 1)}`, hash = 'null', pass = false, ack = true } = {}) =>
  `select public.hosted_competition_register('${g}', ${u ? `'${u}'` : 'null'}, '${name}', ${ack}, ${hash}, null, ${pass})`;
const count = (t, w) =>
  Number(one(`select count(*) from public.hosted_competition_${t} where ${w}`));
let host;

test.before(async () => {
  pg = await startPg({});
  if (!pg) return;
  pg.sql(
    `create table if not exists public.partners (id uuid primary key default gen_random_uuid(), user_id uuid)`,
  );
  pg.file(M('20261207100000_hosted_competitions.sql'));
  /* Twice: applying it again changes nothing. */
  for (let i = 0; i < 2; i += 1) pg.file(M('20261231200000_hosted_competitions_launch.sql'));
  host = person();
});
test.after(() => pg?.stop());

test('a player cap holds when many people register at the same moment', async (t) => {
  if (need(t)) return;
  const g = game({ capacity: 5 });
  const people = Array.from({ length: 24 }, () => person());
  const r = (await pg.parallel(people.map((u) => reg(g, u)))).map((x) => JSON.parse(x.out));
  assert.equal(r.filter((x) => x.ok).length, 5);
  assert.ok(r.filter((x) => !x.ok).every((x) => x.code === 'full'));
  assert.equal(count('accounts', `competition_id='${g}'`), 5);
});

test('an invitation is never used more often than allowed, and a refusal does not use it', async (t) => {
  if (need(t)) return;
  const g = game({ join_mode: "'invite'" });
  const i = link(g, { max_uses: 3 });
  const r = (
    await pg.parallel(Array.from({ length: 12 }, () => reg(g, person(), { hash: i.hash })))
  ).map((x) => JSON.parse(x.out));
  assert.equal(r.filter((x) => x.ok).length, 3);
  assert.ok(r.filter((x) => !x.ok).every((x) => x.code === 'invite_used'));
  assert.equal(one(`select uses from public.hosted_competition_invites where id='${i.id}'`), '3');

  const j = link(g, { max_uses: 1 });
  assert.equal(json(reg(g, person(undefined, false), { hash: j.hash })).code, 'verify_email');
  assert.equal(json(reg(g, person(), { hash: j.hash, ack: false })).code, 'rules');
  assert.equal(one(`select uses from public.hosted_competition_invites where id='${j.id}'`), '0');
});

test('the same person sent twenty times is one player with one opening balance', async (t) => {
  if (need(t)) return;
  const g = game();
  const u = person();
  const r = (await pg.parallel(Array.from({ length: 20 }, () => reg(g, u, { name: 'Same' })))).map(
    (x) => JSON.parse(x.out),
  );
  assert.ok(r.every((x) => x.ok && x.status === 'approved'));
  assert.equal(r.filter((x) => !x.replayed).length, 1);
  assert.equal(count('participants', `competition_id='${g}'`), 1);
  assert.equal(count('cash_ledger', `competition_id='${g}' and kind='deposit'`), 1);
});

test('a personal invitation works for its own address only', (t) => {
  if (need(t)) return;
  const g = game({ join_mode: "'invite'" });
  const i = link(g, { kind: "'email'", recipient_email: "'ada@example.test'", max_uses: 1 });
  assert.equal(json(reg(g, person(), { hash: i.hash })).code, 'invite_wrong_recipient');
  assert.equal(json(reg(g, person('Ada@Example.test'), { hash: i.hash })).ok, true);
  assert.equal(
    json(reg(g, null, { hash: i.hash })).code,
    'invite_used',
    'checked before an account is made',
  );
});

test('revoked, expired and foreign invitations are refused, each with its own reason', (t) => {
  if (need(t)) return;
  const g = game({ join_mode: "'invite'" });
  const other = link(game({ join_mode: "'invite'" }));
  const u = person();
  const code = (i) => json(reg(g, u, { hash: i.hash })).code;
  assert.equal(code(link(g, { revoked_at: 'now()' })), 'invite_revoked');
  assert.equal(code(link(g, { expires_at: "now() - interval '1 minute'" })), 'invite_expired');
  assert.equal(code(other), 'invite_invalid', 'membership of one competition opens no other');
  assert.equal(json(reg(g, u)).code, 'invite_required');
});

test('registration follows the dates, the mode and the name', (t) => {
  if (need(t)) return;
  const u = person();
  const code = (o, x) => json(reg(game(o), u, x)).code;
  assert.equal(code({ registration_starts_at: "now() + interval '1 hour'" }), 'not_open');
  assert.equal(code({ registration_ends_at: "now() - interval '1 hour'" }), 'closed');
  assert.equal(
    code({
      trading_starts_at: "now() - interval '2 days'",
      trading_ends_at: "now() - interval '1 day'",
    }),
    'over',
  );
  assert.equal(code({ status: "'cancelled'" }), 'cancelled');
  assert.equal(code({ status: "'draft'" }), 'not_found');
  assert.equal(code({ join_mode: "'password'" }), 'password');
  const g = game({ join_mode: "'request'" });
  assert.equal(json(reg(g, u, { name: 'Maya' })).status, 'pending');
  assert.equal(count('accounts', `competition_id='${g}'`), 0, 'no balance before approval');
  assert.equal(json(reg(g, person(), { name: 'maya' })).code, 'name_taken');
});

test('approvals compete for the last place, and a decision is one audited step', async (t) => {
  if (need(t)) return;
  const g = game({ join_mode: "'request'" });
  const ids = Array.from({ length: 6 }, () => json(reg(g, person())).participant_id);
  pg.sql(`update public.hosted_competitions set capacity = 2 where id='${g}'`);
  /* Waiting entries hold places, so free all but two first. */
  const act = (id, a, why = 'null') =>
    `select public.hosted_competition_decide('${g}','${id}','${a}','${host}',${why})`;
  for (const id of ids.slice(2)) assert.equal(json(act(id, 'reject')).status, 'rejected');
  await pg.parallel([...ids.slice(0, 2), ...ids.slice(0, 2)].map((id) => act(id, 'approve')));
  assert.equal(count('accounts', `competition_id='${g}'`), 2);
  assert.equal(json(act(ids[5], 'restore', "'mistake'")).code, 'full');
  assert.equal(json(act(ids[0], 'disqualify')).code, 'reason_required');
  assert.equal(json(act(ids[0], 'disqualify', "'two accounts'")).status, 'disqualified');
  assert.equal(json(act(ids[0], 'restore', "'checked'")).status, 'approved');
  assert.equal(
    count('cash_ledger', `participant_id='${ids[0]}' and kind='deposit'`),
    1,
    'restored with the same money',
  );
  assert.match(
    one(
      `select detail from public.hosted_competition_audit_log where action='participant_disqualify' and competition_id='${g}'`,
    ),
    /two accounts/,
  );
  assert.equal(
    json(`select public.hosted_competition_decide('${g}','${ids[1]}','withdraw','${host}')`).code,
    'not_possible',
    'only the player withdraws',
  );
});

const place = (
  p,
  rid,
  {
    side = 'buy',
    qty = 10,
    price = 100,
    fill = true,
    seen = `(select updated_at from public.hosted_competition_accounts where participant_id='${p}')`,
  } = {},
) =>
  `select public.hosted_competition_place(${seen}, '${p}', '${rid}', 'AAPL', '${side}', 'market', ${qty}, ${price}, now(), 0, 1, 0, current_date, ${fill})`;
const running = { status: "'active'", trading_starts_at: "now() - interval '1 day'" };

test('orders made from the same view of the account cannot both be filled', async (t) => {
  if (need(t)) return;
  const g = game(running);
  const p = json(reg(g, person())).participant_id;
  const seen = `'${one(`select updated_at from public.hosted_competition_accounts where participant_id='${p}'`)}'::timestamptz`;
  const r = await pg.parallel(
    Array.from({ length: 8 }, (_, i) => place(p, `race-${i}-aaaa`, { qty: 600, seen })),
  );
  assert.equal(r.filter((x) => x.code === 0).length, 1);
  assert.ok(r.filter((x) => x.code).every((x) => /account_changed/.test(x.err)));
  assert.equal(
    one(`select cash from public.hosted_competition_accounts where participant_id='${p}'`),
    '40000.00',
  );
  assert.equal(json(place(p, 'race-once-aaaa', { qty: 1 })).status, 'filled');
  assert.equal(
    json(place(p, 'race-once-aaaa', { qty: 1, seen: 'now()' })).replayed,
    true,
    'a retry gets the first answer',
  );
  assert.equal(pg.sql(`select * from public.hosted_competition_mismatches('${g}')`), '');
});

test('no order outside the trading window, or for someone who is not in', (t) => {
  if (need(t)) return;
  const u = person();
  const early = game();
  const p = json(reg(early, u)).participant_id;
  assert.match(fails(place(p, 'early-0001')), /trading_closed/);
  const g = game(running);
  const q = json(reg(g, u)).participant_id;
  assert.equal(json(place(q, 'inside-001')).status, 'filled');
  pg.sql(
    `select public.hosted_competition_decide('${g}','${q}','remove','${host}','left the class')`,
  );
  assert.match(fails(place(q, 'inside-002')), /not_approved/);
  const k = json(reg(g, person())).participant_id;
  pg.sql(
    `update public.hosted_competitions set trading_ends_at = now() - interval '1 second' where id='${g}'`,
  );
  assert.match(fails(place(k, 'late-00001')), /trading_closed/);
});

test('practice never counts: one reset at the start, whoever triggers it', async (t) => {
  if (need(t)) return;
  const g = game({ rules: `'{"practicePeriod":true}'` });
  const p = json(reg(g, person())).participant_id;
  assert.equal(json(place(p, 'practice-1')).status, 'filled');
  assert.equal(json(place(p, 'practice-2', { fill: false })).status, 'open');
  pg.sql(`select public.hosted_competition_player_reset('${p}', 1)`);
  assert.match(fails(`select public.hosted_competition_player_reset('${p}', 1)`), /no_resets_left/);
  assert.equal(json(place(p, 'practice-3')).status, 'filled');
  pg.sql(`update public.hosted_competitions set trading_starts_at = now() where id='${g}'`);
  assert.match(fails(place(p, 'between-01')), /trading_closed/, 'not before the change is made');
  const r = (
    await pg.parallel(
      Array.from({ length: 6 }, () => `select public.hosted_competition_advance('${g}')`),
    )
  ).map((x) => JSON.parse(x.out));
  assert.equal(r.filter((x) => x.started).length, 1);
  const s = json(`select public.hosted_competition_standing_inputs('${g}')`)[0];
  assert.deepEqual([s.cash, s.trades, s.holdings], [100000, 0, []]);
  assert.equal(count('orders', `competition_id='${g}' and status='open'`), 0);
  assert.equal(json(place(p, 'real-00001')).status, 'filled');
  pg.sql(`select public.hosted_competition_player_reset('${p}', 1)`);
  assert.equal(pg.sql(`select * from public.hosted_competition_mismatches('${g}')`), '');
});

test('the end expires open orders, and results are written once', (t) => {
  if (need(t)) return;
  const g = game(running);
  const p = json(reg(g, person())).participant_id;
  pg.sql(place(p, 'resting-01', { fill: false }));
  assert.equal(
    one(`select public.hosted_competition_finalize('${g}', current_date, '[]')`),
    'f',
    'not while it runs',
  );
  pg.sql(`update public.hosted_competitions set trading_ends_at = now() where id='${g}'`);
  assert.equal(json(`select public.hosted_competition_advance('${g}')`).ended, true);
  assert.equal(count('orders', `competition_id='${g}' and status='expired'`), 1);
  assert.equal(
    one(`select public.hosted_competition_finalize('${g}', current_date, '[{"rank":1}]')`),
    't',
  );
  assert.equal(one(`select public.hosted_competition_finalize('${g}', current_date, '[]')`), 'f');
});

const queue = (g, list, cap = 100) =>
  json(
    `select public.hosted_competition_queue_invites('${g}', '${host}', '${JSON.stringify(list.map((email) => ({ email, message_id: one('select gen_random_uuid()'), token_hash: `q${(n += 1)}` })))}', now() + interval '7 days', true, ${cap})`,
  ).map((x) => x.status);

test('email invitations: no doubles, no one who said no, and a daily limit', (t) => {
  if (need(t)) return;
  const g = game();
  pg.sql(`insert into public.email_suppressions values ('no@example.test', 'unsubscribed')`);
  pg.sql(reg(g, person('in@example.test')));
  assert.deepEqual(
    queue(g, ['a@example.test', 'A@example.test ', 'no@example.test', 'in@example.test']),
    ['queued', 'already_invited', 'suppressed', 'participant'],
  );
  assert.deepEqual(queue(g, ['b@example.test', 'c@example.test'], 2), ['queued', 'daily_limit']);
});

test('the outbox: one sender for each message, and provider reports only move forward', async (t) => {
  if (need(t)) return;
  const g = game();
  queue(
    g,
    Array.from({ length: 12 }, (_, i) => `m${i}@example.test`),
  );
  const claim = `select id from public.hosted_competition_claim_messages(5, '${g}')`;
  const got = (await pg.parallel([claim, claim, claim])).flatMap((x) =>
    x.out.split('\n').filter(Boolean),
  );
  assert.equal(got.length, 12);
  assert.equal(new Set(got).size, 12);
  pg.sql(
    `update public.hosted_competition_messages set status='sent', provider_id='p1' where id='${got[0]}'`,
  );
  const settle = (s) => one(`select public.hosted_competition_settle_message('p1','${s}')`);
  assert.equal(settle('bounced'), 't');
  assert.equal(settle('delivered'), 'f');
  assert.equal(one(`select count(*) from public.email_suppressions where reason='bounced'`), '1');
  const inv = one(`select invite_id from public.hosted_competition_messages where id='${got[1]}'`);
  const again = `select public.hosted_competition_resend_invite('${g}','${inv}','${host}',gen_random_uuid(),'new-hash',now() + interval '7 days',100)`;
  assert.equal(one(again), 'too_soon');
  pg.sql(`update public.hosted_competition_messages set status='failed' where id='${got[1]}'`);
  assert.equal(one(again), 'queued');
  assert.equal(
    one(`select token_hash from public.hosted_competition_invites where id='${inv}'`),
    'new-hash',
  );
});

test('an account that traded can be deleted: the person goes, the trades stay', (t) => {
  if (need(t)) return;
  const g = game(running);
  const u = person();
  const p = json(reg(g, u, { name: 'Real Name' })).participant_id;
  pg.sql(place(p, 'trade-0001'));
  assert.match(fails(`delete from auth.users where id='${u}'`), /append-only/);
  assert.equal(one(`select public.hosted_competition_forget_user('${u}')`), '1');
  pg.sql(`delete from auth.users where id='${u}'`);
  assert.equal(count('fills', `participant_id='${p}'`), 1);
  assert.match(
    one(
      `select display_name || ' ' || status from public.hosted_competition_participants where id='${p}'`,
    ),
    /^Former player \w{8} withdrawn$/,
  );
});

test('a browser reaches none of it', (t) => {
  if (need(t)) return;
  for (const role of ['anon', 'authenticated']) {
    for (const table of [
      'hosted_competition_messages',
      'hosted_competition_registrations',
      'email_suppressions',
      'hosted_competition_funnel',
    ])
      assert.match(
        fails(`set role ${role}; select * from public.${table}`),
        /permission denied/,
        `${role} ${table}`,
      );
    assert.match(
      fails(`set role ${role}; select public.hosted_competition_advance(gen_random_uuid())`),
      /permission denied/,
    );
    assert.match(fails(`set role ${role}; ${reg(game(), person())}`), /permission denied/);
  }
});

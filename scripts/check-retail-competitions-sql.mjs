/**
 * Runs the hosted competitions migration in an in-memory Postgres (PGlite)
 * and exercises the database functions: order execution, idempotency,
 * position checks, open-order fills, interest, resets with a preserved
 * ledger, append-only fills and ledger, and single-winner invite claims.
 *
 * Skips when @electric-sql/pglite is not installed (it is not a repository
 * dependency): `npm i --no-save @electric-sql/pglite@0.2` to run it.
 *
 *   npm run test:retail-competitions-sql
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let PGlite = null;
try {
  ({ PGlite } = await import('@electric-sql/pglite'));
} catch {
  PGlite = null;
}

test('hosted competitions SQL', { skip: !PGlite && 'PGlite not installed' }, async () => {
  const db = new PGlite();
  await db.exec(`
    create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
    create role anon; create role authenticated; create role service_role;
    create table public.partners (id uuid primary key default gen_random_uuid(), user_id uuid);
  `);
  await db.exec(readFileSync('supabase/migrations/20261207100000_hosted_competitions.sql', 'utf8'));
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const u = (await one(`insert into auth.users default values returning id`)).id;
  const h = (await one(`insert into auth.users default values returning id`)).id;
  const c = (await one(`insert into public.hosted_competitions (host_user_id, slug, name, starting_cash) values ($1,'g','G',100000) returning id`, [h])).id;
  const p = (await one(`insert into public.hosted_competition_participants (competition_id, user_id, display_name, rules_acknowledged_at) values ($1,$2,'P',now()) returning id`, [c, u])).id;
  await one(`select public.hosted_competition_open_account($1,$2)`, [p, h]);
  await one(`select public.hosted_competition_open_account($1,$2)`, [p, h]);
  assert.equal(Number((await one(`select count(*) n from public.hosted_competition_accounts`)).n), 1, 'account opened once');

  const ex = (rid, side, qty, price, fill = true) =>
    db
      .query(`select public.hosted_competition_execute($1,$2,'AAPL',$3,'market',$4,$5,now(),9.99,1,0,current_date,$6) r`, [p, rid, side, qty, price, fill])
      .then((r) => r.rows[0].r)
      .catch((e) => ({ error: e.message }));
  assert.equal((await ex('r1', 'buy', 10, 150)).cash, 98490.01);
  assert.equal((await ex('r1', 'buy', 10, 150)).replayed, true, 'idempotent');
  assert.equal((await ex('r2', 'sell', 4, 160)).cash, 99120.02);
  assert.match((await ex('r3', 'short', 1, 160)).error, /sell_first/);
  assert.equal((await ex('r4', 'sell', 6, 170)).cash, 100130.03);
  assert.equal((await ex('r5', 'short', 5, 100)).cash, 100620.04);
  assert.equal((await ex('r6', 'cover', 2, 90)).cash, 100430.05);
  assert.match((await ex('r8', 'sell', 100000, 100)).error, /not_enough_shares/);
  assert.equal((await ex('r9', 'cover', 1, 100, false)).status, 'open');
  const o = (await one(`select id from public.hosted_competition_orders where status='open'`)).id;
  assert.equal((await one(`select public.hosted_competition_fill_open($1,101,now(),0,0,current_date) r`, [o])).r.status, 'filled');
  await one(`select public.hosted_competition_accrue_daily($1,current_date,0.08,0.03)`, [c]);
  await one(`select public.hosted_competition_accrue_daily($1,current_date,0.08,0.03)`, [c]);
  assert.equal(Number((await one(`select count(*) n from public.hosted_competition_cash_ledger where kind='borrow_fee'`)).n), 1, 'accrual once a day');
  await one(`select public.hosted_competition_reset($1,'x')`, [p]);
  const reset = await one(`select detail from public.hosted_competition_cash_ledger where kind='reset'`);
  assert.equal(reset.detail.positions[0].symbol, 'AAPL', 'reset keeps the positions given up');
  assert.ok(Number((await one(`select count(*) n from public.hosted_competition_fills`)).n) >= 6, 'fills survive a reset');
  const sums = await one(`select (select cash from public.hosted_competition_accounts) cash, (select sum(amount) from public.hosted_competition_cash_ledger) ledger`);
  assert.equal(sums.cash, sums.ledger, 'cash equals the ledger');
  await assert.rejects(db.query(`update public.hosted_competition_fills set price = 1`), /append-only/);
  await assert.rejects(db.query(`delete from public.hosted_competition_cash_ledger`), /append-only/);
  await db.exec(`insert into public.partner_invites (email, full_name, token_hash, expires_at) values ('a@b.c','A','h1', now()+interval '1 day')`);
  const [a, b] = await Promise.all([db.query(`select * from public.claim_partner_invite('h1')`), db.query(`select * from public.claim_partner_invite('h1')`)]);
  assert.equal(a.rows.length + b.rows.length, 1, 'one claim wins');
});

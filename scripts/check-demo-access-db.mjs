/**
 * SQL 25 (docs/security/sql/25_DEMO_ACCESS.md), run exactly as written on a throwaway local Postgres:
 * a demo account keeps its own work and leaves nothing where another member would see it.
 * Part of: npm run test:middleware
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const doc = readFileSync('docs/security/sql/25_DEMO_ACCESS.md', 'utf8');
const block = (head) => doc.split(`\n## ${head}\n`)[1].split('```sql\n')[1].split('```')[0];
const u = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const [DEMO, MEMBER, ADMIN] = [1, 2, 3].map(u);

/* Tables and rules as on production, for the ones used here. */
const SCHEMA = `
  create table public.protected_resources (kind text, name text, access text, public_rows text, visitors boolean, primary key (kind, name));
  create or replace function public.second_step_done() returns boolean language sql as 'select true';
  drop table if exists public.community_posts cascade;
  create table public.community_posts (id uuid primary key default gen_random_uuid(), user_id uuid, content text);
  alter table public.community_posts enable row level security;
  create policy own on public.community_posts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  create table public.user_follows (follower_id uuid, following_id uuid);
  create table public.friend_requests (sender_id uuid, receiver_id uuid);
  create table public.community_session_rsvps (session_id uuid, user_id uuid);
  revoke insert, update, delete on public.community_session_rsvps from authenticated, anon;
  grant insert (session_id, user_id) on public.community_session_rsvps to authenticated;
  create function public.community_session_rsvp(s uuid) returns void language sql security definer set search_path = public
    as 'insert into community_session_rsvps values (s, auth.uid())';
  create table public.market_facts (id int);
  revoke all on public.market_facts from authenticated, anon;
  create schema if not exists storage;
  drop table if exists storage.objects;
  grant usage on schema storage to authenticated, service_role;
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  create policy up on storage.objects for insert to authenticated with check (true);
  create policy see on storage.objects for select to authenticated using (true);
  create policy ch on storage.objects for update to authenticated using (true);
  grant select, insert, update on storage.objects to authenticated;`;

test('SQL 25 on a local database', async (t) => {
  const pg = await startPg({ extraSchema: SCHEMA });
  if (!pg) return t.skip('no local Postgres');
  t.after(() => pg.stop());
  const as = (who, meta, text, role = 'authenticated') =>
    pg
      .sql(
        `set request.jwt.claims = '${JSON.stringify({ sub: who, role, app_metadata: meta })}'; set role ${role}; ${text}`,
      )
      .split('\n')
      .pop();
  const demo = (text) => as(DEMO, { access_scope: 'demo', demo_id: 'x' }, text);
  const member = (text) => as(MEMBER, {}, text);
  const server = (text) => as('', undefined, text, 'service_role');
  const no = (fn, re = /a demo account cannot change this/) =>
    assert.throws(
      fn,
      (e) => re.test(String(e.stderr || e.message)) || assert.fail(String(e.stderr)),
    );

  await t.test('runs twice, and its check agrees', () => {
    assert.equal(pg.sql(block('Before')), '0|t');
    pg.sql(block('Run'));
    pg.sql(block('Run'));
    assert.equal(pg.sql(block('Check')), 't|f|t|0');
    pg.sql(`insert into auth.users (id) values ('${DEMO}'), ('${MEMBER}'), ('${ADMIN}');
      insert into public.profiles (id, display_name, user_settings) values
        ('${DEMO}', 'Demo account', '{"privacy_show_profile": false}'), ('${MEMBER}', 'Member', '{}');`);
  });

  await t.test('the list of demo links is the server’s alone', () => {
    for (const ask of [
      () => demo('select count(*) from public.demo_access'),
      () => member('select count(*) from public.demo_access'),
      () => as('', undefined, 'select count(*) from public.demo_access', 'anon'),
    ])
      no(ask, /permission denied/);
    const add = (hash, days) =>
      server(
        `insert into public.demo_access (name, token_hash, expires_at, created_by) values ('Ada', '${hash}', now() + interval '${days} days', '${ADMIN}') returning id`,
      );
    const id = add('a'.repeat(64), 14);
    no(() => add('b'.repeat(64), 32), /check constraint/);
    no(() => add('not a digest', 14), /check constraint/);
    no(() => add('a'.repeat(64), 14), /duplicate key/);
    server(`update public.demo_access set opens = 1, user_id = '${DEMO}' where id = '${id}'`);
    no(
      () => server(`update public.demo_access set expires_at = now() + interval '20 days'`),
      /permission denied/,
    );
    no(() => server('delete from public.demo_access'), /permission denied/);
  });

  await t.test('a demo account leaves nothing where others look', () => {
    for (const write of [
      `insert into public.community_posts (user_id, content) values ('${DEMO}', 'hello')`,
      `update public.community_posts set content = 'x'`,
      `delete from public.community_posts`,
      `insert into public.user_follows values ('${DEMO}', '${MEMBER}')`,
      `insert into public.friend_requests values ('${DEMO}', '${MEMBER}')`,
      `insert into public.messages (conversation_id, sender_id, content) values (gen_random_uuid(), '${DEMO}', 'hi')`,
      `select public.community_session_rsvp(gen_random_uuid())`,
    ])
      no(() => demo(write));
    no(
      () => demo(`insert into storage.objects values ('avatars', 'me.png')`),
      /row-level security/,
    );
    member(`insert into storage.objects values ('avatars', 'me.png')`);
    assert.equal(
      demo(`with c as (update storage.objects set name = 'x' returning 1) select count(*) from c`),
      '0',
    );
    for (const [col, value] of [
      ['display_name', `'Someone real'`],
      ['username', `'someone'`],
      ['privacy_show_on_leaderboard', 'false'],
      ['user_settings', `'{"privacy_show_profile": true}'`],
      ['user_settings', `'{}'`],
    ])
      no(() => demo(`update public.profiles set ${col} = ${value} where id = '${DEMO}'`));
  });

  await t.test('it keeps its own practice work', () => {
    demo(
      `insert into public.mock_trades (user_id, ticker, quantity, price, trade_type) values ('${DEMO}', 'AAPL', 1, 1, 'buy')`,
    );
    demo(`insert into public.user_watchlists (user_id, label) values ('${DEMO}', 'Ideas')`);
    demo(
      `update public.profiles set pinned_cards = '{"a": 1}', has_seen_tutorial = true, updated_at = now(),
         user_settings = '{"privacy_show_profile": false, "tours": {"home": true}}' where id = '${DEMO}'`,
    );
    assert.equal(
      pg.sql(
        `select user_settings -> 'tours' ->> 'home' from public.profiles where id = '${DEMO}'`,
      ),
      'true',
    );
  });

  await t.test('nothing changes for a member or for the server', () => {
    member(`insert into public.community_posts (user_id, content) values ('${MEMBER}', 'hello')`);
    member(`select public.community_session_rsvp(gen_random_uuid())`);
    member(`update public.profiles set display_name = 'New name' where id = '${MEMBER}'`);
    server(
      `insert into public.community_posts (user_id, content) values ('${MEMBER}', 'imported')`,
    );
    server(`update public.profiles set is_disabled = true where id = '${DEMO}'`);
    assert.equal(pg.sql('select count(*) from public.community_posts'), '2');
  });

  await t.test('the way back leaves the shared tables as they were', () => {
    pg.sql(block('If something breaks'));
    demo(`insert into public.user_follows values ('${DEMO}', '${MEMBER}')`);
  });
});

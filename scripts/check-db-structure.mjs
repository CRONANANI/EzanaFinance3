#!/usr/bin/env node
/* The tool that builds staging and checks a restored backup: it copies every rule and permission, sees any
   difference, never writes to production, and copies no row. On a throwaway local Postgres.
   Usage: npm run test:db-structure */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startPg } from './lib/pg-harness.mjs';
import { copy, differences, refuseCopy, structure } from './db/structure.mjs';
import { PRODUCTION_DATABASE } from '../src/lib/env-guard/staging.js';

let pg;
test.before(async () => {
  pg = await startPg();
  if (!pg) return;
  pg.sql(`create schema if not exists extensions;
    create or replace function public.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$ begin return new; end $$;
    create view public.names with (security_invoker = true) as select id, username from public.profiles;
    revoke execute on function public.on_new_user() from public, anon, authenticated;
    create type public.mood as enum ('calm', 'busy');
    create policy "own files" on storage.objects for select to authenticated using (owner = auth.uid());
    create trigger new_user after insert on auth.users for each row execute function public.on_new_user();
    insert into public.profiles (id, email) values (gen_random_uuid(), 'someone@example.test');`);
  pg.sql('create database staging');
});
test.after(() => pg?.stop());
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));

test('production is never a target', () => {
  assert.match(
    refuseCopy('a', `postgres://x@db.${PRODUCTION_DATABASE}.supabase.co/postgres`).join(),
    /production/,
  );
  assert.match(refuseCopy('a', 'a').join(), /same/);
  assert.notEqual(refuseCopy('', 'b').length, 0);
  assert.deepEqual(refuseCopy('a', 'b'), []);
});

test('a copy has every table, rule, function, trigger and permission, and no row', (t) => {
  if (need(t)) return;
  const [a, b] = [pg.url(), pg.url('staging')];
  /* What a new Supabase project has before anything is added. */
  const run = (sql) => pg.on('staging', sql);
  run(`create schema auth; create schema storage; create schema extensions;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text);`);
  run(
    pg.sql(
      `select string_agg(pg_get_functiondef(p.oid), '; ') || ';' from pg_proc p where p.pronamespace = 'auth'::regnamespace`,
    ),
  );
  run(`create table storage.buckets (id text primary key, name text, public boolean); create table storage.objects (id uuid, bucket_id text, name text, owner uuid, owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;`);
  copy(a, b);
  const left = differences(structure(a), structure(b));
  assert.deepEqual(left, []);
  assert.ok(structure(b).size > 100, `${structure(b).size}`);
  assert.equal(run('select count(*) from public.profiles'), '0', 'no row');
  assert.throws(() => copy(a, b), /already has/, 'and never over something');

  run('create policy open on public.profiles for select using (true)');
  run('alter table public.partners disable row level security');
  assert.deepEqual(
    differences(structure(a), structure(b))
      .map((d) => `${d.problem} ${d.kind} ${d.name}`)
      .sort(),
    ['different table partners', 'extra rule public.profiles: open'],
  );
});

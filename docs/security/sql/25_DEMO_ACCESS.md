# SQL 25: demo accounts for prospects

**Status: proposed. Tested on a local database (`npm run test:middleware`). Whether it has run is read from the
database (Check) and kept in the private notes.** Needs SQL 7. It adds one empty table, two functions, a rule on the
tables that members share, and a rule on file uploads. Nothing changes for any account that exists today.

## Why

- A prospect opens the Personal version of Ezana from a private link, for a few days, without signing up.
- Each link is one line here: who it is for, when it ends, how often it was opened, and whether it was switched off.
  Only a digest of the link is kept, so the link cannot be read back from the database.
- A demo account practises. It must not leave anything in a place that other members see, in whatever way it asks.

## Who may do what

| Step                                                         | Who                                                               |
| ------------------------------------------------------------ | ----------------------------------------------------------------- |
| Read or write `demo_access`                                  | the server only, for an administrator or for the holder of a link |
| Write to its own practice portfolio, lists, lessons, notes   | the demo account, as any member does                              |
| Write to anything else (posts, follows, messages, councils…) | refused for a demo account, in the database                       |
| Change its own name, picture or privacy                      | refused for a demo account, in the database                       |
| Upload a file                                                | refused for a demo account, in the database                       |

What makes an account a demo account is `access_scope` in its `app_metadata`, which only the server can write. Which
pages and APIs it opens is decided in `src/lib/auth/demo-scope.js`, before the database is asked.

A table made later is not covered until this file is run again. Running it again is safe.

## Before

Expect `0` and `t`.

```sql
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'demo_access') as tables,
       to_regprocedure('public.second_step_done()') is not null as sql_7;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.demo_access (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  company text not null default '' check (length(company) <= 120),
  note text not null default '' check (length(note) <= 500),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid unique references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  opens integer not null default 0 check (opens >= 0),
  resets integer not null default 0 check (resets >= 0),
  reset_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  check (expires_at > created_at and expires_at <= created_at + interval '31 days')
);
create index if not exists demo_access_recent on public.demo_access (created_at desc);
create index if not exists demo_access_created_by on public.demo_access (created_by);
create index if not exists demo_access_revoked_by on public.demo_access (revoked_by);
alter table public.demo_access enable row level security;
revoke all on public.demo_access from public, anon, authenticated, service_role;
-- The end date and the digest are set once. Nothing is deleted: a switched-off line stays as the record.
grant select, insert on public.demo_access to service_role;
grant update (user_id, first_opened_at, last_opened_at, opens, resets, reset_at, revoked_at, revoked_by)
  on public.demo_access to service_role;

create or replace function public.is_demo_session()
returns boolean language sql stable set search_path = ''
as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'access_scope', '') = 'demo' $$;
-- Every role asks it, since it stands in front of each write. It says nothing but yes or no about the asker.
grant execute on function public.is_demo_session() to public;

create or replace function public.demo_read_only() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_level = 'STATEMENT' then
    raise exception 'a demo account cannot change this' using errcode = '42501';
  end if;
  -- Its own profile: what it has pinned, seen and ticked off, and nothing that others could see.
  if (to_jsonb(new) - array['pinned_cards', 'beginner_seen', 'beginner_tips_pref', 'checklist_progress',
        'checklist_completed', 'has_seen_tutorial', 'tours_seen', 'onboarding_step', 'analyses_run', 'updated_at', 'user_settings'])
      is distinct from
     (to_jsonb(old) - array['pinned_cards', 'beginner_seen', 'beginner_tips_pref', 'checklist_progress',
        'checklist_completed', 'has_seen_tutorial', 'tours_seen', 'onboarding_step', 'analyses_run', 'updated_at', 'user_settings'])
     or exists (
       select 1 from jsonb_each(coalesce(to_jsonb(new) -> 'user_settings', '{}')) n
       full join jsonb_each(coalesce(to_jsonb(old) -> 'user_settings', '{}')) o using (key)
       where key like 'privacy%' and n.value is distinct from o.value) then
    raise exception 'a demo account cannot change this' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.demo_read_only() from public, anon, authenticated;

do $$
declare
  t record;
  -- Its own work, which no one else sees. Every other table a signed-in person can write is closed to a demo account.
  own text[] := array['activity_breadcrumbs', 'analysis_sessions', 'debrief_items', 'echo_saved_articles',
    'ezanaql_saved_reports', 'mock_portfolios', 'mock_theses', 'mock_trades', 'portfolio_balance_snapshots',
    'portfolio_position_snapshots', 'portfolio_value_snapshots', 'profile_trade_notes', 'profiles',
    'sonar_research_collections', 'sonar_saved_research', 'user_boards', 'user_course_bookmarks',
    'user_course_progress', 'user_daily_quests', 'user_event_watches', 'user_interest_profiles',
    'user_learning_badges', 'user_learning_streaks', 'user_login_history', 'user_notifications',
    'user_track_progress', 'user_trade_bookmarks', 'user_watchlist_items', 'user_watchlist_notes',
    'user_watchlists', 'watchlists'];
begin
  for t in
    select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
       and c.relname <> all (own)
       and (has_any_column_privilege('authenticated', c.oid, 'insert, update')
         or has_table_privilege('authenticated', c.oid, 'delete'))
  loop
    execute format('drop trigger if exists demo_read_only on public.%I', t.relname);
    execute format('create trigger demo_read_only before insert or update or delete on public.%I
      for each statement when (public.is_demo_session()) execute function public.demo_read_only()', t.relname);
  end loop;
end $$;
drop trigger if exists demo_read_only on public.profiles;
create trigger demo_read_only before update on public.profiles
  for each row when (public.is_demo_session()) execute function public.demo_read_only();

do $$
begin
  if to_regclass('storage.objects') is not null then
    drop policy if exists "demo accounts: add no file" on storage.objects;
    create policy "demo accounts: add no file" on storage.objects as restrictive for insert to authenticated
      with check (not (select public.is_demo_session()));
    drop policy if exists "demo accounts: change no file" on storage.objects;
    create policy "demo accounts: change no file" on storage.objects as restrictive for update to authenticated
      using (not (select public.is_demo_session()));
  end if;
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values ('table', 'demo_access', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `t`, `f`, `t` and `0`.

```sql
select c.relrowsecurity as closed,
       has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select') as open_to_people,
       has_function_privilege('authenticated', 'public.is_demo_session()', 'execute') as can_be_asked,
       (select count(*) from unnest(array['community_posts', 'messages', 'user_follows', 'friend_requests', 'profiles']) n
         where to_regclass('public.' || n) is not null and not exists (select 1 from pg_trigger g
           where g.tgrelid = to_regclass('public.' || n) and g.tgname = 'demo_read_only')) as shared_tables_left_open
from pg_class c where c.oid = 'public.demo_access'::regclass;
```

## If something breaks

Set `DEMO_ACCESS=off` in the server's environment: no link opens and every demo account ends at its next page. To take
the rule off the shared tables too:

```sql
begin;
do $$
declare t record;
begin
  for t in select tgrelid::regclass as name from pg_trigger where tgname = 'demo_read_only' loop
    execute format('drop trigger demo_read_only on %s', t.name);
  end loop;
end $$;
commit;
```

Leave the table and the functions. Nothing else in the app reads them.

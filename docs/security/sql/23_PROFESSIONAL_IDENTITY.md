# SQL 23: a professional profile, private until its owner says otherwise

**Status: written and tested on a local database (`npm run test:professional`). Whether it has run is read from the
database (Check) and kept in the private notes.** Needs SQL 7. It adds seven empty tables and six functions. No
existing table, row or rule is changed, no account gets a profile by it, and nothing becomes public.

## Why

- Anyone with an account may describe their investment work in one place, free, without belonging to a council.
- What a person publishes is kept apart from what a council keeps. A council's record is never opened by a profile: the
  author writes a separate public summary, and the record stays where it is.
- Consent is a record, not only a switch: each yes and each no is a line that the server cannot change.

## Who may do what

The browser reaches none of these tables. The server reads and writes them for the signed-in person, and the steps that
matter are functions, so a mistake in a route cannot take them:

| Step                                           | Who, decided in the database                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------ |
| Make a profile visible, or not                 | the owner; each change writes its line of consent in the same step             |
| Ask to publish a work                          | its owner                                                                      |
| Credit a person                                | that person accepts first, and can take their name off later                   |
| Publish work made for a council                | another active executive of that council agrees, never the author              |
| Withdraw it                                    | its owner, or an active executive of that council                              |
| Change what was published                      | nobody: a correction is a new version, and the old one stays on record         |
| Write, show, hide or withdraw a recommendation | the author writes and withdraws, the person it is about decides if it is shown |

Deleting an account deletes its profile, works, consents and links with it.

## Before

Expect `0` and `t`.

```sql
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'professional\_%') as tables,
       to_regprocedure('public.second_step_done()') is not null as sql_7;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.professional_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9]{12}$'),
  headline text not null default '' check (length(headline) <= 120),
  about text not null default '' check (length(about) <= 2000),
  location text not null default '' check (length(location) <= 80),
  graduation_year smallint check (graduation_year between 1950 and 2100),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 32768),
  sections jsonb not null default '{}' check (jsonb_typeof(sections) = 'object'),
  shown_credentials text[] not null default '{}' check (cardinality(shown_credentials) <= 60),
  public_on boolean not null default false,
  network_on boolean not null default false,
  employer_on boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every yes and every no. Written by professional_set_visibility, changed by nobody.
create table if not exists public.professional_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null check (scope in ('public', 'network', 'employer')),
  granted boolean not null,
  wording text not null check (length(wording) between 3 and 40),
  at timestamptz not null default now()
);
create index if not exists professional_consents_user on public.professional_consents (user_id, scope, id desc);

-- A link to share by hand. Only a digest is kept, so the link cannot be read back from here.
create table if not exists public.professional_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  digest text not null unique check (digest ~ '^[0-9a-f]{64}$'),
  label text not null default '' check (length(label) <= 60),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '366 days')
);
create index if not exists professional_links_user on public.professional_links (user_id, created_at desc);

create table if not exists public.professional_works (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('research_report', 'investment_memo', 'financial_model', 'valuation', 'quant_strategy',
    'competition_entry', 'sector_analysis', 'presentation', 'portfolio_project', 'other')),
  title text not null check (length(btrim(title)) between 3 and 160),
  summary text not null default '' check (length(summary) <= 4000),
  link text check (link ~ '^https://' and length(link) <= 400),
  completed_on date,
  roles text[] not null default '{}' check (cardinality(roles) between 1 and 6),
  source_kind text not null default 'own' check (source_kind in ('own', 'council_note', 'council_pitch', 'competition')),
  source_id uuid,
  org_id uuid references public.organizations(id) on delete restrict,
  visibility text not null default 'network' check (visibility in ('public', 'network')),
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'requested', 'published', 'withdrawn', 'superseded')),
  version smallint not null default 1 check (version >= 1),
  supersedes uuid references public.professional_works(id) on delete set null,
  org_approved_by uuid,
  org_approved_at timestamptz,
  published jsonb,
  published_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source_kind = 'own') = (source_id is null)),
  check (source_kind not in ('council_note', 'council_pitch') or org_id is not null),
  check (status <> 'published' or (published is not null and published_at is not null)),
  check (status <> 'published' or org_id is null or (org_approved_by is not null and org_approved_by <> user_id))
);
create index if not exists professional_works_user on public.professional_works (user_id, status);
create index if not exists professional_works_org on public.professional_works (org_id, status) where org_id is not null;
create unique index if not exists professional_works_source on public.professional_works (user_id, source_kind, source_id)
  where source_id is not null and status in ('draft', 'requested', 'published') and supersedes is null;
create unique index if not exists professional_works_one_correction on public.professional_works (supersedes)
  where supersedes is not null and status in ('draft', 'requested', 'published');

create table if not exists public.professional_work_people (
  work_id uuid not null references public.professional_works(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  roles text[] not null check (cardinality(roles) between 1 and 6),
  state text not null default 'asked' check (state in ('asked', 'accepted', 'declined', 'withdrawn')),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (work_id, user_id)
);
create index if not exists professional_work_people_user on public.professional_work_people (user_id, state);

create table if not exists public.professional_work_events (
  id bigint generated always as identity primary key,
  work_id uuid not null references public.professional_works(id) on delete cascade,
  actor uuid,
  step text not null,
  reason text check (length(reason) <= 500),
  at timestamptz not null default now()
);
create index if not exists professional_work_events_work on public.professional_work_events (work_id, id);

create table if not exists public.professional_recommendations (
  id uuid primary key default gen_random_uuid(),
  about_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  relationship text not null check (relationship in ('managed', 'reported_to', 'worked_with', 'advised', 'judged', 'other')),
  org_id uuid references public.organizations(id) on delete set null,
  author_role text check (length(author_role) <= 120),
  note text not null default '' check (length(note) <= 300),
  body text check (length(body) between 20 and 1500),
  state text not null default 'asked' check (state in ('asked', 'written', 'shown', 'hidden', 'declined', 'withdrawn', 'removed')),
  written_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (about_id <> author_id),
  check (state not in ('written', 'shown', 'hidden') or (body is not null and written_at is not null))
);
create unique index if not exists professional_recommendations_open on public.professional_recommendations (about_id, author_id)
  where state in ('asked', 'written', 'shown', 'hidden');
create index if not exists professional_recommendations_author on public.professional_recommendations (author_id, state);

-- What was published is not edited, and the people on it are settled before it goes out.
create or replace function public.professional_work_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- What went out is withdrawn, not erased. An account that is deleted takes its works with it.
    if old.status <> 'draft' and exists (select 1 from auth.users u where u.id = old.user_id) then
      raise exception 'only a draft can be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' or new.published is not null or new.org_approved_by is not null then
      raise exception 'a work starts as a draft' using errcode = '42501';
    end if;
    if new.org_id is not null and not exists (select 1 from public.org_members m
        where m.org_id = new.org_id and m.user_id = new.user_id) then
      raise exception 'not a member of that council' using errcode = '42501';
    end if;
    if new.supersedes is null and new.version <> 1 or new.supersedes is not null and not exists (
        select 1 from public.professional_works w where w.id = new.supersedes and w.user_id = new.user_id and w.status = 'published'
          and w.version = new.version - 1
          and (w.source_kind, w.source_id, w.org_id) is not distinct from (new.source_kind, new.source_id, new.org_id)) then
      raise exception 'a correction follows what it corrects' using errcode = '42501';
    end if;
    return new;
  end if;
  if (new.user_id, new.source_kind, new.source_id, new.org_id, new.version, new.supersedes)
      is distinct from (old.user_id, old.source_kind, old.source_id, old.org_id, old.version,
        case when new.supersedes is null then null else old.supersedes end) then
    raise exception 'whose work it is does not change' using errcode = '42501';
  end if;
  if old.status <> 'draft' and (new.kind, new.title, new.summary, new.link, new.completed_on, new.roles, new.visibility)
      is distinct from (old.kind, old.title, old.summary, old.link, old.completed_on, old.roles, old.visibility) then
    raise exception 'only a draft can be changed' using errcode = '42501';
  end if;
  if old.published is not null and new.published is distinct from old.published then
    raise exception 'what was published stays as it was' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists professional_work_rules on public.professional_works;
create trigger professional_work_rules before insert or update or delete on public.professional_works
  for each row execute function public.professional_work_rules();

create or replace function public.professional_people_rules() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work public.professional_works;
begin
  select * into v_work from public.professional_works w where w.id = coalesce(new.work_id, old.work_id);
  if v_work.id is null then return coalesce(new, old); end if; -- the work itself is being deleted
  if tg_op = 'INSERT' then
    if v_work.status <> 'draft' or new.state <> 'asked' or new.user_id = v_work.user_id then
      raise exception 'people are named while it is a draft' using errcode = '42501';
    end if;
    if (select count(*) from public.professional_work_people p where p.work_id = new.work_id) >= 12 then
      raise exception 'too many people' using errcode = '22023';
    end if;
  elsif tg_op = 'DELETE' then
    -- An account that is deleted takes its name with it, at any time.
    if v_work.status <> 'draft' and exists (select 1 from auth.users u where u.id = old.user_id) then
      raise exception 'people are named while it is a draft' using errcode = '42501';
    end if;
  elsif (new.work_id, new.user_id, new.roles) is distinct from (old.work_id, old.user_id, old.roles) then
    raise exception 'a credit is not rewritten' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists professional_people_rules on public.professional_work_people;
create trigger professional_people_rules before insert or update or delete on public.professional_work_people
  for each row execute function public.professional_people_rules();

-- One step: the switch and its line of consent.
create or replace function public.professional_set_visibility(p_user uuid, p_scope text, p_on boolean, p_wording text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_on is null or p_scope is null or p_scope not in ('public', 'network', 'employer') then
    raise exception 'unknown choice' using errcode = '22023';
  end if;
  perform 1 from public.professional_profiles p where p.user_id = p_user for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  update public.professional_profiles p set
    public_on = case when p_scope = 'public' then p_on else p.public_on end,
    network_on = case when p_scope = 'network' then p_on else p.network_on end,
    employer_on = case when p_scope = 'employer' then p_on else p.employer_on end,
    updated_at = now()
  where p.user_id = p_user;
  insert into public.professional_consents (user_id, scope, granted, wording) values (p_user, p_scope, p_on, p_wording);
  return p_on;
end;
$$;

-- Publishes a requested work once everyone who has to agree has agreed.
create or replace function public.professional_work_settle(p_work uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare w public.professional_works;
begin
  select * into w from public.professional_works x where x.id = p_work for update;
  if w.status is distinct from 'requested' then return w.status; end if;
  if exists (select 1 from public.professional_work_people p where p.work_id = p_work and p.state = 'asked') then return w.status; end if;
  if w.org_id is not null and w.org_approved_by is null then return w.status; end if;
  update public.professional_works x set status = 'published', published_at = now(), updated_at = now(),
    published = jsonb_build_object('kind', w.kind, 'title', w.title, 'summary', w.summary, 'link', w.link,
      'completed_on', w.completed_on, 'roles', to_jsonb(w.roles), 'version', w.version,
      'org', (select o.name from public.organizations o where o.id = w.org_id),
      'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'roles', to_jsonb(p.roles)) order by p.created_at, p.user_id)
        from public.professional_work_people p where p.work_id = p_work and p.state = 'accepted'), '[]'))
  where x.id = p_work;
  insert into public.professional_work_events (work_id, actor, step) values (p_work, w.user_id, 'published');
  if w.supersedes is not null then
    update public.professional_works x set status = 'superseded', closed_at = now(), updated_at = now()
      where x.id = w.supersedes and x.status = 'published';
    insert into public.professional_work_events (work_id, actor, step) values (w.supersedes, w.user_id, 'superseded');
  end if;
  return 'published';
end;
$$;

-- Every other step of a work. The person is decided here, whatever the route believed.
create or replace function public.professional_work_act(p_work uuid, p_actor uuid, p_step text, p_reason text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  w public.professional_works;
  v_exec boolean;
  v_state text;
begin
  select * into w from public.professional_works x where x.id = p_work for update;
  if w.id is null or p_actor is null then raise exception 'not found' using errcode = 'P0002'; end if;
  v_exec := w.org_id is not null and exists (select 1 from public.org_members m join public.organizations o on o.id = m.org_id
    where m.org_id = w.org_id and m.user_id = p_actor and m.is_active and m.role = 'executive' and o.is_active);
  if p_step = 'request' then
    if p_actor <> w.user_id then raise exception 'not yours' using errcode = '42501'; end if;
    if w.status <> 'draft' then raise exception 'not a draft' using errcode = '22023'; end if;
    update public.professional_works x set status = 'requested', updated_at = now() where x.id = p_work;
  elsif p_step = 'recall' then
    if p_actor <> w.user_id then raise exception 'not yours' using errcode = '42501'; end if;
    if w.status <> 'requested' then raise exception 'not waiting' using errcode = '22023'; end if;
    -- It can change again, so nobody has agreed to it any more.
    update public.professional_works x set status = 'draft', org_approved_by = null, org_approved_at = null, updated_at = now() where x.id = p_work;
    update public.professional_work_people p set state = 'asked', decided_at = null where p.work_id = p_work;
  elsif p_step in ('accept', 'decline') then
    select p.state into v_state from public.professional_work_people p where p.work_id = p_work and p.user_id = p_actor for update;
    if v_state is null then raise exception 'not named on it' using errcode = '42501'; end if;
    if p_step = 'accept' and (w.status <> 'requested' or v_state <> 'asked') then raise exception 'not waiting' using errcode = '22023'; end if;
    if p_step = 'decline' and w.status not in ('requested', 'published') then raise exception 'not waiting' using errcode = '22023'; end if;
    if v_state in ('declined', 'withdrawn') then return w.status; end if;
    update public.professional_work_people p set decided_at = now(),
      state = case when p_step = 'accept' then 'accepted' when w.status = 'published' then 'withdrawn' else 'declined' end
      where p.work_id = p_work and p.user_id = p_actor;
  elsif p_step = 'council_approve' then
    if not v_exec or p_actor = w.user_id then raise exception 'another executive decides' using errcode = '42501'; end if;
    if w.status <> 'requested' then raise exception 'not waiting' using errcode = '22023'; end if;
    update public.professional_works x set org_approved_by = p_actor, org_approved_at = now(), updated_at = now() where x.id = p_work;
  elsif p_step = 'council_return' then
    if not v_exec or p_actor = w.user_id then raise exception 'another executive decides' using errcode = '42501'; end if;
    if w.status <> 'requested' then raise exception 'not waiting' using errcode = '22023'; end if;
    update public.professional_works x set status = 'draft', org_approved_by = null, org_approved_at = null, updated_at = now() where x.id = p_work;
    update public.professional_work_people p set state = 'asked', decided_at = null where p.work_id = p_work;
  elsif p_step = 'withdraw' then
    if p_actor <> w.user_id and not v_exec then raise exception 'not yours' using errcode = '42501'; end if;
    if w.status <> 'published' then raise exception 'not published' using errcode = '22023'; end if;
    update public.professional_works x set status = 'withdrawn', closed_at = now(), featured = false, updated_at = now() where x.id = p_work;
  else
    raise exception 'unknown step' using errcode = '22023';
  end if;
  insert into public.professional_work_events (work_id, actor, step, reason) values (p_work, p_actor, p_step, left(btrim(p_reason), 500));
  return coalesce(public.professional_work_settle(p_work), w.status);
end;
$$;

-- A recommendation. The author's words are the author's, and showing them is the other person's choice.
create or replace function public.professional_recommendation_act(p_id uuid, p_actor uuid, p_step text, p_body text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r public.professional_recommendations;
  v_to text;
begin
  select * into r from public.professional_recommendations x where x.id = p_id for update;
  if r.id is null or p_actor is null or p_actor not in (r.about_id, r.author_id) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  v_to := case
    when p_actor = r.author_id and p_step = 'write' and r.state in ('asked', 'written', 'shown', 'hidden') then 'written'
    when p_actor = r.author_id and p_step = 'decline' and r.state = 'asked' then 'declined'
    when p_actor = r.author_id and p_step = 'withdraw' and r.state in ('written', 'shown', 'hidden') then 'withdrawn'
    when p_actor = r.about_id and p_step = 'show' and r.state in ('written', 'hidden') then 'shown'
    when p_actor = r.about_id and p_step = 'hide' and r.state in ('written', 'shown') then 'hidden'
    when p_actor = r.about_id and p_step = 'cancel' and r.state = 'asked' then 'withdrawn'
  end;
  if v_to is null then raise exception 'not possible' using errcode = '42501'; end if;
  update public.professional_recommendations x set state = v_to, updated_at = now(),
    body = case when p_step = 'write' then btrim(p_body) else x.body end,
    written_at = case when p_step = 'write' then now() else x.written_at end
  where x.id = p_id;
  return v_to;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['professional_profiles', 'professional_consents', 'professional_links', 'professional_works',
    'professional_work_people', 'professional_work_events', 'professional_recommendations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;
-- The server writes the words. The steps above write everything that decides who sees them.
grant insert (user_id, handle), update (handle, headline, about, location, graduation_year, details, sections, shown_credentials, updated_at)
  on public.professional_profiles to service_role;
grant insert on public.professional_links to service_role;
grant update (revoked_at) on public.professional_links to service_role;
grant insert, delete on public.professional_works to service_role;
grant update (kind, title, summary, link, completed_on, roles, visibility, featured, updated_at) on public.professional_works to service_role;
grant insert, delete on public.professional_work_people to service_role;
grant insert on public.professional_recommendations to service_role;

revoke all on function public.professional_work_rules(), public.professional_people_rules(),
  public.professional_work_settle(uuid) from public, anon, authenticated, service_role;
revoke all on function public.professional_set_visibility(uuid, text, boolean, text),
  public.professional_work_act(uuid, uuid, text, text),
  public.professional_recommendation_act(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.professional_set_visibility(uuid, text, boolean, text),
  public.professional_work_act(uuid, uuid, text, text),
  public.professional_recommendation_act(uuid, uuid, text, text) to service_role;

do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'professional_profiles', 'server'),
      ('table', 'professional_consents', 'server'),
      ('table', 'professional_links', 'server'),
      ('table', 'professional_works', 'server'),
      ('table', 'professional_work_people', 'server'),
      ('table', 'professional_work_events', 'server'),
      ('table', 'professional_recommendations', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `7`, `0`, `f`, `f` and `t`.

```sql
select count(*) filter (where c.relrowsecurity) as closed,
       count(*) filter (where has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select')) as open_to_people,
       has_column_privilege('service_role', 'public.professional_works', 'status', 'update') as server_sets_status,
       has_table_privilege('service_role', 'public.professional_consents', 'update') as server_edits_consent,
       has_function_privilege('service_role', 'public.professional_work_act(uuid, uuid, text, text)', 'execute') as server_steps
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'professional\_%';
```

## If something breaks

Set `PROFESSIONAL_PROFILES=off` in the server's environment: every page and route answers "not open". Leave the tables. Nothing
else in the app reads them, and no one else's rows depend on them.

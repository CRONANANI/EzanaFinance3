# SQL 25: the Council Directory, claims, pilots, public applications and demonstration passes

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a local
database (`npm run test:councils`). Needs SQL 23 and 24. It adds eight empty tables, nine functions and six columns to
`org_application_forms`. No council is listed, claimed or verified by it, no form opens, and no existing row changes.
A form that is open inside a council stays there: a page of its own is a new switch, off for every form.

## Who may do what

The browser reaches none of these tables. Each step checks the person again.

| Step                                                   | Who, decided in the database                                                     |
| ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Add, verify, suspend, link or hide a listing           | an active administrator                                                          |
| Ask to speak for a council                             | any signed-in person; it opens nothing                                           |
| Accept a claim                                         | an administrator who did not make it. A name or an email address decides nothing |
| Change a listing, put it in the directory, take it out | an active executive of the linked council, or someone whose claim was accepted   |
| Be named on a council's page                           | the member themselves, while their membership is active                          |
| Keep a pilot's dates and notes                         | an administrator. It gives no licence and no plan                                |
| Apply to a council                                     | anyone, once for each form and address, while the form is open and public        |
| Open a demonstration                                   | whoever has a pass, until it ends. It shows invented data and reads no account   |

Managing a listing gives no access to the council: no membership, no research, no applicants.

## Before

Expect `10`, `0` and `0`.

```sql
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('employers', 'employer_members',
         'employer_events', 'employer_candidates', 'employer_activity', 'partner_capabilities', 'professional_cards',
         'professional_connections', 'event_employers', 'professional_event_people')) as sql_24,
       (select count(*) from information_schema.tables where table_schema = 'public' and (table_name like 'council\_listing%'
         or table_name in ('council_claims', 'council_pilots', 'council_applications', 'demo_passes'))) as tables,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'org_application_forms'
         and column_name in ('title', 'intro', 'eligibility', 'opens_at', 'closes_at', 'public_page')) as columns;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.council_listings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 60),
  org_id uuid unique references public.organizations(id) on delete set null,
  name text not null check (length(btrim(name)) between 2 and 120),
  university text not null check (length(btrim(university)) between 2 and 120),
  country text not null default '' check (length(country) <= 60),
  region text not null default '' check (length(region) <= 60),
  website text check (website ~ '^https://' and length(website) <= 300),
  about text not null default '' check (length(about) <= 2000),
  mandate text not null default '' check (length(mandate) <= 600),
  fund_type text check (fund_type in ('equity', 'multi_asset', 'fixed_income', 'quantitative', 'impact', 'club', 'other')),
  specializations text[] not null default '{}' check (cardinality(specializations) <= 8),
  collaborating boolean not null default false,
  sections jsonb not null default '{}' check (jsonb_typeof(sections) = 'object' and pg_column_size(sections) < 2048),
  listed boolean not null default false,
  suspended boolean not null default false,
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Who speaks for a listing without being an executive of a linked council.
create table if not exists public.council_listing_managers (
  listing_id uuid not null references public.council_listings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  active boolean not null default true,
  added_by uuid not null,
  at timestamptz not null default now(),
  primary key (listing_id, user_id)
);

-- People who chose to be named on it.
create table if not exists public.council_listing_people (
  listing_id uuid not null references public.council_listings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_on boolean not null,
  at timestamptz not null default now(),
  primary key (listing_id, user_id)
);

-- Added to, never changed.
create table if not exists public.council_listing_events (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.council_listings(id) on delete cascade,
  actor uuid,
  step text not null,
  reason text check (length(reason) <= 500),
  at timestamptz not null default now()
);
create index if not exists council_listing_events_listing on public.council_listing_events (listing_id, id desc);

create table if not exists public.council_claims (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.council_listings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (length(btrim(role)) between 2 and 120),
  evidence text not null check (length(btrim(evidence)) between 20 and 1500),
  state text not null default 'requested' check (state in ('requested', 'review', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists council_claims_open on public.council_claims (listing_id, user_id) where state in ('requested', 'review');
create index if not exists council_claims_state on public.council_claims (state, created_at);

create table if not exists public.council_pilots (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null unique references public.council_listings(id) on delete cascade,
  representative uuid references auth.users(id) on delete set null,
  starts_on date not null,
  ends_on date not null,
  stage text not null default 'invited' check (stage in ('invited', 'agreed', 'onboarding', 'active', 'ended', 'declined')),
  entitlement text not null default '' check (length(entitlement) <= 300),
  notes text not null default '' check (length(notes) <= 4000),
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  -- A pilot ends by itself. It is never open-ended.
  check (ends_on > starts_on and ends_on <= starts_on + 120)
);

alter table public.org_application_forms add column if not exists title text check (length(title) <= 120);
alter table public.org_application_forms add column if not exists intro text check (length(intro) <= 2000);
alter table public.org_application_forms add column if not exists eligibility text check (length(eligibility) <= 1000);
alter table public.org_application_forms add column if not exists opens_at timestamptz;
alter table public.org_application_forms add column if not exists closes_at timestamptz;

alter table public.org_application_forms add column if not exists public_page boolean not null default false;

-- One application for one address on one form, and the key its sender follows it with. Digests only.
create table if not exists public.council_applications (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.org_application_forms(id) on delete cascade,
  applicant_id uuid not null unique references public.org_applicants(id) on delete cascade,
  email_digest text not null check (email_digest ~ '^[0-9a-f]{64}$'),
  key_digest text not null unique check (key_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (form_id, email_digest)
);

create table if not exists public.demo_passes (
  id uuid primary key default gen_random_uuid(),
  digest text not null unique check (digest ~ '^[0-9a-f]{64}$'),
  label text not null check (length(btrim(label)) between 2 and 80),
  scenes text[] not null check (cardinality(scenes) between 1 and 5
    and scenes <@ array['council', 'host', 'player', 'card', 'employer']),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  opens int not null default 0,
  last_opened_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '45 days')
);

create or replace function public.council_listing_can_manage(p_user uuid, p_listing uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.council_listings l where l.id = p_listing and (
    exists (select 1 from public.council_listing_managers m where m.listing_id = l.id and m.user_id = p_user and m.active)
    or exists (select 1 from public.org_members m join public.organizations o on o.id = m.org_id
      where m.org_id = l.org_id and m.user_id = p_user and m.is_active and m.role = 'executive' and o.is_active)));
$$;

-- An administrator's steps on a listing.
create or replace function public.council_listing_admin(p_admin uuid, p_listing uuid, p_step text, p_data jsonb default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := p_listing;
begin
  if not public.network_is_admin(p_admin) then raise exception 'administrators only' using errcode = '42501'; end if;
  if p_step = 'create' then
    insert into public.council_listings (slug, name, university, country, region, website)
      values (p_data ->> 'slug', p_data ->> 'name', p_data ->> 'university', coalesce(p_data ->> 'country', ''),
        coalesce(p_data ->> 'region', ''), nullif(p_data ->> 'website', '')) returning id into v;
  else
    perform 1 from public.council_listings l where l.id = p_listing for update;
    if not found then raise exception 'not found' using errcode = 'P0002'; end if;
    if p_step = 'list' then update public.council_listings l set listed = true, updated_at = now() where l.id = v;
    elsif p_step = 'hide' then update public.council_listings l set listed = false, updated_at = now() where l.id = v;
    elsif p_step = 'suspend' then update public.council_listings l set suspended = true, listed = false, updated_at = now() where l.id = v;
    elsif p_step = 'restore' then update public.council_listings l set suspended = false, updated_at = now() where l.id = v;
    elsif p_step = 'unverify' then update public.council_listings l set verified_at = null, verified_by = null, updated_at = now() where l.id = v;
    elsif p_step = 'verify' then
      -- Verified means someone speaks for it, and an administrator checked who.
      if not exists (select 1 from public.council_listing_managers m where m.listing_id = v and m.active)
         and not exists (select 1 from public.council_listings l join public.org_members m on m.org_id = l.org_id
           where l.id = v and m.is_active and m.role = 'executive') then
        raise exception 'nobody speaks for it yet' using errcode = '22023';
      end if;
      update public.council_listings l set verified_at = now(), verified_by = p_admin, updated_at = now() where l.id = v;
    elsif p_step = 'link' then
      update public.council_listings l set org_id = nullif(p_data ->> 'org', '')::uuid, updated_at = now() where l.id = v;
    elsif p_step = 'remove_manager' then
      update public.council_listing_managers m set active = false, at = now() where m.listing_id = v and m.user_id = (p_data ->> 'user')::uuid;
    else raise exception 'unknown step' using errcode = '22023';
    end if;
  end if;
  insert into public.council_listing_events (listing_id, actor, step, reason) values (v, p_admin, 'admin_' || p_step, left(p_data ->> 'reason', 500));
  return v;
end;
$$;

-- The words of a listing, and whether it is in the directory, by someone who speaks for it.
create or replace function public.council_listing_save(p_actor uuid, p_listing uuid, p_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l public.council_listings;
begin
  select * into l from public.council_listings x where x.id = p_listing for update;
  if l.id is null or public.council_listing_can_manage(p_actor, p_listing) is not true then raise exception 'not found' using errcode = 'P0002'; end if;
  if l.suspended then raise exception 'suspended' using errcode = '42501'; end if;
  update public.council_listings x set
    website = nullif(p_data ->> 'website', ''), about = coalesce(p_data ->> 'about', ''), mandate = coalesce(p_data ->> 'mandate', ''),
    country = coalesce(p_data ->> 'country', ''), region = coalesce(p_data ->> 'region', ''), fund_type = nullif(p_data ->> 'fund_type', ''),
    specializations = coalesce((select array_agg(e) from jsonb_array_elements_text(p_data -> 'specializations') e), '{}'),
    collaborating = coalesce((p_data ->> 'collaborating')::boolean, false), sections = coalesce(p_data -> 'sections', '{}'),
    listed = coalesce((p_data ->> 'listed')::boolean, x.listed), updated_at = now()
  where x.id = p_listing;
  insert into public.council_listing_events (listing_id, actor, step) values (p_listing, p_actor,
    case when coalesce((p_data ->> 'listed')::boolean, l.listed) <> l.listed then case when l.listed then 'hide' else 'list' end else 'save' end);
  return true;
end;
$$;

create or replace function public.council_listing_name_me(p_user uuid, p_listing uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_on is null or p_on and not exists (select 1 from public.council_listings l join public.org_members m on m.org_id = l.org_id
      where l.id = p_listing and m.user_id = p_user and m.is_active) then
    raise exception 'not a member of that council' using errcode = '42501';
  end if;
  insert into public.council_listing_people (listing_id, user_id, is_on) values (p_listing, p_user, p_on)
    on conflict (listing_id, user_id) do update set is_on = excluded.is_on, at = now();
  return p_on;
end;
$$;

create or replace function public.council_claim_ask(p_user uuid, p_listing uuid, p_role text, p_evidence text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform 1 from public.council_listings l where l.id = p_listing and not l.suspended;
  if p_user is null or not found then raise exception 'not found' using errcode = 'P0002'; end if;
  if public.council_listing_can_manage(p_user, p_listing) then raise exception 'you already do' using errcode = '23505'; end if;
  if (select count(*) from public.council_claims c where c.user_id = p_user and c.created_at > now() - interval '30 days') >= 3 then
    raise exception 'too many' using errcode = '53400';
  end if;
  insert into public.council_claims (listing_id, user_id, role, evidence) values (p_listing, p_user, p_role, p_evidence) returning id into v;
  return v;
end;
$$;

create or replace function public.council_claim_act(p_actor uuid, p_claim uuid, p_step text, p_reason text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.council_claims;
  v_to text;
begin
  select * into c from public.council_claims x where x.id = p_claim for update;
  if c.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_step = 'withdraw' then
    if p_actor is distinct from c.user_id then raise exception 'not found' using errcode = 'P0002'; end if;
  else
    if not public.network_is_admin(p_actor) then raise exception 'administrators only' using errcode = '42501'; end if;
    if p_actor = c.user_id then raise exception 'someone else decides about your own claim' using errcode = '42501'; end if;
  end if;
  v_to := case
    when c.state not in ('requested', 'review') then null
    when p_step = 'withdraw' then 'withdrawn'
    when p_step = 'review' and c.state = 'requested' then 'review'
    when p_step = 'approve' then 'approved'
    when p_step = 'reject' then 'rejected'
  end;
  if v_to is null then raise exception 'not possible now' using errcode = '22023'; end if;
  if v_to in ('approved', 'rejected') and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why' using errcode = '22023'; end if;
  update public.council_claims x set state = v_to, decided_by = p_actor, decided_at = now() where x.id = p_claim;
  if v_to = 'approved' then
    insert into public.council_listing_managers (listing_id, user_id, added_by) values (c.listing_id, c.user_id, p_actor)
      on conflict (listing_id, user_id) do update set active = true, added_by = excluded.added_by, at = now();
  end if;
  insert into public.council_listing_events (listing_id, actor, step, reason) values (c.listing_id, p_actor, 'claim_' || v_to, left(btrim(p_reason), 500));
  return v_to;
end;
$$;

create or replace function public.council_pilot_save(p_admin uuid, p_listing uuid, p_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_start date := coalesce((p_data ->> 'starts_on')::date, current_date);
begin
  if not public.network_is_admin(p_admin) then raise exception 'administrators only' using errcode = '42501'; end if;
  insert into public.council_pilots (listing_id, representative, starts_on, ends_on, stage, entitlement, notes, updated_by)
    values (p_listing, nullif(p_data ->> 'representative', '')::uuid, v_start, coalesce((p_data ->> 'ends_on')::date, v_start + 90),
      coalesce(p_data ->> 'stage', 'invited'), coalesce(p_data ->> 'entitlement', ''), coalesce(p_data ->> 'notes', ''), p_admin)
    on conflict (listing_id) do update set representative = excluded.representative, starts_on = excluded.starts_on, ends_on = excluded.ends_on,
      stage = excluded.stage, entitlement = excluded.entitlement, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now();
  insert into public.council_listing_events (listing_id, actor, step) values (p_listing, p_admin, 'pilot_saved');
  return true;
end;
$$;

-- One application, in one step: the applicant in the council's own list, and the key to follow it.
create or replace function public.council_apply(p_slug text, p_email_digest text, p_key_digest text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  f public.org_application_forms;
  v uuid;
begin
  select * into f from public.org_application_forms x where x.public_slug = p_slug for share;
  if f.id is null or f.is_open is not true or not f.public_page or f.cohort_id is null or now() < coalesce(f.opens_at, '-infinity') or now() > coalesce(f.closes_at, 'infinity')
     or not exists (select 1 from public.organizations o where o.id = f.org_id and o.is_active) then
    raise exception 'closed' using errcode = '22023';
  end if;
  if exists (select 1 from public.council_applications a where a.form_id = f.id and a.email_digest = p_email_digest) then
    raise exception 'already applied' using errcode = '23505';
  end if;
  insert into public.org_applicants (org_id, cohort_id, full_name, email, program, year, resume_url, sample_pitch_url, responses, stage, source)
    values (f.org_id, f.cohort_id, left(p_data ->> 'name', 160), left(p_data ->> 'email', 200), left(p_data ->> 'program', 160), left(p_data ->> 'year', 40),
      p_data ->> 'resume', p_data ->> 'sample', coalesce(p_data -> 'responses', '{}'), 'applied', 'Public application page') returning id into v;
  insert into public.council_applications (form_id, applicant_id, email_digest, key_digest) values (f.id, v, p_email_digest, p_key_digest);
  return true;
end;
$$;

create or replace function public.demo_pass_act(p_admin uuid, p_step text, p_data jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare v text[];
begin
  if p_step = 'open' then
    update public.demo_passes d set opens = d.opens + 1, last_opened_at = now()
      where d.digest = p_data ->> 'digest' and d.revoked_at is null and d.expires_at > now() returning d.scenes into v;
    return v;
  end if;
  if not public.network_is_admin(p_admin) then raise exception 'administrators only' using errcode = '42501'; end if;
  if p_step = 'make' then
    insert into public.demo_passes (digest, label, scenes, expires_at, created_by) values (p_data ->> 'digest', p_data ->> 'label',
      (select array_agg(e) from jsonb_array_elements_text(p_data -> 'scenes') e), now() + make_interval(days => (p_data ->> 'days')::int), p_admin)
      returning scenes into v;
  elsif p_step = 'end' then
    update public.demo_passes d set revoked_at = now() where d.id = (p_data ->> 'id')::uuid and d.revoked_at is null returning d.scenes into v;
  else raise exception 'unknown step' using errcode = '22023';
  end if;
  return v;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['council_listings', 'council_listing_managers', 'council_listing_people', 'council_listing_events',
    'council_claims', 'council_pilots', 'council_applications', 'demo_passes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;

revoke all on function public.council_listing_can_manage(uuid, uuid), public.council_listing_admin(uuid, uuid, text, jsonb),
  public.council_listing_save(uuid, uuid, jsonb), public.council_listing_name_me(uuid, uuid, boolean),
  public.council_claim_ask(uuid, uuid, text, text), public.council_claim_act(uuid, uuid, text, text),
  public.council_pilot_save(uuid, uuid, jsonb), public.council_apply(text, text, text, jsonb),
  public.demo_pass_act(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.council_listing_can_manage(uuid, uuid), public.council_listing_admin(uuid, uuid, text, jsonb),
  public.council_listing_save(uuid, uuid, jsonb), public.council_listing_name_me(uuid, uuid, boolean),
  public.council_claim_ask(uuid, uuid, text, text), public.council_claim_act(uuid, uuid, text, text),
  public.council_pilot_save(uuid, uuid, jsonb), public.council_apply(text, text, text, jsonb),
  public.demo_pass_act(uuid, text, jsonb) to service_role;

do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'council_listings', 'server'),
      ('table', 'council_listing_managers', 'server'),
      ('table', 'council_listing_people', 'server'),
      ('table', 'council_listing_events', 'server'),
      ('table', 'council_claims', 'server'),
      ('table', 'council_pilots', 'server'),
      ('table', 'council_applications', 'server'),
      ('table', 'demo_passes', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `8`, `0`, `0`, `0` and `t`.

```sql
with t as (select c.oid, c.relrowsecurity from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname in
  ('council_listings', 'council_listing_managers', 'council_listing_people', 'council_listing_events', 'council_claims', 'council_pilots',
   'council_applications', 'demo_passes'))
select count(*) filter (where relrowsecurity) as closed,
       count(*) filter (where has_table_privilege('authenticated', oid, 'select') or has_table_privilege('anon', oid, 'select')) as open_to_people,
       count(*) filter (where has_table_privilege('service_role', oid, 'insert') or has_table_privilege('service_role', oid, 'update')) as server_writes_past_a_step,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'council\_listing\_%' or p.proname in
         ('council_claim_ask', 'council_claim_act', 'council_pilot_save', 'council_apply', 'demo_pass_act'))
         and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))) as functions_open,
       has_function_privilege('service_role', 'public.council_apply(text, text, text, jsonb)', 'execute') as server_steps
from t;
```

## If something breaks

Set `COUNCIL_DIRECTORY=off` in the server's environment: the directory, claims, public applications and demonstrations answer "not open".
Council pages, recruiting inside Team Hub and rankings do not read these tables. Leave them.

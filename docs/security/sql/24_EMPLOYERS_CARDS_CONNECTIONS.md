# SQL 24: approved employers, the Ezana Card, event networking and connections

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a local
database (`npm run test:professional`). Needs SQL 23. It adds ten empty tables and twelve functions. It adds one column to
`professional_consents` and lets that table record two more kinds of choice. No existing row changes, no profile becomes
visible, and nobody becomes an employer by it.

## Who may do what

The browser reaches none of these tables. Each step checks the person again, whatever the route believed.

| Step                                       | Who, decided in the database                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------- |
| Ask for an employer account                | any signed-in person; it opens nothing                                                 |
| Approve, suspend, restore or end one       | an active administrator, never for an employer they belong to                          |
| Add a colleague                            | an administrator of an approved employer; the colleague accepts                        |
| Read a person as an employer               | an active member of an approved employer, while that person's own consent is on        |
| Read a player at an event                  | the same, only if Ezana let the employer into that event and the player said yes there |
| Save a person, write a note                | the same                                                                               |
| Turn a card on, replace it, turn it off    | its owner; each is a line of consent                                                   |
| Ask to connect, accept, decline, take back | the two people, and nobody for them                                                    |
| Judging, sponsorship, academic partnership | granted one by one by an administrator; none includes another, and none is recruiting  |

A name typed by anyone is never proof of an employer. Consent is read at each step, so turning it off is felt everywhere at once.

## Before

Expect `7`, `0` and `t`.

```sql
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'professional\_%') as sql_23,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('employers', 'employer_members',
         'employer_events', 'employer_candidates', 'employer_activity', 'partner_capabilities', 'professional_cards',
         'professional_connections', 'event_employers', 'professional_event_people')) as tables,
       to_regclass('public.hosted_competition_participants') is not null and to_regclass('public.admin_users') is not null
         and to_regclass('public.user_blocks') is not null as needed;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- Two more choices a person can make: a card, and being seen at one event.
alter table public.professional_consents add column if not exists competition_id uuid;
alter table public.professional_consents drop constraint if exists professional_consents_scope_check;
alter table public.professional_consents add constraint professional_consents_scope_check
  check (scope in ('public', 'network', 'employer', 'card', 'event'));

create table if not exists public.employers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  website text check (website ~ '^https://' and length(website) <= 300),
  about text not null default '' check (length(about) <= 1000),
  state text not null default 'pending' check (state in ('pending', 'approved', 'rejected', 'suspended', 'revoked')),
  requested_by uuid references auth.users(id) on delete set null,
  requester_role text not null default '' check (length(requester_role) <= 120),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists employers_one_request on public.employers (requested_by) where state = 'pending';

create table if not exists public.employer_members (
  employer_id uuid not null references public.employers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'recruiter' check (role in ('admin', 'recruiter')),
  state text not null default 'invited' check (state in ('invited', 'active', 'removed')),
  added_by uuid,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (employer_id, user_id)
);
create index if not exists employer_members_user on public.employer_members (user_id, state);

-- What was decided about an employer and its members. Added to, never changed.
create table if not exists public.employer_events (
  id bigint generated always as identity primary key,
  employer_id uuid not null references public.employers(id) on delete cascade,
  actor uuid,
  subject uuid,
  step text not null,
  reason text check (length(reason) <= 500),
  at timestamptz not null default now()
);
create index if not exists employer_events_employer on public.employer_events (employer_id, id desc);

create table if not exists public.partner_capabilities (
  user_id uuid not null references auth.users(id) on delete cascade,
  capability text not null check (capability in ('judging', 'sponsorship', 'academic')),
  granted boolean not null,
  reason text check (length(reason) <= 500),
  decided_by uuid not null,
  decided_at timestamptz not null default now(),
  primary key (user_id, capability)
);

create table if not exists public.event_employers (
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  employer_id uuid not null references public.employers(id) on delete cascade,
  admitted boolean not null,
  decided_by uuid not null,
  decided_at timestamptz not null default now(),
  primary key (competition_id, employer_id)
);

create table if not exists public.professional_event_people (
  user_id uuid not null references auth.users(id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  is_on boolean not null,
  at timestamptz not null default now(),
  primary key (user_id, competition_id)
);
create index if not exists professional_event_people_event on public.professional_event_people (competition_id) where is_on;

-- The address on a card. It says nothing about its owner and outlives a change of page address.
create table if not exists public.professional_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{20}$'),
  shows jsonb not null default '{}' check (jsonb_typeof(shows) = 'object' and pg_column_size(shows) < 4096),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index if not exists professional_cards_one on public.professional_cards (user_id) where revoked_at is null;

create table if not exists public.professional_connections (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  employer_id uuid references public.employers(id) on delete set null,
  competition_id uuid references public.hosted_competitions(id) on delete set null,
  note text not null default '' check (length(note) <= 300),
  state text not null default 'requested' check (state in ('requested', 'accepted', 'declined', 'withdrawn', 'removed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_id <> to_id)
);
create unique index if not exists professional_connections_open on public.professional_connections
  (least(from_id, to_id), greatest(from_id, to_id)) where state in ('requested', 'accepted');
create index if not exists professional_connections_from on public.professional_connections (from_id, state);
create index if not exists professional_connections_to on public.professional_connections (to_id, state);

create table if not exists public.employer_candidates (
  employer_id uuid not null references public.employers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  competition_id uuid references public.hosted_competitions(id) on delete set null,
  label text not null default '' check (length(label) <= 40),
  note text not null default '' check (length(note) <= 2000),
  saved_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (employer_id, user_id)
);

-- Each look and each search, so that collecting people in bulk is stopped and can be seen.
create table if not exists public.employer_activity (
  id bigint generated always as identity primary key,
  employer_id uuid not null references public.employers(id) on delete cascade,
  actor uuid not null,
  action text not null check (action in ('search', 'view', 'save', 'connect')),
  subject uuid references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists employer_activity_actor on public.employer_activity (actor, action, at desc);
create index if not exists employer_activity_subject on public.employer_activity (subject, at desc) where subject is not null;

create or replace function public.network_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users a where a.user_id = p_user and a.status = 'active'
    and a.role in ('administrator', 'super_admin'));
$$;

-- The role a person has now at an approved employer. Null for everyone else.
create or replace function public.employer_seat(p_user uuid, p_employer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.employer_members m join public.employers e on e.id = m.employer_id
  where m.user_id = p_user and m.employer_id = p_employer and m.state = 'active' and e.state = 'approved';
$$;

-- Whether this person may be read by this employer now, and why: 'discovery', 'event' or null.
create or replace function public.employer_can_see(p_viewer uuid, p_employer uuid, p_subject uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.employer_seat(p_viewer, p_employer) is null or p_viewer = p_subject then null
    when exists (select 1 from public.user_blocks b where (b.blocker_id = p_viewer and b.blocked_id = p_subject)
      or (b.blocker_id = p_subject and b.blocked_id = p_viewer)) then null
    when exists (select 1 from public.professional_profiles p where p.user_id = p_subject and p.employer_on) then 'discovery'
    when exists (select 1 from public.professional_event_people x
      join public.event_employers a on a.competition_id = x.competition_id and a.employer_id = p_employer and a.admitted
      join public.hosted_competitions c on c.id = x.competition_id and c.status <> 'cancelled'
      join public.hosted_competition_participants t on t.competition_id = x.competition_id and t.user_id = x.user_id and t.status = 'approved'
      join public.professional_profiles p on p.user_id = x.user_id
      where x.user_id = p_subject and x.is_on
        and coalesce(c.ended_at, c.trading_ends_at, now()) > now() - interval '180 days') then 'event'
  end;
$$;

create or replace function public.employer_request(p_user uuid, p_name text, p_website text, p_about text, p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_user is null then raise exception 'who' using errcode = '42501'; end if;
  if (select count(*) from public.employers e where e.requested_by = p_user and e.created_at > now() - interval '30 days') >= 3 then
    raise exception 'too many requests' using errcode = '53400';
  end if;
  insert into public.employers (name, website, about, requested_by, requester_role)
    values (btrim(p_name), p_website, coalesce(p_about, ''), p_user, coalesce(p_role, '')) returning id into v;
  insert into public.employer_events (employer_id, actor, subject, step) values (v, p_user, p_user, 'request');
  return v;
end;
$$;

create or replace function public.employer_decide(p_admin uuid, p_employer uuid, p_step text, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.employers;
  v_to text;
begin
  if not public.network_is_admin(p_admin) then raise exception 'administrators only' using errcode = '42501'; end if;
  select * into e from public.employers x where x.id = p_employer for update;
  if e.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if p_step in ('approve', 'restore') and (e.requested_by = p_admin or exists (select 1 from public.employer_members m
      where m.employer_id = p_employer and m.user_id = p_admin and m.state <> 'removed')) then
    raise exception 'someone else decides about your own employer' using errcode = '42501';
  end if;
  v_to := case
    when p_step = 'approve' and e.state = 'pending' then 'approved'
    when p_step = 'reject' and e.state = 'pending' then 'rejected'
    when p_step = 'suspend' and e.state = 'approved' then 'suspended'
    when p_step = 'restore' and e.state = 'suspended' then 'approved'
    when p_step = 'revoke' and e.state in ('approved', 'suspended') then 'revoked'
  end;
  if v_to is null then raise exception 'not possible now' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why' using errcode = '22023'; end if;
  update public.employers x set state = v_to, decided_by = p_admin, decided_at = now(), updated_at = now() where x.id = p_employer;
  if p_step = 'approve' and e.requested_by is not null then
    insert into public.employer_members (employer_id, user_id, role, state, added_by, decided_at)
      values (p_employer, e.requested_by, 'admin', 'active', p_admin, now())
      on conflict (employer_id, user_id) do update set role = 'admin', state = 'active', decided_at = now();
  end if;
  insert into public.employer_events (employer_id, actor, subject, step, reason)
    values (p_employer, p_admin, e.requested_by, p_step, left(btrim(p_reason), 500));
  return v_to;
end;
$$;

create or replace function public.employer_member_act(p_employer uuid, p_actor uuid, p_user uuid, p_step text, p_role text default 'recruiter')
returns text language plpgsql security definer set search_path = '' as $$
declare
  m public.employer_members;
  v_admin boolean;
begin
  perform 1 from public.employers e where e.id = p_employer and e.state = 'approved' for update;
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  v_admin := public.employer_seat(p_actor, p_employer) = 'admin';
  select * into m from public.employer_members x where x.employer_id = p_employer and x.user_id = p_user for update;
  if p_step = 'invite' then
    if v_admin is not true then raise exception 'not yours' using errcode = '42501'; end if;
    if p_role is null or p_role not in ('admin', 'recruiter') then raise exception 'unknown role' using errcode = '22023'; end if;
    if m.state in ('active', 'invited') then raise exception 'already there' using errcode = '23505'; end if;
    if (select count(*) from public.employer_members x where x.employer_id = p_employer and x.state <> 'removed') >= 25 then
      raise exception 'too many members' using errcode = '53400';
    end if;
    insert into public.employer_members (employer_id, user_id, role, state, added_by) values (p_employer, p_user, p_role, 'invited', p_actor)
      on conflict (employer_id, user_id) do update set role = excluded.role, state = 'invited', added_by = excluded.added_by, decided_at = null;
  elsif p_step in ('accept', 'decline') then
    if p_actor is distinct from p_user or m.state is distinct from 'invited' then raise exception 'not waiting' using errcode = '42501'; end if;
    update public.employer_members x set state = case when p_step = 'accept' then 'active' else 'removed' end, decided_at = now()
      where x.employer_id = p_employer and x.user_id = p_user;
  elsif p_step = 'remove' then
    if v_admin is not true and p_actor is distinct from p_user then raise exception 'not yours' using errcode = '42501'; end if;
    if m.state is null or m.state = 'removed' then raise exception 'not found' using errcode = 'P0002'; end if;
    if m.role = 'admin' and m.state = 'active' and not exists (select 1 from public.employer_members x where x.employer_id = p_employer
        and x.user_id <> p_user and x.role = 'admin' and x.state = 'active') then
      raise exception 'the last administrator stays' using errcode = '22023';
    end if;
    update public.employer_members x set state = 'removed', decided_at = now() where x.employer_id = p_employer and x.user_id = p_user;
  else
    raise exception 'unknown step' using errcode = '22023';
  end if;
  insert into public.employer_events (employer_id, actor, subject, step) values (p_employer, p_actor, p_user, 'member_' || p_step);
  return p_step;
end;
$$;

-- One right of a partner, or one employer at one event. Neither follows from the other.
create or replace function public.network_grant(p_admin uuid, p_kind text, p_to uuid, p_what text, p_on boolean, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.network_is_admin(p_admin) then raise exception 'administrators only' using errcode = '42501'; end if;
  if p_on is null or p_to is null then raise exception 'unknown choice' using errcode = '22023'; end if;
  if p_kind = 'capability' then
    if p_on and p_to = p_admin then raise exception 'someone else decides about you' using errcode = '42501'; end if;
    insert into public.partner_capabilities (user_id, capability, granted, reason, decided_by)
      values (p_to, p_what, p_on, left(btrim(p_reason), 500), p_admin)
      on conflict (user_id, capability) do update set granted = excluded.granted, reason = excluded.reason,
        decided_by = excluded.decided_by, decided_at = now();
  elsif p_kind = 'event' then
    if p_on and not exists (select 1 from public.employers e where e.id = p_to and e.state = 'approved') then
      raise exception 'not an approved employer' using errcode = '22023';
    end if;
    insert into public.event_employers (competition_id, employer_id, admitted, decided_by) values (p_what::uuid, p_to, p_on, p_admin)
      on conflict (competition_id, employer_id) do update set admitted = excluded.admitted, decided_by = excluded.decided_by, decided_at = now();
    insert into public.employer_events (employer_id, actor, step, reason)
      values (p_to, p_admin, case when p_on then 'event_admit' else 'event_end' end, p_what);
  else
    raise exception 'unknown choice' using errcode = '22023';
  end if;
  return p_on;
end;
$$;

-- Consent to be seen at one event, by the player alone.
create or replace function public.professional_event_choose(p_user uuid, p_competition uuid, p_on boolean, p_wording text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_on is null then raise exception 'unknown choice' using errcode = '22023'; end if;
  perform 1 from public.professional_profiles p where p.user_id = p_user for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  if p_on and not exists (select 1 from public.hosted_competition_participants t where t.competition_id = p_competition
      and t.user_id = p_user and t.status = 'approved') then
    raise exception 'not in that event' using errcode = '42501';
  end if;
  if not p_on and not exists (select 1 from public.professional_event_people x where x.user_id = p_user and x.competition_id = p_competition) then
    return false;
  end if;
  insert into public.professional_event_people (user_id, competition_id, is_on) values (p_user, p_competition, p_on)
    on conflict (user_id, competition_id) do update set is_on = excluded.is_on, at = now();
  insert into public.professional_consents (user_id, scope, granted, wording, competition_id) values (p_user, 'event', p_on, p_wording, p_competition);
  return p_on;
end;
$$;

-- A card is turned on, given a new address, or turned off. An old address never works again.
create or replace function public.professional_card_act(p_user uuid, p_step text, p_code text, p_wording text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_shows jsonb;
begin
  perform 1 from public.professional_profiles p where p.user_id = p_user for update;
  if not found then raise exception 'no profile' using errcode = 'P0002'; end if;
  select c.shows into v_shows from public.professional_cards c where c.user_id = p_user order by c.created_at desc limit 1;
  if p_step = 'on' then
    if exists (select 1 from public.professional_cards c where c.user_id = p_user and c.revoked_at is null) then
      raise exception 'already on' using errcode = '23505';
    end if;
  elsif p_step in ('replace', 'off') then
    update public.professional_cards c set revoked_at = now() where c.user_id = p_user and c.revoked_at is null;
    if not found then raise exception 'not on' using errcode = '22023'; end if;
  else
    raise exception 'unknown step' using errcode = '22023';
  end if;
  if p_step <> 'off' then
    insert into public.professional_cards (user_id, code, shows) values (p_user, p_code, coalesce(v_shows, '{}'));
  end if;
  if p_step <> 'replace' then
    insert into public.professional_consents (user_id, scope, granted, wording) values (p_user, 'card', p_step = 'on', p_wording);
  end if;
  return p_step;
end;
$$;

-- An employer's look, search or saved person, counted before anything is shown.
create or replace function public.employer_act(p_viewer uuid, p_employer uuid, p_action text, p_subject uuid default null,
  p_label text default null, p_note text default null, p_competition uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_why text;
  v_used int;
begin
  if public.employer_seat(p_viewer, p_employer) is null then raise exception 'not an approved employer' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('employer_act:' || p_viewer, 0));
  if p_action = 'search' then
    select count(*) into v_used from public.employer_activity a where a.actor = p_viewer and a.action = 'search' and a.at > now() - interval '1 day';
    if v_used >= 150 then raise exception 'enough for today' using errcode = '53400'; end if;
  elsif p_action in ('view', 'save') then
    v_why := public.employer_can_see(p_viewer, p_employer, p_subject);
    if v_why is null then raise exception 'not found' using errcode = 'P0002'; end if;
    select count(distinct a.subject) into v_used from public.employer_activity a
      where a.actor = p_viewer and a.action = 'view' and a.at > now() - interval '1 day' and a.subject <> p_subject;
    if v_used >= 80 then raise exception 'enough for today' using errcode = '53400'; end if;
  else
    raise exception 'unknown step' using errcode = '22023';
  end if;
  if p_action = 'save' then
    insert into public.employer_candidates (employer_id, user_id, competition_id, label, note, saved_by)
      values (p_employer, p_subject, p_competition, coalesce(p_label, ''), coalesce(p_note, ''), p_viewer)
      on conflict (employer_id, user_id) do update set label = coalesce(p_label, public.employer_candidates.label),
        note = coalesce(p_note, public.employer_candidates.note), updated_at = now();
  end if;
  insert into public.employer_activity (employer_id, actor, action, subject) values (p_employer, p_viewer, p_action, p_subject);
  return coalesce(v_why, p_action);
end;
$$;

create or replace function public.professional_connect(p_from uuid, p_to uuid, p_note text, p_employer uuid default null, p_competition uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_from is null or p_to is null or p_from = p_to or (select count(*) from public.professional_profiles p where p.user_id in (p_from, p_to)) <> 2
     or exists (select 1 from public.user_blocks b where (b.blocker_id = p_from and b.blocked_id = p_to) or (b.blocker_id = p_to and b.blocked_id = p_from)) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_employer is not null and public.employer_seat(p_from, p_employer) is null then
    raise exception 'not an approved employer' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('professional_connect:' || p_from, 0));
  if (select count(*) from public.professional_connections c where c.from_id = p_from and c.created_at > now() - interval '1 day') >= 25 then
    raise exception 'enough for today' using errcode = '53400';
  end if;
  if exists (select 1 from public.professional_connections c where c.from_id = p_from and c.to_id = p_to
      and c.state in ('declined', 'removed', 'withdrawn') and c.decided_at > now() - interval '60 days') then
    raise exception 'asked recently' using errcode = '22023';
  end if;
  insert into public.professional_connections (from_id, to_id, note, employer_id, competition_id)
    values (p_from, p_to, coalesce(btrim(p_note), ''), p_employer, p_competition) returning id into v;
  if p_employer is not null then
    insert into public.employer_activity (employer_id, actor, action, subject) values (p_employer, p_from, 'connect', p_to);
  end if;
  return v;
end;
$$;

create or replace function public.professional_connection_act(p_id uuid, p_actor uuid, p_step text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.professional_connections;
  v_to text;
begin
  select * into c from public.professional_connections x where x.id = p_id for update;
  if c.id is null or p_actor is null or p_actor not in (c.from_id, c.to_id) then raise exception 'not found' using errcode = 'P0002'; end if;
  v_to := case
    when p_actor = c.to_id and c.state = 'requested' and p_step = 'accept' then 'accepted'
    when p_actor = c.to_id and c.state = 'requested' and p_step = 'decline' then 'declined'
    when p_actor = c.from_id and c.state = 'requested' and p_step = 'withdraw' then 'withdrawn'
    when c.state = 'accepted' and p_step = 'remove' then 'removed'
  end;
  if v_to is null then raise exception 'not possible now' using errcode = '22023'; end if;
  if v_to = 'accepted' and exists (select 1 from public.user_blocks b where (b.blocker_id = c.from_id and b.blocked_id = c.to_id)
      or (b.blocker_id = c.to_id and b.blocked_id = c.from_id)) then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  update public.professional_connections x set state = v_to, decided_at = now() where x.id = p_id;
  return v_to;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['employers', 'employer_members', 'employer_events', 'partner_capabilities', 'event_employers',
    'professional_event_people', 'professional_cards', 'professional_connections', 'employer_candidates', 'employer_activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on public.%I to service_role', t);
  end loop;
end $$;
-- Words only. Every decision goes through a function above.
grant update (website, about, updated_at) on public.employers to service_role;
grant update (shows) on public.professional_cards to service_role;
grant delete on public.employer_candidates to service_role;

revoke all on function public.network_is_admin(uuid) from public, anon, authenticated, service_role;
revoke all on function public.employer_seat(uuid, uuid), public.employer_can_see(uuid, uuid, uuid),
  public.employer_request(uuid, text, text, text, text), public.employer_decide(uuid, uuid, text, text),
  public.employer_member_act(uuid, uuid, uuid, text, text), public.network_grant(uuid, text, uuid, text, boolean, text),
  public.professional_event_choose(uuid, uuid, boolean, text), public.professional_card_act(uuid, text, text, text),
  public.employer_act(uuid, uuid, text, uuid, text, text, uuid), public.professional_connect(uuid, uuid, text, uuid, uuid),
  public.professional_connection_act(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.employer_seat(uuid, uuid), public.employer_can_see(uuid, uuid, uuid),
  public.employer_request(uuid, text, text, text, text), public.employer_decide(uuid, uuid, text, text),
  public.employer_member_act(uuid, uuid, uuid, text, text), public.network_grant(uuid, text, uuid, text, boolean, text),
  public.professional_event_choose(uuid, uuid, boolean, text), public.professional_card_act(uuid, text, text, text),
  public.employer_act(uuid, uuid, text, uuid, text, text, uuid), public.professional_connect(uuid, uuid, text, uuid, uuid),
  public.professional_connection_act(uuid, uuid, text) to service_role;

do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'employers', 'server'),
      ('table', 'employer_members', 'server'),
      ('table', 'employer_events', 'server'),
      ('table', 'partner_capabilities', 'server'),
      ('table', 'event_employers', 'server'),
      ('table', 'professional_event_people', 'server'),
      ('table', 'professional_cards', 'server'),
      ('table', 'professional_connections', 'server'),
      ('table', 'employer_candidates', 'server'),
      ('table', 'employer_activity', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `10`, `0`, `f`, `f`, `0` and `t`.

```sql
with t as (select c.oid, c.relrowsecurity from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname in
  ('employers', 'employer_members', 'employer_events', 'partner_capabilities', 'event_employers', 'professional_event_people',
   'professional_cards', 'professional_connections', 'employer_candidates', 'employer_activity'))
select count(*) filter (where relrowsecurity) as closed,
       count(*) filter (where has_table_privilege('authenticated', oid, 'select') or has_table_privilege('anon', oid, 'select')) as open_to_people,
       has_column_privilege('service_role', 'public.employers', 'state', 'update') as server_approves,
       has_table_privilege('service_role', 'public.professional_connections', 'update') as server_connects,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('network_is_admin', 'employer_seat',
         'employer_can_see', 'employer_request', 'employer_decide', 'employer_member_act', 'network_grant', 'professional_event_choose',
         'professional_card_act', 'employer_act', 'professional_connect', 'professional_connection_act')
         and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))) as functions_open,
       has_function_privilege('service_role', 'public.employer_can_see(uuid, uuid, uuid)', 'execute') as server_asks
from t;
```

## If something breaks

Set `PROFESSIONAL_NETWORK=off` in the server's environment: cards, employers, events and connections answer "not open", and profiles
go on as before. Leave the tables. To close one employer, suspend it: every look it has ends with that step.

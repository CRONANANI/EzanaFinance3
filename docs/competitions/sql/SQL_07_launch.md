# Hosted competitions launch

Registration, orders and results in single transactions; email invitations and the outbox; counts from invitation to first trade; banners. Additive: no table, column or row is removed. Safe to run again.

This is `supabase/migrations/20261231200000_hosted_competitions_launch.sql`, which is the source. Run after SQL_06.

```sql
-- ════════════════════════════════════════════════════════════════════════════
-- Hosted competitions, launch readiness (Dec 31, 2026). Additive only.
--
--   1. Registration, approval and removal each run in ONE transaction with the
--      competition row locked, so a player cap, an invitation's uses and the
--      single opening balance hold however many requests arrive at once.
--   2. Email invitations bound to one address, and one outbox for every
--      competition email (queued, sent, delivered, bounced), with a dedupe key.
--   3. Orders are executed only inside the trading window and only on the
--      account state the rules were checked against.
--   4. Practice trades never count: the change to competitive trading is one
--      transaction, run by whichever comes first, a request or the schedule.
--   5. Aggregate funnel counts. No person is recorded in them.
--
-- As before: RLS on, no policies, functions for the service role only.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Columns ──────────────────────────────────────────────────────────────
alter table public.hosted_competitions
  add column if not exists host_display_name text,
  add column if not exists host_organization text,
  add column if not exists contact_email text,
  add column if not exists time_zone text not null default 'America/New_York',
  add column if not exists client_draft_id uuid,
  add column if not exists studio_step smallint not null default 0,
  add column if not exists invite_defaults jsonb not null default '{}'::jsonb,
  add column if not exists weekly_summary boolean not null default false,
  add column if not exists duplicated_from uuid references public.hosted_competitions(id) on delete set null,
  add column if not exists archived_at timestamptz,
  add column if not exists last_tick_at timestamptz;
-- The same draft sent twice (a double click, a retry) is one competition.
create unique index if not exists uq_hosted_competitions_draft
  on public.hosted_competitions (host_user_id, client_draft_id) where client_draft_id is not null;

alter table public.hosted_competition_participants
  drop constraint if exists hosted_competition_participants_status_check;
alter table public.hosted_competition_participants
  add constraint hosted_competition_participants_status_check
  check (status in ('pending', 'approved', 'rejected', 'removed', 'withdrawn', 'disqualified'));
-- Nobody can take another player's leaderboard name in the same competition.
create unique index if not exists uq_hc_participants_name
  on public.hosted_competition_participants (competition_id, lower(display_name));
create index if not exists idx_hc_participants_list
  on public.hosted_competition_participants (competition_id, created_at desc, id);

alter table public.hosted_competition_invites
  add column if not exists kind text not null default 'link' check (kind in ('link', 'email')),
  add column if not exists recipient_email text,
  add column if not exists recipient_name text,
  add column if not exists personal_message text,
  add column if not exists replaced_by uuid references public.hosted_competition_invites(id) on delete set null,
  add column if not exists sends integer not null default 0;
alter table public.hosted_competition_invites
  drop constraint if exists hc_invites_recipient;
alter table public.hosted_competition_invites
  add constraint hc_invites_recipient
  check ((kind = 'email') = (recipient_email is not null) and recipient_email is not distinct from lower(recipient_email));
create unique index if not exists uq_hc_invites_recipient
  on public.hosted_competition_invites (competition_id, recipient_email)
  where kind = 'email' and revoked_at is null;
create index if not exists idx_hc_fills_competition
  on public.hosted_competition_fills (competition_id, created_at desc);
create index if not exists idx_hc_participants_invite
  on public.hosted_competition_participants (invite_id) where invite_id is not null;
create index if not exists idx_hc_orders_rejected
  on public.hosted_competition_orders (competition_id, created_at desc) where status = 'rejected';

-- ── 2. New tables ───────────────────────────────────────────────────────────
-- A registration in progress. It survives closing the tab, and confirming the
-- email in another browser: the invitation is remembered here, for this user.
create table if not exists public.hosted_competition_registrations (
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  invite_id uuid references public.hosted_competition_invites(id) on delete set null,
  display_name text,
  rules_acknowledged_at timestamptz,
  password_ok boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  primary key (competition_id, user_id)
);
alter table public.hosted_competition_registrations enable row level security;

-- Every competition email. dedupe_key makes a repeated job harmless.
create table if not exists public.hosted_competition_messages (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  invite_id uuid references public.hosted_competition_invites(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null check (kind in ('invitation', 'registered', 'requested', 'approved', 'rejected',
    'registration_reminder', 'starting', 'announcement', 'rule_change', 'ending', 'cancelled', 'results', 'weekly')),
  dedupe_key text not null unique,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'suppressed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  claimed_at timestamptz,
  provider_id text,
  error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  settled_at timestamptz,
  constraint hc_messages_one_recipient check ((invite_id is null) <> (user_id is null))
);
create index if not exists idx_hc_messages_due on public.hosted_competition_messages (next_attempt_at)
  where status in ('queued', 'sending');
create index if not exists idx_hc_messages_competition on public.hosted_competition_messages (competition_id, created_at desc);
create index if not exists idx_hc_messages_invite on public.hosted_competition_messages (invite_id, created_at desc) where invite_id is not null;
create index if not exists idx_hc_messages_sender on public.hosted_competition_messages (created_by, created_at desc) where kind = 'invitation';
create unique index if not exists uq_hc_messages_provider on public.hosted_competition_messages (provider_id) where provider_id is not null;
alter table public.hosted_competition_messages enable row level security;

-- Addresses that bounced, complained or asked not to be invited.
create table if not exists public.email_suppressions (
  email text primary key check (email = lower(email)),
  reason text not null check (reason in ('bounced', 'complained', 'unsubscribed')),
  created_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;

-- Counts per day. No account, address or device is stored.
create table if not exists public.hosted_competition_funnel (
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  event text not null check (event in ('landing_view', 'registration_started', 'account_created',
    'email_verified', 'full_access_request')),
  source text not null default 'direct' check (source in ('direct', 'link', 'email')),
  n integer not null default 0,
  primary key (competition_id, day, event, source)
);
alter table public.hosted_competition_funnel enable row level security;

-- Already on production since an earlier change; created here so a fresh database has it.
create table if not exists public.hosted_competition_integrity_flags (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  participant_id uuid references public.hosted_competition_participants(id) on delete cascade,
  kind text not null check (kind in ('shared_ip', 'shared_device', 'mirrored_trades', 'wash_trades',
    'stale_price_fill', 'unpriced_holding', 'manual')),
  severity text not null default 'low' check (severity in ('low', 'medium', 'high')),
  details jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.hosted_competition_integrity_flags enable row level security;
-- One flag per finding, however often the check runs.
create unique index if not exists uq_hc_flags_finding
  on public.hosted_competition_integrity_flags (competition_id, kind, (details ->> 'key')) where details ? 'key';

revoke all on public.hosted_competition_registrations, public.hosted_competition_messages,
  public.email_suppressions, public.hosted_competition_funnel,
  public.hosted_competition_integrity_flags from anon, authenticated;
grant all on public.hosted_competition_registrations, public.hosted_competition_messages,
  public.email_suppressions, public.hosted_competition_funnel,
  public.hosted_competition_integrity_flags to service_role;

-- ── 3. Registration ─────────────────────────────────────────────────────────
-- p_user null: the same checks for p_email, nothing written. Used before an
-- account is created, so nobody gets one for a competition they cannot enter.
create or replace function public.hosted_competition_register(
  p_competition uuid,
  p_user uuid,
  p_display_name text,
  p_rules_ack boolean,
  p_invite_hash text default null,
  p_invite_id uuid default null,
  p_password_ok boolean default false,
  p_email text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c public.hosted_competitions%rowtype;
  v_p public.hosted_competition_participants%rowtype;
  v_i public.hosted_competition_invites%rowtype;
  v_email text := lower(trim(p_email));
  v_verified boolean;
  v_invite_code text;
  v_has_invite boolean := false;
  v_status text := 'approved';
  v_taken integer;
  v_id uuid;
begin
  -- Every registration and decision in one competition queues on this row.
  select * into v_c from public.hosted_competitions where id = p_competition for update;
  if not found or v_c.status = 'draft' then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;

  if p_user is not null then
    select * into v_p from public.hosted_competition_participants
     where competition_id = p_competition and user_id = p_user;
    if found then
      if v_p.status in ('approved', 'pending') then
        return jsonb_build_object('ok', true, 'replayed', true, 'participant_id', v_p.id, 'status', v_p.status);
      end if;
      return jsonb_build_object('ok', false, 'code', v_p.status);
    end if;
    select lower(u.email), coalesce(pr.email_verified, false) into v_email, v_verified
      from auth.users u left join public.profiles pr on pr.id = u.id where u.id = p_user;
  end if;

  if v_c.status = 'cancelled' then return jsonb_build_object('ok', false, 'code', 'cancelled'); end if;
  if v_c.status in ('ended', 'finalized') or (v_c.trading_ends_at is not null and now() >= v_c.trading_ends_at) then
    return jsonb_build_object('ok', false, 'code', 'over');
  end if;
  if v_c.registration_starts_at is not null and now() < v_c.registration_starts_at
     and (v_c.trading_starts_at is null or now() < v_c.trading_starts_at) then
    return jsonb_build_object('ok', false, 'code', 'not_open');
  end if;
  if v_c.registration_ends_at is not null and now() > v_c.registration_ends_at then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;

  if p_invite_hash is not null or p_invite_id is not null then
    select * into v_i from public.hosted_competition_invites
     where competition_id = p_competition
       and ((p_invite_hash is not null and token_hash = p_invite_hash)
         or (p_invite_hash is null and id = p_invite_id))
     for update;
    if not found then v_invite_code := 'invite_invalid';
    elsif v_i.revoked_at is not null then v_invite_code := 'invite_revoked';
    elsif v_i.expires_at is not null and now() > v_i.expires_at then v_invite_code := 'invite_expired';
    elsif v_i.max_uses is not null and v_i.uses >= v_i.max_uses then v_invite_code := 'invite_used';
    elsif v_i.kind = 'email' and v_i.recipient_email is distinct from v_email then
      v_invite_code := 'invite_wrong_recipient';
    else v_has_invite := true;
    end if;
  end if;

  if v_c.join_mode = 'invite' then
    if not v_has_invite then
      return jsonb_build_object('ok', false, 'code', coalesce(v_invite_code, 'invite_required'));
    end if;
    v_status := case when v_i.auto_approve then 'approved' else 'pending' end;
  elsif v_c.join_mode = 'request' then
    v_status := case when v_has_invite and v_i.auto_approve then 'approved' else 'pending' end;
  elsif v_c.join_mode = 'password' and not v_has_invite and not coalesce(p_password_ok, false) then
    return jsonb_build_object('ok', false, 'code', 'password');
  end if;

  if v_c.capacity is not null then
    select count(*) into v_taken from public.hosted_competition_participants
     where competition_id = p_competition and status in ('approved', 'pending');
    if v_taken >= v_c.capacity then return jsonb_build_object('ok', false, 'code', 'full'); end if;
  end if;

  if p_display_name is not null and exists (
    select 1 from public.hosted_competition_participants
     where competition_id = p_competition and lower(display_name) = lower(trim(p_display_name))) then
    return jsonb_build_object('ok', false, 'code', 'name_taken');
  end if;
  if p_user is null then
    return jsonb_build_object('ok', true, 'dry_run', true, 'status', v_status,
                              'invite_id', case when v_has_invite then v_i.id end);
  end if;

  if not coalesce(v_verified, false) then return jsonb_build_object('ok', false, 'code', 'verify_email'); end if;
  if p_rules_ack is not true then return jsonb_build_object('ok', false, 'code', 'rules'); end if;
  if char_length(trim(coalesce(p_display_name, ''))) not between 2 and 30 then
    return jsonb_build_object('ok', false, 'code', 'name');
  end if;

  insert into public.hosted_competition_participants
    (competition_id, user_id, display_name, status, invite_id, rules_acknowledged_at)
  values (p_competition, p_user, trim(p_display_name), 'pending', case when v_has_invite then v_i.id end, now())
  returning id into v_id;
  if v_has_invite then
    update public.hosted_competition_invites set uses = uses + 1 where id = v_i.id;
  end if;
  if v_status = 'approved' then perform public.hosted_competition_open_account(v_id, null); end if;
  delete from public.hosted_competition_registrations where competition_id = p_competition and user_id = p_user;
  insert into public.hosted_competition_audit_log (competition_id, actor_user_id, action, detail)
  values (p_competition, p_user, 'joined', jsonb_build_object('participantId', v_id, 'status', v_status,
          'invite', v_has_invite));
  return jsonb_build_object('ok', true, 'participant_id', v_id, 'status', v_status);
end;
$$;

-- ── 4. Approve, decline, remove, disqualify, restore, withdraw ──────────────
create or replace function public.hosted_competition_decide(
  p_competition uuid, p_participant uuid, p_action text, p_actor uuid, p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c public.hosted_competitions%rowtype;
  v_p public.hosted_competition_participants%rowtype;
  v_reason text := nullif(trim(p_reason), '');
  v_taken integer;
  v_to text;
begin
  select * into v_c from public.hosted_competitions where id = p_competition for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  select * into v_p from public.hosted_competition_participants
   where id = p_participant and competition_id = p_competition for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if v_c.status in ('finalized', 'cancelled') then return jsonb_build_object('ok', false, 'code', 'over'); end if;
  if p_action in ('remove', 'disqualify', 'restore') and v_reason is null then
    return jsonb_build_object('ok', false, 'code', 'reason_required');
  end if;

  if p_action = 'approve' and v_p.status = 'pending' then v_to := 'approved';
  elsif p_action = 'reject' and v_p.status = 'pending' then v_to := 'rejected';
  elsif p_action = 'remove' and v_p.status = 'approved' then v_to := 'removed';
  elsif p_action = 'disqualify' and v_p.status = 'approved' then v_to := 'disqualified';
  elsif p_action = 'withdraw' and v_p.status in ('approved', 'pending') and v_p.user_id = p_actor then v_to := 'withdrawn';
  elsif p_action = 'restore' and v_p.status in ('rejected', 'removed', 'withdrawn', 'disqualified') then v_to := 'approved';
  else return jsonb_build_object('ok', false, 'code', 'not_possible', 'status', v_p.status);
  end if;

  if v_to = 'approved' then
    if v_c.status = 'ended' and p_action = 'approve' then return jsonb_build_object('ok', false, 'code', 'over'); end if;
    if v_c.capacity is not null then
      -- An entry that is waiting already holds its place.
      select count(*) into v_taken from public.hosted_competition_participants
       where competition_id = p_competition and status in ('approved', 'pending') and id <> p_participant;
      if v_taken >= v_c.capacity then return jsonb_build_object('ok', false, 'code', 'full'); end if;
    end if;
    perform public.hosted_competition_open_account(p_participant, p_actor);
  else
    update public.hosted_competition_orders
       set status = 'cancelled', cancelled_at = now(), reject_reason = 'player_' || v_to
     where participant_id = p_participant and status = 'open';
  end if;
  update public.hosted_competition_participants
     set status = v_to, decided_by = p_actor, decided_at = now(),
         removed_reason = case when v_to = 'approved' then null else v_reason end
   where id = p_participant;
  insert into public.hosted_competition_audit_log (competition_id, actor_user_id, action, detail)
  values (p_competition, p_actor, 'participant_' || p_action,
          jsonb_build_object('participantId', p_participant, 'from', v_p.status, 'to', v_to, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'status', v_to, 'user_id', v_p.user_id);
end;
$$;

-- ── 5. Start and end of trading, in one transaction ─────────────────────────
create or replace function public.hosted_competition_advance(p_competition uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c public.hosted_competitions%rowtype;
  v_a record;
  v_started boolean := false;
  v_ended boolean := false;
begin
  select * into v_c from public.hosted_competitions where id = p_competition for update;
  if not found then return '{}'::jsonb; end if;
  if v_c.status = 'published' and v_c.trading_starts_at is not null and now() >= v_c.trading_starts_at then
    if coalesce((v_c.rules ->> 'practicePeriod')::boolean, false) then
      for v_a in select participant_id from public.hosted_competition_accounts
                  where competition_id = p_competition order by participant_id loop
        perform public.hosted_competition_reset(v_a.participant_id, 'practice-end');
      end loop;
      -- Practice uses up nobody's resets, and no practice order lives on.
      update public.hosted_competition_accounts set resets_used = 0 where competition_id = p_competition;
      update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(), reject_reason = 'practice_ended'
       where competition_id = p_competition and status = 'open';
    end if;
    update public.hosted_competitions set status = 'active', updated_at = now() where id = p_competition;
    v_c.status := 'active';
    v_started := true;
    insert into public.hosted_competition_audit_log (competition_id, action, detail)
    values (p_competition, 'trading_started', jsonb_build_object('practiceReset', coalesce((v_c.rules ->> 'practicePeriod')::boolean, false)));
  end if;
  if v_c.status = 'active' and v_c.trading_ends_at is not null and now() >= v_c.trading_ends_at then
    update public.hosted_competitions set status = 'ended', ended_at = now(), updated_at = now() where id = p_competition;
    update public.hosted_competition_orders set status = 'expired', cancelled_at = now(), reject_reason = 'game_ended'
     where competition_id = p_competition and status = 'open';
    v_ended := true;
    insert into public.hosted_competition_audit_log (competition_id, action) values (p_competition, 'trading_ended');
  end if;
  return jsonb_build_object('started', v_started, 'ended', v_ended);
end;
$$;

-- ── 6. Orders: the window and the account are checked where they execute ────
-- Locks the competition (shared) and the account, then refuses when trading is
-- not open, the player is not in, or the account changed since p_seen (the
-- updated_at the rules were checked against). The caller reads and tries again.
create or replace function public.hosted_competition_trade_guard(p_participant uuid, p_seen timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c public.hosted_competitions%rowtype;
  v_status text;
  v_updated timestamptz;
begin
  select c.* into v_c from public.hosted_competitions c
    join public.hosted_competition_participants p on p.competition_id = c.id
   where p.id = p_participant for share of c;
  if not found then raise exception 'no_account'; end if;
  if v_c.trading_starts_at is null or v_c.trading_ends_at is null or now() >= v_c.trading_ends_at
     or not (v_c.status = 'active'
       or (v_c.status = 'published' and coalesce((v_c.rules ->> 'practicePeriod')::boolean, false)
           and now() < v_c.trading_starts_at
           and (v_c.registration_starts_at is null or now() >= v_c.registration_starts_at))) then
    raise exception 'trading_closed';
  end if;
  select status into v_status from public.hosted_competition_participants where id = p_participant;
  if v_status <> 'approved' then raise exception 'not_approved'; end if;
  select updated_at into v_updated from public.hosted_competition_accounts where participant_id = p_participant for update;
  if not found then raise exception 'no_account'; end if;
  if p_seen is not null and v_updated is distinct from p_seen then raise exception 'account_changed'; end if;
end;
$$;

create or replace function public.hosted_competition_place(
  p_seen timestamptz, p_participant uuid, p_client_request_id text, p_symbol text, p_side text,
  p_order_type text, p_quantity numeric, p_price numeric, p_quote_at timestamptz, p_commission numeric,
  p_rule_version integer, p_min_cash numeric, p_trading_day date, p_fill boolean,
  p_limit_price numeric default null, p_stop_price numeric default null, p_thesis_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.hosted_competition_orders%rowtype;
  v_open integer;
begin
  -- A repeat of an order that was taken gets its answer, also after the account moved on.
  select * into v_existing from public.hosted_competition_orders
   where participant_id = p_participant and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'status', v_existing.status, 'replayed', true);
  end if;
  perform public.hosted_competition_trade_guard(p_participant, p_seen);
  if not p_fill then
    select count(*) into v_open from public.hosted_competition_orders where participant_id = p_participant and status = 'open';
    if v_open >= 50 then raise exception 'too_many_open'; end if;
  end if;
  return public.hosted_competition_execute(p_participant, p_client_request_id, p_symbol, p_side, p_order_type,
    p_quantity, p_price, p_quote_at, p_commission, p_rule_version, p_min_cash, p_trading_day, p_fill,
    p_limit_price, p_stop_price, p_thesis_note);
end;
$$;

create or replace function public.hosted_competition_fill_checked(
  p_seen timestamptz, p_order uuid, p_price numeric, p_quote_at timestamptz, p_commission numeric,
  p_min_cash numeric, p_trading_day date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_participant uuid;
begin
  select participant_id into v_participant from public.hosted_competition_orders where id = p_order and status = 'open';
  if not found then return jsonb_build_object('status', 'skipped', 'skipped', true); end if;
  perform public.hosted_competition_trade_guard(v_participant, p_seen);
  return public.hosted_competition_fill_open(p_order, p_price, p_quote_at, p_commission, p_min_cash, p_trading_day);
end;
$$;

-- A player's own reset: inside the window, within the limit, once per request.
create or replace function public.hosted_competition_player_reset(p_participant uuid, p_max integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used integer;
  v_status text;
begin
  perform public.hosted_competition_trade_guard(p_participant, null);
  select a.resets_used, c.status into v_used, v_status from public.hosted_competition_accounts a
    join public.hosted_competitions c on c.id = a.competition_id where a.participant_id = p_participant;
  if v_used >= p_max then raise exception 'no_resets_left'; end if;
  return public.hosted_competition_reset(p_participant,
    case when v_status = 'published' then 'practice-' else 'player-' end || (v_used + 1)::text);
end;
$$;

-- ── 7. Standings inputs, counts and reconciliation ──────────────────────────
-- One row per player in one call: no row limit cuts a trade count short.
-- Once trading has started, only competitive trades and valuations count.
create or replace function public.hosted_competition_standing_inputs(p_competition uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with c as (
    select id, case when now() >= trading_starts_at then trading_starts_at end as since
      from public.hosted_competitions where id = p_competition
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'participant_id', p.id, 'display_name', p.display_name, 'status', p.status,
    'cash', a.cash, 'starting_cash', a.starting_cash,
    'trades', (select count(*) from public.hosted_competition_fills f
                where f.participant_id = p.id and (c.since is null or f.created_at >= c.since)),
    'holdings', coalesce((select jsonb_agg(jsonb_build_object('symbol', h.symbol, 'quantity', h.quantity,
                 'avg_cost', h.avg_cost) order by h.symbol)
                 from public.hosted_competition_holdings h where h.participant_id = p.id), '[]'::jsonb),
    'equity', coalesce((select jsonb_agg(v.equity order by v.as_of) from public.hosted_competition_valuations v
                where v.participant_id = p.id
                  and (c.since is null or v.as_of >= (c.since at time zone 'America/New_York')::date)), '[]'::jsonb)
  ) order by p.id), '[]'::jsonb)
  from c join public.hosted_competition_participants p on p.competition_id = c.id
  left join public.hosted_competition_accounts a on a.participant_id = p.id
  where p.status in ('approved', 'withdrawn', 'disqualified') and a.participant_id is not null;
$$;

create or replace function public.hosted_competition_counts(p_ids uuid[])
returns table (competition_id uuid, approved bigint, pending bigint, trades bigint, traders bigint, last_activity timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select c.id,
    (select count(*) from public.hosted_competition_participants p where p.competition_id = c.id and p.status = 'approved'),
    (select count(*) from public.hosted_competition_participants p where p.competition_id = c.id and p.status = 'pending'),
    f.n, f.traders,
    greatest(c.updated_at, f.last,
      (select max(p.created_at) from public.hosted_competition_participants p where p.competition_id = c.id))
  from public.hosted_competitions c
  left join lateral (select count(*) n, count(distinct x.participant_id) traders, max(x.created_at) last
    from public.hosted_competition_fills x where x.competition_id = c.id) f on true
  where c.id = any (p_ids);
$$;

-- Accounts whose cash is not the sum of their ledger. Empty is the only good answer.
create or replace function public.hosted_competition_mismatches(p_competition uuid)
returns table (participant_id uuid, cash numeric, ledger numeric)
language sql
stable
security definer
set search_path = public
as $$
  select a.participant_id, a.cash, coalesce(sum(l.amount), 0)
    from public.hosted_competition_accounts a
    left join public.hosted_competition_cash_ledger l on l.participant_id = a.participant_id
   where a.competition_id = p_competition
   group by a.participant_id, a.cash having a.cash <> coalesce(sum(l.amount), 0);
$$;

create or replace function public.hosted_competition_finalize(p_competition uuid, p_as_of date, p_rows jsonb, p_actor uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.hosted_competitions where id = p_competition for update;
  if v_status is distinct from 'ended' then return false; end if;
  insert into public.hosted_competition_standings (competition_id, as_of, kind, rows)
  values (p_competition, p_as_of, 'final', p_rows)
  on conflict (competition_id, as_of, kind) do update set rows = excluded.rows;
  update public.hosted_competitions set status = 'finalized', finalized_at = now(), updated_at = now() where id = p_competition;
  insert into public.hosted_competition_audit_log (competition_id, actor_user_id, action, detail)
  values (p_competition, p_actor, 'finalized', jsonb_build_object('players', jsonb_array_length(p_rows), 'asOf', p_as_of));
  return true;
end;
$$;

-- ── 8. Invitations by email, and the outbox ─────────────────────────────────
-- p_rows: [{ email, name, message, message_id, token_hash }]. Answers one line
-- per address. A host's requests queue on one lock, so the day's limit holds.
create or replace function public.hosted_competition_queue_invites(
  p_competition uuid, p_actor uuid, p_rows jsonb, p_expires_at timestamptz, p_auto_approve boolean, p_daily_cap integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_used integer;
  v_invite uuid;
  v_out jsonb := '[]'::jsonb;
  v_state text;
begin
  perform pg_advisory_xact_lock(hashtextextended('hc-invites:' || p_actor::text, 0));
  select count(*) into v_used from public.hosted_competition_messages
   where kind = 'invitation' and created_by = p_actor and created_at > now() - interval '24 hours';
  for r in select * from jsonb_to_recordset(p_rows) as x(email text, name text, message text, message_id uuid, token_hash text) loop
    r.email := lower(trim(r.email));
    if exists (select 1 from public.email_suppressions s where s.email = r.email) then v_state := 'suppressed';
    elsif exists (select 1 from public.hosted_competition_participants p join auth.users u on u.id = p.user_id
                   where p.competition_id = p_competition and lower(u.email) = r.email) then v_state := 'participant';
    elsif exists (select 1 from public.hosted_competition_invites i
                   where i.competition_id = p_competition and i.kind = 'email' and i.revoked_at is null
                     and i.recipient_email = r.email) then v_state := 'already_invited';
    elsif v_used >= p_daily_cap then v_state := 'daily_limit';
    else
      insert into public.hosted_competition_invites
        (competition_id, kind, recipient_email, recipient_name, personal_message, token_hash, auto_approve, max_uses, expires_at, created_by, sends)
      values (p_competition, 'email', r.email, nullif(trim(r.name), ''), nullif(trim(r.message), ''), r.token_hash,
              coalesce(p_auto_approve, true), 1, p_expires_at, p_actor, 1)
      returning id into v_invite;
      insert into public.hosted_competition_messages (id, competition_id, invite_id, kind, dedupe_key, created_by)
      values (r.message_id, p_competition, v_invite, 'invitation', 'invitation:' || v_invite::text || ':1', p_actor);
      v_used := v_used + 1;
      v_state := 'queued';
    end if;
    v_out := v_out || jsonb_build_object('email', r.email, 'status', v_state);
  end loop;
  return v_out;
end;
$$;

-- Send one invitation again. A new token replaces the old one, whose link stops working.
create or replace function public.hosted_competition_resend_invite(
  p_competition uuid, p_invite uuid, p_actor uuid, p_message_id uuid, p_token_hash text, p_expires_at timestamptz, p_daily_cap integer
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_i public.hosted_competition_invites%rowtype;
  v_last timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('hc-invites:' || p_actor::text, 0));
  select * into v_i from public.hosted_competition_invites
   where id = p_invite and competition_id = p_competition and kind = 'email' for update;
  if not found or v_i.revoked_at is not null then return 'not_found'; end if;
  if v_i.uses > 0 then return 'used'; end if;
  if v_i.sends >= 4 then return 'too_many'; end if;
  if exists (select 1 from public.email_suppressions s where s.email = v_i.recipient_email) then return 'suppressed'; end if;
  select max(created_at) into v_last from public.hosted_competition_messages
   where invite_id = p_invite and status not in ('failed', 'suppressed');
  if v_last > now() - interval '1 hour' then return 'too_soon'; end if;
  if (select count(*) from public.hosted_competition_messages where kind = 'invitation' and created_by = p_actor
        and created_at > now() - interval '24 hours') >= p_daily_cap then return 'daily_limit'; end if;
  update public.hosted_competition_messages set status = 'failed', error = 'replaced', settled_at = now()
   where invite_id = p_invite and status = 'queued';
  update public.hosted_competition_invites set token_hash = p_token_hash, expires_at = p_expires_at, sends = sends + 1 where id = p_invite;
  insert into public.hosted_competition_messages (id, competition_id, invite_id, kind, dedupe_key, created_by)
  values (p_message_id, p_competition, p_invite, 'invitation', 'invitation:' || p_invite::text || ':' || (v_i.sends + 1)::text, p_actor);
  return 'queued';
end;
$$;

-- Take messages that are due. Two senders never get the same one; one that was
-- taken and never settled is offered again after ten minutes, under the same
-- idempotency key at the provider.
create or replace function public.hosted_competition_claim_messages(p_limit integer, p_competition uuid default null)
returns setof public.hosted_competition_messages
language sql
security definer
set search_path = public
as $$
  update public.hosted_competition_messages m
     set status = 'sending', claimed_at = now(), attempts = attempts + 1
   where m.id in (
     select id from public.hosted_competition_messages
      where ((status = 'queued' and next_attempt_at <= now())
          or (status = 'sending' and claimed_at < now() - interval '10 minutes'))
        and (p_competition is null or competition_id = p_competition)
      order by next_attempt_at, created_at
      limit least(greatest(p_limit, 1), 100)
      for update skip locked)
  returning m.*;
$$;

-- What the provider reports. A later, weaker report never replaces a stronger one.
create or replace function public.hosted_competition_settle_message(p_provider_id text, p_status text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_id uuid;
begin
  if p_status not in ('delivered', 'bounced', 'complained', 'failed') then return false; end if;
  update public.hosted_competition_messages m set status = p_status, settled_at = now()
   where m.provider_id = p_provider_id
     and (m.status in ('sending', 'sent') or (m.status = 'delivered' and p_status = 'complained'))
  returning m.id, coalesce((select recipient_email from public.hosted_competition_invites i where i.id = m.invite_id),
                     (select lower(email) from auth.users u where u.id = m.user_id)) into v_id, v_email;
  if v_id is null then return false; end if;
  if p_status in ('bounced', 'complained') and v_email is not null then
    insert into public.email_suppressions (email, reason) values (v_email, p_status) on conflict (email) do nothing;
  end if;
  return true;
end;
$$;

create or replace function public.hosted_competition_count_event(p_competition uuid, p_event text, p_source text default 'direct')
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.hosted_competition_funnel (competition_id, event, source, n) values (p_competition, p_event, p_source, 1)
  on conflict (competition_id, day, event, source) do update set n = hosted_competition_funnel.n + 1;
$$;

-- ── 9. Deleting an account ──────────────────────────────────────────────────
-- Fills and the cash ledger cannot be erased, so an account that had traded could
-- never be deleted. The person is removed from the record instead; the trades stay,
-- under a name that says nothing.
alter table public.hosted_competition_participants alter column user_id drop not null;
alter table public.hosted_competition_accounts alter column user_id drop not null;
alter table public.hosted_competition_orders alter column user_id drop not null;
create or replace function public.hosted_competition_forget_user(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_n integer;
begin
  select lower(email) into v_email from auth.users where id = p_user;
  update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(), reject_reason = 'player_withdrawn'
   where user_id = p_user and status = 'open';
  update public.hosted_competition_orders set user_id = null, thesis_note = null where user_id = p_user;
  update public.hosted_competition_accounts set user_id = null where user_id = p_user;
  update public.hosted_competition_participants p
     set user_id = null, display_name = 'Former player ' || left(p.id::text, 8), removed_reason = null,
         status = case when p.status in ('approved', 'pending') and c.status not in ('ended', 'finalized', 'cancelled')
                       then 'withdrawn' else p.status end
    from public.hosted_competitions c where c.id = p.competition_id and p.user_id = p_user;
  get diagnostics v_n = row_count;
  update public.hosted_competition_invites
     set recipient_email = 'removed-' || id::text || '@invalid', recipient_name = null, personal_message = null,
         revoked_at = coalesce(revoked_at, now())
   where kind = 'email' and recipient_email = v_email;
  return v_n;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'hosted_competition_register(uuid, uuid, text, boolean, text, uuid, boolean, text)',
    'hosted_competition_decide(uuid, uuid, text, uuid, text)',
    'hosted_competition_advance(uuid)',
    'hosted_competition_trade_guard(uuid, timestamptz)',
    'hosted_competition_place(timestamptz, uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text)',
    'hosted_competition_fill_checked(timestamptz, uuid, numeric, timestamptz, numeric, numeric, date)',
    'hosted_competition_player_reset(uuid, integer)',
    'hosted_competition_standing_inputs(uuid)',
    'hosted_competition_counts(uuid[])',
    'hosted_competition_mismatches(uuid)',
    'hosted_competition_finalize(uuid, date, jsonb, uuid)',
    'hosted_competition_queue_invites(uuid, uuid, jsonb, timestamptz, boolean, integer)',
    'hosted_competition_resend_invite(uuid, uuid, uuid, uuid, text, timestamptz, integer)',
    'hosted_competition_claim_messages(integer, uuid)',
    'hosted_competition_settle_message(text, text)',
    'hosted_competition_count_event(uuid, text, text)',
    'hosted_competition_forget_user(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ── 10. Competition banners: shown to everyone, written by the server only ───
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('competition-banners', 'competition-banners', true, 2097152, array['image/webp'])
    on conflict (id) do nothing;
  end if;
end $$;

-- The list of what the browser may reach gets a line for each (docs/security/protected-resources.json).
do $$
begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access)
    values
      ('table', 'hosted_competition_registrations', 'server'),
      ('table', 'hosted_competition_messages', 'server'),
      ('table', 'hosted_competition_funnel', 'server'),
      ('table', 'email_suppressions', 'server'),
      ('bucket', 'competition-banners', 'public')
    on conflict (kind, name) do update set access = excluded.access;
  end if;
end;
$$;
```

## Check

```sql
select
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'hosted_competition_%') as functions,
  (select count(*) from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'hosted_competition_%'
     and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) as open_to_browsers,
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
     and (relname like 'hosted_competition%' or relname = 'email_suppressions') and not relrowsecurity) as tables_without_rls,
  (select public from storage.buckets where id = 'competition-banners') as banners_readable;
```

`open_to_browsers` and `tables_without_rls` must be 0.

## Recovery

Correct forward with a new migration. The new columns, tables and functions are not read by the release before this one, so going back to that release needs no change here.

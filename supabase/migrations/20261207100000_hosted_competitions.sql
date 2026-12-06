-- ════════════════════════════════════════════════════════════════════════════
-- Hosted (retail) competitions, Dec 2026
--
-- Stock market games run by Ezana partners who have hosting turned on, for
-- regular users. Separate from public.competitions on purpose:
--   * the Elo scorer cron scores every ended row of public.competitions, and
--     host games are never rated;
--   * public.competitions is readable by every signed-in user, and private
--     games must not be.
-- Every table here has RLS on and no policies: only the service role reads or
-- writes them, through the /api/retail-competitions routes, which check the
-- caller (host, co-host, participant) on the server.
--
-- Money is numeric(18,2), quantities numeric(20,8), prices numeric(18,6).
-- One order runs inside hosted_competition_execute(), which locks the
-- account row, so cash and holdings can never be updated by two orders at
-- once, and a repeated client_request_id returns the first result.
--
-- Copy-paste versions of each script: docs/competitions/sql/.
-- ════════════════════════════════════════════════════════════════════════════

-- ── 1. Hosting permission on partners ───────────────────────────────────────
alter table public.partners
  add column if not exists can_host_competitions boolean not null default false;
alter table public.partners
  add column if not exists host_enabled_at timestamptz;

comment on column public.partners.can_host_competitions is
  'Hosting permission for retail stock market games. Any partner type may host. Set only with the service role (grantPartnerAccess / admin).';

-- ── 2. Partner invites (private sign-up links) ──────────────────────────────
create table if not exists public.partner_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  note text,
  partner_type text,
  can_host boolean not null default true,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_partner_invites_email on public.partner_invites (lower(email));
alter table public.partner_invites enable row level security;

-- Hosting is server-authoritative: a signed-in user (anon or authenticated
-- JWT) can never change it, even if a future policy lets partners edit
-- their own row. Only the service role (the admin and invite flows) may.
create or replace function public.partners_guard_hosting()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.can_host_competitions is distinct from old.can_host_competitions
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') in ('anon', 'authenticated') then
    raise exception 'hosting permission can only be changed by Ezana';
  end if;
  return new;
end;
$$;
drop trigger if exists partners_guard_hosting on public.partners;
create trigger partners_guard_hosting before update on public.partners
  for each row execute function public.partners_guard_hosting();

-- Claim an invite atomically: exactly one redemption wins, however many
-- arrive at once. A failed redemption releases the claim with
-- release_partner_invite() so the link can be retried.
create or replace function public.claim_partner_invite(p_token_hash text)
returns setof public.partner_invites
language sql
security definer
set search_path = public
as $$
  update public.partner_invites
     set used_at = now()
   where token_hash = p_token_hash
     and used_at is null
     and revoked_at is null
     and expires_at > now()
  returning *;
$$;

create or replace function public.release_partner_invite(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.partner_invites set used_at = null where id = p_id and used_by is null;
$$;
revoke all on function public.claim_partner_invite(text) from public, anon, authenticated;
revoke all on function public.release_partner_invite(uuid) from public, anon, authenticated;
grant execute on function public.claim_partner_invite(text) to service_role;
grant execute on function public.release_partner_invite(uuid) to service_role;

-- ── 3. Games ────────────────────────────────────────────────────────────────
create table if not exists public.hosted_competitions (
  id uuid primary key default gen_random_uuid(),
  host_user_id uuid not null references auth.users(id) on delete restrict,
  slug text not null unique,
  name text not null,
  description text,
  group_type text,
  tags text[] not null default '{}',
  banner_url text,
  expected_players integer,
  capacity integer,
  visibility text not null default 'public' check (visibility in ('public', 'unlisted')),
  join_mode text not null default 'open'
    check (join_mode in ('open', 'request', 'invite', 'password')),
  password_hash text,
  currency text not null default 'USD' check (currency in ('USD', 'CAD')),
  starting_cash numeric(18,2) not null default 100000,
  registration_starts_at timestamptz,
  registration_ends_at timestamptz,
  practice_starts_at timestamptz,
  trading_starts_at timestamptz,
  trading_ends_at timestamptz,
  rules jsonb not null default '{}'::jsonb,
  rules_version integer not null default 1,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'active', 'ended', 'finalized', 'cancelled')),
  rated boolean not null default false check (rated = false),
  published_at timestamptz,
  ended_at timestamptz,
  finalized_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hosted_competitions_cash_range check (starting_cash between 1000 and 10000000),
  constraint hosted_competitions_trading_window
    check (trading_ends_at is null or trading_starts_at is null or trading_ends_at > trading_starts_at)
);
create index if not exists idx_hosted_competitions_host on public.hosted_competitions (host_user_id, created_at desc);
create index if not exists idx_hosted_competitions_status on public.hosted_competitions (status, trading_starts_at);
alter table public.hosted_competitions enable row level security;

comment on column public.hosted_competitions.rated is
  'Always false: host-run games never award or deduct global Elo.';

-- Every rules change is a new version; orders record the version they ran under.
create table if not exists public.hosted_competition_rule_versions (
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  version integer not null,
  rules jsonb not null,
  changed_by uuid references auth.users(id) on delete set null,
  change_note text,
  created_at timestamptz not null default now(),
  primary key (competition_id, version)
);
alter table public.hosted_competition_rule_versions enable row level security;

create table if not exists public.hosted_competition_cohosts (
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (competition_id, user_id)
);
alter table public.hosted_competition_cohosts enable row level security;

-- ── 4. Invite links for a game ──────────────────────────────────────────────
create table if not exists public.hosted_competition_invites (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  label text,
  token_hash text not null unique,
  auto_approve boolean not null default true,
  max_uses integer,
  uses integer not null default 0,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_hc_invites_competition on public.hosted_competition_invites (competition_id);
alter table public.hosted_competition_invites enable row level security;

-- ── 5. Participants and their accounts ──────────────────────────────────────
create table if not exists public.hosted_competition_participants (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'removed')),
  invite_id uuid references public.hosted_competition_invites(id) on delete set null,
  rules_acknowledged_at timestamptz not null,
  hide_holdings boolean not null default false,
  removed_reason text,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (competition_id, user_id)
);
create index if not exists idx_hc_participants_status on public.hosted_competition_participants (competition_id, status);
create index if not exists idx_hc_participants_user on public.hosted_competition_participants (user_id);
alter table public.hosted_competition_participants enable row level security;

-- One account per approved participant, created exactly once (primary key).
create table if not exists public.hosted_competition_accounts (
  participant_id uuid primary key references public.hosted_competition_participants(id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  currency text not null,
  starting_cash numeric(18,2) not null,
  cash numeric(18,2) not null,
  resets_used integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_hc_accounts_competition on public.hosted_competition_accounts (competition_id);
alter table public.hosted_competition_accounts enable row level security;

-- Positive quantity = long, negative = short.
create table if not exists public.hosted_competition_holdings (
  participant_id uuid not null references public.hosted_competition_accounts(participant_id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  symbol text not null,
  quantity numeric(20,8) not null,
  avg_cost numeric(18,6) not null,
  opened_at timestamptz not null default now(),
  opened_trading_day date not null,
  updated_at timestamptz not null default now(),
  primary key (participant_id, symbol),
  constraint hc_holdings_nonzero check (quantity <> 0)
);
alter table public.hosted_competition_holdings enable row level security;

-- ── 6. Orders, fills, cash ledger ───────────────────────────────────────────
create table if not exists public.hosted_competition_orders (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  participant_id uuid not null references public.hosted_competition_accounts(participant_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_request_id text not null,
  symbol text not null,
  side text not null check (side in ('buy', 'sell', 'short', 'cover')),
  order_type text not null check (order_type in ('market', 'limit', 'stop')),
  quantity numeric(20,8) not null check (quantity > 0),
  limit_price numeric(18,6),
  stop_price numeric(18,6),
  status text not null check (status in ('open', 'filled', 'rejected', 'cancelled', 'expired')),
  reject_reason text,
  rule_version integer not null,
  thesis_note text,
  created_at timestamptz not null default now(),
  filled_at timestamptz,
  cancelled_at timestamptz,
  unique (participant_id, client_request_id)
);
create index if not exists idx_hc_orders_open on public.hosted_competition_orders (competition_id, status) where status = 'open';
create index if not exists idx_hc_orders_participant on public.hosted_competition_orders (participant_id, created_at desc);
alter table public.hosted_competition_orders enable row level security;

create table if not exists public.hosted_competition_fills (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.hosted_competition_orders(id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  participant_id uuid not null references public.hosted_competition_accounts(participant_id) on delete cascade,
  symbol text not null,
  side text not null,
  quantity numeric(20,8) not null,
  price numeric(18,6) not null check (price > 0),
  quote_at timestamptz not null,
  gross numeric(18,2) not null,
  commission numeric(18,2) not null default 0,
  cash_after numeric(18,2) not null,
  trading_day date not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_hc_fills_participant on public.hosted_competition_fills (participant_id, created_at desc);
create index if not exists idx_hc_fills_day on public.hosted_competition_fills (participant_id, trading_day);
alter table public.hosted_competition_fills enable row level security;

create table if not exists public.hosted_competition_cash_ledger (
  id bigint generated always as identity primary key,
  participant_id uuid not null references public.hosted_competition_accounts(participant_id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  kind text not null check (kind in ('deposit', 'trade', 'commission', 'interest', 'borrow_fee', 'dividend', 'reset')),
  amount numeric(18,2) not null,
  balance_after numeric(18,2) not null,
  ref text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_hc_ledger_ref on public.hosted_competition_cash_ledger (participant_id, kind, ref) where ref is not null;
create index if not exists idx_hc_ledger_participant on public.hosted_competition_cash_ledger (participant_id, id);
alter table public.hosted_competition_cash_ledger enable row level security;

-- ── 7. Valuations and standings ─────────────────────────────────────────────
create table if not exists public.hosted_competition_valuations (
  participant_id uuid not null references public.hosted_competition_accounts(participant_id) on delete cascade,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  as_of date not null,
  cash numeric(18,2) not null,
  long_value numeric(18,2) not null,
  short_value numeric(18,2) not null,
  equity numeric(18,2) not null,
  return_pct numeric(12,6) not null,
  priced_at timestamptz not null,
  -- The inputs, so any snapshot can be recomputed by hand:
  -- [{symbol, quantity, price}] and the quote time of the price set.
  positions jsonb not null default '[]'::jsonb,
  primary key (participant_id, as_of)
);
create index if not exists idx_hc_valuations_competition on public.hosted_competition_valuations (competition_id, as_of);
alter table public.hosted_competition_valuations enable row level security;

create table if not exists public.hosted_competition_standings (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  as_of date not null,
  kind text not null check (kind in ('provisional', 'final')),
  rows jsonb not null,
  created_at timestamptz not null default now(),
  unique (competition_id, as_of, kind)
);
alter table public.hosted_competition_standings enable row level security;

-- ── 8. Communication, audit, assignments ────────────────────────────────────
create table if not exists public.hosted_competition_announcements (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  author_user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'announcement' check (kind in ('announcement', 'rule_change', 'reminder')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists idx_hc_announcements on public.hosted_competition_announcements (competition_id, created_at desc);
alter table public.hosted_competition_announcements enable row level security;

create table if not exists public.hosted_competition_audit_log (
  id bigint generated always as identity primary key,
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_hc_audit on public.hosted_competition_audit_log (competition_id, id desc);
alter table public.hosted_competition_audit_log enable row level security;

create table if not exists public.hosted_competition_assignments (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.hosted_competitions(id) on delete cascade,
  kind text not null check (kind in ('place_trade', 'trade_count', 'thesis', 'watchlist', 'lesson', 'reflection')),
  title text not null,
  target integer not null default 1 check (target >= 1),
  due_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.hosted_competition_assignments enable row level security;

-- ── 8b. Fills and the cash ledger are append-only ──────────────────────────
-- Games are never deleted (they are cancelled), so nothing needs to remove
-- these rows. A correction is a new ledger entry, never an edit.
create or replace function public.hosted_competition_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;
drop trigger if exists hc_fills_append_only on public.hosted_competition_fills;
create trigger hc_fills_append_only before update or delete on public.hosted_competition_fills
  for each row execute function public.hosted_competition_append_only();
drop trigger if exists hc_ledger_append_only on public.hosted_competition_cash_ledger;
create trigger hc_ledger_append_only before update or delete on public.hosted_competition_cash_ledger
  for each row execute function public.hosted_competition_append_only();
drop trigger if exists hc_rule_versions_append_only on public.hosted_competition_rule_versions;
create trigger hc_rule_versions_append_only before update or delete on public.hosted_competition_rule_versions
  for each row execute function public.hosted_competition_append_only();

-- ── 9. Order execution (one transaction, account row locked) ────────────────
create or replace function public.hosted_competition_execute(
  p_participant uuid,
  p_client_request_id text,
  p_symbol text,
  p_side text,
  p_order_type text,
  p_quantity numeric,
  p_price numeric,
  p_quote_at timestamptz,
  p_commission numeric,
  p_rule_version integer,
  p_min_cash numeric,
  p_trading_day date,
  p_fill boolean,
  p_limit_price numeric default null,
  p_stop_price numeric default null,
  p_thesis_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.hosted_competition_accounts%rowtype;
  v_existing public.hosted_competition_orders%rowtype;
  v_hold public.hosted_competition_holdings%rowtype;
  v_old_qty numeric(20,8) := 0;
  v_new_qty numeric(20,8);
  v_gross numeric(18,2);
  v_comm numeric(18,2) := round(coalesce(p_commission, 0), 2);
  v_trade_delta numeric(18,2);
  v_cash numeric(18,2);
  v_order_id uuid;
  v_fill_id uuid;
  v_avg numeric(18,6);
begin
  if p_side not in ('buy', 'sell', 'short', 'cover') then raise exception 'bad_side'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'bad_quantity'; end if;

  -- Lock the account first: every order for this participant queues here.
  select * into v_acct from public.hosted_competition_accounts
   where participant_id = p_participant for update;
  if not found then raise exception 'no_account'; end if;

  -- Idempotency: the same client request returns the first result.
  select * into v_existing from public.hosted_competition_orders
   where participant_id = p_participant and client_request_id = p_client_request_id;
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'status', v_existing.status,
                              'cash', v_acct.cash, 'replayed', true);
  end if;

  if not p_fill then
    insert into public.hosted_competition_orders
      (competition_id, participant_id, user_id, client_request_id, symbol, side, order_type,
       quantity, limit_price, stop_price, status, rule_version, thesis_note)
    values (v_acct.competition_id, p_participant, v_acct.user_id, p_client_request_id, p_symbol,
            p_side, p_order_type, p_quantity, p_limit_price, p_stop_price, 'open', p_rule_version,
            p_thesis_note)
    returning id into v_order_id;
    return jsonb_build_object('order_id', v_order_id, 'status', 'open', 'cash', v_acct.cash);
  end if;

  if p_price is null or p_price <= 0 then raise exception 'no_price'; end if;

  select * into v_hold from public.hosted_competition_holdings
   where participant_id = p_participant and symbol = p_symbol for update;
  if found then v_old_qty := v_hold.quantity; end if;

  v_gross := round(p_quantity * p_price, 2);

  if p_side = 'buy' then
    if v_old_qty < 0 then raise exception 'cover_first'; end if;
    v_new_qty := v_old_qty + p_quantity;
    v_trade_delta := -v_gross;
  elsif p_side = 'sell' then
    if v_old_qty < p_quantity then raise exception 'not_enough_shares'; end if;
    v_new_qty := v_old_qty - p_quantity;
    v_trade_delta := v_gross;
  elsif p_side = 'short' then
    if v_old_qty > 0 then raise exception 'sell_first'; end if;
    v_new_qty := v_old_qty - p_quantity;
    v_trade_delta := v_gross;
  else -- cover
    if v_old_qty >= 0 or p_quantity > -v_old_qty then raise exception 'not_enough_short'; end if;
    v_new_qty := v_old_qty + p_quantity;
    v_trade_delta := -v_gross;
  end if;

  v_cash := v_acct.cash + v_trade_delta - v_comm;
  -- Selling and covering may always reduce risk; only adding exposure is cash-checked.
  if p_side in ('buy', 'short') and v_cash < p_min_cash then
    raise exception 'insufficient_funds';
  end if;

  insert into public.hosted_competition_orders
    (competition_id, participant_id, user_id, client_request_id, symbol, side, order_type,
     quantity, limit_price, stop_price, status, rule_version, thesis_note, filled_at)
  values (v_acct.competition_id, p_participant, v_acct.user_id, p_client_request_id, p_symbol,
          p_side, p_order_type, p_quantity, p_limit_price, p_stop_price, 'filled', p_rule_version,
          p_thesis_note, now())
  returning id into v_order_id;

  insert into public.hosted_competition_fills
    (order_id, competition_id, participant_id, symbol, side, quantity, price, quote_at, gross,
     commission, cash_after, trading_day)
  values (v_order_id, v_acct.competition_id, p_participant, p_symbol, p_side, p_quantity, p_price,
          p_quote_at, v_gross, v_comm, v_cash, p_trading_day)
  returning id into v_fill_id;

  insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
  values (p_participant, v_acct.competition_id, 'trade', v_trade_delta, v_acct.cash + v_trade_delta, v_fill_id::text);
  if v_comm <> 0 then
    insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
    values (p_participant, v_acct.competition_id, 'commission', -v_comm, v_cash, v_fill_id::text);
  end if;

  if v_new_qty = 0 then
    delete from public.hosted_competition_holdings where participant_id = p_participant and symbol = p_symbol;
  elsif v_old_qty = 0 then
    insert into public.hosted_competition_holdings
      (participant_id, competition_id, symbol, quantity, avg_cost, opened_trading_day)
    values (p_participant, v_acct.competition_id, p_symbol, v_new_qty, p_price, p_trading_day);
  else
    -- Adding to a position averages the cost; reducing it keeps the cost.
    if p_side in ('buy', 'short') then
      v_avg := round((abs(v_old_qty) * v_hold.avg_cost + p_quantity * p_price) / abs(v_new_qty), 6);
    else
      v_avg := v_hold.avg_cost;
    end if;
    update public.hosted_competition_holdings
       set quantity = v_new_qty, avg_cost = v_avg, updated_at = now()
     where participant_id = p_participant and symbol = p_symbol;
  end if;

  update public.hosted_competition_accounts set cash = v_cash, updated_at = now()
   where participant_id = p_participant;

  return jsonb_build_object('order_id', v_order_id, 'fill_id', v_fill_id, 'status', 'filled',
                            'cash', v_cash, 'quantity_after', v_new_qty, 'gross', v_gross,
                            'commission', v_comm);
end;
$$;

-- Fill an order that was left open (limit, stop, or a market order placed
-- while the market was closed). Same checks as above, run by the cron.
create or replace function public.hosted_competition_fill_open(
  p_order uuid,
  p_price numeric,
  p_quote_at timestamptz,
  p_commission numeric,
  p_min_cash numeric,
  p_trading_day date
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.hosted_competition_orders%rowtype;
  v_result jsonb;
  v_retry_id text;
begin
  select * into v_order from public.hosted_competition_orders where id = p_order for update;
  if not found or v_order.status <> 'open' then
    return jsonb_build_object('status', coalesce(v_order.status, 'missing'), 'skipped', true);
  end if;
  -- Retire the open row, then execute a filled twin under a derived request id.
  v_retry_id := v_order.client_request_id || ':fill';
  update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(),
         reject_reason = 'filled_as:' || v_retry_id
   where id = p_order;
  begin
    v_result := public.hosted_competition_execute(
      v_order.participant_id, v_retry_id, v_order.symbol, v_order.side, v_order.order_type,
      v_order.quantity, p_price, p_quote_at, p_commission, v_order.rule_version, p_min_cash,
      p_trading_day, true, v_order.limit_price, v_order.stop_price, v_order.thesis_note);
  exception when others then
    update public.hosted_competition_orders set status = 'rejected', reject_reason = sqlerrm,
           cancelled_at = null
     where id = p_order;
    return jsonb_build_object('status', 'rejected', 'reason', sqlerrm);
  end;
  return v_result;
end;
$$;

-- Reset a portfolio to its starting cash (when the game allows it).
create or replace function public.hosted_competition_reset(p_participant uuid, p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_acct public.hosted_competition_accounts%rowtype;
begin
  select * into v_acct from public.hosted_competition_accounts
   where participant_id = p_participant for update;
  if not found then raise exception 'no_account'; end if;
  if exists (select 1 from public.hosted_competition_cash_ledger
              where participant_id = p_participant and kind = 'reset' and ref = p_ref) then
    return jsonb_build_object('cash', v_acct.cash, 'replayed', true);
  end if;
  -- The ledger keeps what was given up: cash before, and every position at
  -- its cost, in the reset entry's detail. Fills and earlier ledger rows stay.
  insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref, detail)
  values (p_participant, v_acct.competition_id, 'reset', v_acct.starting_cash - v_acct.cash, v_acct.starting_cash, p_ref,
          jsonb_build_object(
            'cash_before', v_acct.cash,
            'positions', coalesce((select jsonb_agg(jsonb_build_object('symbol', symbol, 'quantity', quantity, 'avg_cost', avg_cost) order by symbol)
                                     from public.hosted_competition_holdings where participant_id = p_participant), '[]'::jsonb)));
  delete from public.hosted_competition_holdings where participant_id = p_participant;
  update public.hosted_competition_orders set status = 'cancelled', cancelled_at = now(),
         reject_reason = 'portfolio_reset'
   where participant_id = p_participant and status = 'open';
  update public.hosted_competition_accounts
     set cash = starting_cash, resets_used = resets_used + 1, updated_at = now()
   where participant_id = p_participant;
  return jsonb_build_object('cash', v_acct.starting_cash, 'resets_used', v_acct.resets_used + 1);
end;
$$;

-- Charge one day of margin interest (and short borrow fee) on a game's
-- accounts. Idempotent per account and day through the ledger ref.
create or replace function public.hosted_competition_accrue_daily(
  p_competition uuid,
  p_day date,
  p_margin_rate_annual numeric,
  p_borrow_fee_annual numeric
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_interest numeric(18,2);
  v_fee numeric(18,2);
  v_short numeric(18,2);
  v_count integer := 0;
begin
  for r in
    select a.participant_id, a.cash
      from public.hosted_competition_accounts a
      join public.hosted_competition_participants p on p.id = a.participant_id
     where a.competition_id = p_competition and p.status = 'approved'
     for update of a
  loop
    v_interest := case when r.cash < 0 and coalesce(p_margin_rate_annual, 0) > 0
                       then round(-r.cash * p_margin_rate_annual / 365, 2) else 0 end;
    select coalesce(sum(-h.quantity * h.avg_cost), 0) into v_short
      from public.hosted_competition_holdings h
     where h.participant_id = r.participant_id and h.quantity < 0;
    v_fee := case when v_short > 0 and coalesce(p_borrow_fee_annual, 0) > 0
                  then round(v_short * p_borrow_fee_annual / 365, 2) else 0 end;
    if v_interest > 0 and not exists (select 1 from public.hosted_competition_cash_ledger
        where participant_id = r.participant_id and kind = 'interest' and ref = p_day::text) then
      update public.hosted_competition_accounts set cash = cash - v_interest, updated_at = now()
       where participant_id = r.participant_id;
      insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
      select r.participant_id, p_competition, 'interest', -v_interest, cash, p_day::text
        from public.hosted_competition_accounts where participant_id = r.participant_id;
      v_count := v_count + 1;
    end if;
    if v_fee > 0 and not exists (select 1 from public.hosted_competition_cash_ledger
        where participant_id = r.participant_id and kind = 'borrow_fee' and ref = p_day::text) then
      update public.hosted_competition_accounts set cash = cash - v_fee, updated_at = now()
       where participant_id = r.participant_id;
      insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
      select r.participant_id, p_competition, 'borrow_fee', -v_fee, cash, p_day::text
        from public.hosted_competition_accounts where participant_id = r.participant_id;
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- Approve a participant and open their account, exactly once.
create or replace function public.hosted_competition_open_account(p_participant uuid, p_decided_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.hosted_competition_participants%rowtype;
  v_c public.hosted_competitions%rowtype;
begin
  select * into v_p from public.hosted_competition_participants where id = p_participant for update;
  if not found then raise exception 'no_participant'; end if;
  select * into v_c from public.hosted_competitions where id = v_p.competition_id;
  update public.hosted_competition_participants
     set status = 'approved', decided_by = coalesce(p_decided_by, decided_by),
         decided_at = coalesce(decided_at, now())
   where id = p_participant;
  insert into public.hosted_competition_accounts
    (participant_id, competition_id, user_id, currency, starting_cash, cash)
  values (p_participant, v_c.id, v_p.user_id, v_c.currency, v_c.starting_cash, v_c.starting_cash)
  on conflict (participant_id) do nothing;
  if found then
    insert into public.hosted_competition_cash_ledger (participant_id, competition_id, kind, amount, balance_after, ref)
    values (p_participant, v_c.id, 'deposit', v_c.starting_cash, v_c.starting_cash, 'opening');
  end if;
  return jsonb_build_object('participant_id', p_participant, 'status', 'approved');
end;
$$;

revoke all on function public.hosted_competition_execute(uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text) from public, anon, authenticated;
revoke all on function public.hosted_competition_fill_open(uuid, numeric, timestamptz, numeric, numeric, date) from public, anon, authenticated;
revoke all on function public.hosted_competition_reset(uuid, text) from public, anon, authenticated;
revoke all on function public.hosted_competition_accrue_daily(uuid, date, numeric, numeric) from public, anon, authenticated;
revoke all on function public.hosted_competition_open_account(uuid, uuid) from public, anon, authenticated;
grant execute on function public.hosted_competition_execute(uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text) to service_role;
grant execute on function public.hosted_competition_fill_open(uuid, numeric, timestamptz, numeric, numeric, date) to service_role;
grant execute on function public.hosted_competition_reset(uuid, text) to service_role;
grant execute on function public.hosted_competition_accrue_daily(uuid, date, numeric, numeric) to service_role;
grant execute on function public.hosted_competition_open_account(uuid, uuid) to service_role;

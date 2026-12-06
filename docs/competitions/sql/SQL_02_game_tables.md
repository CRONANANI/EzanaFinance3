# Hosted competition tables

Games, rule versions, co-hosts, invite links, participants, accounts, holdings, orders, fills, cash ledger, valuations, standings, announcements, audit log and assignments. RLS on, no policies: service role only. Safe to re-run. Run after SQL_01.

Part of `supabase/migrations/20261207100000_hosted_competitions.sql`. Run the four scripts in order (01 to 04) in the Supabase SQL editor.

```sql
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
```

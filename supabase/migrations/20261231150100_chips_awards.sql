-- Semiconductor incentive awards: the tables their two importers write (Dec 31 2026).
--
-- 20261024140000_industry_data_ingest.sql was never run. It also defines an ingest_runs table of
-- another shape than the one in use, so it cannot be run as it stands. This holds the parts that are
-- needed, without that table: runs are recorded by cronRoute like every other job.
--
-- Private by default (docs/security/sql/7): row security on, no policy, no grant to anon or
-- authenticated. The importers and the admin pages use the service role after their own check.
-- Additive and idempotent. No existing row changes.
-- Undo: drop the five new tables; drop the added columns.
set lock_timeout = '3s';
create extension if not exists pg_trgm;

create table if not exists public.chips_awards (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('usaspending', 'nist')),
  source_record_id text not null,
  recipient_name text not null,
  recipient_uei text,
  parent_recipient_name text,
  award_type text,
  -- obligated (USAspending), final or proposed (NIST). They are different sums and are never added.
  status text,
  amount_usd numeric,
  amount_text text,
  is_split_award boolean default false,
  city text,
  state_code text,
  country text default 'US',
  start_date date,
  end_date date,
  action_date date,
  description text,
  source_url text not null,
  fetched_at timestamptz not null default now(),
  raw jsonb not null,
  unique (source, source_record_id)
);
create table if not exists public.recipient_aliases (
  id uuid primary key default gen_random_uuid(),
  alias text not null unique,
  uei text,
  company_name text not null,
  ticker text,
  confirmed_by uuid references auth.users (id),
  confirmed_at timestamptz
);
create index if not exists recipient_aliases_uei_idx on public.recipient_aliases (uei);
create table if not exists public.chips_award_facilities (
  award_id uuid references public.chips_awards (id) on delete cascade,
  facility_id uuid references public.industry_facilities (id) on delete cascade,
  primary key (award_id, facility_id)
);
create table if not exists public.industry_review_queue (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  ref_table text not null,
  ref_id uuid not null,
  details jsonb not null,
  status text not null default 'open',
  resolved_by uuid references auth.users (id),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz default now()
);
create table if not exists public.industry_audit (
  id bigserial primary key,
  table_name text not null,
  row_id uuid not null,
  action text not null,
  before jsonb,
  after jsonb,
  actor uuid references auth.users (id),
  at timestamptz default now()
);
alter table public.industry_facilities
  add column if not exists entered_by uuid references auth.users (id),
  add column if not exists source_page text;
alter table public.industry_metrics
  add column if not exists entered_by uuid references auth.users (id),
  add column if not exists source_page text,
  add column if not exists supersedes uuid references public.industry_metrics (id);
alter table public.industry_risks
  add column if not exists entered_by uuid references auth.users (id);

create index if not exists chips_awards_recipient_idx on public.chips_awards (upper(recipient_name));
create index if not exists review_queue_open_idx
  on public.industry_review_queue (status, kind) where status = 'open';

create or replace function public.industry_company_suggestions(p_name text, p_limit int default 5)
returns table (company_name text, ticker text, score real)
language sql stable
set search_path = public, extensions
as $$
  select c.company_name, max(c.ticker), max(similarity(upper(c.company_name), upper(p_name)))
  from public.industry_companies c
  where similarity(upper(c.company_name), upper(p_name)) > 0.2
  group by c.company_name
  order by 3 desc
  limit greatest(1, least(coalesce(p_limit, 5), 20))
$$;
revoke all on function public.industry_company_suggestions(text, int) from public, anon, authenticated;
grant execute on function public.industry_company_suggestions(text, int) to service_role;

alter table public.chips_awards enable row level security;
alter table public.recipient_aliases enable row level security;
alter table public.chips_award_facilities enable row level security;
alter table public.industry_review_queue enable row level security;
alter table public.industry_audit enable row level security;
revoke all on public.chips_awards, public.recipient_aliases, public.chips_award_facilities,
  public.industry_review_queue, public.industry_audit from anon, authenticated;
grant all on public.chips_awards, public.recipient_aliases, public.chips_award_facilities,
  public.industry_review_queue, public.industry_audit to service_role;
grant usage, select on sequence public.industry_audit_id_seq to service_role;
reset lock_timeout;

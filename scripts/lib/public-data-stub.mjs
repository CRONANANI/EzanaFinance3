/**
 * Public-data tables that exist in production from before the harness's first migration and
 * that later migrations index, extend or read (Dec 27 2026). Column shapes are the live ones;
 * the tables stay empty. Without them the later migrations stop, and with them the whole
 * access-rule suite.
 */
export const PUBLIC_DATA_STUB = `
create table if not exists public.congress_members (bioguide_id text primary key, first_name text,
  last_name text, full_name text, chamber text, party text, state text, district integer,
  in_office boolean, photo_url text, updated_at timestamptz default now());
create table if not exists public.congress_trades (id uuid primary key default gen_random_uuid(),
  bioguide_id text, chamber text, transaction_date date, disclosure_date date, ticker text,
  asset_name text, type text, amount_min numeric, amount_max numeric, amount_mid numeric,
  owner text, source text, source_url text, source_hash text, created_at timestamptz default now());
create table if not exists public.sec_filings (accession_no text primary key, form_type text not null,
  form_family text not null, cik text not null, filer_name text not null, ticker text,
  filed_at timestamptz not null, period_of_report date, primary_doc_url text, index_url text, amendment_type text,
  table_entry_total integer, table_value_total numeric,
  synced_at timestamptz not null default now());
create table if not exists public.sec_13f_holdings (id bigint generated always as identity primary key,
  accession_no text not null, name_of_issuer text not null, cusip text, ticker text,
  value_usd numeric not null default 0, shares numeric, share_type text, put_call text,
  synced_at timestamptz not null default now());
create table if not exists public.ticker_sectors (ticker text primary key, sector text, source text,
  updated_at timestamptz default now(), cik text, effective_from date, effective_to date,
  is_current boolean default true);
create table if not exists public.empire_countries (code text primary key, name text not null,
  flag text not null, region text not null, population bigint, is_eurozone boolean default false,
  created_at timestamptz default now(), updated_at timestamptz default now(), iso2 character(2),
  economic_rank integer, included boolean not null default true);
create table if not exists public.waitlist (id uuid primary key default gen_random_uuid(), email text,
  full_name text, status text default 'pending', metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now());
alter table public.community_posts add column if not exists post_type text;
alter table public.community_posts add column if not exists moderation_hidden_at timestamptz;
alter table public.community_posts add column if not exists updated_at timestamptz default now();
`;
/* The migrations that created the score tables and views, applied before the rest. */
export const PUBLIC_DATA_BASE = [
  '20260419120000_empire_scores_backbone.sql',
  '20260419120200_empire_scores_views.sql',
];

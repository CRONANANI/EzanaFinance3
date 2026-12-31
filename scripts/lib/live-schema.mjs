/* The migrations the access-rule suites apply, and tables that exist only in the live database,
   with the policies they had there before those migrations. Shared by check-rls.mjs and
   check-sonar-portfolio-db.mjs. */
import { readdirSync } from 'node:fs';
import path from 'node:path';

export const MIG_DIR = new URL('../../supabase/migrations/', import.meta.url).pathname;
export const MIGRATIONS = readdirSync(MIG_DIR)
  .filter(
    (f) =>
      f >= '20261025150000' &&
      f.endsWith('.sql') &&
      !f.includes('concurrent') &&
      !f.includes('live_only') /* a catalog copy of live tables; needs the whole live schema */,
  )
  .sort()
  .map((f) => path.join(MIG_DIR, f));

/* Tables outside the shared stub, with the policies they have live. */
export const LIVE_P1 = `
alter table public.waitlist enable row level security;
create policy "Allow authenticated to view" on public.waitlist for select to authenticated using (true);
create policy "Allow public inserts" on public.waitlist for insert with check (true);
create table public.echo_writer_applications (id uuid primary key default gen_random_uuid(), user_id uuid, status text default 'pending');
alter table public.echo_writer_applications enable row level security;
create policy "Users see own application" on public.echo_writer_applications for all using (auth.uid() = user_id);
create table public.echo_articles (id uuid primary key default gen_random_uuid(), author_id uuid, title text,
  article_status text default 'draft', is_featured boolean not null default false);
alter table public.echo_articles enable row level security;
create policy "Anyone can read published articles" on public.echo_articles for select using (article_status = 'published');
create policy "Authors manage own articles" on public.echo_articles for all using (auth.uid() = author_id);
create table public.lobbying_client_tickers (client_name text primary key, ticker text not null, exchange text,
  company_label text, verified boolean not null default true, match_method text, source text,
  created_at timestamptz not null default now());
alter table public.lobbying_client_tickers enable row level security;
create policy "public read lct" on public.lobbying_client_tickers for select using (true);
revoke insert, update, delete on public.lobbying_client_tickers from anon, authenticated;
grant select on public.lobbying_client_tickers to anon, authenticated;
create table public.industry_companies (id uuid primary key default gen_random_uuid(), company_name text, ticker text);
create table public.industry_facilities (id uuid primary key default gen_random_uuid());
create table public.industry_metrics (id uuid primary key default gen_random_uuid());
create table public.industry_risks (id uuid primary key default gen_random_uuid());
create table if not exists public.sec_fundamentals (id bigint generated always as identity primary key,
  ticker text, cik text, entity_name text);
${['plaid_accounts', 'plaid_holdings', 'plaid_transactions']
  .map(
    (
      t,
    ) => `create table public.${t} (id uuid primary key default gen_random_uuid(), user_id uuid, amount numeric);
alter table public.${t} enable row level security;
create policy "Users see own ${t}" on public.${t} for all using (auth.uid() = user_id);`,
  )
  .join('\n')}
`;

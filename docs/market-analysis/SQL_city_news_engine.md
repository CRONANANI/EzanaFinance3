# SQL: City News Engine and City Subscriptions (Dec 4 2026)

Paste into the Supabase SQL editor for project `jhdzpadfzrhiekcfgtai`. It is the same as `supabase/migrations/20261204090000_market_city_news.sql`. It is idempotent, so running it again is safe. It creates four tables with RLS and one retention function, and changes no existing table.

```sql
-- ════════════════════════════════════════════════════════════════════════════
-- Market Analysis city news engine and city subscriptions (Dec 4 2026)
--
--   market_city_news_articles        normalized article metadata (headline, link, publisher,
--                                    publication time). Only articles that matched at least one
--                                    city are kept, for 30 days. No article bodies.
--   market_city_news_matches         article x city, with the relationship (city / company /
--                                    regional), topic, score and the evidence behind it.
--   market_city_news_provider_state  per-provider quota use, rotation cursor and health.
--   market_city_subscriptions        a user's followed cities (user-owned, RLS).
--
-- Separate from public.news_articles_cache on purpose: that table's region / topic columns are
-- NOT NULL and owned by the Massive poller, and it is evicted after 14 days. The engine reads
-- it as a source and stores only the city-matched subset here, keyed by a hash of the
-- canonical URL, so the same story is never stored twice.
-- Idempotent: safe to run more than once.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.market_city_news_articles (
  id                  text primary key,                 -- sha1(canonical_url), 32 hex
  canonical_url       text not null unique,
  original_source_url text not null,
  title               text not null,
  description         text,
  publisher           text,
  publisher_url       text,
  published_at        timestamptz,                      -- publisher's time; null when unknown
  seen_at             timestamptz,                      -- first indexed by GDELT (not publication)
  discovered_at       timestamptz not null default now(),-- first ingested by Ezana
  source_provider     text not null,
  provider_ids        jsonb not null default '{}'::jsonb,
  language            text,
  image_url           text,
  tickers             text[] not null default '{}',
  financial_topics    text[] not null default '{}',
  source_rights       text,
  official            boolean not null default false,
  updated_at          timestamptz not null default now(),
  constraint mcna_url_https check (canonical_url like 'https://%')
);

create index if not exists idx_mcna_time
  on public.market_city_news_articles (coalesce(published_at, seen_at, discovered_at) desc);
create index if not exists idx_mcna_discovered on public.market_city_news_articles (discovered_at desc);

create table if not exists public.market_city_news_matches (
  article_id          text not null references public.market_city_news_articles (id) on delete cascade,
  city_id             text not null,
  relationship        text not null check (relationship in ('city', 'company', 'regional')),
  topic               text not null check (topic in ('markets', 'central-banks', 'economy', 'companies', 'regulation')),
  topics              text[] not null default '{}',
  score               smallint not null check (score between 0 and 100),
  evidence            jsonb not null default '[]'::jsonb,
  reason              text,
  classifier_version  text not null,
  article_time        timestamptz,                      -- copy of coalesce(published_at, seen_at)
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (article_id, city_id)
);

create index if not exists idx_mcnm_city_time
  on public.market_city_news_matches (city_id, article_time desc);
create index if not exists idx_mcnm_city_rel
  on public.market_city_news_matches (city_id, relationship, score desc);
create index if not exists idx_mcnm_created on public.market_city_news_matches (created_at desc);

create table if not exists public.market_city_news_provider_state (
  provider              text primary key,               -- gdelt | marketaux | finnhub | rss:<id> | news_cache
  day                   date not null default current_date,
  calls_today           integer not null default 0,
  cursor                integer not null default 0,
  last_run_at           timestamptz,
  last_success_at       timestamptz,
  last_error            text,
  last_error_at         timestamptz,
  last_count            integer not null default 0,
  consecutive_failures  integer not null default 0,
  updated_at            timestamptz not null default now()
);

create table if not exists public.market_city_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  city_id         text not null,
  enabled         boolean not null default true,
  topics          text[] not null default '{all}',
  frequency       text not null default 'daily' check (frequency in ('breaking', 'daily', 'weekly')),
  channels        text[] not null default '{in_app}',
  last_digest_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, city_id),
  constraint mcs_topics_valid check (
    topics <@ array['all', 'markets', 'central-banks', 'economy', 'companies', 'regulation']::text[]
    and cardinality(topics) >= 1
  ),
  constraint mcs_channels_valid check (
    channels <@ array['in_app', 'push', 'email']::text[] and cardinality(channels) >= 1
  ),
  constraint mcs_city_id_format check (city_id ~ '^[a-z]+(-[a-z]+)*$')
);

create index if not exists idx_mcs_city on public.market_city_subscriptions (city_id) where enabled;
create index if not exists idx_mcs_user on public.market_city_subscriptions (user_id);

-- ── RLS ────────────────────────────────────────────────────────────────────
alter table public.market_city_news_articles       enable row level security;
alter table public.market_city_news_matches        enable row level security;
alter table public.market_city_news_provider_state enable row level security;
alter table public.market_city_subscriptions       enable row level security;

-- News metadata is readable by signed-in users; only the service role writes it.
drop policy if exists "mcna read" on public.market_city_news_articles;
create policy "mcna read" on public.market_city_news_articles
  for select to authenticated using (true);

drop policy if exists "mcnm read" on public.market_city_news_matches;
create policy "mcnm read" on public.market_city_news_matches
  for select to authenticated using (true);

-- Provider state: service role only (no client policy).

-- Subscriptions: a user sees and changes only their own rows.
drop policy if exists "mcs select own" on public.market_city_subscriptions;
create policy "mcs select own" on public.market_city_subscriptions
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "mcs insert own" on public.market_city_subscriptions;
create policy "mcs insert own" on public.market_city_subscriptions
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "mcs update own" on public.market_city_subscriptions;
create policy "mcs update own" on public.market_city_subscriptions
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "mcs delete own" on public.market_city_subscriptions;
create policy "mcs delete own" on public.market_city_subscriptions
  for delete to authenticated using (user_id = auth.uid());

-- ── Retention: matched articles older than 30 days go (matches cascade). ──
create or replace function public.evict_old_city_news() returns integer
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  delete from public.market_city_news_articles
   where coalesce(published_at, seen_at, discovered_at) < now() - interval '30 days';
  get diagnostics v = row_count;
  return v;
end $$;

revoke all on function public.evict_old_city_news() from public, anon, authenticated;
```

## Check after running

```sql
select table_name, (select relrowsecurity from pg_class where relname = table_name) as rls
from information_schema.tables
where table_schema = 'public' and table_name like 'market_city_%'
order by 1;
```

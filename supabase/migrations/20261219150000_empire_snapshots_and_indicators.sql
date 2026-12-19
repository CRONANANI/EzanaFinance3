-- =============================================================================
-- Global Power Rankings, phase 1B + 2 (Dec 19, 2026)
--
-- 1. Versioned, published snapshots (the publication boundary).
--    Before: every reader read country_dimension_scores_mat directly. The
--    matview was refreshed only after a complete sync run, but a "complete"
--    bounded backfill run (one year window), a registry change or newly added
--    territories could still change what readers saw before the data was
--    validated, and nothing recorded which data a page was showing.
--    Now: the matview is a staging area. A snapshot is COPIED out of it
--    (empire_stage_snapshot), validated (coverage and integrity gates in
--    src/lib/empire/snapshot-publish.js), and only then published
--    (empire_publish_snapshot) in one transaction that supersedes the previous
--    one. Readers resolve the published snapshot id once and read its rows, so
--    a reader never mixes two snapshots, and a staged or rejected snapshot is
--    never visible. Superseded snapshots are kept (the newest two) so a reader
--    that resolved the old id mid-publish still reads complete data and a bad
--    publish can be rolled back with empire_publish_snapshot(<old id>).
--
-- 2. A versioned dimension set for eligibility (dimension-set-v1). The composite
--    denominator used to be "dimensions with any data this year", so when a
--    dimension had no data in a year the bar dropped and more countries
--    qualified. empire_year_coverage() counts eligibility against a fixed set.
--
-- 3. Expected Growth is renamed Real Economic Growth (approved): it is
--    historical real GDP growth, not a forecast. The id stays expected_growth.
--
-- 4. Shared country indicator store (country_indicator_series,
--    country_indicator_observations, country_indicator_revisions) for
--    indicators that are NOT composite inputs: the Worldwide Governance
--    Indicators first, in shadow mode. Nothing here feeds
--    country_dimension_scores; dimension_metric_map is not touched.
--
-- Security: every new table has RLS on and no policy, like country_scores_raw:
-- only the server (service role) reads them. New functions are granted to
-- service_role only. No private data.
--
-- Idempotent: if not exists / create or replace / on conflict throughout.
-- Rollback: drop the new objects; nothing existing is altered except the
-- expected_growth display name and description.
-- =============================================================================

-- ─── 1. Snapshots ───────────────────────────────────────────────────────────
create table if not exists public.empire_snapshots (
  id                  bigserial primary key,
  status              text not null default 'staged'
                      check (status in ('staged', 'published', 'superseded', 'rejected')),
  observation_year    integer not null,
  methodology_version text not null,
  year_policy         text not null,
  dimension_set       text[] not null,
  dimension_set_version text not null,
  source_vintage      jsonb not null default '{}'::jsonb,
  universe            jsonb not null default '{}'::jsonb,
  integrity           jsonb not null default '{}'::jsonb,
  validation          jsonb,
  notes               text,
  created_at          timestamptz not null default now(),
  published_at        timestamptz,
  superseded_at       timestamptz
);
create unique index if not exists empire_snapshots_one_published
  on public.empire_snapshots ((true)) where status = 'published';
create index if not exists empire_snapshots_status_idx
  on public.empire_snapshots (status, created_at desc);

create table if not exists public.empire_snapshot_scores (
  snapshot_id          bigint not null references public.empire_snapshots(id) on delete cascade,
  country_iso3         character(3) not null,
  dimension_id         text not null,
  year                 integer not null,
  score                numeric,
  contributing_metrics integer,
  primary key (snapshot_id, year, country_iso3, dimension_id)
);
create index if not exists empire_snapshot_scores_country_idx
  on public.empire_snapshot_scores (snapshot_id, country_iso3, year);

alter table public.empire_snapshots enable row level security;
alter table public.empire_snapshot_scores enable row level security;
revoke all on public.empire_snapshots, public.empire_snapshot_scores from anon, authenticated;

comment on table public.empire_snapshots is
  'Global Power Rankings snapshots. Exactly one is published; readers resolve it once and read empire_snapshot_scores by id. Staged/rejected snapshots are never shown.';

-- Copy the current matview into a new staged snapshot. Returns its id and
-- integrity counts. The caller refreshes the matview first.
create or replace function public.empire_stage_snapshot(
  p_observation_year integer,
  p_methodology_version text,
  p_year_policy text,
  p_dimension_set text[],
  p_dimension_set_version text,
  p_source_vintage jsonb default '{}'::jsonb,
  p_universe jsonb default '{}'::jsonb,
  p_notes text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_rows bigint;
  v_out_of_range bigint;
  v_null bigint;
  v_years int;
begin
  insert into empire_snapshots (observation_year, methodology_version, year_policy,
    dimension_set, dimension_set_version, source_vintage, universe, notes)
  values (p_observation_year, p_methodology_version, p_year_policy,
    p_dimension_set, p_dimension_set_version, coalesce(p_source_vintage, '{}'::jsonb),
    coalesce(p_universe, '{}'::jsonb), p_notes)
  returning id into v_id;

  insert into empire_snapshot_scores (snapshot_id, country_iso3, dimension_id, year, score, contributing_metrics)
  select v_id, m.country_iso3, m.dimension_id, m.year, m.score, m.contributing_metrics
    from country_dimension_scores_mat m;

  select count(*),
         count(*) filter (where score < 0 or score > 100),
         count(*) filter (where score is null),
         count(distinct year)
    into v_rows, v_out_of_range, v_null, v_years
    from empire_snapshot_scores where snapshot_id = v_id;

  update empire_snapshots
     set integrity = jsonb_build_object('score_rows', v_rows, 'out_of_range', v_out_of_range,
                                        'null_scores', v_null, 'years', v_years)
   where id = v_id;

  return jsonb_build_object('id', v_id, 'score_rows', v_rows, 'out_of_range', v_out_of_range,
                            'null_scores', v_null, 'years', v_years);
end;
$$;

-- Publish a staged (or roll back to a superseded) snapshot in one transaction.
create or replace function public.empire_publish_snapshot(p_id bigint, p_validation jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_integrity jsonb;
  v_previous bigint;
begin
  select status, integrity into v_status, v_integrity from empire_snapshots where id = p_id for update;
  if v_status is null then
    raise exception 'snapshot % not found', p_id;
  end if;
  if v_status not in ('staged', 'superseded') then
    raise exception 'snapshot % is %, only staged or superseded snapshots can be published', p_id, v_status;
  end if;
  if coalesce((v_integrity->>'score_rows')::bigint, 0) = 0
     or coalesce((v_integrity->>'out_of_range')::bigint, 0) > 0 then
    raise exception 'snapshot % failed integrity: %', p_id, v_integrity;
  end if;

  select id into v_previous from empire_snapshots where status = 'published' for update;
  update empire_snapshots set status = 'superseded', superseded_at = now()
   where status = 'published';
  update empire_snapshots
     set status = 'published', published_at = now(), superseded_at = null,
         validation = coalesce(p_validation, '{}'::jsonb)
   where id = p_id;

  -- Keep the published snapshot and the two newest superseded ones; drop
  -- staged/rejected snapshots older than 7 days.
  delete from empire_snapshots
   where id in (select id from empire_snapshots where status = 'superseded'
                 order by superseded_at desc nulls last offset 2);
  delete from empire_snapshots
   where status in ('staged', 'rejected') and created_at < now() - interval '7 days';

  return jsonb_build_object('published', p_id, 'previous', v_previous);
end;
$$;

create or replace function public.empire_reject_snapshot(p_id bigint, p_validation jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update empire_snapshots set status = 'rejected', validation = p_validation
   where id = p_id and status = 'staged';
$$;

-- ─── 2. Year coverage against a fixed dimension set ─────────────────────────
-- p_snapshot null = the staging matview; else the rows of that snapshot.
create or replace function public.empire_year_coverage(
  p_dims text[],
  p_min_dims integer,
  p_snapshot bigint default null,
  p_years integer default 15
) returns table (
  year integer,
  dims_live integer,
  countries_scored integer,
  eligible_all integer,
  eligible_sovereign integer,
  score_rows integer
)
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select m.year, m.country_iso3, m.dimension_id
      from country_dimension_scores_mat m
     where p_snapshot is null and m.score is not null and m.dimension_id = any(p_dims)
    union all
    select x.year, x.country_iso3, x.dimension_id
      from empire_snapshot_scores x
     where p_snapshot is not null and x.snapshot_id = p_snapshot
       and x.score is not null and x.dimension_id = any(p_dims)
  ),
  recent as (
    select distinct s.year from s order by s.year desc limit greatest(p_years, 1)
  ),
  per_country as (
    select s.year, s.country_iso3, count(distinct s.dimension_id) as dims
      from s join recent using (year)
     group by s.year, s.country_iso3
  ),
  live as (
    select s.year, count(distinct s.dimension_id) as dims_live
      from s join recent using (year) group by s.year
  )
  select pc.year,
         l.dims_live::int,
         count(*)::int,
         count(*) filter (where pc.dims >= p_min_dims and coalesce(c.entity_type, 'sovereign') <> 'regional_aggregate')::int,
         count(*) filter (where pc.dims >= p_min_dims and c.sovereign_ranking is true)::int,
         sum(pc.dims)::int
    from per_country pc
    join live l on l.year = pc.year
    left join empire_countries c on c.code = pc.country_iso3
   group by pc.year, l.dims_live
   order by pc.year desc;
$$;

revoke all on function public.empire_stage_snapshot(integer, text, text, text[], text, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.empire_publish_snapshot(bigint, jsonb) from public, anon, authenticated;
revoke all on function public.empire_reject_snapshot(bigint, jsonb) from public, anon, authenticated;
revoke all on function public.empire_year_coverage(text[], integer, bigint, integer) from public, anon, authenticated;
grant execute on function public.empire_stage_snapshot(integer, text, text, text[], text, jsonb, jsonb, text) to service_role;
grant execute on function public.empire_publish_snapshot(bigint, jsonb) to service_role;
grant execute on function public.empire_reject_snapshot(bigint, jsonb) to service_role;
grant execute on function public.empire_year_coverage(text[], integer, bigint, integer) to service_role;

-- The phase 1 coverage view and candidates RPC were readable by anon. They hold
-- only public scores, but nothing reads them from the browser: server only.
revoke all on public.empire_country_coverage from anon, authenticated;
revoke execute on function public.empire_snapshot_candidates(integer) from anon, authenticated;

-- ─── 3. Real Economic Growth ────────────────────────────────────────────────
update public.empire_dimensions
   set name = 'Real Economic Growth',
       description = 'Historical annual real GDP growth (World Bank NY.GDP.MKTP.KD.ZG). Not a forecast.'
 where id = 'expected_growth';

-- ─── 4. Shared country indicator store (non-composite indicators) ──────────
create table if not exists public.country_indicator_series (
  indicator_id        text primary key,
  provider            text not null,
  provider_series_id  text,
  provider_database   text,
  name                text not null,
  concept             text,
  unit                text,
  scale               text,
  higher_is_better    boolean,
  license             text not null,
  license_url         text,
  attribution         text not null,
  source_release      text,
  status              text not null default 'shadow'
                      check (status in ('shadow', 'active', 'unavailable', 'retired')),
  last_checked_at     timestamptz,
  last_result         jsonb,
  created_at          timestamptz not null default now()
);

create table if not exists public.country_indicator_observations (
  country_iso3        character(3) not null references public.empire_countries(code) on delete cascade,
  indicator_id        text not null references public.country_indicator_series(indicator_id) on delete cascade,
  year                integer not null,
  value               numeric not null,
  std_error           numeric,
  n_sources           integer,
  lower_bound         numeric,
  upper_bound         numeric,
  provider_entity_id  text,
  source_release      text,
  fetched_at          timestamptz not null default now(),
  primary key (country_iso3, indicator_id, year)
);
create index if not exists country_indicator_observations_ind_year_idx
  on public.country_indicator_observations (indicator_id, year);

-- A provider revision (same country, indicator, year, different value) keeps
-- the previous value here instead of overwriting it silently.
create table if not exists public.country_indicator_revisions (
  id                  bigserial primary key,
  country_iso3        character(3) not null,
  indicator_id        text not null,
  year                integer not null,
  previous_value      numeric,
  new_value           numeric,
  previous_release    text,
  new_release         text,
  revised_at          timestamptz not null default now()
);
create index if not exists country_indicator_revisions_key_idx
  on public.country_indicator_revisions (indicator_id, country_iso3, year);

create or replace function public.country_indicator_log_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.value is distinct from old.value then
    insert into country_indicator_revisions (country_iso3, indicator_id, year,
      previous_value, new_value, previous_release, new_release)
    values (old.country_iso3, old.indicator_id, old.year, old.value, new.value,
      old.source_release, new.source_release);
  end if;
  return new;
end;
$$;

drop trigger if exists country_indicator_observations_revision on public.country_indicator_observations;
create trigger country_indicator_observations_revision
  before update on public.country_indicator_observations
  for each row execute function public.country_indicator_log_revision();

alter table public.country_indicator_series enable row level security;
alter table public.country_indicator_observations enable row level security;
alter table public.country_indicator_revisions enable row level security;
revoke all on public.country_indicator_series, public.country_indicator_observations,
  public.country_indicator_revisions from anon, authenticated;

-- The six Worldwide Governance Indicators (2025 revision series codes on the
-- World Bank API). Licence verified Dec 19, 2026: World Bank Data Catalog
-- dataset 0038026, Creative Commons Attribution 4.0. Shadow status: stored and
-- served, NOT mapped into any composite dimension.
insert into public.country_indicator_series
  (indicator_id, provider, provider_series_id, provider_database, name, concept, unit, scale,
   higher_is_better, license, license_url, attribution, status)
values
  ('wgi_va_est', 'world_bank_wgi', 'GOV_WGI_VA_EST', 'Worldwide Governance Indicators',
   'Voice and Accountability', 'Perceptions of citizens'' ability to participate in selecting their government, and of freedom of expression, association and media.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_pv_est', 'world_bank_wgi', 'GOV_WGI_PV_EST', 'Worldwide Governance Indicators',
   'Political Stability and Absence of Violence/Terrorism', 'Perceptions of the likelihood of political instability or politically motivated violence. Not a count of conflict events or fatalities.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_ge_est', 'world_bank_wgi', 'GOV_WGI_GE_EST', 'Worldwide Governance Indicators',
   'Government Effectiveness', 'Perceptions of the quality of public services, the civil service, policy formulation and implementation, and government credibility.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_rq_est', 'world_bank_wgi', 'GOV_WGI_RQ_EST', 'Worldwide Governance Indicators',
   'Regulatory Quality', 'Perceptions of the government''s ability to formulate and implement sound policies and regulations that permit and promote private-sector development.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_rl_est', 'world_bank_wgi', 'GOV_WGI_RL_EST', 'Worldwide Governance Indicators',
   'Rule of Law', 'Perceptions of the extent to which agents respect the rules of society: contract enforcement, property rights, police, courts, crime and violence.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_cc_est', 'world_bank_wgi', 'GOV_WGI_CC_EST', 'Worldwide Governance Indicators',
   'Control of Corruption', 'Perceptions of the extent to which public power is exercised for private gain, including state capture.',
   'governance estimate', 'standard normal units, approx. -2.5 to 2.5', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_va_sc', 'world_bank_wgi', 'GOV_WGI_VA_SC', 'Worldwide Governance Indicators',
   'Voice and Accountability (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_va_est. Never used alongside the estimate as an independent input.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_pv_sc', 'world_bank_wgi', 'GOV_WGI_PV_SC', 'Worldwide Governance Indicators',
   'Political Stability (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_pv_est.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_ge_sc', 'world_bank_wgi', 'GOV_WGI_GE_SC', 'Worldwide Governance Indicators',
   'Government Effectiveness (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_ge_est.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_rq_sc', 'world_bank_wgi', 'GOV_WGI_RQ_SC', 'Worldwide Governance Indicators',
   'Regulatory Quality (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_rq_est.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_rl_sc', 'world_bank_wgi', 'GOV_WGI_RL_SC', 'Worldwide Governance Indicators',
   'Rule of Law (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_rl_est.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow'),
  ('wgi_cc_sc', 'world_bank_wgi', 'GOV_WGI_CC_SC', 'Worldwide Governance Indicators',
   'Control of Corruption (0-100 score)', 'Absolute 0-100 score of the same concept as wgi_cc_est.',
   'governance score', '0-100, anchored to fixed reference points', true,
   'CC BY 4.0', 'https://datacatalog.worldbank.org/search/dataset/0038026',
   'Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0', 'shadow')
on conflict (indicator_id) do update set
  provider_series_id = excluded.provider_series_id,
  name = excluded.name,
  concept = excluded.concept,
  unit = excluded.unit,
  scale = excluded.scale,
  license = excluded.license,
  license_url = excluded.license_url,
  attribution = excluded.attribution;

-- ─── 5. Seed the last-known-good snapshot from today's production scores ────
-- Records what production shows now (coverage policy, 11-dimension set) as
-- snapshot #1 so readers switch to snapshots with no visible change. Skipped
-- if a snapshot is already published.
do $$
declare
  v_set text[] := array['economic_output','expected_growth','debt_burden','trade','education',
    'innovation_technology','infrastructure','military_strength','wealth_gaps','cost_competition',
    'resource_efficiency'];
  v_year int;
  v_stage jsonb;
  v_vintage jsonb;
begin
  if exists (select 1 from empire_snapshots where status = 'published') then
    return;
  end if;
  if not exists (select 1 from country_dimension_scores_mat) then
    return;
  end if;

  -- coverage-v2: newest year whose sovereign eligible count (>= 8 of the 11
  -- set dimensions) is at least 90% of the best year in the last 12.
  with cov as (select * from empire_year_coverage(v_set, 8, null, 12)),
       best as (select max(eligible_sovereign) m from cov)
  select c.year into v_year
    from cov c, best b
   where b.m > 0 and c.eligible_sovereign >= ceil(b.m * 0.9)
   order by c.year desc limit 1;
  if v_year is null then return; end if;

  select jsonb_build_object('world_bank', jsonb_build_object(
           'last_fetched_at', max(fetched_at), 'observations', count(*)))
    into v_vintage from country_scores_raw where source <> 'placeholder';

  v_stage := empire_stage_snapshot(v_year, 'empire-v1.2', 'coverage-v2', v_set,
    'dimension-set-v1', v_vintage,
    jsonb_build_object('registered', (select count(*) from empire_countries where entity_type <> 'regional_aggregate')),
    'Seeded by migration 20261219150000 from the production matview (last-known-good).');
  perform empire_publish_snapshot((v_stage->>'id')::bigint,
    jsonb_build_object('seed', true, 'note', 'last-known-good production scores at migration time'));
end;
$$;

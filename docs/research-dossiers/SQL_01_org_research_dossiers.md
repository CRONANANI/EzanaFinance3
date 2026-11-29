# SQL 01: Research Dossiers (org Research Library + Quant Lab)

Run once in the Supabase SQL Editor (project `jhdzpadfzrhiekcfgtai`). Additive and idempotent: it creates new tables, functions, triggers and the private `org-dossiers` bucket, and changes no existing table. Same content as `supabase/migrations/20261201090000_org_research_dossiers.sql`.

After running, check Database > Advisors for new warnings.

```sql
-- Research Dossiers (Nov 2026): organized investment research packages.
--
-- A dossier groups the deliverables for one company, sector, pitch, thesis,
-- position or assignment (deck, DCF, comps, sensitivity, memo, risk review,
-- Sonar report, Research Library note) and carries its own lifecycle,
-- reviewer, visibility and approval snapshot.
--
-- What it reuses instead of duplicating:
--   * Supabase Storage, in a NEW private bucket org-dossiers (see the end
--     of this file for why org-uploads is not used);
--   * org_research_notes and org_sonar_reports, referenced by id (a dossier
--     deliverable can point at an existing document instead of a copy);
--   * org_pitches, org_meetings and org_assignments, referenced by id;
--   * auth_org_ids / auth_team_ids / auth_manager_org_ids /
--     auth_executive_org_ids / auth_member_ids (the RLS helpers);
--   * org_audit_log and org_direct_messages (written by the server).
--
-- Trust model: clients only SELECT (row policies below). Every write goes
-- through /api/org/dossiers/*, which checks membership and permissions on the
-- server and writes with the service role (src/lib/org-dossiers-server.js).
-- No insert, update or delete policy exists, so a member cannot approve,
-- re-scope or re-assign a dossier by calling PostgREST directly.
--
-- Revision snapshots and deliverable file versions are append-only: a trigger
-- refuses updates, so an approved revision can never be rewritten.
--
-- One platform, two ownership contexts (Quant Lab, Nov 2026):
--   scope = 'org'      : governed by an organization (org_id set), visible
--                        under that org's membership rules below;
--   scope = 'personal' : owned by one user (org_id null), visible only to
--                        that user. Quant Lab uses this for personal research.
-- workspace = 'research' (Research Library) or 'quant' (Quant Lab). A quant
-- dossier links to the owner's real quant_strategies / quant_backtest_runs /
-- quant_validation_runs rows by id and freezes the run facts it was given
-- (provenance jsonb) at attach time; it never derives or invents metrics.
-- Sharing a personal dossier with an organization is an explicit server
-- action that creates an org-scope COPY (shared_from_dossier_id); the
-- personal original is never exposed or transferred.
--
-- Additive and idempotent. Guarded with to_regclass so the RLS test harness
-- (which has no org tables) replays it cleanly. Written for review: apply it
-- in the Supabase SQL Editor; it is not applied automatically.

do $migration$
begin
  if to_regclass('public.organizations') is null
     or to_regclass('public.org_members') is null
     or to_regclass('public.org_teams') is null
     or to_regclass('public.org_pitches') is null
     or to_regclass('public.org_meetings') is null
     or to_regclass('public.org_research_notes') is null then
    raise notice 'org_research_dossiers: the tables it builds on are not present here; skipped.';
    return;
  end if;
  execute $sql$

-- ── 1. Dossiers ─────────────────────────────────────────────────────────────
create table if not exists public.org_research_dossiers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations(id) on delete cascade,
  scope text not null default 'org' check (scope in ('org', 'personal')),
  workspace text not null default 'research' check (workspace in ('research', 'quant')),
  team_id uuid references public.org_teams(id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  description text check (description is null or char_length(description) <= 4000),
  dossier_type text not null default 'company_research' check (dossier_type in (
    'investment_pitch', 'sector_research', 'company_research', 'valuation_package',
    'portfolio_review', 'ic_package', 'assignment_submission'
  )),
  sector text,
  tickers text[] not null default '{}',
  created_by uuid not null references auth.users(id) on delete cascade,
  owner_member_id uuid references public.org_members(id) on delete set null,
  responsible_pm_member_id uuid references public.org_members(id) on delete set null,
  reviewer_member_id uuid references public.org_members(id) on delete set null,
  status text not null default 'draft' check (status in (
    'draft', 'in_progress', 'ready_for_review', 'under_review',
    'revisions_requested', 'approved', 'archived'
  )),
  visibility text not null default 'team' check (visibility in (
    'private', 'collaborators', 'team', 'reviewers', 'executives', 'org'
  )),
  revision integer not null default 1 check (revision >= 1),
  snapshot_revision integer,            -- last revision frozen in org_dossier_revisions
  approved_revision integer,            -- the revision an approval applies to
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz,
  pitch_id uuid references public.org_pitches(id) on delete set null,
  meeting_id uuid references public.org_meetings(id) on delete set null,
  assignment_ids uuid[] not null default '{}',
  quant_category text check (quant_category is null or quant_category in (
    'strategy_research', 'backtest_report', 'factor_research', 'risk_study',
    'statistical_arbitrage', 'portfolio_optimization'
  )),
  asset_class text,
  methodology text check (methodology is null or char_length(methodology) <= 200),
  strategy_id uuid,                      -- the owner's quant_strategies row (checked by the API)
  shared_from_dossier_id uuid references public.org_research_dossiers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check ((scope = 'org' and org_id is not null) or (scope = 'personal' and org_id is null)),
  check (scope = 'org' or (visibility = 'private' and team_id is null and pitch_id is null
                            and meeting_id is null and reviewer_member_id is null))
);
create index if not exists org_research_dossiers_personal_idx
  on public.org_research_dossiers (created_by, updated_at desc) where scope = 'personal';
create index if not exists org_research_dossiers_strategy_idx
  on public.org_research_dossiers (strategy_id) where strategy_id is not null;
create index if not exists org_research_dossiers_org_idx
  on public.org_research_dossiers (org_id, updated_at desc);
create index if not exists org_research_dossiers_team_idx
  on public.org_research_dossiers (org_id, team_id);
create index if not exists org_research_dossiers_pitch_idx
  on public.org_research_dossiers (pitch_id) where pitch_id is not null;
create index if not exists org_research_dossiers_meeting_idx
  on public.org_research_dossiers (meeting_id) where meeting_id is not null;
create index if not exists org_research_dossiers_tickers_idx
  on public.org_research_dossiers using gin (tickers);
create index if not exists org_research_dossiers_assignments_idx
  on public.org_research_dossiers using gin (assignment_ids);

-- ── 2. Members (contributors, reviewers, named viewers) ─────────────────────
create table if not exists public.org_dossier_members (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  member_id uuid not null references public.org_members(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_role text not null default 'contributor'
    check (member_role in ('contributor', 'reviewer', 'viewer')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (dossier_id, member_id)
);
create index if not exists org_dossier_members_user_idx
  on public.org_dossier_members (user_id, dossier_id);

-- ── 3. Deliverables (the manifest) ──────────────────────────────────────────
create table if not exists public.org_dossier_deliverables (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  deliverable_type text not null default 'other' check (deliverable_type in (
    'pitch_presentation', 'investment_thesis', 'dcf_model', 'comparable_companies',
    'precedent_transactions', 'sensitivity_analysis', 'financial_forecast',
    'investment_memorandum', 'industry_report', 'risk_assessment',
    'supporting_documentation', 'sonar_research',
    'strategy_methodology', 'quantitative_model', 'backtest_report', 'factor_exposure',
    'parameter_optimization', 'portfolio_optimization', 'risk_attribution', 'stress_test',
    'monte_carlo', 'statistical_analysis', 'data_summary', 'execution_assumptions',
    'transaction_cost_analysis', 'research_memo', 'python_notebook', 'dataset',
    'other'
  )),
  description text check (description is null or char_length(description) <= 2000),
  source_kind text not null check (source_kind in (
    'file', 'research_note', 'sonar_report', 'backtest_run', 'validation_run', 'strategy_version'
  )),
  storage_path text,
  research_note_id uuid references public.org_research_notes(id) on delete set null,
  sonar_report_id uuid,
  quant_ref_id uuid,                     -- quant_backtest_runs / quant_validation_runs / quant_strategy_versions id
  provenance jsonb,                      -- run facts frozen at attach time, exactly as stored
  mime_type text,
  original_filename text,
  file_size bigint,
  version integer not null default 1 check (version >= 1),
  contributor_user_id uuid references auth.users(id) on delete set null,
  completion_status text not null default 'uploaded'
    check (completion_status in ('uploaded', 'complete')),
  review_status text not null default 'not_reviewed'
    check (review_status in ('not_reviewed', 'changes_requested', 'reviewed', 'approved')),
  sort_order integer not null default 0,
  visibility text not null default 'inherit' check (visibility in ('inherit', 'restricted')),
  requirement_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (
    (source_kind = 'file' and storage_path is not null)
    or (source_kind = 'research_note' and research_note_id is not null)
    or (source_kind = 'sonar_report' and sonar_report_id is not null)
    or (source_kind in ('backtest_run', 'validation_run', 'strategy_version') and quant_ref_id is not null)
  )
);
create index if not exists org_dossier_deliverables_dossier_idx
  on public.org_dossier_deliverables (dossier_id, sort_order);

-- ── 4. Deliverable file versions (append-only history) ──────────────────────
create table if not exists public.org_dossier_deliverable_versions (
  id uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null references public.org_dossier_deliverables(id) on delete cascade,
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  version integer not null,
  storage_path text not null,
  original_filename text,
  mime_type text,
  file_size bigint,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (deliverable_id, version)
);

-- ── 5. Revision snapshots (append-only; approvals point at one) ─────────────
create table if not exists public.org_dossier_revisions (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  revision integer not null,
  manifest jsonb not null default '[]'::jsonb,   -- [{deliverable_id, title, type, version, ...}]
  reason text not null check (reason in ('submitted', 'approved')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (dossier_id, revision, reason)
);

-- ── 6. Reviews and workflow history ─────────────────────────────────────────
create table if not exists public.org_dossier_reviews (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  revision integer not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in (
    'submitted', 'review_started', 'comment', 'changes_requested', 'approved',
    'archived', 'reopened', 'reviewer_assigned'
  )),
  body text check (body is null or char_length(body) <= 4000),
  deliverable_id uuid references public.org_dossier_deliverables(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists org_dossier_reviews_dossier_idx
  on public.org_dossier_reviews (dossier_id, created_at desc);

-- ── 7. Configurable requirement checklists per dossier type ─────────────────
create table if not exists public.org_dossier_requirement_sets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  dossier_type text not null,
  items jsonb not null default '[]'::jsonb,   -- [{key, label, deliverable_type, required}]
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (org_id, dossier_type)
);

-- ── 8. Per-viewer state (last visit, follow) for relevance ──────────────────
create table if not exists public.org_dossier_viewer_state (
  dossier_id uuid not null references public.org_research_dossiers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  last_viewed_at timestamptz,
  followed boolean not null default false,
  primary key (dossier_id, user_id)
);

-- ── Readability (mirrors canReadDossier in src/lib/org-dossiers-model.js) ───
create or replace function public.org_dossier_readable(p_dossier uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.org_research_dossiers d
     where d.id = p_dossier
       and (
         (d.scope = 'personal' and d.created_by = auth.uid())
         or (d.scope = 'org' and d.org_id in (select public.auth_org_ids()) and (
         d.created_by = auth.uid()
         or d.visibility = 'org'
         or d.owner_member_id in (select public.auth_member_ids())
         or d.responsible_pm_member_id in (select public.auth_member_ids())
         or d.reviewer_member_id in (select public.auth_member_ids())
         or exists (select 1 from public.org_dossier_members dm
                     where dm.dossier_id = d.id and dm.user_id = auth.uid())
         or (d.visibility = 'team'
             and (d.org_id in (select public.auth_manager_org_ids())
                  or (d.team_id is not null and d.team_id in (select public.auth_team_ids()))))
         or (d.visibility = 'executives' and d.org_id in (select public.auth_executive_org_ids()))
         ))
       )
  );
$$;
revoke all on function public.org_dossier_readable(uuid) from public;
grant execute on function public.org_dossier_readable(uuid) to authenticated;

-- Restricted deliverables: owner, creator, contributors, reviewers, the
-- responsible PM and executives of the org.
create or replace function public.org_dossier_insider(p_dossier uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.org_research_dossiers d
     where d.id = p_dossier
       and (
         (d.scope = 'personal' and d.created_by = auth.uid())
         or (d.scope = 'org' and d.org_id in (select public.auth_org_ids()) and (
         d.created_by = auth.uid()
         or d.org_id in (select public.auth_executive_org_ids())
         or d.owner_member_id in (select public.auth_member_ids())
         or d.responsible_pm_member_id in (select public.auth_member_ids())
         or d.reviewer_member_id in (select public.auth_member_ids())
         or exists (select 1 from public.org_dossier_members dm
                     where dm.dossier_id = d.id and dm.user_id = auth.uid()
                       and dm.member_role in ('contributor', 'reviewer'))
         ))
       )
  );
$$;
revoke all on function public.org_dossier_insider(uuid) from public;
grant execute on function public.org_dossier_insider(uuid) to authenticated;

-- ── RLS: read-only for clients ──────────────────────────────────────────────
alter table public.org_research_dossiers            enable row level security;
alter table public.org_dossier_members              enable row level security;
alter table public.org_dossier_deliverables         enable row level security;
alter table public.org_dossier_deliverable_versions enable row level security;
alter table public.org_dossier_revisions            enable row level security;
alter table public.org_dossier_reviews              enable row level security;
alter table public.org_dossier_requirement_sets     enable row level security;
alter table public.org_dossier_viewer_state         enable row level security;

drop policy if exists "read dossiers" on public.org_research_dossiers;
create policy "read dossiers" on public.org_research_dossiers for select
  using (public.org_dossier_readable(id));

drop policy if exists "read dossier members" on public.org_dossier_members;
create policy "read dossier members" on public.org_dossier_members for select
  using (public.org_dossier_readable(dossier_id));

drop policy if exists "read dossier deliverables" on public.org_dossier_deliverables;
create policy "read dossier deliverables" on public.org_dossier_deliverables for select
  using (
    public.org_dossier_readable(dossier_id)
    and (visibility = 'inherit' or public.org_dossier_insider(dossier_id))
  );

drop policy if exists "read dossier file versions" on public.org_dossier_deliverable_versions;
create policy "read dossier file versions" on public.org_dossier_deliverable_versions for select
  using (
    exists (select 1 from public.org_dossier_deliverables x
             where x.id = deliverable_id
               and public.org_dossier_readable(x.dossier_id)
               and (x.visibility = 'inherit' or public.org_dossier_insider(x.dossier_id)))
  );

drop policy if exists "read dossier revisions" on public.org_dossier_revisions;
create policy "read dossier revisions" on public.org_dossier_revisions for select
  using (public.org_dossier_readable(dossier_id));

drop policy if exists "read dossier reviews" on public.org_dossier_reviews;
create policy "read dossier reviews" on public.org_dossier_reviews for select
  using (public.org_dossier_readable(dossier_id));

drop policy if exists "read dossier requirement sets" on public.org_dossier_requirement_sets;
create policy "read dossier requirement sets" on public.org_dossier_requirement_sets for select
  using (org_id in (select public.auth_org_ids()));

drop policy if exists "read own dossier viewer state" on public.org_dossier_viewer_state;
create policy "read own dossier viewer state" on public.org_dossier_viewer_state for select
  using (user_id = auth.uid());

-- ── Append-only history ─────────────────────────────────────────────────────
create or replace function public.org_dossier_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Dossier history rows are append-only' using errcode = '42501';
end;
$$;
drop trigger if exists org_dossier_revisions_append_only on public.org_dossier_revisions;
create trigger org_dossier_revisions_append_only
  before update on public.org_dossier_revisions
  for each row execute function public.org_dossier_append_only();
drop trigger if exists org_dossier_file_versions_append_only on public.org_dossier_deliverable_versions;
create trigger org_dossier_file_versions_append_only
  before update on public.org_dossier_deliverable_versions
  for each row execute function public.org_dossier_append_only();

-- ── updated_at ──────────────────────────────────────────────────────────────
create or replace function public.org_dossier_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists org_research_dossiers_touch on public.org_research_dossiers;
create trigger org_research_dossiers_touch
  before update on public.org_research_dossiers
  for each row execute function public.org_dossier_touch();
drop trigger if exists org_dossier_deliverables_touch on public.org_dossier_deliverables;
create trigger org_dossier_deliverables_touch
  before update on public.org_dossier_deliverables
  for each row execute function public.org_dossier_touch();

  $sql$;
end
$migration$;

-- ── Storage: a private bucket with NO client policies ──────────────────────
-- Why not org-uploads: its policies let any active member of the org read,
-- overwrite or delete any object in the org folder directly. Dossier files
-- include restricted deliverables and approved revisions that must never be
-- rewritten, so they live in a bucket only the service role can touch. The
-- API checks the viewer first, then hands out a five-minute signed URL.
do $bucket$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'org_research_dossiers: storage schema not present here; bucket skipped.';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'org-dossiers', 'org-dossiers', false, 26214400,
    array[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/x-ipynb+json'
    ]
  )
  on conflict (id) do nothing;
end
$bucket$;
```

## Verify

```sql
select table_name from information_schema.tables
 where table_schema = 'public' and table_name like 'org_%dossier%' order by 1;
select id, public from storage.buckets where id = 'org-dossiers';
select tablename, policyname, cmd from pg_policies
 where tablename like 'org_%dossier%' order by 1;
```

Every policy listed should be `SELECT`. The bucket row should show `public = false`.

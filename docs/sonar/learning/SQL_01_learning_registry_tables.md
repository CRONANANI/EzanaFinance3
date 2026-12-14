# SQL 01: Sonar Continuous Learning Engine registry tables

Run once in the Supabase SQL editor (project `jhdzpadfzrhiekcfgtai`). Additive and service-role only: RLS on, no policies, no grants to anon or authenticated. Safe to run twice.

```sql
-- Sonar Continuous Learning Engine (SCLE) registry, Dec 13 2026.
--
-- The runtime never reads these tables: research runs use the compiled, version-controlled
-- snapshot (src/lib/sonar/learning/snapshot.generated.js). These tables are the registry and
-- the audit trail, filled from the same artifacts by scripts/sonar-learning/compile.mjs --sql.
-- Service role only: RLS on, no policies, no grants to anon or authenticated.

create table if not exists public.sonar_learning_events (
  id text primary key,
  content_hash text not null,
  kind text not null check (kind in ('correction', 'benchmark_failure', 'regression', 'evaluation_finding')),
  state text not null check (state in ('captured','extracted','pending_validation','under_evaluation','approved','staged','active','superseded','rejected','rolled_back')),
  source_type text not null check (source_type in ('founder_correction','reviewer_correction','benchmark_failure','regression','evaluation_finding')),
  trigger jsonb not null,
  artifact jsonb not null,
  created_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sonar_learning_lessons (
  id text not null,
  version integer not null check (version >= 1),
  event_id text not null references public.sonar_learning_events(id) on delete restrict,
  layer text not null check (layer in ('scenario','industry','entity','exemplar','error_prevention')),
  status text not null check (status in ('captured','extracted','pending_validation','under_evaluation','approved','staged','active','superseded','rejected','rolled_back')),
  confidence numeric not null check (confidence > 0 and confidence <= 1),
  title text not null,
  principle text not null,
  applies jsonb not null,
  directives jsonb not null default '{}'::jsonb,
  content_hash text not null,
  superseded_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id, version)
);
-- One active version per lesson.
create unique index if not exists sonar_learning_lessons_one_active
  on public.sonar_learning_lessons (id) where status = 'active';

create table if not exists public.sonar_learning_evaluations (
  id uuid primary key default gen_random_uuid(),
  artifact_id text not null references public.sonar_learning_events(id) on delete restrict,
  gate_version text not null,
  snapshot_version text not null,
  benchmark text not null,
  passed boolean not null,
  result jsonb not null,
  content_hash text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.sonar_learning_snapshots (
  version text primary key,
  lessons jsonb not null,
  lesson_count integer not null,
  created_at timestamptz not null default now()
);

-- Append-only lifecycle audit: every state change of a lesson or event, in order.
create table if not exists public.sonar_learning_audit (
  id bigserial primary key,
  subject_type text not null check (subject_type in ('event', 'lesson', 'snapshot')),
  subject_id text not null,
  seq integer not null,
  from_state text,
  to_state text not null,
  actor text not null,
  reason text,
  evaluation_id uuid references public.sonar_learning_evaluations(id),
  at_date date not null,
  created_at timestamptz not null default now(),
  unique (subject_type, subject_id, seq)
);

create or replace function public.sonar_learning_audit_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'sonar_learning_audit is append-only';
end;
$$;
drop trigger if exists sonar_learning_audit_no_change on public.sonar_learning_audit;
create trigger sonar_learning_audit_no_change
  before update or delete on public.sonar_learning_audit
  for each row execute function public.sonar_learning_audit_immutable();

alter table public.sonar_learning_events enable row level security;
alter table public.sonar_learning_lessons enable row level security;
alter table public.sonar_learning_evaluations enable row level security;
alter table public.sonar_learning_snapshots enable row level security;
alter table public.sonar_learning_audit enable row level security;

revoke all on public.sonar_learning_events, public.sonar_learning_lessons,
  public.sonar_learning_evaluations, public.sonar_learning_snapshots,
  public.sonar_learning_audit from anon, authenticated;
revoke all on sequence public.sonar_learning_audit_id_seq from anon, authenticated;
revoke execute on function public.sonar_learning_audit_immutable() from anon, authenticated, public;
```

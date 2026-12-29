-- Company events of an index, from Form 8-K (Dec 29 2026). Three new tables; no existing row or rule changes.
--
-- 1. index_companies: the companies of an index, one row each, from the newest filed holdings of a fund that tracks it,
--    and how far back their filing lists were read.
-- 2. company_filing_events: one row per Form 8-K, with the item numbers the company put on it, and the text of item 5.02
--    where it has one.
-- 3. officer_changes: who leaves and who joins, one row per person and post, with the sentence it rests on.
--
-- All public records. Read and written by the server only. Written by api/cron/ingest-8k-events.

create table if not exists public.index_companies (
  index_id text not null check (index_id ~ '^[a-z0-9_]{2,30}$'),
  cik text not null check (cik ~ '^[0-9]{1,10}$'),
  ticker text not null,
  company text not null,
  as_of date not null,
  source text not null,
  active boolean not null default true,
  read_at timestamptz,
  covered_from date,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (index_id, cik)
);
create index if not exists index_companies_due_idx
  on public.index_companies (index_id, read_at nulls first) where active;

create table if not exists public.company_filing_events (
  accession_no text primary key,
  cik text not null,
  ticker text not null,
  form text not null check (form in ('8-K', '8-K/A')),
  filed_at date not null,
  accepted_at timestamptz,
  event_date date,
  items text[] not null,
  url text not null,
  officer_state text not null default 'none'
    check (officer_state in ('none', 'pending', 'read', 'unclear', 'unreadable')),
  officer_text text check (length(officer_text) <= 9000),
  officer_posts text[],
  officer_parser smallint,
  attempts smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists company_filing_events_filed_idx
  on public.company_filing_events (filed_at desc);
create index if not exists company_filing_events_cik_idx
  on public.company_filing_events (cik, filed_at desc);
create index if not exists company_filing_events_items_idx
  on public.company_filing_events using gin (items);
create index if not exists company_filing_events_todo_idx
  on public.company_filing_events (filed_at desc) where officer_state = 'pending';

create table if not exists public.officer_changes (
  accession_no text not null references public.company_filing_events (accession_no) on delete cascade,
  line_no smallint not null check (line_no >= 0),
  cik text not null,
  ticker text not null,
  filed_at date not null,
  person text not null,
  role text not null,
  change text not null check (change in ('leaves', 'joins')),
  interim boolean not null default false,
  effective date,
  quote text not null check (length(quote) <= 600),
  created_at timestamptz not null default now(),
  primary key (accession_no, line_no)
);
create index if not exists officer_changes_role_idx
  on public.officer_changes (role, change, filed_at desc);
create index if not exists officer_changes_cik_idx
  on public.officer_changes (cik, role, filed_at desc);

alter table public.index_companies enable row level security;
alter table public.company_filing_events enable row level security;
alter table public.officer_changes enable row level security;

revoke all on public.index_companies, public.company_filing_events, public.officer_changes
  from public, anon, authenticated;
grant select, insert, update, delete
  on public.index_companies, public.company_filing_events, public.officer_changes to service_role;

-- One filing's reading replaces the one before it in a single step, so a list is never half written.
create or replace function public.save_officer_changes(
  p_accession text,
  p_state text,
  p_text text,
  p_posts text[],
  p_parser integer,
  p_changes jsonb
)
returns integer
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  n integer := 0;
begin
  if p_state not in ('read', 'unclear', 'unreadable') then
    raise exception 'unknown state %', p_state;
  end if;
  update company_filing_events
     set officer_state = p_state,
         officer_text = left(p_text, 9000),
         officer_posts = p_posts,
         officer_parser = p_parser,
         last_error = null,
         updated_at = now()
   where accession_no = p_accession;
  if not found then
    raise exception 'no such filing';
  end if;
  delete from officer_changes where accession_no = p_accession;
  insert into officer_changes
    (accession_no, line_no, cik, ticker, filed_at, person, role, change, interim, effective, quote)
  select e.accession_no, (x.ord - 1)::smallint, e.cik, e.ticker, e.filed_at,
         x.v ->> 'person', x.v ->> 'role', x.v ->> 'change',
         coalesce((x.v ->> 'interim')::boolean, false), (x.v ->> 'effective')::date, left(x.v ->> 'quote', 600)
    from company_filing_events e,
         jsonb_array_elements(coalesce(p_changes, '[]'::jsonb)) with ordinality as x (v, ord)
   where e.accession_no = p_accession;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.save_officer_changes(text, text, text, text[], integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_officer_changes(text, text, text, text[], integer, jsonb) to service_role;

-- The list of what the browser may reach gets a line for each (docs/security/protected-resources.json).
do $$
begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access)
    values
      ('table', 'index_companies', 'server'),
      ('table', 'company_filing_events', 'server'),
      ('table', 'officer_changes', 'server')
    on conflict (kind, name) do update set access = excluded.access;
  end if;
end;
$$;

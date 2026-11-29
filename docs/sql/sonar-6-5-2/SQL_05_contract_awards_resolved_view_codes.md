# SQL 05: add toptier agency codes to `contract_awards_resolved` (APPROVAL REQUIRED)

Sonar 6.5.2 final activation, Nov 29 2026. **Prepared, not executed.** Run only after explicit
owner approval of this specific operation. Run each block separately in the Supabase SQL editor
(project `jhdzpadfzrhiekcfgtai`).

## What it does

SQL 03 (already applied) added `awarding_toptier_code` and `funding_toptier_code` to
`usaspending_contract_awards` (203,831 and 203,528 of 211,510 rows coded on Nov 29 2026) but its
final step, exposing them in the view, was never applied. This block appends the two columns to
the END of the view with `CREATE OR REPLACE VIEW`. No column is renamed, retyped, reordered or
removed, so:

- `mv_contract_award_tickers` (materialized view, selects five named columns) is unaffected and is
  not refreshed or rebuilt;
- `contractor_company_card(text, date, integer)` (LANGUAGE sql, reads the view) keeps working;
- grants (postgres, service_role) are kept by `CREATE OR REPLACE`;
- `security_invoker = true` is restated so it cannot be lost.

## Definition captured before the change (read-only, Nov 29 2026)

- kind: view, owner `postgres`, options `security_invoker=true`
- 16 columns: generated_award_id text, award_id_piid text, recipient_name text, recipient_id text,
  parent_name text, award_amount numeric(20,2), awarding_agency text, awarding_sub_agency text,
  funding_agency text, action_date date, award_type text, fiscal_year integer, ticker text,
  is_public boolean, ticker_source text, synced_at timestamptz
- grants: postgres and service_role (all privileges); no anon or authenticated grant
- dependents: `mv_contract_award_tickers` (matview), `contractor_company_card` (function)
- rows: view 211,510; matview 35,544

## Block 1: pre-check (read-only)

```sql
select count(*) as view_cols
from pg_attribute
where attrelid = 'public.contract_awards_resolved'::regclass and attnum > 0 and not attisdropped;
-- expect 16

select count(*) filter (where column_name in ('awarding_toptier_code','funding_toptier_code')) as base_cols
from information_schema.columns
where table_schema = 'public' and table_name = 'usaspending_contract_awards';
-- expect 2
```

## Block 2: the change (APPROVAL REQUIRED)

```sql
begin;

create or replace view public.contract_awards_resolved
with (security_invoker = true) as
select a.generated_award_id,
    a.award_id_piid,
    a.recipient_name,
    a.recipient_id,
    coalesce(r.parent_name, a.recipient_name) as parent_name,
    a.award_amount,
    a.awarding_agency,
    a.awarding_sub_agency,
    a.funding_agency,
    a.action_date,
    a.award_type,
    a.fiscal_year,
    coalesce(r.ticker, t.ticker, a.ticker) as ticker,
    coalesce(r.is_public, t.is_public,
        case when a.ticker is not null then true else null::boolean end) as is_public,
    coalesce(r.ticker_source,
        case
            when t.name_key is not null then 'exact:name'::text
            when a.ticker is not null then 'legacy'::text
            else null::text
        end) as ticker_source,
    a.synced_at,
    a.awarding_toptier_code,
    a.funding_toptier_code
from usaspending_contract_awards a
    left join contractor_recipients r on r.recipient_id = a.recipient_id
    left join contractor_tickers t on r.recipient_id is null and t.name_key = a.recipient_name_key;

commit;
```

## Block 3: verification (read-only)

```sql
select
  (select count(*) from pg_attribute
     where attrelid = 'public.contract_awards_resolved'::regclass and attnum > 0 and not attisdropped) as view_cols,          -- expect 18
  (select reloptions from pg_class where oid = 'public.contract_awards_resolved'::regclass) as options,                    -- expect {security_invoker=true}
  (select count(*) from contract_awards_resolved) as view_rows,                                                            -- expect the base-table count
  (select count(*) from usaspending_contract_awards) as base_rows,
  (select count(awarding_toptier_code) from contract_awards_resolved) as coded_view,
  (select count(awarding_toptier_code) from usaspending_contract_awards) as coded_base,                                    -- expect equal to coded_view
  (select count(*) from mv_contract_award_tickers) as mv_rows,                                                             -- unchanged
  (select string_agg(distinct grantee, ',') from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'contract_awards_resolved') as grantees;                               -- expect postgres,service_role

select jsonb_typeof(contractor_company_card('LMT', null, 5)) as card_ok;                                                   -- expect object
```

## Revert

`CREATE OR REPLACE VIEW` cannot drop columns, so the revert rebuilds the view and its matview.
The two extra columns are harmless to every current reader, so leaving them in place is the
preferred rollback unless a consumer breaks. Full revert (APPROVAL REQUIRED, takes the matview
offline for the duration of its refresh):

```sql
begin;
drop materialized view public.mv_contract_award_tickers;
drop view public.contract_awards_resolved;

create view public.contract_awards_resolved with (security_invoker = true) as
select a.generated_award_id, a.award_id_piid, a.recipient_name, a.recipient_id,
    coalesce(r.parent_name, a.recipient_name) as parent_name,
    a.award_amount, a.awarding_agency, a.awarding_sub_agency, a.funding_agency,
    a.action_date, a.award_type, a.fiscal_year,
    coalesce(r.ticker, t.ticker, a.ticker) as ticker,
    coalesce(r.is_public, t.is_public,
        case when a.ticker is not null then true else null::boolean end) as is_public,
    coalesce(r.ticker_source,
        case
            when t.name_key is not null then 'exact:name'::text
            when a.ticker is not null then 'legacy'::text
            else null::text
        end) as ticker_source,
    a.synced_at
from usaspending_contract_awards a
    left join contractor_recipients r on r.recipient_id = a.recipient_id
    left join contractor_tickers t on r.recipient_id is null and t.name_key = a.recipient_name_key;
revoke all on public.contract_awards_resolved from anon, authenticated;
grant all on public.contract_awards_resolved to service_role;

create materialized view public.mv_contract_award_tickers as
select generated_award_id, upper(ticker) as ticker, action_date, award_amount, awarding_agency
from contract_awards_resolved
where ticker is not null and ticker <> ''::text and action_date is not null;
create unique index mv_contract_award_tickers_pk on public.mv_contract_award_tickers using btree (generated_award_id);
create index mv_contract_award_tickers_ticker_date on public.mv_contract_award_tickers using btree (ticker, action_date);
revoke all on public.mv_contract_award_tickers from anon, authenticated;
commit;
```

Then rerun Block 3 and expect 16 view columns.

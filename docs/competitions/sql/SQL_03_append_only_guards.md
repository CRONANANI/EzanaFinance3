# Append-only fills, cash ledger and rule versions

Blocks UPDATE and DELETE on fills, the cash ledger and rule versions, so a trade or a cash entry can never be rewritten. Run after SQL_02.

Part of `supabase/migrations/20261207100000_hosted_competitions.sql`. Run the four scripts in order (01 to 04) in the Supabase SQL editor.

```sql
-- ── 8b. Fills and the cash ledger are append-only ──────────────────────────
-- Games are never deleted (they are cancelled), so nothing needs to remove
-- these rows. A correction is a new ledger entry, never an edit.
create or replace function public.hosted_competition_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;
drop trigger if exists hc_fills_append_only on public.hosted_competition_fills;
create trigger hc_fills_append_only before update or delete on public.hosted_competition_fills
  for each row execute function public.hosted_competition_append_only();
drop trigger if exists hc_ledger_append_only on public.hosted_competition_cash_ledger;
create trigger hc_ledger_append_only before update or delete on public.hosted_competition_cash_ledger
  for each row execute function public.hosted_competition_append_only();
drop trigger if exists hc_rule_versions_append_only on public.hosted_competition_rule_versions;
create trigger hc_rule_versions_append_only before update or delete on public.hosted_competition_rule_versions
  for each row execute function public.hosted_competition_append_only();
```

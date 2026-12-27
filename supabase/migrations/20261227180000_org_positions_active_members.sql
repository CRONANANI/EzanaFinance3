-- Positions are readable by ACTIVE council members only. The first policy asked for a membership
-- row, not an active one, so someone who had left could still read the positions through the
-- database API. Applied to production by the owner on Dec 27 2026; safe to run again, and a no-op
-- on a database that has no council tables.
-- Undo: restore the policy in 20260628000200_org_positions.sql.
do $$
begin
  if to_regclass('public.org_positions') is null then
    return;
  end if;
  drop policy if exists "org members read org_positions" on public.org_positions;
  create policy "org members read org_positions" on public.org_positions
    for select using (org_id in (select public.auth_org_ids()));
end $$;

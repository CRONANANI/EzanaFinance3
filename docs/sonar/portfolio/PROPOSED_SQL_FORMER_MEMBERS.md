# Former members no longer read a council's positions

**Status: applied to production by the owner on December 27, 2026**, and confirmed afterwards with a
read-only check of the live policy. The same SQL is kept as
`supabase/migrations/20261227180000_org_positions_active_members.sql`. What follows is the case for
it as proposed.

The earlier policy on `org_positions` checks that a membership row exists, not that it is active.
Someone who has left a council can still read its positions straight from the database API. The
app's own pages and Sonar already require an active membership, and the fund's mandate
(`org_fund_config`) already checks it. This makes positions match.

```sql
drop policy if exists "org members read org_positions" on public.org_positions;
create policy "org members read org_positions" on public.org_positions
  for select using (org_id in (select public.auth_org_ids()));
```

`auth_org_ids()` already exists and returns only active memberships. Active members see exactly
what they see now. To undo it, restore the previous policy from
`supabase/migrations/20260628000200_org_positions.sql`.

Tested on a local database in `scripts/check-sonar-portfolio-db.mjs`.

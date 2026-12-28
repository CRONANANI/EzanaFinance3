# SQL: remove the demo standings attached to eight real universities

**What this fixes.** Migration `20260824110000_seed_council_rankings_demo.sql` wrote demonstration
Council Rankings data against eight _real_ university organisations (Toronto, Waterloo, McGill,
Queen's, UBC, Western, McMaster, Calgary). As of 6 Dec 2026 production holds, for exactly those eight:

| table                      | rows | what they are                                                                                  |
| -------------------------- | ---- | ---------------------------------------------------------------------------------------------- |
| `council_fund_metrics`     | 8    | all `period_label = 'Demo · FY2026'`, `self_reported = true`                                   |
| `council_elo_transactions` | 40   | 16 tagged `metadata.demo = true`, 24 written by the nightly recompute _from_ those demo ratios |
| `council_elo`              | 8    | ratings derived entirely from the above                                                        |

There are **no** real `pitch_results` for any of the eight (checked: 0 rows), so every one of these
rows is demonstration data. The public rankings page currently shows them as standings.

Run **Step 1** first (read-only). Run **Step 2** only if Step 1 shows `real_results = 0`.
Step 2 touches only the eight ids listed and refuses to run if any real competition result exists.

## Step 1: preview (read-only)

```sql
with ids(org_id) as (values
  ('7e510000-0000-4000-8000-000000000002'::uuid),('7e510000-0000-4000-8000-000000000003'::uuid),
  ('7e510000-0000-4000-8000-000000000012'::uuid),('7e510000-0000-4000-8000-000000000013'::uuid),
  ('7e510000-0000-4000-8000-000000000014'::uuid),('7e510000-0000-4000-8000-000000000016'::uuid),
  ('7e510000-0000-4000-8000-000000000018'::uuid),('7e510000-0000-4000-8000-000000000019'::uuid))
select
  (select count(*) from council_fund_metrics f join ids using (org_id) where f.period_label ilike 'demo%') as demo_fund_rows,
  (select count(*) from council_fund_metrics f join ids using (org_id) where f.period_label not ilike 'demo%' or f.period_label is null) as non_demo_fund_rows,
  (select count(*) from council_elo_transactions t join ids using (org_id)) as elo_transactions,
  (select count(*) from council_elo e join ids using (org_id)) as elo_rows,
  (select count(*) from pitch_results r join pitch_teams pt on pt.id = r.team_id join ids on ids.org_id = pt.org_id) as real_results;
```

Expected today: `8, 0, 40, 8, 0`.

## Step 2: teardown (scoped, guarded, one transaction)

```sql
do $teardown$
declare
  v_ids uuid[] := array[
    '7e510000-0000-4000-8000-000000000002','7e510000-0000-4000-8000-000000000003',
    '7e510000-0000-4000-8000-000000000012','7e510000-0000-4000-8000-000000000013',
    '7e510000-0000-4000-8000-000000000014','7e510000-0000-4000-8000-000000000016',
    '7e510000-0000-4000-8000-000000000018','7e510000-0000-4000-8000-000000000019'
  ]::uuid[];
  v_real int;
  v_nondemo int;
begin
  select count(*) into v_real
    from pitch_results r join pitch_teams pt on pt.id = r.team_id
   where pt.org_id = any(v_ids);
  select count(*) into v_nondemo
    from council_fund_metrics
   where org_id = any(v_ids) and (period_label is null or period_label not ilike 'demo%');
  if v_real > 0 or v_nondemo > 0 then
    raise exception 'Stopped: % real competition results and % non-demo fund rows exist for these councils', v_real, v_nondemo;
  end if;

  delete from council_fund_metrics     where org_id = any(v_ids) and period_label ilike 'demo%';
  delete from council_elo_transactions where org_id = any(v_ids);
  delete from council_elo              where org_id = any(v_ids);
end
$teardown$;
```

After it runs, Step 1 should return `0, 0, 0, 0, 0`, and those eight councils show the honest empty
state until they report real results. The app change in this release (`isDemoMetricsRow` in
`src/lib/council-elo/recompute.js`) also stops any `Demo…` fund row from moving a rating, so a re-run of
the old seed could no longer change real ratings. The demo council's own rankings are served from
`src/lib/org-council-rankings-sample.js` and never touch these tables.

# Legacy Empire store: dependency audit and deprecation plan

Dec 19, 2026. Controlled deprecation approved; deletion is **not** approved.

## What it is

| Object                    | Rows (production, Dec 19) | Contents                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `empire_rankings`         | 11                        | Hand-entered Dalio-style headline scores (0-1 scale), `as_of_year` 2021, trajectory up/flat/down, `computed_at` 2026-04-05. USA 0.87, CHN 0.75, EUR 0.55, DEU 0.37, JPN 0.30, IND 0.27, GBR 0.27, FRA 0.25, NLD 0.25, RUS 0.23, ESP 0.20. Not provider data; not comparable with Empire composites (0-100, World Bank inputs). |
| `empire_dimension_scores` | 0                         | Never populated                                                                                                                                                                                                                                                                                                                |
| `empire_indicators`       | 0                         | Never populated                                                                                                                                                                                                                                                                                                                |
| `empire_ingest_log`       | 0                         | Never written; RLS with a deny-all read policy                                                                                                                                                                                                                                                                                 |
| `GET /api/empire/data`    | n/a                       | Reads the four tables (`src/lib/empire-db-server.js`)                                                                                                                                                                                                                                                                          |

Created by `supabase/migrations/20260405_empire_ranking_schema.sql`.

## Dependencies (audited Dec 19)

- **Frontend, API clients, tests:** none. Only `src/app/api/empire/data/route.js` and `src/lib/empire-db-server.js` reference the store; no `fetch('/api/empire/data')` exists anywhere in `src/` or `app-legacy/`.
- **Scheduled jobs:** none (Vercel crons and `cron.job` checked; `sync-empire-data` writes the new store).
- **Database:** no view, function, trigger or policy reads these tables. Their only links are foreign keys **from** them **to** `empire_countries`, so the registry does not depend on them.
- **Grants:** RLS on, no anon or authenticated grants.
- **Documentation:** this file.
- **External callers:** unknown, which is why the route stays up.

## Plan

1. **Signal (done, commit after `9dd9679`).** The route answers unchanged and adds:
   - `Deprecation` and `Sunset: 31 Mar 2027` headers, plus `Link: </api/empire/scores>; rel="successor-version"`;
   - a `deprecated` block in the JSON;
   - a log line on every call.
2. **Observe (30 days, to Jan 19, 2027).** Search the Vercel logs for `[empire-data] deprecated route called`. If there are zero calls, go to step 3. If there are calls, contact the caller and point them to `/api/empire/scores` (`kind=rankings`) or `/api/empire/indicators`.
3. **Retire the route (needs approval).** Return `410 Gone` with the successor link, then delete `src/lib/empire-db-server.js`.
4. **Archive, then drop the tables (needs approval).** Run the SQL below. It keeps the 11 rows in an archive schema, which is not exposed to the API.

There is no in-place compatibility shim. Serving snapshot data in the legacy `rankings` shape would change what an old caller receives (0-100 composites and a different country set, where it expected a 0-1 Dalio-style score) without telling them. An explicit successor is safer.

## Archive SQL (do not run before step 4 is approved)

```sql
create schema if not exists archive;
revoke all on schema archive from anon, authenticated;
create table if not exists archive.empire_rankings_20261219 as select * from public.empire_rankings;
create table if not exists archive.empire_dimension_scores_20261219 as select * from public.empire_dimension_scores;
create table if not exists archive.empire_indicators_20261219 as select * from public.empire_indicators;
-- verify: select count(*) from archive.empire_rankings_20261219;  -- expect 11
-- then, separately approved:
-- drop table public.empire_ingest_log, public.empire_indicators,
--            public.empire_dimension_scores, public.empire_rankings;
```

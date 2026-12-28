# Sonar 6.5.2 final activation

Nov 29 2026. Starting reference `47170ee` (Sonar 6.5.2 production closure). Supabase project
`jhdzpadfzrhiekcfgtai`, Vercel project `ezana-finance3`.

This session ran read-only production checks, fixed three defects in the backfill code paths
(committed separately, each with tests) and prepared every production-changing operation as an
approval package. **No production data was written, no SQL migration or view change was applied,
no environment variable was changed, no cron was scheduled and no paid model call was made.**
No cron credential appears in this report.

---

## 1. Answer

**Is Sonar 6.5.2 fully operational in production? NO.** Implementation work for 6.5.2 is
closed (Nov 29 2026); section 24 is the final report.

Done and verified: the SEC predecessor backfill for XOM, DMRC and XPRO (all 28 metrics, every
requested metric-period, no conflicts), the agency-code view and the activation gates. Not met,
and moved to a separate workstream (`docs/SONAR_GOV_CONTRACTS_WORKSTREAM.md`) that does not
block Sonar 6.6: complete award coverage, transaction reconciliation in an isolated
environment, and the paid live research validation (not run: no paid calls in this closure).
Sonar keeps its protections for those gaps, so answers stay correct within the data it has.

## 2. Commits in this session

Code fixes (separate from any production data operation, which there were none of):

| Commit      | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b06353c`   | Award backfill controls: a window that reaches the 10,000-record page ceiling is split in half by date instead of skipped; every exhausted window is reconciled against `spending_by_award_count`; six completion states; the run halts on API or upsert errors without advancing; a 240 s run budget. The scope gate now accepts only a reconciled backfill (it previously read `detail.month_capped`, a key the route never wrote, so a backfill that skipped capped months would have been treated as complete). |
| `9ae2203`   | The backfill walks to the current federal fiscal year (it was hardcoded to FY2026; FY2027 began Oct 1 2026 and already holds 155,257 incremental rows). The checkpoint records `fy_range` for the scope gate.                                                                                                                                                                                                                                                                                                       |
| `469768d`   | SEC backfill ticker scope: `?tickers=` restricts what a staged `ingest-fundamentals` run writes. The SEC frames API is universe-wide, so without it an "XOM, DMRC, XPRO" backfill would have rewritten six years of the metric for every filer, SUPN included.                                                                                                                                                                                                                                                      |
| this commit | Documentation: this report, the runbook update, `docs/sql/sonar-6-5-2/SQL_05_contract_awards_resolved_view_codes.md`.                                                                                                                                                                                                                                                                                                                                                                                               |

## 3. Deployment verification

| Check                 | Observed                                                                       |
| --------------------- | ------------------------------------------------------------------------------ |
| Production deployment | `dpl_2bCoRaruU1W7VutB1N24r4YKAFLW`, state READY, target production             |
| Commit                | `47170ee82f4c3032cc9e0e3ef3da4fc5061c1713` on `main` (CRONANANI/EzanaFinance3) |
| Previous              | `57a4407` (6.5.2), `29cad62` (6.5.1), both READY, rollback candidates          |

The three fixes above deploy with this push; they change only the two backfill routes (neither
is scheduled) and the scope gate (stricter, so it can only withhold more, never publish more).

## 4. Scoped SEC preflight: XOM, DMRC, XPRO (SUPN excluded)

**Answer: YES.** XOM, DMRC and XPRO can be backfilled safely with SUPN excluded. This is a
scoped exception for these three tickers only; the global safeguards (identity-conflict guard,
verified-only successions, REAX and SKYD unverified) stay on.

| Ticker | Predecessor CIK | Successor CIK | Effective  | Accession            | Verified              |
| ------ | --------------- | ------------- | ---------- | -------------------- | --------------------- |
| XOM    | 34088           | 2115436       | 2026-07-01 | 0001193125-26-291990 | yes, sonar-6.4-review |
| XPRO   | 1575828         | 2126198       | 2026-07-13 | 0001104659-26-083106 | yes, sonar-6.4-review |
| DMRC   | 1438231         | 2119322       | 2026-05-15 | 0001437749-26-017527 | yes, sonar-6.4-review |

| Check                                           | Result                                                                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Rows under predecessor CIKs                     | 0 for each                                                                                                             |
| Rows under successor CIKs                       | DMRC 17 instant + 16 quarter; XOM 20 instant + 12 quarter; XPRO 28 instant + 20 quarter                                |
| Null accessions                                 | 0                                                                                                                      |
| Frames with two CIKs for one ticker and concept | 0                                                                                                                      |
| CIK usage                                       | each ticker uses only its successor CIK; each successor CIK is used only by its ticker; predecessor CIKs carry no rows |
| SUPN                                            | still two CIKs (1625297: 141 rows, 1356576: 53 rows); not in the succession table; excluded by `?tickers=`             |
| REAX, SKYD                                      | still `verified = false`; the ingest reads only `verified = true` successions                                          |

## 5. Approval package: revenue-only SEC backfill

| Item                  | Value                                                                                                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Companies             | XOM (successor 2115436, predecessor 34088), DMRC (2119322, 1438231), XPRO (2126198, 1575828)                                                                                           |
| Excluded              | SUPN, REAX, SKYD, every other ticker                                                                                                                                                   |
| Request               | `GET /api/cron/ingest-fundamentals?backfill=1&predecessors=1&metrics=revenue&tickers=XOM,DMRC,XPRO`                                                                                    |
| Auth                  | `Authorization: Bearer` with the production cron secret (owner runs it; never pasted into chat or docs)                                                                                |
| Periods               | annual CY2020 to CY2026 (7) and quarters CY2023Q4 to CY2026Q3 (12): 19 duration frames                                                                                                 |
| Predecessor facts     | only for periods ending before each effective date (`tickerForFact`); the successor's own fact wins any frame both filed                                                               |
| Existing revenue rows | XOM 4 (CY2025Q2 to CY2026Q3), DMRC 3, XPRO 4, all quarterly; no annual rows for any of the three                                                                                       |
| Rows written          | at most 57 (3 tickers x 19 frames); expected about 40 to 50 new, the rest unchanged upserts                                                                                            |
| SEC requests          | about 76 to 95 (19 frames x 4 to 5 revenue concepts), free EDGAR API, shared 6 req/s throttle                                                                                          |
| Paid providers        | none                                                                                                                                                                                   |
| Upsert key            | `(cik, concept, frame)`; reruns are idempotent                                                                                                                                         |
| Duplicate frames      | a predecessor row cannot share a frame with the successor's own fact for the same ticker (skipped in the route); the identity-conflict guard withholds any frame two CIKs still report |
| Runtime               | one invocation, well inside the 300 s limit (240 s budget)                                                                                                                             |
| Verify                | `docs/sql/sonar-6-4-integration/SQL_05_predecessor_backfill_verify.md`; the response's `ticker_scope.rows` must list only XOM, DMRC, XPRO                                              |
| Rollback              | `docs/sql/sonar-6-4-integration/SQL_07_predecessor_backfill_rollback.md` (deletes predecessor-CIK rows for the three tickers)                                                          |
| Stop condition        | any row for a ticker outside the scope, any frame with two CIKs, any non-null `errors` entry other than 404s                                                                           |

## 6. Approval package: all-metrics SEC backfill (separate approval, after section 5 passes)

| Item            | Value                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requests        | **Corrected in section 23:** `METRICS` has 28 keys, not 19, so 27 metrics beyond revenue. They run as six batches of at most 120 SEC requests each (section 23) |
| Why batches     | all 27 metrics are about 580 SEC requests; batches keep each run near 40 s of the 240 s budget                                                                  |
| Existing rows   | XOM 32 (10 concepts), DMRC 33 (12), XPRO 48 (14)                                                                                                                |
| Rows written    | at most about 1,300 (3 tickers x 27 metrics x up to 19 frames); duration metrics use 19 frames, instant metrics 15                                              |
| Everything else | as section 5 (free EDGAR, same upsert key, same verification and rollback, SUPN excluded)                                                                       |

## 7. USAspending count endpoint: `/api/cron/backfill-usaspending?mode=count`

| Question          | Answer (from the source, `src/app/api/cron/backfill-usaspending/route.js`)                                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reads award data? | No. It does not touch `usaspending_contract_awards` or `ingest_progress`.                                                                                                                                                             |
| External calls?   | Yes: one POST per fiscal year to `api.usaspending.gov/api/v2/search/spending_by_award_count/` (FY2008 to the current FY, 20 requests, 250 ms apart, free public API, no key).                                                         |
| Writes?           | No award rows and no checkpoint. Like every cron route it goes through `cronRoute`, which takes the cron lock (`try_cron_lock` / `release_cron_lock` RPCs) and logs one `ingest_runs` row; that is operational bookkeeping, not data. |
| Auth              | Cron secret bearer. This session does not have it and did not try to bypass it.                                                                                                                                                       |
| Ran?              | **No.** Access requirement: the owner runs `GET /api/cron/backfill-usaspending?mode=count` with the production cron secret and shares the JSON (it contains counts only).                                                             |

## 8. Award-universe backfill controls

Design and what now exists in code (`src/lib/contractors/award-backfill.js`, wired into the route):

| Requirement              | Implementation                                                                                                                                                                                                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Completion states        | `backfillState(row)`: `not_started` (no checkpoint), `partially_ingested` (running, or finished with gaps or count mismatches), `fully_paginated` (every window walked, at least one not reconciled), `reconciled` (status `done`), `unavailable` (API unreachable after retries), `failed` (API 4xx or upsert error) |
| Deterministic pagination | each window is a fixed date range; pages advance one at a time and the checkpoint stores fiscal year, month, page, the current sub-window and the queue of pending sub-windows                                                                                                                                        |
| 10,000-record ceiling    | a window that reaches page 100 is split in half by date (always the same split) and both halves are walked; a single day that still reaches it is recorded in `detail.gaps`, never silently dropped                                                                                                                   |
| Reconciliation           | when a window is exhausted, `spending_by_award_count` for the same filter is compared with the records returned (`reconciled` or `count_mismatch`, stored per window in `detail.windows`)                                                                                                                             |
| Idempotent upserts       | `onConflict: 'generated_award_id'` (unchanged)                                                                                                                                                                                                                                                                        |
| Checkpoints and restart  | `ingest_progress` row per job (`backfill-usaspending` or `backfill-usaspending:fyA-B`); a run resumes exactly where the last stopped; a failed page is retried, not skipped                                                                                                                                           |
| Rate limits              | 250 ms between requests, up to four retries with backoff on 429 and 5xx, 20 s request timeout, `maxPages` per invocation (default 25, at most 200), 240 s run budget                                                                                                                                                  |
| Audit                    | `ingest_runs` row per invocation (cronRoute), `detail.last_run_requests`, `last_run_ingested`, `last_run_skipped`, `last_errors`, skip reasons                                                                                                                                                                        |
| Scope gate               | a period is complete only under a `done` (fully reconciled, no gaps) backfill whose `fy_range` covers it                                                                                                                                                                                                              |

Residual limitation, stated rather than hidden: the API sorts by award amount without a
tie-break, so records with equal amounts can in principle shift between pages. A shift that
changes the number of records returned shows as `count_mismatch`; one that duplicates and drops
the same number of records would not. Splitting busy windows (smaller windows, fewer ties)
reduces the exposure.

## 9. Approval package: initial award-backfill segment

| Item                | Value                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Precondition        | the count in section 7 (sizes every fiscal year) and a storage decision (below)                                                                                                                                                                                                                                                                                   |
| Window              | FY2026 only (Oct 1 2025 to Sep 30 2026), job `backfill-usaspending:fy2026-2026`; the year Sonar's annual contract measures use                                                                                                                                                                                                                                    |
| Request             | `GET /api/cron/backfill-usaspending?startFy=2026&endFy=2026&maxPages=25`, repeated                                                                                                                                                                                                                                                                                |
| Pilot               | 5 invocations: at most 125 pages = 12,500 records, about 135 USAspending requests including reconciliation counts                                                                                                                                                                                                                                                 |
| DB growth           | the table is 743 MB for 211,510 rows (about 3.7 KB a row, mostly the `raw` jsonb). Pilot: about 46 MB. A full fiscal year is likely hundreds of thousands to low millions of awards, i.e. several GB at the current row size; the database is 4,618 MB today. **Decide before the full year**: keep `raw`, slim it, or raise the plan's storage.                  |
| Quota               | USAspending has no key or published quota; the route stays polite (250 ms, backoff)                                                                                                                                                                                                                                                                               |
| Runtime             | each invocation under 240 s                                                                                                                                                                                                                                                                                                                                       |
| Checkpoints         | every invocation ends with a checkpoint; check `status`, `gaps`, `errors` in the response                                                                                                                                                                                                                                                                         |
| Integrity checks    | after each invocation: `select status, detail->'gaps', detail->'last_errors', detail->'windows' from ingest_progress where job = 'backfill-usaspending:fy2026-2026';` and `select count(*) from usaspending_contract_awards where fiscal_year = 2026;`                                                                                                            |
| Pause               | stop invoking; the checkpoint holds the position                                                                                                                                                                                                                                                                                                                  |
| Rollback            | rows are keyed on `generated_award_id`; the incremental feed's rows are upserted too, so a rollback cannot simply delete by `synced_at`. Take a table snapshot first (`create table usaspending_contract_awards_bak_20261129 as select generated_award_id, synced_at from usaspending_contract_awards;`) and delete only ids absent from it. Prepared on request. |
| Sonar impact        | none until the job reaches `done`: until then the scope gate keeps FY2026 award-table measures partial (absence unknown, cohort ratios withheld). After `done`, FY2026 award-table measures become complete.                                                                                                                                                      |
| Cheaper alternative | restrict the walk to recipients that resolve to public tickers (282 tickers today) with USAspending's recipient filter; far fewer rows, but it is a code change and needs its own review                                                                                                                                                                          |

## 10. Transaction tables (verified, not recreated)

`usaspending_contract_transactions` (0 rows) and `usaspending_award_transaction_sync` (0 rows)
exist with indexes `usaspending_tx_award_date`, `usaspending_tx_fy`,
`usaspending_award_tx_sync_complete`. Nothing was recreated. The ingest route stays disabled
(`SONAR_CONTRACT_TRANSACTIONS_INGEST` not `1`) and unscheduled.

## 11. Vercel environment access (403): owner instructions

The Vercel connector in this session gets 403 on environment-variable listing, so the session
can neither read nor set flags. To enable the transaction ingest in preview only:

1. Vercel dashboard, project **ezana-finance3**, Settings, Environment Variables.
2. Add `SONAR_CONTRACT_TRANSACTIONS_INGEST` with value `1`.
3. Select **Preview** only. Leave Production and Development unchecked.
4. Save, then redeploy a preview build of `main` (env changes apply to new deployments only).
5. Do not change `SONAR_PRICE_CONTRACT`, `SONAR_PRICE_SYNC`, `SEC_PREDECESSOR_MAPPING` or model routing.

To let a future session verify flags itself, connect Vercel with an account or token whose role
can read environment variables for this project. Do not paste values or secrets into chat.

## 12. Preview transaction trial (after section 11 and an explicit approval)

Important: preview deployments use the same Supabase project unless the preview environment
points elsewhere, so a preview trial writes to the production tables. It is a production write
and needs its own approval.

1. Confirm the preview deployment is READY and built after the flag was added.
2. Owner calls `GET <preview-url>/api/cron/ingest-contract-transactions?limit=3` with the preview cron secret (and the deployment-protection bypass if enabled).
3. Expect `retrieved`, `reconciled` and `complete` per award; no `conflicts`.
4. Check: `select count(*) from usaspending_contract_transactions;` and `select generated_award_id, retrieved, reconciled, complete, conflicts from usaspending_award_transaction_sync order by updated_at desc limit 10;`
5. Stop if any award is retrieved but not reconciled by more than 1% or $1, or if any conflict appears.
6. Rollback: `delete from usaspending_contract_transactions; delete from usaspending_award_transaction_sync;` (both were empty before the trial).

Production enablement stays off until the preview trial passes and is reviewed.

## 13. Agency-code view

Captured read-only (full detail in the SQL file): `contract_awards_resolved` is a
`security_invoker` view owned by `postgres`, 16 columns, grants to postgres and service_role
only, dependents `mv_contract_award_tickers` (materialized view, five named columns, unique index
on `generated_award_id`) and `contractor_company_card(text, date, integer)`. The base table has
`awarding_toptier_code` / `funding_toptier_code` (203,831 / 203,528 of 211,510 coded); the view
does not expose them.

Prepared: `docs/sql/sonar-6-5-2/SQL_05_contract_awards_resolved_view_codes.md`, a
`CREATE OR REPLACE VIEW` that appends the two columns at the end (no drop, matview and function
untouched, grants kept, `security_invoker` restated), with pre-check, verification and a full
revert. **Approval required.** Impact is low: no application code reads these columns from the
view today (agency resolution matches toptier names), so this is for completeness and future
code-based joins.

## 14. Migration-history reconciliation matrix

The migration history cannot be reconciled by version: the 97 recorded versions
(`supabase_migrations.schema_migrations`, `20260608181157` to `20261118122042`) and the 346 files
in `supabase/migrations` share **zero** version numbers. Recorded versions are the timestamps
assigned when SQL was applied through the Supabase MCP; repository files are hand-named. The live
schema, not the history table, is the source of truth.

Sonar out-of-band SQL (applied through the SQL editor from `docs/sql/`, not in either history):

| SQL file                                | Object                                                              | In production             | In `supabase/migrations` | In history |
| --------------------------------------- | ------------------------------------------------------------------- | ------------------------- | ------------------------ | ---------- |
| `docs/sql/sonar-6-4-final/SQL_01`       | `sec_registrant_successions`                                        | yes                       | no                       | no         |
| `docs/sql/sonar-6-4-final/SQL_02`       | seed (5 rows, 3 verified)                                           | yes                       | no                       | no         |
| `docs/sql/sonar-6-4-integration/SQL_03` | succession hardening, 9 constraints, DMRC 2026-05-15                | yes                       | no                       | no         |
| `docs/sql/sonar-6-4-integration/SQL_08` | `lobbying_publish_name_identity` reads successions                  | yes                       | no                       | no         |
| `docs/sql/sonar-6-4-integration/SQL_09` | `price_data_cache` provenance columns and check                     | yes (all null)            | no                       | no         |
| `docs/sql/sonar-6-5-1/SQL_02`           | `ticker_sectors` cik / effective columns, index                     | yes                       | no                       | no         |
| `docs/sql/sonar-6-5-2/SQL_02`           | transaction tables and indexes                                      | yes (empty)               | no                       | no         |
| `docs/sql/sonar-6-5-2/SQL_03`           | toptier code columns, trigger, `federal_toptier_agencies` (11 rows) | yes, except the view step | no                       | no         |
| `docs/sql/sonar-6-5-2/SQL_04`           | `corporate_entity_relationships`                                    | yes (empty)               | no                       | no         |
| `docs/sql/sonar-6-5-2/SQL_05`           | view codes                                                          | **no** (prepared)         | no                       | no         |

Proposal (approval required, nothing done): do not replay anything. Either (a) accept the
history table as an audit log only and keep `docs/sql/` as the record of out-of-band changes
(no action), or (b) take a schema baseline from production (`supabase db pull`) into a new
baseline migration and mark it applied with `supabase migration repair --status applied
<version>`, so future migrations diff against reality. (b) touches the history table and needs
its own approval; (a) needs none.

## 15. Deterministic real-data integration checks (read-only SQL, no model)

| Case                         | Data Sonar would use                                                                                                                                               | Gaps Sonar must state                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| NVIDIA risks                 | 24 SEC concepts; revenue quarters CY2024Q1-Q3, CY2025Q1-Q3, CY2026Q1-Q2; 2,781 daily prices to 2026-11-27; 63 Congress trades in 12 months; 6,632 13F holding rows | CY2024Q4 and CY2025Q4 quarters absent (fiscal Q4 is only in the 10-K), CY2026Q3 not yet ingested; `adj_close = close` on every row, basis unrecorded; the +31.5% one-day move on 2026-11-23 is flagged `large_one_day_move` |
| MSFT / GOOGL / AMZN          | 9 revenue quarters each, latest CY2026Q3, one CIK each, 19 to 21 concepts                                                                                          | none blocking; comparable periods align                                                                                                                                                                                     |
| Palantir government exposure | warehouse FY2017-FY2026 ($1.34B FY2026, $1.02B FY2025); revenue to CY2026Q3 ($2.31B)                                                                               | award-table sample has 8 PLTR awards ($83.7M) and is partial, so award-level cohort ratios are withheld; CY2024Q4 and CY2025Q4 revenue quarters absent                                                                      |
| Congress + contracts + 13F   | 738 tickers bought by Congress in 12 months; 181 with FY2026 warehouse contracts; 651 with 13F holdings; 172 with all three                                        | contract evidence comes from the warehouse; absence in the award sample is unknown, not zero                                                                                                                                |
| Exxon historical             | 2,781 daily prices from 2015-11-05; warehouse contracts in 8 fiscal years                                                                                          | SEC history only from CY2025Q2 (4 revenue frames, no annual rows) because pre-succession facts sit under CIK 34088 and are not ingested yet: section 5 fixes this                                                           |

## 16. Paid smoke test (prepared, approval required)

| Item          | Value                                                                                                                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calls         | exactly 2 Sonar research requests in production, in order: (1) "What is Palantir's exposure to US government contracts?" (2) "What are the key risks for NVIDIA right now?"                           |
| Spending cap  | $5 total; stop after call 1 if its cost exceeds $2.50                                                                                                                                                 |
| Retries       | none; a failed call is reported, not repeated                                                                                                                                                         |
| Model routing | the production default profile, unchanged; no Profile D, D-Efficient or S55W; no judges, no benchmarks                                                                                                |
| Pass criteria | Palantir: warehouse figures cited, award-table partial scope stated, no cohort ratio published. NVIDIA: price-basis and large-move caveats present, missing Q4 quarters stated, no fabricated figures |
| Status        | **not run**                                                                                                                                                                                           |

## 17. Regression suites

Each suite in `npm test` was run individually (144 suites).

| Result                  | Suites                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pass                    | 139, including `test:sonar-6-5-2` (41 tests: 32 closure + 9 activation), `test:sonar-6-5-1`, `test:sonar-6-5`, `test:sonar-hardening`, `test:sonar-remediation`, `test:sonar-5`, `test:em-dash`, `check-6-4-compat`, `check-registrant-map`, `check-debt-equity`; branding guard clean; `lint:arch` 0 errors (14 pre-existing warnings, none in changed files) |
| Environment             | `test:reliability`, `test:rls`: need a local PostgreSQL with pgvector, not available in this workspace (pgvector was not installed in production for testing, per instruction)                                                                                                                                                                                 |
| Pre-existing, unrelated | `check:vendor-copy` (two strings on `src/app/ezana-api/page.js` name the vendor); `test:quant` test 54 (old page title check). Both fail identically on `47170ee` without these changes                                                                                                                                                                        |
| Flaky                   | `test:middleware` failed once under the full sweep and passed on rerun (7/7) and on baseline                                                                                                                                                                                                                                                                   |

## 18. Safeguards preserved

SUPN untouched (no delete, no succession, no CIK assignment, excluded by `?tickers=`); REAX and
SKYD unverified; identity-conflict guard, verified-only successions, award-scope gate,
price-shadow flags and three-valued conditions unchanged or stricter; `SONAR_PRICE_CONTRACT` and
`SONAR_PRICE_SYNC` not touched; no cron added to `vercel.json`; model routing unchanged; no
Anthropic call, benchmark or judge.

## 19. Approval queue (in recommended order)

| #   | Operation                                                | Needs                                                     |
| --- | -------------------------------------------------------- | --------------------------------------------------------- |
| A1  | Run the USAspending count (section 7)                    | owner with cron secret; read-only except lock bookkeeping |
| A2  | Revenue-only SEC backfill (section 5)                    | approval + owner with cron secret                         |
| A3  | All-metrics SEC backfill (section 6)                     | approval after A2 verifies                                |
| A4  | Award-backfill pilot, FY2026 (section 9)                 | approval + storage decision + cron secret                 |
| A5  | Agency view update (section 13)                          | approval; SQL editor                                      |
| A6  | Preview flag (section 11) and preview trial (section 12) | owner sets flag; approval for the trial write             |
| A7  | Migration-history option (section 14)                    | approval only if option (b)                               |
| A8  | Paid smoke test (section 16)                             | approval of 2 requests and $5                             |

## 20. Risks and open issues

- Award-table storage growth (section 9) is the largest operational risk.
- Equal-amount page shifts in USAspending (section 8) can only be partly detected.
- Fiscal-Q4 quarter gaps in SEC frames (NVDA, PLTR, XOM) limit quarter-over-quarter series; Sonar states them.
- SUPN stays withheld until a human verifies which CIK is the current registrant.
- Prices: `adj_close` equals `close` on all 523,151 rows; returns across splits or dividends stay flagged.

## 21. Final status

| Milestone                        | Status                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| Production deployment            | **Done**: `47170ee` READY; fixes `b06353c`, `9ae2203`, `469768d` ship with this push            |
| Scoped SEC preflight             | **Done**: YES for XOM, DMRC, XPRO with SUPN excluded                                            |
| Revenue backfill                 | **Prepared, awaiting approval** (and the cron credential)                                       |
| All-metrics backfill             | **Prepared, awaiting approval** after revenue                                                   |
| USAspending count                | **Blocked**: needs the cron credential; endpoint verified read-only for award data              |
| Award-universe backfill          | **Controls implemented; not started** (pilot prepared, needs count, storage decision, approval) |
| Transaction preview              | **Blocked**: Vercel env access 403; owner steps in section 11                                   |
| Transaction production ingestion | **Off by design** until the preview trial passes                                                |
| Agency-code view                 | **Prepared** (SQL 05), awaiting approval                                                        |
| Migration-history reconciliation | **Matrix done**; repair only on approval (option b)                                             |
| Live research validation         | **Deterministic checks done**; paid smoke test awaiting approval                                |

## 22. What makes the answer YES

1. A2 and A3 run and verify (XOM, DMRC, XPRO history present, no conflicts).
2. A1 sizes the award universe; A4 completes at least FY2026 to `done` so the scope gate opens for it.
3. A6 passes in preview and the transaction ingest is then enabled and scheduled in production with approval.
4. A8 passes both cases.

Until then, Sonar 6.5.2 is deployed and safe, but not fully operational.

---

## 23. Activation safeguards and execution states (Nov 29 2026, after owner approval)

The owner approved the three data loads and SQL changes. The external review asked for
safeguards before anything writes. The one-off jobs were paused (`c1c6fb2`), the safeguards
were built and deployed (`28094e9`, READY in production), and only then were the jobs
re-enabled behind them.

### SQL applied (owner-approved)

| SQL                                                                  | Applied                                                                      | Verification                                                                                                                                                                                          |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/sql/sonar-6-5-2/SQL_05_contract_awards_resolved_view_codes.md` | migration `sonar_6_5_2_contract_awards_resolved_view_codes`, about 10:28 UTC | 18 columns, `security_invoker=true`, 211,510 rows = base table, 203,831 coded in view = base, matview 35,544 unchanged, grants postgres and service_role, `contractor_company_card` returns an object |
| `docs/sql/sonar-6-5-2/SQL_06_activation_gates.md`                    | migration `sonar_6_5_2_activation_gates`, about 10:35 UTC                    | both gates evaluated `false` with evidence recorded (revenue: no progress row yet; pilot: no count yet); unknown gate `false`                                                                         |

### Safeguards (each item of the review)

| #   | Requirement                                                                | How it is met                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Deployed and eligible                                                      | `10df238` READY (jobs registered); superseded by `28094e9` READY. `validateRegistry` returns no problems; `dueJobs` shows each job due in its slots and none on Nov 30                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2   | Metric batches depend on a verified revenue backfill                       | Each batch has `gate: 'sonar652-sec-revenue-verified'`. The dispatcher calls `ops_evaluate_gate` before dispatch (also for manual `?only=` runs) and dispatches only on `true`; any error is `false`. The gate re-verifies live data each time: revenue progress row `done` with `finished = requested`, 0 two-CIK frames, every predecessor fact before its effective date and on the right ticker, successor CIKs only on their tickers, 0 null accessions, 0 SUPN rows since the run started, revenue present for all three tickers, at least one predecessor revenue row. It does not rely on a check-in                                                                                                                                                      |
| 3   | Completion accounting                                                      | `ingest-fundamentals` lists every requested metric-period; one is finished only if every concept was fetched (404 counts) and its rows stored. A ticker-scoped backfill writes `ingest_progress` `sec-backfill:<tickers>:<metrics>` with status `done` only when nothing is unfinished and nothing errored, else `partial` with the unfinished list; the response's `ok` is false for an incomplete backfill. Batches: revenue 95 requests; the six metric batches 95, 114, 102, 90, 90, 90 (ceiling 120, about 40 s at the observed 0.33 s a request, budget 240 s). All 28 `METRICS` keys covered exactly once (test-enforced)                                                                                                                                  |
| 4   | Count and storage before the pilot writes; no overlap; no false completion | Count mode now records `backfill-usaspending:count` (status `done` only if every year counted). The pilot's gate `sonar652-award-pilot-ready` requires that count within 24 h with an FY2026 figure, a pilot estimate (15,000 rows x average row bytes, 3,682 today = about 55 MB) within 150 MB, and the database after the pilot within 6 GB (4.84 GB today), and a pilot checkpoint not `failed`, `unavailable` or `done_with_gaps`. Overlap: six slots 10 minutes apart, a 240 s run budget and the route's cron lock (one run per path). False completion: the scope gate accepts only a `done` (fully reconciled, gap-free) checkpoint whose `fy_range` covers the period; six pilot runs cannot mark FY2026 complete unless every window really reconciled |
| 5   | Removal or disable, including on failure                                   | Every one-off job carries `until: 2026-11-29T23:59:00Z`, so none can run after today whether verification passed or failed. Gated jobs stay held if their prerequisite fails. Removal from the registry follows verification (final statuses recorded here then)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 6   | Transaction isolation                                                      | See below. No transaction writes; the flag stays unset everywhere                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 7   | Honest states                                                              | Table below; updated only from evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

### Job states (as of 10:55 UTC Nov 29 2026)

| Job                         | Slots (UTC, Nov 29)                     | Gate / stop                                             | Scheduled | Dispatched         | Completed | Failed | Verified |
| --------------------------- | --------------------------------------- | ------------------------------------------------------- | --------- | ------------------ | --------- | ------ | -------- |
| sonar652-sec-revenue        | :20 and :50, 11:00 to 22:59             | stops when its progress row is `done`                   | yes       | not yet            | not yet   | no     | not yet  |
| sonar652-usaspending-count  | :25, 11:00 to 22:59                     | stops when the count row is `done`                      | yes       | not yet            | not yet   | no     | not yet  |
| sonar652-sec-metrics-1 to 6 | :12/:17/:22/:27/:32/:37, 12:00 to 22:59 | gate `sonar652-sec-revenue-verified`; stops when `done` | yes       | held (gate closed) | no        | no     | no       |
| sonar652-award-pilot-fy2026 | 14:00 to 14:50, every 10 min            | gate `sonar652-award-pilot-ready`                       | yes       | held (gate closed) | no        | no     | no       |

Check-ins are scheduled for 11:36, 13:36 and 15:05 UTC. They are tied to the owner's computer
and may not run if it is offline. The gates do not depend on them.

### Transaction ingestion: isolation before any write

Preview deployments use the production Supabase project, so a preview flag is not isolation.
The flag is not set in Production or Preview and stays unset until a trial passes. Options, in
recommended order:

| Option                       | What                                                                                                                                                                                                                                                                                                                                                                                                                         | Isolation                                                                                                                       | Owner action                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A. Workspace dry run         | Run `ingestAwardTransactions` here against an in-memory store (the test harness's fake Supabase) for about 10 production awards read with read-only SQL, using live USAspending responses                                                                                                                                                                                                                                    | Total: nothing is written to any database                                                                                       | Allow `api.usaspending.gov` for this workspace (claude.ai Settings, Capabilities, allowed domains). It is refused today (proxy 403)     |
| B. Separate Supabase project | A small test project with only the objects the route touches (`usaspending_contract_awards` subset, `contractor_recipients`, `contractor_tickers`, `contract_awards_resolved`, the two transaction tables), seeded with about 10 awards copied from production; a Vercel preview for one git branch (for example `sonar-tx-trial`) with branch-scoped `SUPABASE_URL`, service key and `SONAR_CONTRACT_TRANSACTIONS_INGEST=1` | Full: preview writes go to the test project                                                                                     | Create the test project (free tier is enough) and add branch-scoped preview env vars (this session's Vercel access cannot set env vars) |
| C. Supabase Branching        | A Supabase branch per preview with the Vercel integration                                                                                                                                                                                                                                                                                                                                                                    | Full, but branches build from `supabase/migrations`, which does not match production (section 14), and branch compute is billed | Not recommended until the migration history is baselined                                                                                |

Pass criteria (any option): every award `retrieved`, `reconciled` within 1% or $1, no
conflicts, no orphan actions. Only after that: a production enablement with its own approval,
bounded to `?limit=10` once, then reviewed before any schedule.

---

## 24. Final report (implementation closed Nov 29 2026, 12:55 UTC)

Evidence below is from production tables (`ingest_runs`, `ingest_progress`, `ops_gates`,
`sec_fundamentals`, `usaspending_contract_awards`) and Vercel deployment records. Times UTC.

### 24.1 SEC backfill: XOM, DMRC, XPRO (complete, verified)

| Job (dispatcher id)                                                                                                              | Dispatched | Completed | Metric-periods | Errors | Timed out | Verified                         |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------- | -------------- | ------ | --------- | -------------------------------- |
| sonar652-sec-revenue                                                                                                             | 11:20:18   | 11:20:35  | 19 / 19        | 0      | no        | gate passed                      |
| sonar652-sec-metrics-1 (gross_profit, operating_income, net_income, eps_diluted, operating_cash_flow)                            | 12:12:18   | 12:12:40  | 95 / 95        | 0      | no        | gate re-verified before dispatch |
| sonar652-sec-metrics-2 (capex, rd_expense, sbc)                                                                                  | 12:17:18   | 12:17:42  | 57 / 57        | 0      | no        | yes                              |
| sonar652-sec-metrics-3 (depreciation, rpo, inventory, receivables)                                                               | 12:22:18   | 12:22:45  | 64 / 64        | 0      | no        | yes                              |
| sonar652-sec-metrics-4 (purchase_obligations, assets, liabilities, equity, cash)                                                 | 12:27:19   | 12:27:40  | 75 / 75        | 0      | no        | yes                              |
| sonar652-sec-metrics-5 (long_term_debt, debt_noncurrent, debt_long_term_total, debt_current_portion, debt_current)               | 12:32:19   | 12:32:37  | 75 / 75        | 0      | no        | yes                              |
| sonar652-sec-metrics-6 (short_term_borrowings, commercial_paper, debt_and_leases_noncurrent, line_of_credit, shares_outstanding) | 12:37:18   | 12:37:39  | 75 / 75        | 0      | no        | yes                              |

All 460 requested metric-periods finished; each run took 17 to 27 s of its 240 s budget. The
revenue gate (`sonar652-sec-revenue-verified`) passed at every evaluation (last 12:37:18).

Resulting coverage (`sec_fundamentals`, after the runs):

| Ticker | Rows before | Rows after | Predecessor CIK rows | Successor CIK rows | Concepts | Annual frames    | First period | Last predecessor period (effective date) | Accessions | Null accessions |
| ------ | ----------- | ---------- | -------------------- | ------------------ | -------- | ---------------- | ------------ | ---------------------------------------- | ---------- | --------------- |
| XOM    | 32          | 192        | 160 (CIK 34088)      | 32 (2115436)       | 16       | CY2020 to CY2025 | 2020-12-31   | 2026-03-31 (2026-07-01)                  | 16         | 0               |
| DMRC   | 33          | 207        | 166 (CIK 1438231)    | 41 (2119322)       | 17       | CY2020 to CY2025 | 2020-12-31   | 2026-03-31 (2026-05-15)                  | 16         | 0               |
| XPRO   | 48          | 226        | 173 (CIK 1575828)    | 53 (2126198)       | 18       | CY2020 to CY2025 | 2020-12-31   | 2026-04-28 (2026-07-13)                  | 17         | 0               |

Annual revenue now available (filing CIK in brackets): XOM CY2020 to CY2025 $181.5B, $285.6B,
$413.7B, $344.6B, $349.6B, $332.2B (34088); DMRC $24.0M, $26.5M, $30.2M, $34.9M, $38.4M, $33.9M
(1438231); XPRO $675.0M, $825.8M, $1,279.4M, $1,512.8M, $1,712.8M, $1,607.1M (1575828).

Attribution checks (all pass): 0 frames with two CIKs for any of the three tickers; 0
predecessor facts on or after the effective date; 0 predecessor rows on another ticker; 0
successor-CIK rows on another ticker; 0 rows written for any other ticker during the run
windows; SUPN unchanged (1625297: 141 rows, last synced 06:42 by the daily ingest; 1356576: 53
rows); REAX and SKYD still unverified and untouched.

Known shape of the data, stated rather than filled: calendar Q4 quarters (CY2024Q4, CY2025Q4)
are absent for these filers because fiscal Q4 appears only in the 10-K; CY2026 annual frames
do not exist yet (first successor 10-Ks are due in 2027).

### 24.2 USAspending count and FY2026 award pilot (pilot stopped, not expanded)

| Job                                     | Dispatched     | Completed | Result                                                           | Verified    |
| --------------------------------------- | -------------- | --------- | ---------------------------------------------------------------- | ----------- |
| sonar652-usaspending-count              | 11:25:19       | 11:25:45  | all 20 fiscal years counted, `backfill-usaspending:count` = done | yes         |
| sonar652-award-pilot-fy2026, slot 12:30 | 12:30:20       | 12:30:48  | 25 pages, about 2,500 rows                                       | gate passed |
| slot 12:35                              | 12:35:20       | 12:35:46  | 25 pages, 2,499 rows                                             | gate passed |
| slot 12:40                              | 12:40:19       | 12:40:49  | 25 pages, 2,499 rows                                             | gate passed |
| slots 12:45, 12:50, 12:55               | not dispatched |           | jobs removed (deploy `39906c6` live before 12:45)                |             |

Fiscal-year counts (contract awards A to D with activity in the year): FY2008 3,993,545;
FY2009 2,960,650; FY2010 2,957,491; FY2011 2,793,427; FY2012 2,583,252; FY2013 2,021,642;
FY2014 2,059,235; FY2015 3,902,147; FY2016 4,321,506; FY2017 4,304,465; FY2018 5,009,240;
FY2019 5,938,976; FY2020 5,623,923; FY2021 5,759,122; FY2022 5,922,108; FY2023 5,970,631;
FY2024 5,927,050; FY2025 5,786,492; FY2026 4,718,894; FY2027 to date 201,130. Total
82,754,926 award-years (an award active in several years counts once per year).

Pilot outcome: 75 pages, 7,500 records seen in window 2025-10-01..2025-10-31, 7,476 rows
written (24 rejected as implausible), 7,358 new; checkpoint `backfill-usaspending:fy2026-2026`
at month 0, page 76, status `running` (completion state `partially_ingested`), no gaps, no
errors, window not reconciled because it was not exhausted. The scope gate therefore keeps
FY2026 award-table coverage partial, which is correct. No overlap: each run ended about 30 s
after it started, five minutes before the next.

Database: award table 211,510 to 218,868 rows; table size 778,756,096 to 780,673,024 bytes;
database 4,842,917,011 bytes at 10:35 and 4,847,332,499 bytes at 12:51 (all ingests included).

Run-log label: the three pilot runs are logged `skipped` in `ingest_runs` although they stored
rows. Cause: the route's response carried `skipped: <records skipped>` and the run logger
(`cronRunOutcome`) reads any truthy `skipped` as a skipped run. Fixed in this closure (the
response now says `records_skipped` and `rowsWritten`); no data effect.

### 24.3 Other runs in the window

`politician-realized-returns` failed at 11:19 UTC (`invalid input syntax for type bigint` on a
UUID). It is unrelated to Sonar 6.5.2 and pre-dates these changes; recorded for its owner.

### 24.4 Temporary jobs removed

All eight one-off entries (`sonar652-sec-revenue`, `sonar652-usaspending-count`,
`sonar652-sec-metrics-1` to `-6`, `sonar652-award-pilot-fy2026`; the earlier
`sec-metrics-a/b/c` names never ran) are removed from `src/lib/cron/dispatch-registry.js`
(`39906c6`, READY in production before 12:45). No `ingest-fundamentals` or
`backfill-usaspending` run started after 12:40:19. The dispatcher's gate support and the
database gates (`ops_gates`, `ops_evaluate_gate`) remain for future staged jobs; no job
references them now.

### 24.5 Costs

| Item                   | Cost                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Anthropic API          | $0 (no model calls, no benchmarks, no judges)                                                                |
| SEC EDGAR, USAspending | free public APIs: about 580 SEC frame requests (7 runs), about 95 USAspending requests (20 counts, 75 pages) |
| Vercel                 | 10 short function runs (17 to 30 s each) plus dispatcher ticks, within the plan                              |
| Supabase               | about 7,400 award rows and 600 SEC rows; storage change within normal variation                              |

### 24.6 Settings left as required

`SONAR_CONTRACT_TRANSACTIONS_INGEST` unset everywhere (transaction tables still 0 rows);
`SONAR_PRICE_CONTRACT` and `SONAR_PRICE_SYNC` untouched; `SEC_PREDECESSOR_MAPPING` unset (the
backfill used the per-request `predecessors=1`); model routing unchanged. Missing-data, entity
identity (SUPN guard, verified-only successions) and coverage (award scope gate) protections
unchanged.

### 24.7 Remaining limitations (production)

| Area                     | Limitation                                                                              | Where it is handled                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Award-level contracts    | the award table is the incremental feed plus a 7,358-row pilot; FY2026 coverage partial | Sonar withholds award-table ratios and treats absence as unknown; `docs/SONAR_GOV_CONTRACTS_WORKSTREAM.md` |
| Transaction obligations  | not ingested; isolated validation pending provider access                               | workstream; flag unset                                                                                     |
| Live research validation | paid smoke test not run                                                                 | to schedule with an explicit budget                                                                        |
| SUPN                     | two CIKs, withheld until a human verifies the registrant                                | identity-conflict guard                                                                                    |
| Prices                   | `adj_close` equals `close`, basis unrecorded                                            | price-shadow flags; contract flags off                                                                     |
| SEC quarters             | calendar Q4 quarters absent where only the 10-K reports them                            | stated in answers                                                                                          |

### 24.8 Final status

| Milestone                        | Status                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production deployment            | Done (`39906c6` and the closure commit)                                                                                                                     |
| Scoped SEC preflight             | Done                                                                                                                                                        |
| Revenue backfill                 | **Done and verified**                                                                                                                                       |
| All-metrics backfill             | **Done and verified** (27 metrics, 441 metric-periods)                                                                                                      |
| USAspending count                | **Done**                                                                                                                                                    |
| Award-universe backfill          | **Not done by design**: pilot stopped at 7,358 new rows; full backfill with the raw-row design is not viable (about 17 GB for FY2026); follow-up workstream |
| Transaction preview              | Not run: isolation required; no-write harness ready, provider access refused                                                                                |
| Transaction production ingestion | Off                                                                                                                                                         |
| Agency-code view                 | **Done** (SQL 05 applied)                                                                                                                                   |
| Migration-history reconciliation | Matrix done; no repair needed for 6.6                                                                                                                       |
| Live research validation         | Deterministic checks done; paid smoke test not run                                                                                                          |

Sonar 6.6 can start against the verified datasets: SEC fundamentals (including XOM, DMRC and
XPRO history), prices with their stated basis caveat, 13F holdings, Congress trades and the
contract warehouse history.

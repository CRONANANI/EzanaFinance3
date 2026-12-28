# Sonar 6.5.2 production closure

Nov 28, 2026. Evidence: `docs/SONAR_6_5_2_PRODUCTION_AUDIT.md`, which contains the observed production facts from read-only queries.

**What was not done:**

- No production change was made.
- No paid model call was made.
- No flag was changed.

## 1. Executive summary

The production database was audited directly. The audit found that most of the prepared schema is already deployed:

- 6.4 SQL 03, SQL 08 and SQL 09;
- 6.5.1 SQL 02;
- 6.5.2 SQL 02 to SQL 04, except the view step.

It also found three correctness problems:

- **The award table is not the award universe.** It is a capped incremental sample: DoD has 526 awards, RTX $11.4M in total.
- **Real agencies outside the supported 11 were read as "unresolved".**
- **SUPN files two legal registrants' figures under one ticker** (53 duplicate frames). That breaks the SEC preflight assumption (d).

All three were corrected in code, which Sonar now enforces:

- absence in the sample is unknown;
- sample-based ratios are withheld;
- conflicting filers are withheld;
- transaction completeness requires reconciliation.

**The rest is blocked or awaits approval.**

- **SEC backfill:** the preflight deviation (SUPN) needs a decision first.
- **Transaction preview:** blocked, because environment variables cannot be read or set (Vercel 403). Transaction flows can never be complete until the award universe itself is backfilled.
- **Live paid validation:** not started, pending authorization.

**Sonar 6.5.2 is not fully closed in production.**

## 2. Git SHAs

- **Initial:** `57a4407`.
- **Final:** the commit carrying this document (see `git log`), on `main`.

## 3. Deployed application SHA

`57a4407`, production deployment `dpl_BZJL7LUN4cq4TLMrHHmxkQpvfwHi` (READY). The closure commit deploys on push.

## 4. Production database audit

See the audit document, sections 1 to 2. Observed:

- every required table and view exists;
- RLS is on;
- grants match the prepared SQL;
- the migration history stops at 2026-11-18, and later changes were applied outside it.

## 5. Agency data verification

- All 11 supported agencies appear with their exact names.
- There are no variants.
- 96.4% of awards resolve to a supported agency code.
- 18 awards have a null awarding agency and 3 a null funding agency.
- 55 other real toptier agencies are now definite non-matches.

## 6. Contract obligation source verification

**Mapping.** "Award Amount" becomes `award_amount` (obligated to date, refreshed at sync). "Start Date" becomes `action_date`. 17 of 17 sample starts equal the performance start.

**Coverage, the blocking finding.** The table holds:

- the incremental feed since 2026-07-19;
- runs capped at 10,000 results;
- no historical backfill.

**Fix.** Award-scope gate (audit section 9.1).

## 7. SEC migration execution status

6.4 SQL 03 and SQL 08 were **already applied** before this task (observed):

- DMRC effective date 2026-05-15;
- the constraints;
- the function that references successions.

No SEC migration was executed in this session.

## 8. Historical backfill results

**Not run.** The preflight returned 53 duplicate frames against an expected 0. All 53 are SUPN, unrelated to XOM, DMRC or XPRO, but the runbook's stop condition applies.

**Options for approval** (section 22):

- (a) proceed for the three verified tickers, accepting the SUPN deviation as out of scope. SUPN is now withheld by Sonar regardless.
- (b) resolve SUPN first.

## 9. Duplicate-frame checks

| Ticker          | Duplicate frames | Status                                                      |
| --------------- | ---------------- | ----------------------------------------------------------- |
| XOM, DMRC, XPRO | 0                | No duplicates                                               |
| SUPN            | 53               | Identity conflict, withheld at query time. No data deleted. |

Guarded cleanup (6.5.1 SQL 04) does not apply to SUPN: there is no succession, so these are not predecessor duplicates.

## 10. Transaction schema deployment status

Deployed in production (observed):

- columns, primary key and FY check as prepared;
- RLS on, with no anon or authenticated grants;
- 0 rows.

## 11. Preview ingestion trial

**Blocked by access.** Setting `SONAR_CONTRACT_TRANSACTIONS_INGEST=1` in preview needs Vercel environment-variable permission. The API returned 403.

Code readiness:

- reconciliation gate;
- retries;
- timeouts;
- bounded batches (at most 50);
- idempotent upserts;
- conflict exclusion (tested on fixtures).

## 12. Production ingestion results

Not run. It depends on the preview trial and approval.

## 13. Reconciliation and coverage findings

Coverage states, as implemented and tested:

| State                     | Meaning                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Transaction available     | Rows exist for the award                                                                                                                    |
| Award reconciled          | Sync row `complete` = all pages read, no conflicts, and the sum of actions equals the cumulative amount (within 1% or $1)                   |
| Company-period complete   | Every award of the company that started by the period end is reconciled **and** the award universe is complete for the period (award scope) |
| Research metric available | Integrity checks pass on a complete company-period                                                                                          |

With the current award table, no company-period can be complete. Flow measures report unknown, never a sum of synced awards.

## 14. Agency-code activation

| Item                                 | Status                |
| ------------------------------------ | --------------------- |
| Columns, trigger and reference table | Deployed (observed)   |
| `contract_awards_resolved` view step | **Requires approval** |

Before the view step, capture the live definition (`pg_get_viewdef`), its dependants and its grants.

## 15. Corporate relationship table

Deployed and empty (observed). Group-scope screening is **not operational**: no verified rows and no read path in screens.

## 16. Price-contract shadow comparison

On observed rows for MSFT, NVDA, AAPL and XOM (2026-11-16 to 11-27), legacy and contract selections are identical.

**Basis cannot be verified.**

- Every stored row has `adj_close` equal to `close`.
- No provenance is filled.

**Flagged for review:** NVDA +31.5% on 2026-11-23.

Keep `SONAR_PRICE_CONTRACT` off. There is no dependency on the SEC or contract work.

## 17. Live research validation

**Stage A (no cost), done against real data read-only.**

- Deployed SHA verified.
- Coverage of the screen inputs verified: 733 tickers with congressional purchases in 12 months; 130 with an award in the sample; 181 with FY2026 warehouse history.
- XOM annual revenue absent before the backfill. Test 5 would report missing annual figures today.

**Stage B (paid): not started; requires approval.**

- Credits cannot be verified without a paid call or console access.
- The live model profile cannot be read (Vercel 403).

## 18. Research execution costs

None incurred.

## 19. Security and regression tests

**All suites pass:** every `test:sonar*`, `test:org*` and `test:research*`, plus `6-4-compat`, registrant, revenue, debt, price, provider, Quiver, market-sample, typed-relevance and model-routing.

**Investigated failures:**

- `test:research-company` test 10: stale assertion. The tool picker moved into `ValuationModelsWorkspace`. Test updated; no production change.
- `test:org-sonar` test 19: stale assertion. `1b08fe3` made quota-exempt accounts skip the org pool. Test updated to accept that.
- `test:rls` and `test:middleware`: need pgvector, which this sandbox lacks. Not run. An isolated database with pgvector is required; nothing was installed in production.

**New closure tests** (in `check-sonar-6-5-2.mjs`, 6 added, 32 total):

- agency non-match;
- award scope;
- partial-scope gating;
- reconciliation;
- SUPN conflict;
- price flags.

## 20. Outstanding production risks

See audit section 10. The most material:

- the capped and truncated award feed;
- the SUPN identity;
- out-of-history schema changes;
- environment variables not inspectable.

## 21. Rollback procedures

- **Code:** revert the closure commit.
- **SQL:** unchanged from `docs/SONAR_6_5_2_PRODUCTION_RUNBOOK.md`.

## 22. Remaining approvals, one at a time

1. **SEC revenue-only backfill.** `GET /api/cron/ingest-fundamentals?backfill=1&predecessors=1&metrics=revenue`.
   - Expected: rows under predecessor CIKs 34088, 1438231 and 1575828 for frames the successors did not file; no successor rows touched (upsert key `(cik, concept, frame)`).
   - Risk: low.
   - Rollback: 6.4 SQL 07.
   - Precondition: accept the SUPN deviation as out of scope, or resolve SUPN first.
2. **Award universe backfill** (`/api/cron/backfill-usaspending`, its `mode=count` first). This is a prerequisite for any complete contract measure, cohort or flow. Volume and quota sign-off are needed.
3. **Vercel environment access**, or the owner setting `SONAR_CONTRACT_TRANSACTIONS_INGEST=1` in preview, for the 10-award trial.
4. **`contract_awards_resolved` view recreation** with the code columns.
5. **Stage B live runs.** Test 3 first, then 2, with a hard cap: for example $5 and 2 requests. Credits must be confirmed by the owner first.

## 23. Readiness for Sonar 6.6

6.6 should not depend on transaction flows or cohort exposure until approval 2 completes. Ratio and valuation work can rely on:

- the integrity layer;
- the SEC loaders (with the conflict guard);
- the warehouse contract history.

## Final status

| Milestone                         | Status                                            | Evidence                          | Date verified | Remaining actions                                          | Risk                                                         | Rollback ready                |
| --------------------------------- | ------------------------------------------------- | --------------------------------- | ------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------- |
| A. Production database audit      | **Complete and production-verified** (read-only)  | Audit doc sections 1 to 8         | 2026-11-28    | Restore the migration history for out-of-band changes      | Low                                                          | n/a (read-only)               |
| B. Historical SEC backfill        | **Requires approval** (preflight deviation: SUPN) | Preflight output, audit section 7 | 2026-11-28    | Approval 1                                                 | Low; SUPN unrelated and withheld                             | Yes (6.4 SQL 07)              |
| C. Contract transaction ingestion | **Blocked by access**; schema deployed, 0 rows    | Audit sections 2, 4, 6            | 2026-11-28    | Approvals 2 and 3, then the preview trial, then production | High for completeness: the award universe is a capped sample | Yes (unset flag, drop tables) |
| D. Live Sonar validation          | **Requires approval** (Stage B); Stage A done     | Closure section 17                | 2026-11-28    | Approval 5                                                 | Medium (cost)                                                | n/a                           |

**Is Sonar 6.5.2 fully closed in production? NO.**

Blockers:

- the SEC backfill awaits approval and a SUPN decision;
- the award-universe backfill has not been run, so no contract measure can be complete;
- Vercel environment access is missing for the preview transaction trial;
- the paid live validation is unapproved.

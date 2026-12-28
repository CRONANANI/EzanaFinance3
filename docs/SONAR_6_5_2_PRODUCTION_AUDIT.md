# Sonar 6.5.2 production audit

**Observed** on Nov 28 2026, 21:39 to 22:10 UTC.

**Method and scope.**

- Read-only SELECT queries and catalog inspection only, through the authorized Supabase connection to project `jhdzpadfzrhiekcfgtai` (`CRONANANI's Project`, us-west-2, Postgres 17.6, status ACTIVE_HEALTHY).
- Nothing was modified.
- Facts below are observed unless marked as an estimate.

## 1. Environment

| Item                                              | Observed                                                                                                                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository HEAD at start                          | `57a4407` (contains `59ca5b2` and `57a4407`)                                                                                                                                                                                               |
| Deployed production SHA (Vercel `ezana-finance3`) | `57a4407`, deployment `dpl_BZJL7LUN4cq4TLMrHHmxkQpvfwHi`, READY. Production is not behind the repository.                                                                                                                                  |
| Database identity                                 | The project the app uses (`jhdzpadfzrhiekcfgtai`); 461 public tables                                                                                                                                                                       |
| Migration history                                 | Last recorded migration `20261118122042`. Later schema changes were applied outside the migration history (SQL editor). Their objects are present, see section 2.                                                                          |
| Feature flags                                     | **Not verifiable.** Vercel returned 403 forbidden for listing project environment variables. Flag state is inferred from data only: no transaction rows means transaction ingestion never ran.                                             |
| Scheduled jobs (`vercel.json`, 95 crons)          | `ingest-usaspending` daily 07:12, `enrich-contract-awards` hourly, `sync-company-contract-history` Sundays, `ingest-fundamentals` daily 06:40, `resolve-contractor-recipients` daily. `ingest-contract-transactions` is **not** scheduled. |
| Model routing                                     | `src/lib/sonar/model-routing.js` defaults to profile `current`. The live `SONAR_MODEL_PROFILE` value cannot be read (Vercel 403).                                                                                                          |
| Anthropic credits                                 | Not checked: checking needs a paid call or console access, and neither was authorized.                                                                                                                                                     |

## 2. Tables, constraints and RLS

| Object                                     | Approx. rows | RLS      | Notes                                                                                                                               |
| ------------------------------------------ | ------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `sec_fundamentals`                         | 559,452      | on       | PK `(cik, concept, frame)`; 222 MB                                                                                                  |
| `sec_registrant_successions`               | 5            | on       | All 6.4 SQL 03 constraints present (`verified_provenance`, `bounds`, `cik_format`, `distinct`). Select: authenticated yes, anon no. |
| `usaspending_contract_awards`              | 210,353      | on       | 16 indexes, including `awarding_toptier_code` (6.5.2 SQL 03); 742 MB                                                                |
| `contract_awards_resolved` (view)          | 210,353      | via base | Live definition does **not** expose toptier codes (the SQL 03 view step was not run)                                                |
| `company_contract_award_facts`             | 5,014        | on       |                                                                                                                                     |
| `company_contract_history`                 | 28,768       | on       | FY2017 to FY2026, 786 tickers, last sync 2026-11-22. Has `awarding_agency`.                                                         |
| `congress_trades`                          | 53,832       | on       |                                                                                                                                     |
| `sec_13f_holdings`                         | 2,028,539    | on       | 445 MB                                                                                                                              |
| `ticker_sectors`                           | 6,518        | on       | 6.5.1 SQL 02 columns present (`cik`, `effective_from`, `effective_to`, `is_current`)                                                |
| `price_data_cache`                         | 523,151      | on       | 6.4 SQL 09 columns present (`source`, `close_adjustment`, `currency`, `contract_version`), all null                                 |
| `usaspending_contract_transactions`        | **0**        | on       | 6.5.2 SQL 02 schema present exactly as prepared, including the FY check; no anon or authenticated grants                            |
| `usaspending_award_transaction_sync`       | **0**        | on       | As prepared                                                                                                                         |
| `corporate_entity_relationships`           | **0**        | on       | 6.5.2 SQL 04 present with every constraint; no grants                                                                               |
| `federal_toptier_agencies`                 | 11           | on       | 6.5.2 SQL 03 reference table; public read policy                                                                                    |
| Trigger `usaspending_awards_toptier_codes` |              |          | Present (6.5.2 SQL 03)                                                                                                              |
| Function `lobbying_publish_name_identity`  |              |          | References `sec_registrant_successions`, so 6.4 SQL 08 is applied                                                                   |

**Schema differences.**

- The prepared 6.5.2 SQL 02, SQL 03 (except the view step) and SQL 04, and the 6.4 SQL 03, SQL 08 and SQL 09, are all present in production.
- None of them is in `supabase_migrations`.
- The repository's runbook treated them as pending. They had already been applied by the owner before this audit.

## 3. Contract amount semantics (Part 4.A)

**The ingestion mapping** (`src/app/api/cron/ingest-usaspending/route.js`):

- `award_amount` comes from the USAspending search field "Award Amount".
- `action_date` comes from "Start Date".

**Compared with the award API** (`company_contract_award_facts`), 17 awards overlap:

| Comparison                                                | Awards (of 17) |
| --------------------------------------------------------- | -------------- |
| Stored amount equals `total_obligation`                   | 10             |
| Stored amount within 1% of `total_obligation`             | 13             |
| Stored amount equals the ceiling (`base_and_all_options`) | 4              |
| Stored amount equals `base_exercised_options`             | 8              |
| Start equals `pop_start`                                  | 17             |
| Start equals `date_signed`                                | 7              |

**Reading the amounts.** The stored figure mostly behaves as obligated to date, refreshed at sync time, with drift as awards are modified later. The 4 ceiling-equal cases are awards where obligations equal the ceiling, which happens when an award is fully funded. The sample is too small (17) to certify the field on its own. Certification rests on the documented source-field mapping plus the reconciliation gate added in this closure: an award counts as complete only when its actions sum to its cumulative amount.

**Reading the dates.** `action_date` is the period-of-performance start (17 of 17). Transaction action dates exist at the source (`/api/v2/transactions/`) but are not ingested (0 rows).

**Future start dates:** 1,766 awards start after today, up to 2027-12-26. These are valid not-yet-started awards. Performance ends after today are not treated as errors.

## 4. Coverage of the award table: the main finding

| Fact                                   | Observed                                                                                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sync history                           | First row synced 2026-07-19; last 2026-11-28 07:12                                                                                                                                                      |
| Ingest checkpoints (`ingest_progress`) | Only `incremental-usaspending` (window 2026-11-21 to 2026-11-28, last run ingested 9,981 of the 10,000-result search cap). **No `backfill-usaspending` checkpoint**: the historical backfill never ran. |
| Awards by fiscal year of start         | FY2025: 854; FY2026: 53,908; FY2027 (two months old): 154,100; at most a few hundred a year before FY2024                                                                                               |
| Agency mix                             | GSA 174,794 awards. **Department of Defense: 526 awards, $3.6B.**                                                                                                                                       |
| Example: RTX                           | `contract_awards_resolved` has 44 awards totalling $11.4M. `company_contract_history` has RTX FY2025 at $31.4B.                                                                                         |
| Example: LMT                           | 23 awards ($20.3B, mostly old long-running awards) against $75.4B in FY2025 history                                                                                                                     |
| Resolved recipients                    | 35,530 of 210,353 rows (282 tickers)                                                                                                                                                                    |

**Conclusion.** `usaspending_contract_awards` is a capped sample of recently active awards, not the award universe for any period. Every Sonar measure that sums it was overstated as a total or treated absence as zero:

- the 6.5.1 award-start cohort ratio and growth;
- "new awards in the window";
- the funding-agency path.

The fix is in section 9.

## 5. Agency names (Part 4.C)

| Result                                    | Observed                                                                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Awarding values                           | 66 distinct non-null toptier names; **18** awards with a null awarding agency                                                                                   |
| Funding values                            | 83 distinct; **3** with a null funding agency                                                                                                                   |
| Supported agencies                        | All 11 appear with their exact canonical USAspending names. No spelling variant of a supported agency exists, so `SOURCE_ALIASES` stays empty.                  |
| Codes                                     | 202,677 of 210,353 awards carry `awarding_toptier_code` (the trigger and backfill ran). The 7,676 without a code are the 18 nulls plus agencies outside the 11. |
| Awarding coverage by canonical resolution | 202,677 / 210,353 = **96.4%** of awards resolve to one of the 11 supported agencies                                                                             |
| Other real agencies                       | 55 awarding (and more funding) toptier agencies outside the 11, such as Agriculture, Interior, Commerce and EPA                                                 |
| Awarding differs from funding             | 1,105 awards                                                                                                                                                    |

**Defect found and fixed.** A real agency outside the 11 resolved as "unmatched", which made a supported-agency filter return _unknown_ instead of _no_. The observed names are now listed (`OBSERVED_OTHER_TOPTIER`) and resolve as a definite non-match. Genuinely unseen spellings stay unresolved.

## 6. Transaction readiness (Part 4.D)

| Item                         | Observed or estimate                                                                                                                                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transaction rows / sync rows | 0 / 0 (observed)                                                                                                                                                                                                                   |
| Unique awards in the table   | 210,353 (observed); resolved to tickers: 35,530 rows                                                                                                                                                                               |
| Actions per award            | Observed only on the 17 awards with facts: mean 19.9, median 5, 2 at the 100-action page cap. Lower bound 339 actions. **The average for the resolved universe is not established.**                                               |
| Volume estimate              | 35,530 resolved awards times an unknown mean. At the observed median of 5, about 180,000 rows; at the observed mean of 20, about 700,000 rows. This is an estimate with a wide band; storage is roughly 40 to 200 MB with indexes. |
| Provider requests            | At least one per award (free public API), so at least 35,530 for the resolved universe                                                                                                                                             |
| Completeness ceiling         | Even with every award reconciled, **no company-period is complete** while the award table is a capped incremental sample (section 4).                                                                                              |

## 7. SEC succession data (Part 6)

| Check                      | Observed                                                                                                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verified successions       | XOM 34088 to 2115436 (eff. 2026-07-01, 0001193125-26-291990); DMRC 1438231 to 2119322 (**eff. 2026-05-15**, 0001437749-26-017527); XPRO 1575828 to 2126198 (eff. 2026-07-13, 0001104659-26-083106). All `verified_by = sonar-6.4-review`. |
| Unverified                 | REAX 1862461 to 2136387; SKYD 813828 to 2041610 (both `verified = false`, unchanged)                                                                                                                                                      |
| Preflight (6.4 SQL 04) (a) | 0 rows under each predecessor CIK, as expected                                                                                                                                                                                            |
| (b)                        | XOM, DMRC and XPRO have instant and quarterly rows only, from successor CIKs, as expected                                                                                                                                                 |
| (c)                        | SUPN is the only ticker with two CIKs, as expected                                                                                                                                                                                        |
| (d)                        | **53 duplicate frames, expected 0.** **All 53 are SUPN** (CIKs 1356576 and 1625297), across 10 concepts from CY2023 to CY2026Q3I.                                                                                                         |
| (e)                        | No CY2025 annual revenue for XOM, DMRC or XPRO, as expected (this is what the backfill restores)                                                                                                                                          |

**SUPN detail.**

- The two CIKs file different figures for the same frames. For CY2025 revenue: CIK 1356576 reports $719.0M and CIK 1625297 reports $1,239.0M. Shares differ as well (58.2M against 118.0M).
- `company_industry` maps SUPN to 1625297.
- This is a legal-identity conflict under one ticker, unrelated to the three verified successions.
- Before this closure, the loader picked one of them arbitrarily.

## 8. Price data (Part 15, observed rows)

| Check                                      | Observed                                                                                                                                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rows                                       | 523,151, 372 tickers, latest 2026-11-27                                                                                                                                                                              |
| `adj_close` vs `close`                     | Equal on **every** row (0 differ)                                                                                                                                                                                    |
| Rows without volume                        | 0                                                                                                                                                                                                                    |
| Zero or missing closes                     | 0                                                                                                                                                                                                                    |
| Provenance columns (SQL 09)                | Present but null on every row: writers do not fill them yet                                                                                                                                                          |
| MSFT, NVDA, AAPL, XOM, 2026-11-16 to 11-27 | Legacy and contract selections are identical (same price, same date) for all four. NVDA moved from 125.53 on 11-20 to 165.05 on 11-23 (+31.5% in one session), which is now flagged `large_one_day_move` for review. |

**Implication.** Because `adj_close` always equals `close` and no basis is recorded, the store cannot show whether a close is split-adjusted. Pairing a stored close with a historical share count across a split cannot be verified. `SONAR_PRICE_CONTRACT` stays off.

## 9. Corrections made from these findings (code only, no production changes)

1. **Award-table scope gate.** `src/lib/contractors/award-scope.js` reads `ingest_progress`. Until a completed backfill covers the period:
   - an award's absence is unknown, not zero ("new awards in the window", funding-agency awards);
   - cohort ratios and changes are withheld (`coverage_partial`);
   - no company-period is complete for transaction flows.
   - This changes the Congress, contracts and 13F screen in production: of 733 tickers with congressional purchases in the last 12 months, 603 have no award in the sample and were previously failed. They are now unknown (observed counts).
2. **Awarding-agency fiscal-year measure reads the warehouse history.** `company_contract_history` (complete corpus with `awarding_agency`) replaces the award sample for the awarding basis.
3. **Observed non-supported agencies are definite non-matches** (section 5).
4. **SEC identity conflicts are withheld.** Two CIKs filing one ticker's frame with no verified succession: neither figure is used, and the frame is named in the screen and comparison limitations (SUPN).
5. **Transaction completeness means reconciled.** A sync row is `complete` only when all pages were read, there were no conflicting records, and the actions sum to the award's cumulative amount (1% or $1). The ingestion route takes awards from the universe Sonar reads, retries once on 429 or 5xx, and times out each request.
6. **Price shadow flags** `basis_unrecorded` and `large_one_day_move`.

## 10. Unresolved operational risks

- The award table is a capped incremental sample. The daily runs hit the 10,000-result cap, so even recent windows are truncated, and the historical backfill was never run.
- Production flags cannot be inspected (Vercel 403), so preview-only flag changes are not possible from this session.
- SUPN identity conflict (needs a human decision on which CIK is the security).
- 6.4 SQL 03, SQL 08, SQL 09, 6.5.1 SQL 02 and 6.5.2 SQL 02 to 04 were applied outside the migration history; the history no longer describes the schema.
- Price basis unrecorded; one large NVDA move to review.

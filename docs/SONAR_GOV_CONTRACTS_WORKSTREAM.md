# Government-contract data: follow-up workstream (separate from Sonar 6.6)

Opened Nov 29 2026 at the close of Sonar 6.5.2. This workstream does **not** block Sonar 6.6
financial-modelling work. Sonar keeps its current protections while it runs: award-table
measures are marked partial (an absent award is unknown, never zero; cohort ratios are
withheld), contract evidence comes from the warehouse history, and transaction-level flows stay
unavailable.

## Why the legacy design stops here

The 6.5.2 activation measured the problem (`backfill-usaspending:count`, Nov 29 2026, 11:25 UTC):

| Fact                                                    | Value                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------- |
| Contract awards with activity, FY2008 to FY2027 to date | 82,754,926 award-years                                          |
| FY2026                                                  | 4,718,894 awards                                                |
| FY2027 to date (Oct 1 to Nov 29 2026)                   | 201,130                                                         |
| Stored row size today (`raw` jsonb dominates)           | about 3.6 to 3.7 KB                                             |
| FY2026 at that size                                     | about 17 GB                                                     |
| All years at that size                                  | about 300 GB                                                    |
| Database today                                          | about 4.8 GB                                                    |
| FY2026 average per day                                  | about 13,000 awards, above the API's 10,000-record page ceiling |

The legacy route stores every award with its raw JSON and partitions only by date. At FY2026
volume even single-day windows exceed the page ceiling, so a date-only walk cannot reach
complete coverage, and the storage cost is out of proportion to what Sonar reads: about 17% of
stored awards resolve to a public ticker (35,544 of 211,510 on Nov 28).

The bounded FY2026 pilot (Nov 29) confirmed the mechanics (pages, checkpoint, idempotent
upserts) and was stopped after its approved slots. It was not expanded and must not be expanded
with the current design.

## Recommended architecture (compact)

1. **Verified public-company recipients.** A reviewed map from USAspending recipient (UEI /
   `recipient_id`, parent UEI) to ticker and CIK, with dated validity and provenance, built from
   the existing `contractor_recipients` / `contractor_tickers` and the SEC registrant map. Only
   these recipients are ingested at award level. Unmapped recipients contribute only to
   aggregates.
2. **Aggregated contract history.** Per ticker, fiscal year and toptier agency: obligations,
   award counts and action counts, from USAspending's recipient and category aggregate endpoints
   (or the bulk award files, aggregated in flight). This extends today's
   `company_contract_history` warehouse and is what screens, ratios and comparisons read. Small:
   thousands of rows a year, not millions.
3. **Selective award-level records.** Award rows only for mapped public-company recipients and
   only the columns Sonar uses (ids, recipient, parent, amounts, agency codes, dates, type,
   NAICS / PSC). No raw jsonb in the hot table; when needed, raw payloads go to object storage
   keyed by award id. Expected size: hundreds of MB, not tens of GB.
4. **Dated transaction obligations.** Transaction-level actions for those awards only, loaded
   per award with reconciliation to the award's obligated amount (the 6.5.2
   `ingestAwardTransactions` logic, 1% or $1). This is what period-flow measures read.
5. **Coverage ledger.** Per ticker and fiscal year: which sources are complete (aggregate,
   award, transaction), with dates. Sonar's scope gate reads the ledger, so "complete" is a
   recorded fact, not an inference.

Partitioning for any award-level walk: by recipient (the mapped set), not by date alone; where a
date partition is needed, add award type and agency so no slice can exceed the page ceiling.

## Acceptance criteria (before Sonar treats contract coverage as complete)

- Recipient map reviewed; every mapped recipient has provenance and dates.
- Aggregates for the mapped set reconcile to USAspending's own recipient totals per fiscal year
  within 1%.
- Award-level rows for the mapped set reconcile to the aggregates.
- Transaction reconciliation passes for a sample of the largest awards, then for the full
  mapped set, in an isolated environment first (see below).
- Coverage ledger populated; scope gate switched to the ledger.

## Transaction ingestion: isolation first

Preview deployments share the production Supabase project, so the flag
`SONAR_CONTRACT_TRANSACTIONS_INGEST` stays unset in every environment. Validation options:

- **No-write dry run (ready):** `scripts/dryrun-contract-transactions.mjs` runs the production
  ingest logic against live USAspending with an in-memory store and no Supabase client. It
  needs `api.usaspending.gov` allowed for the workspace (claude.ai Settings, Capabilities);
  on Nov 29 2026 the egress proxy refused it, so the 10-award run returned "request failed"
  for every award and wrote nothing.
- **Separate Supabase test project** with a branch-scoped Vercel preview, when a write-path test
  is needed.

## Existing assets to reuse

- `src/lib/contractors/award-backfill.js`: window splitting, per-window reconciliation,
  completion states (for any bounded walk that remains).
- `src/lib/contractors/award-scope.js`: the scope gate (to be pointed at the coverage ledger).
- `src/lib/contractors/transactions.js`: normalization, de-duplication, reconciliation.
- `src/lib/contractors/agencies.js`: agency resolution; `contract_awards_resolved` now exposes
  `awarding_toptier_code` / `funding_toptier_code` (SQL 05).
- Dispatcher gates (`gate`, `skipIfDone`, `ops_evaluate_gate`) for any staged job.

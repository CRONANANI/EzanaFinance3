# Sonar benchmark validation: summary (Nov 30 2026)

**Result: 0 Pass, 4 Partial, 1 Fail.** Live data correctness is unverified for all five (no
signed-in run from this session); fixture renders and deterministic routing traces were used
and are labelled as such.

| #   | Family               | Status  | Why                                                                             |
| --- | -------------------- | ------- | ------------------------------------------------------------------------------- |
| 01  | Screening            | Partial | Route and composition match the benchmark; needs one signed-in run              |
| 02  | Correlation          | Fail    | No correlation computation or matrix card exists                                |
| 03  | Valuation            | Partial | All model parts render; lead visual differs from the benchmark                  |
| 04  | Technical            | Partial | Correct route (after fix); candles not full width, no levels card               |
| 05  | Government contracts | Partial | Honest prose and charts; no leading coverage banner, no hatched no-record years |

## Answers

1. **Pass:** none fully (01 passes everything but the live run).
2. **Partial:** screening, valuation, technical, government contracts.
3. **Fail:** correlation.
4. **Shell:** preserved on every rendered family at all six widths, including the Quick
   computed state.
5. **Adaptive composition:** yes for screen, valuation, technical, government, lobbying,
   ownership, comparison and macro (different lead visuals and card sets). Correlation has no
   composition of its own and would fall back to generic cards.
6. **Most dangerous correctness issues:** (a) screen conditions read as DCF assumption changes
   (fixed); (b) every bars answer described as a country ranking in the methodology (fixed);
   (c) correlation questions handed off as screens (fixed); (d) live figures not yet checked
   against filings for any benchmark (open).
7. **Most severe rendering issues:** correlation has no matrix; the government answer does not
   lead with coverage; technical and valuation lead visuals are not the benchmark's full-width
   charts.
8. **Before 6.7 is stable:** R-1 (correlation panel), C-3 (coverage banner first), C-1 and
   C-2 (lead visuals), and signed-in runs of the five benchmark questions (L-1).
9. **6.8 scope after stabilization:** correlation and relationship analytics (rolling
   correlation, clustering, benchmark-relative), the scope panel with rerun, award-level
   contract timelines, and a saved-run visual regression suite against these benchmarks.

Detail: `SONAR_BENCHMARK_TO_PRODUCTION_VALIDATION_MATRIX.md`, backlog
`SONAR_BENCHMARK_FIX_BACKLOG.md`.

## Update: 6.7 final integration (Nov 30 2026, fixture-verified, live BLOCKED)

| #   | Family               | Status  | Change                                                                                                                                                                       |
| --- | -------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Screening            | Partial | Owner, relevance gate, data quality and coverage scope from the architectural repair (18b76d7); live run BLOCKED                                                             |
| 02  | Correlation          | Partial | Was Fail. Return correlation computed (split-adjusted daily log returns, Pearson, 60-session minimum), matrix lead, pairs, rebased paths, scope and method; live run BLOCKED |
| 03  | Valuation            | Partial | Cash-flow history and editor full width                                                                                                                                      |
| 04  | Technical            | Partial | Price chart full width; no levels card (never invented)                                                                                                                      |
| 05  | Government contracts | Partial | Desk Summary leads with coverage; missing years stated as missing, not zero                                                                                                  |

Per-dimension statuses and the release gates: `docs/SONAR_6_7_RELEASE_ACCEPTANCE.md`.
Decision: NO-GO for acceptance until Gate 8 (signed-in live runs) is done.

## Update: release remediation (Nov 30 2026, fixture-verified, live BLOCKED)

| #   | Family               | Status  | Change                                                                                                   |
| --- | -------------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| 01  | Screening            | Partial | Desk Summary collapse at 768 to 1280 fixed (span clamp); CRDO qualifies on stored data                   |
| 02  | Correlation          | Partial | Price provider, basis, method, overlaps and missing sessions in the evidence registry; bases never mixed |
| 03  | Valuation            | Partial | Assumptions fit 320 px                                                                                   |
| 04  | Technical            | Partial | Full-width lead; price levels from swing pivots, none never invented                                     |
| 05  | Government contracts | Partial | Record states drawn in the chart (recorded, zero, no record, in progress, unknown)                       |

"Partial" here means every fixture-level dimension passes and the authenticated production run
(Gate 8) is BLOCKED. Decision: NO-GO. See `docs/SONAR_6_7_RELEASE_ACCEPTANCE.md`.

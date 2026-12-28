# Sonar benchmark fix backlog (Nov 30 2026)

Severity: P0 blocks 6.7 stability, P1 needed for benchmark parity, P2 polish. Done items were
fixed and tested in this pass.

## Routing / scenario detection

| ID   | Sev | Issue                                                                                                     | Fix                                                                                                         | Code                                           | State |
| ---- | --- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----- |
| RT-1 | P0  | Screen conditions parsed as DCF assumption changes                                                        | Guard with `isCompanyScreenText`                                                                            | `finmodel/plan.js`, research route             | Done  |
| RT-2 | P1  | Chart-reading questions not technical                                                                     | Chart wording cue                                                                                           | `dashboard/tasks.js`, `answer-contract.js`     | Done  |
| RT-3 | P1  | Correlation had no family; read as a screen                                                               | `correlation` family, contract, theme; contract-gated hand-off                                              | `answer-contract.js`, `landing-query/route.js` | Done  |
| RT-4 | P2  | "How has Palantir's federal contract business changed?" gets no Composer analysis (canonical intent null) | Map federal-contract change questions to `government_contract_dependency` or a contracts-history capability | `semantic/canonical-intent.js`                 | Open  |

## Data retrieval

| ID  | Sev | Issue                                           | Fix                                                                                                                                                                                                                                             | Code                              | State |
| --- | --- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----- |
| R-1 | P0  | No correlation computation for a set of tickers | Engine panel: daily closes from the price store (`getDailyOhlcv`), log returns, aligned sessions, pairwise Pearson matrix, return and volatility per ticker, tightest and loosest pairs, OLS fit for one pair; like `engine/technical-panel.js` | new `engine/correlation-panel.js` | Open  |

## Analytical correctness

| ID  | Sev | Issue                                                         | Fix                                                                                                           | Code                | State |
| --- | --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- | ----- |
| A-1 | P0  | Methodology card claimed a country ranking for any bars chart | Country wording only for country ranks                                                                        | `research-board.js` | Done  |
| L-1 | P0  | No live verification of benchmark figures                     | Signed-in runs of the five benchmark questions; compare against SEC XBRL, 13F, price store and contract table | manual              | Open  |

## Dashboard composition

| ID  | Sev | Issue                                                                                         | Fix                                                                                               | Code                                                       | State            |
| --- | --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------- |
| C-1 | P1  | Valuation does not lead with full-width cash generation (FCF and capex stacked, capex % line) | Add `valuation_cashgen` part from `cashFlowHistory`, span 12, first                               | `dashboard/valuation-parts.js`, `cards.js`                 | Open             |
| C-2 | P1  | Technical candles share a row; no "where price sits" levels card                              | Candles span 12 when theme is technical; RSI 8 + levels 4                                         | `dashboard/technical.js`, `TechnicalCard.jsx`, `layout.js` | Open             |
| C-3 | P0  | Government answer does not lead with a coverage banner                                        | Coverage banner card first when coverage is partial; fiscal-year bars hatch years with no records | `dashboard/coverage.js`, government parts                  | Open             |
| C-4 | P1  | Correlation cards: matrix, scope, pair ranking, scatter with fit, rebased lines               | Cards in `cards.js` (bento 3/4/5 with tall cells)                                                 | `cards.js`, `layout.js`, new card components               | Open (after R-1) |
| C-5 | P1  | KPI filler tiles                                                                              | Measure-led strip when measures exist                                                             | `research-board.js`                                        | Done             |

## Visual design implementation

| ID  | Sev | Issue                                                                                                               | Fix                                                                                       | Code                      | State                   |
| --- | --- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------- | ----------------------- |
| V-1 | P2  | Desk Summary "Market context" block shows "Market data is not available" when the quote fails (seen in the harness) | Hide the block when there is no quote, rather than an empty-state card inside the summary | Desk Summary market block | Open (check live first) |

## Interactions / UX

No open items: Compose suggestions, overlay, validation and collapse pass (`check-sonar-6-7-stabilization`).

## Responsiveness

No open items: no page overflow or console error at 1440, 1280, 1024, 768, 390, 320 for the
four rendered benchmarks.

## Missing-data handling

| ID  | Sev | Issue                                                                                | Fix                                                                      | Code             | State |
| --- | --- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------- | ----- |
| M-1 | P1  | Fiscal years with no contract records are interpolated in the obligations area chart | Bars with hatched "no records" years, never a line through missing years | government parts | Open  |

## Methodology / disclosure

| ID  | Sev | Issue                                                                                        | Fix                                   | Code       | State |
| --- | --- | -------------------------------------------------------------------------------------------- | ------------------------------------- | ---------- | ----- |
| D-1 | P2  | Valuation sensitivity and bridge marked "sample" in the benchmark must come from the one DCF | Already enforced (6.6); keep the test | `finmodel` | Holds |

## After the final integration pass (Nov 30 2026)

Done: composition owner, relevance gate, evidence registry, data quality, coverage denominator
(architectural repair 18b76d7); correlation computation and dashboard, government
coverage-first, full-width valuation and technical leads (final integration).

Open:

1. **Gate 8, live verification (blocker).** One signed-in run of each benchmark question,
   compared against the acceptance table.
2. **CRDO absent from the semiconductor screen.** Apply
   `docs/sonar/sql/SQL_01_crdo_cusip_mapping.md` (from 18b76d7) and re-run the screen.
3. **Correlation evidence.** Register the daily price source as an evidence row so "Evidence
   and sources" is not 0 on a pure correlation answer.
4. **Technical levels card.** Needs a support and resistance computation first; never invent
   levels.
5. **Government chart.** Draw missing fiscal years as hatched no-record bars.
6. **Overflow.** The screen dashboard has 23 elements wider than their box at 768 to 1280 px;
   the technical fixture has 4 at every width (both pre-existing).
7. **Correlation 6.8.** Rolling windows, clustering, factor decomposition.

## After the release remediation (Nov 30 2026)

Closed: screen and technical overflow (root causes fixed, 0 at six widths in fixtures),
correlation evidence attribution, government record states in the chart, CRDO mapping (already
applied, verified read-only), technical price levels (swing pivots, explicit unavailable state),
test inventory reconciled. Detail: `docs/SONAR_6_7_RELEASE_REMEDIATION_REPORT.md`.

Open:

1. **Gate 8 (blocker):** signed-in production run of each benchmark question, including CRDO's
   presence and an FMP split-continuity spot check.
2. **Government coverage metadata:** producers to send the dataset coverage window so "unknown"
   years appear in production charts.
3. **`test:quant`:** decide the Quant Lab name in `src/lib/brand.js` and help content.

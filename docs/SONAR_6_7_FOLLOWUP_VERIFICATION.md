# Sonar 6.7: verification of the 6.6 follow-up requirements

Date: 2026-11-29. Commit verified: `a9034b6`, Sonar 6.7 as pushed by a parallel development session. This record comes from a second session that had built a separate 6.7 implementation in the same window. That implementation was **not** pushed: `main` already held a complete 6.7, and it was not overwritten or duplicated. Instead, the second session independently checked `a9034b6` against the follow-up requirements set for 6.7.

## Method

- **Fixtures.** Eight deterministic research runs, shaped like the live stream state. Each is synthetic and labelled as such:
  - NVIDIA technical;
  - Microsoft DCF (the production 6.6 model on synthetic statements);
  - Palantir contracting;
  - AI lobbying;
  - Apple 13F;
  - rates and the dollar;
  - NVIDIA succession;
  - a three-company comparison.
- **Rendering.** The real `ResearchBoard` was bundled from `main`, with `theme-variables.css` and `ds.css`, and opened in headless Chrome at 1440, 1280, 1024, 768, 390 and 320px (48 runs).
- **Calls.** No provider, API or model call was made. The Desk Summary's market-context chart shows its unavailable state.

## Results

| #   | Requirement                                               | Result on `a9034b6`                                                                                                                                                                                                                                |
| --- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | One authoritative DCF                                     | One "Valuation summary" and one per-share value on the Microsoft dashboard. No v2 DCF card beside the workbench.                                                                                                                                   |
| 2   | Reuse the corrected workbench and contracts               | The valuation card is `ValuationSection` with `ModellingWorkbench`; 6.6 suite 59/59                                                                                                                                                                |
| 3   | Saved model context for follow-ups                        | 6.6 follow-up tests pass (QA11 and QA13: snapshot rerun, telemetry `modelSnapshot`, route wiring)                                                                                                                                                  |
| 4   | Assumption changes update the visuals, never the facts    | WACC 10% in the editor: summary $158.46 → $130.36, sensitivity base cell $130.36, "Modified by you" shown, 0 network requests. Facts unchanged (6.6 QA9).                                                                                          |
| 5   | Financial safeguards kept                                 | 6.6 suite (price provenance, WACC completeness, peer comparability, missing data): 59/59                                                                                                                                                           |
| 6   | No mobile overflow, clipped tables or overlapping metrics | 48 runs with 0 horizontal page overflow and 0 console errors; 0 label/value overlaps. At 1440px no table is clipped. At 1024 and 390px the wide valuation tables scroll inside their own cards (`.vsn-tablewrap`, as in 6.6), never past the page. |
| 7   | Run the 6.6 regressions with the 6.7 tests                | `test:sonar-6-6` 59/59, `test:sonar-6-7` 43/43, `test:sonar-valuation` 22/22. All 75 `check-sonar-*` and `check-org-sonar*` suites: 1,289 passed, 0 failed.                                                                                        |

The NVIDIA technical dashboard carries no valuation cards; the Microsoft dashboard carries no share-price chart.

## Notes for a later pass

- **Technical chart on the board.** The board shows the close-price line for a technical question. The adaptive report's candle and RSI chart (`SonarTechnicalChart`) could become a board card once deep runs carry a technical panel; today they do not.
- **Parts as separate cards.** The valuation model is one dashboard card, with the workbench ordering its own parts by the 6.6 plan focus. Splitting the parts into separate bento cards would need one shared edit state across cards. The alternate implementation did this with a `WorkbenchProvider`; it was not merged.

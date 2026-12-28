# Sonar response experience repair (Nov 29 2026)

This repairs the integration that kept the Sonar 6.7 dashboard composer from driving real answers. It does not add a second dashboard engine.

Traces are in `docs/SONAR_DASHBOARD_INTEGRATION_VALIDATION.md` and screenshots in `docs/sonar/response-repair/`.

## 1. Screenshot findings

The brief describes eleven screenshots of one Microsoft DCF answer. The image files themselves were not attached to this session, only the written brief, so the findings below come from its descriptions (problems A to H).

I reproduced the answer faithfully with the `msft-dcf-memo` fixture. It is the same question, classified the same way, and it runs through the real 6.6 engine. The reproduction showed:

- a document-style memo ("Investment view", "Material risks, ranked", transparent sections);
- no valuation cards, even though the 6.6 workbench was in the data;
- no charts;
- no tools row and no follow-ups;
- the contents menu below the query bar, with an outline box running through the menu labels.

See `before-msft-dcf-memo-1440.webp`.

## 2. Actual rendering architecture

```
SonarExperience / DeepResearch
  -> ResearchReport
       board?  ResearchBoard -> composeDashboard -> validateDashboardSpec -> SonarAnswerFrame (menu, query bar, tools, follow-ups)
       else    SonarAnswerFrame + document sections (ReportDeskSummary, CompositionReport, InvestmentMemo, ResearchChart list, EvidenceExplorer)
```

`board` decided everything. Before this repair it was true only when `report.format !== 'investment_memo'`.

## 3. Root causes

1. **Memo bypass (the main cause).** `isInvestmentMemo` (research-spec.js) makes any deep, risk, dependence or "analyze" question about one company an investment memo. The Microsoft DCF question classifies as deep and clear, with the angles financials and valuation. It became `format: 'investment_memo'`.
   - ResearchReport, and DeepResearch's `boardUp` and `onBoard`, then skipped ResearchBoard, so the 6.7 composer never ran.
   - The fallback document path renders no valuation workbench, no tools row (`tools` was never passed) and no follow-ups. DeepResearch also withheld the query bar and Back.
   - The Palantir government-dependence question took the same path.
2. **Contents menu offset.** The menu is `position: sticky; top: navbar + 16px` (80px). When the answer starts higher than 80px, as it does on /sonar where the run begins 24px into the page, the browser pushes the sticky menu down to 80px at scroll 0. The menu started 56px below the query bar on every board.
3. **Outline through the menu.** `.sdr-report` drew a 1px outline with 1.5rem padding. The wide answer frame hangs the menu in the page margin, so the outline's left edge crossed the menu labels and its padding shifted the menu and toolbar.
4. **Two sets of figures.** `valuationMetrics` (what the writer and the methodology audit read) used the v2 engine's scenarios and grid even when the 6.6 workbench ran. Prose could state bear $124 and bull $202 beside cards showing $107 and $230. Figures quoted from the 6.6 model were also not in the audit's computed metrics.
5. **Theme gaps.**
   - "Who owns Apple?" classified as a ranking.
   - "Who could succeed Jensen Huang?" classified as a ranking.
   - Supply-chain and geopolitical questions were general research, and their exposure charts were rejected as unrelated.
6. **Capex sensitivity not preferred.** The 6.6 planner's preferred grid ignored "sensitivity to capex", so the WACC grid led.

## 4. Composer integration failures (answers to section 3 of the brief)

The candidates were generated, and the 6.6 outputs existed (`panels.valuation.modelling`). `composeDashboard` was never called for memos, so nothing was validated or rejected: the old document layout was used instead (questions 7, 11 to 14).

The workbench was in the data but not displayed (question 14). Quick, standard and deep do not change card availability beyond the existing deep-section gating (`canRender`).

## 5. Missing visualization candidates

Added deterministic adapters over existing verified values:

- **`valuation_kpis`:** value per share; the market comparison, or why it is withheld; WACC; terminal share of EV.
- **`valuation_capex`:** reported fiscal-year capex windows from `history.capexHistory` (now kept on the model), then the model's capex path and projected FCFF.

Both read the shared WorkbenchProvider live state and do no calculation of their own.

## 6. Research response hierarchy

The order is now:

1. Query bar and tools.
2. Desk Summary.
3. Query-specific dashboard.
4. Findings, team and method.
5. Material risks to watch: the high-priority risks stay visible.
6. Supporting detail, collapsed: the memo's financial statements, ranked risks and analysis by angle.
7. Suggested follow-ups.
8. Ask a follow-up.
9. Evidence explorer and full methodology, on opaque panels.

## 7. Desk Summary

It is unchanged and the same component for every family, with the same surface, header, padding and sources.

A memo no longer restates the Desk Summary's conclusion in a second "Investment view" (`InvestmentMemo hideView`).

Breaking the summary paragraph into a different structure was not done: the board's Executive already separates headline, summary, takeaways and sources, and the brief asked that its structure stay identical.

## 8. Financial workbench integration

The 6.6 parts compose as cards. A DCF, free cash flow and capex question gets:

| Row | Cards                                                                          |
| --- | ------------------------------------------------------------------------------ |
| 1   | KPI row                                                                        |
| 2   | Summary and equity bridge (5) beside the forecast cash flows (7)               |
| 3   | Capex intensity and FCF (5) beside the capex sensitivity grid (7), preselected |
| 4   | Drivers                                                                        |
| 5   | Scenarios                                                                      |
| 6   | Assumptions and methodology, with the editor                                   |

A plain intrinsic-value question gets no capex card and the WACC grid.

## 9 and 10. Sidebar alignment and overlap

`SonarAnswerFrame` measures `--san-sticky-top` as the smaller of the fixed header's bottom plus 16px and the frame's own top. The menu therefore starts level with the query bar (24 against 24 at 1024 to 1440 px) and still sticks clear of a fixed header.

The first row's padding was removed. `.sdr-report:has(.san)` draws no outline or padding, and the deep blocks under the board are opaque.

## 11. Query-aware report navigation

`subNavFor` lists the composed cards under their section:

- valuation: Value and equity bridge, Cash flow, Capex intensity, Sensitivities, Drivers, Scenarios, Assumptions;
- technical: Price and momentum.

Every entry points at a rendered card. Deep sections keep their honest Locked, Not run and Complete states.

## 12. Research toolbar

Memo answers now get the board's tools row: Research controls, Evidence and sources, Next steps. DeepResearch passes Back and the query bar to memos too. No new filters were invented: the existing Research controls (`SonarResearchControls`) are the supported set, and their availability still follows the subject and entitlements.

## 13. Follow-up suggestion logic

`lib/sonar/dashboard/followups.js` is deterministic and makes no model call. Suggestions are built from the theme, the subject, what the answer holds and the run's own related questions, with near-duplicates removed. Each suggestion has a kind:

- **model:** parsed by `finmodel/followup.js`. It is sent as a follow-up to this run (`parentRunId`), so the saved DCF snapshot is reused.
- **ask:** a follow-up on this research.
- **new:** a new research run.

Model changes are offered only when a DCF exists.

## 14 and 15. Uniform cards, density and opacity

The new cards and blocks use the 6.7 tokens:

- `--sonar-gap` of 10px, dense gap of 8px;
- `--srb-panel` surfaces;
- radius tokens.

The deep blocks (evidence explorer, methodology) and supporting detail now sit on opaque panels.

## 16. Content deduplication

- The memo's Investment view is hidden on the board.
- When valuation cards answer the question, the Research Composer narrative becomes collapsed supporting detail and the generic metric strip follows the valuation figures.
- The valuation context card drops its conclusion beside the parts.

## 17. Evidence disclosure

The full evidence explorer, relationships and methodology remain under the board. They are collapsed only where they were already a disclosure. High-priority risks and data-quality warnings stay visible.

## 18. Data integrity findings

- **One model.** `valuationMetrics` now emits the 6.6 figures (value, WACC, terminal share, enterprise value, PV terms, FCFF by year, bear, base and bull, grid range) whenever the 6.6 result exists. The writer and the audit read the numbers the cards show.
- **Methodology checks (7 of 11).**
  - "Figures without a source or computation trace" was a lineage gap: 6.6 figures were missing from the computed metrics. It is fixed by the change above.
  - "Missing financial periods", "mixed-date disclosure" and "data freshness" are content checks on the written claims. They cannot be verified against the real response here and were not suppressed.
- **Price.** The market comparison stays withheld unless the price has a named source, an as-of date and a currency (the KPI card says why).
- **Unchanged safeguards.** Missing values are never zero, peer periods must align, and unknown debt is never zero. The SUPN identity safeguard and the government-contract scoping (awards are never revenue) are untouched.
- **Not checked.** The screenshot's analyst consensus and capex figures could not be inspected without the live response.
- **Technical leakage.** XBRL names such as `LongTermDebtNoncurrent + LongTermDebtCurrent` are now plain words in the answer (`plain-method.js`). The exact lineage stays in the data and in the detailed methodology.

## 19. Cross-query testing

Ten families compose to distinct, valid dashboards: valuation (memo), technical, government, lobbying, ownership, macro, leadership, comparison, supply-chain risk and geopolitical risk. Each has one Desk Summary and suggestions. See the validation doc.

## 20 and 21. Browser screenshots and responsive results

`docs/sonar/response-repair/` holds:

- before and after for the Microsoft memo;
- the Microsoft memo at 1440, 768 and 390;
- NVIDIA, Palantir, lobbying and rates at 1440;
- ownership at 1024;
- supply chain at 320;
- the capex edit.

Across 60 renders at 1440, 1280, 1024, 768, 390 and 320 px there was no horizontal overflow and no console error. One pre-existing 20px overflow of the query bar at 768 px was fixed with `box-sizing`.

## 22. Regression tests

All 73 `scripts/check-sonar*.mjs` suites pass, including:

- the new `check-sonar-response-repair.mjs` (13 tests);
- 6.6 (59);
- 6.7 (63);
- valuation (22);
- research board (13).

Lint and the branding guard are clean, and `npm run build` succeeds.

## 23. Files changed

**Library**

- `src/lib/sonar/research-board.js`: `isBoardReport`, plain methodology text.
- `src/lib/sonar/plain-method.js`: new.
- `src/lib/sonar/dashboard/followups.js`: new.
- `src/lib/sonar/dashboard/coverage.js`: new.
- `src/lib/sonar/dashboard/compose.js`: supporting demotion, card fields.
- `valuation-parts.js`: KPI and capex parts, capex cue.
- `tasks.js`: ownership, leadership and risk cues; risk theme.
- `fixtures.js`: memo, supply-chain and geopolitical cases; engine-shaped spec.
- `src/lib/sonar/finmodel/plan.js`: the grid the question names.
- `src/lib/sonar/valuation/model.js`: keeps `capexHistory`.
- `src/lib/sonar/valuation/metrics.js`: 6.6 figures.
- `src/lib/sonar/composer/execute.js`: plain debt basis in the limitation.

**Components**

- `ResearchReport.jsx`: memo on the board.
- `DeepResearch.jsx`: `isBoardReport`.
- `ResearchBoard.jsx`: supporting detail, suggestions, sub-navigation, coverage.
- `SonarAnswerFrame.jsx`: measured sticky offset, sub-navigation.
- `SonarCompositionInspector.jsx`: coverage table.
- `ModellingWorkbench.jsx`: `ValuationKpis`, `CapexCashFlow`.
- `ValuationPartCard.jsx`.
- `ValuationSection.jsx`.

**CSS**

- `research-board.css`
- `sonar-answer-frame.css`
- `deep-research.css`
- `sonar-answer-query-bar.css`
- `sonar-tokens.css`
- `valuation.css`

**Tests and docs**

- `scripts/check-sonar-response-repair.mjs`, `check-sonar-6-7.mjs`, `check-sonar-research-board.mjs`, `package.json`.
- The two docs and the screenshots.

## 24. Deployment status

Pushed to `main`, so the Vercel production deploy follows from that commit. No migrations, feature flags, cron jobs, model-routing changes or paid calls.

## 25. Remaining limitations

- Validation used production components on fixture states. Authenticated production routes and a live Microsoft run were not exercised, because that would need paid calls and credentials.
- The eleven screenshot files were not available, so the visual comparison is against the reproduced memo state.
- The board's research engine still does not attach a technical (OHLC and RSI) section to standard answers, so the candlestick card appears only where a run carries one.
- Historical FCF is not in the 6.6 model (TTM only). The FCF chart shows the forecast years; reported history is capex intensity.
- Saved and organizational reports use the same `ResearchReport` path, so old memo reports now open on the board. Older contracts without a 6.6 result keep the single valuation card.

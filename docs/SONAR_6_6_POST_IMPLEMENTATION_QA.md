# Sonar 6.6 post-implementation QA and financial integrity review

Date: 2026-11-29. Starting commit: `3351f38` (rebased onto `bfcd602`). Scope: the Sonar valuation experience with the 6.6 modelling workbench. No Anthropic model call, model-routing change, benchmark, migration, flag or ingestion was run or changed.

## 1. Browser QA

### How it was done

The real `ValuationSection` (existing valuation cards plus `ModellingWorkbench`) was bundled with esbuild against the repo's own sources and `theme-variables.css`, fed deterministic fixtures, and opened in headless Google Chrome (Playwright) in this workspace. The fixtures were produced by the production `buildValuationHistory` and `buildValuationModel` code from synthetic statements, a daily market-cap series, a dated quote and six synthetic peers. Nothing called a provider or a model.

Cases: Build a Microsoft DCF; Compare Alphabet with its peers (with a very long company name); Show NVIDIA valuation sensitivity; Change WACC to 10%; Keep the existing model but increase capex; Explain why DCF and comparable valuations disagree; an undated quote; missing debt; a bank.

Each case ran at 1440, 1024 and 390 px in dark mode (27 runs), plus light mode for two cases at 1440 and 390. For every run the harness captured a full-page screenshot, browser console errors and warnings, page errors, and horizontal overflow. A keyboard pass tabbed through the page and drove the editor.

This was not the deployed site. The page shell, navigation and Sonar answer chrome around the section were not part of the harness, and the v2 comparable-companies card shows `n/a` for the subject row because the synthetic subject has no v2 ratio fields (a fixture artefact, not a defect).

Screenshots: `docs/sonar-6-6-qa/` (workbench at 1440 dark and light, workbench and drivers at 390, the reconciliation view, a bank, an undated price).

### Defects found and fixed

| #   | Defect (observed)                                                                                                                                                                                                                                                                              | Fix                                                                                                                                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1  | Two DCFs on one page with different numbers: the v2 DCF, scenario and WACC x growth cards repeated the workbench using different scenario increments and fade conventions (bear $112.30 in v2 against $92.45 in 6.6; off-base sensitivity cells differed). The conclusion quoted the v2 range. | When a 6.6 DCF result exists, the v2 DCF, scenario and WACC x growth cards are not rendered; the unique P/E x EPS grid stays, retitled "Price against its own P/E range". The conclusion quotes the 6.6 scenarios. v2 cards remain the fallback when no 6.6 model is built. |
| V2  | Label and value overlapped in assumption rows ("Capital expenditure", "Working capital") when a note was long, in both the v2 DCF card and the workbench.                                                                                                                                      | Value column capped with `fit-content(65%)` and allowed to wrap.                                                                                                                                                                                                            |
| V3  | Mobile page widened to 423 to 699 px: screen-reader-only spans inside scrolled tables were positioned against the page, and the driver waterfall's fixed minimum columns exceeded the card.                                                                                                    | `.vsn-tablewrap` is positioned; the waterfall stacks the bar under the label and value below 560 px (container query). 0 of 31 runs overflow now.                                                                                                                           |
| V4  | Scenario table clipped its last column at 1440 px.                                                                                                                                                                                                                                             | The scenario name column wraps its description within a bounded width.                                                                                                                                                                                                      |
| V5  | "(outlier)" text widened one peer column.                                                                                                                                                                                                                                                      | A `*` marker with a visible legend and a screen-reader label.                                                                                                                                                                                                               |
| V6  | `$1183.22`, `7450M` shares.                                                                                                                                                                                                                                                                    | Thousands separators; share counts as `7.45B`.                                                                                                                                                                                                                              |
| V7  | A bank's conclusion read "No DCF: not available."; the workbench printed "business.."                                                                                                                                                                                                          | The unsupported reason is passed through; punctuation fixed.                                                                                                                                                                                                                |
| V8  | "Not meaningful: ... or an input missing" for an unreported gross profit.                                                                                                                                                                                                                      | "Not available: gross profit not reported" versus "Not meaningful: revenue not positive".                                                                                                                                                                                   |
| V9  | Sensitivity switcher declared `role="tab"` without arrow keys or tab panels.                                                                                                                                                                                                                   | Plain toggle buttons with `aria-pressed`.                                                                                                                                                                                                                                   |

### Checked and acceptable

- **Console:** no errors, warnings or page errors in any run. The only 404 was the harness's missing favicon. React ran in development mode, which reports hydration and key warnings, and none appeared.
- **Keyboard:** every control is reachable by Tab (select, scroll regions, the assumption inputs, the sensitivity buttons, reset, details summaries), and each shows a 2px focus outline. The WACC input was reached at step 10.
- **Editor:** typing 10 in Discount rate (WACC) recalculated in the browser to $130.36, the same value as the server-side "Change WACC to 10%" fixture. It showed "Modified by you", reset restored $158.46, and the browser made no network requests during the recalculation.
- **Section order:** blocks follow `plan.focus`:
  - comps first for the peer question;
  - sensitivity first for the sensitivity question;
  - summary, assumptions and drivers for the WACC follow-up;
  - sensitivity on the capex table for "increase capex";
  - the reconciliation first for the disagreement question.
- **Long names:** wrap without overflow at 390 px.
- **Dark and light mode:** status pills, source labels, the outlined base cell and warning colours stay legible on both themes, and only tokens are used.

## 2. Financial integrity review

| #   | Check                                          | Finding                                                                                                                                                                   | Change                                                                                                                                                                                                                                                                                                                                             |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Equity-only WACC fallback                      | Gap. Unknown debt, reported zero debt and missing cost of debt all fell into one generic message, and the WACC note always claimed "market equity and book debt weights". | Three distinct outcomes. Reported zero debt is `all_equity_reported`, with no warning. Unknown debt or cost of debt is `cost_of_equity_only` with an `incomplete_capital_structure` issue naming what is missing; the issue says this is not a full WACC and is surfaced on the modelling output. The WACC note follows the weights actually used. |
| 2   | 5% ERP labelled                                | Partly. The ERP was a documented default inside the WACC breakdown only.                                                                                                  | Shown as its own assumption row, labelled "Modelling assumption", and named in the WACC note.                                                                                                                                                                                                                                                      |
| 3   | Scenario increments illustrative               | Footnote only.                                                                                                                                                            | Each bear and bull result carries `illustrative: true`, an "Illustrative" label and a description starting "Illustrative:".                                                                                                                                                                                                                        |
| 4   | Upside withheld on unverified price            | Gap. A live quote without its own date was stamped with the run date (`priceAsOf: quote.asOf \|\| iso(now)`), so an undated price could pass verification.                | The date comes from the quote's own asOf or the provider timestamp, otherwise it stays null and the upside is withheld ("The price has no as-of date").                                                                                                                                                                                            |
| 5   | Compatible dates for market cap, EV and shares | Gap. Dates were not compared, and peer market values carry no observation date.                                                                                           | `marketCapAsOf` is recorded. Price against market-cap date over 10 days, or an undated market cap, is disclosed. Comps exclude peers whose market-value date is more than 10 days from the subject's, and name peers whose provider snapshot is undated. The share-count age check was already in the price-basis check.                           |
| 6   | Negative or invalid denominators               | Multiples and metrics were correct (NM). One gap: an EV-multiple implied equity value could be negative and divided into a per-share value.                               | Implied equity and per share are withheld when the implied EV does not cover net debt.                                                                                                                                                                                                                                                             |
| 7   | Peer-selection reasons                         | Gap. "Revenue growth within 10 points" compared a peer's last fiscal-year growth with the subject's trailing year-over-year growth.                                       | Peer growth is now trailing year-over-year, from eight quarters with a contiguity check, and growth is compared only on the same basis. Reasons say "Trailing ...".                                                                                                                                                                                |
| 8   | Every sensitivity cell a full recalculation    | Confirmed. Each cell calls `runDcf` on a patched spec. A new test recomputes all 25 growth x margin cells independently.                                                  | Test only.                                                                                                                                                                                                                                                                                                                                         |
| 9   | No arbitrary zeroes                            | One gap. v2 inputs turned unreported noncontrolling interests into 0.                                                                                                     | Kept null. Optional bridge claims without a figure are listed as "Not reported, so not deducted or added" rather than shown as zero lines.                                                                                                                                                                                                         |
| 10  | Interactive changes do not mutate facts        | Confirmed. A deep-frozen spec passes through every scenario, sensitivity, recalculation, follow-up and attribution path unchanged.                                        | Test only.                                                                                                                                                                                                                                                                                                                                         |

## 3. Planner and production integration

| Prompt                                              | Operations                                                                                                           | Order                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Build a Microsoft DCF.                              | statements, periods, build_dcf                                                                                       | summary, forecast, assumptions        |
| Compare Alphabet with its peers.                    | select_peers, multiples, compare_peers                                                                               | comps                                 |
| Show NVIDIA valuation sensitivity.                  | build_dcf, sensitivity                                                                                               | sensitivity                           |
| Change WACC to 10%.                                 | recalculate_dcf (wacc only)                                                                                          | summary, assumptions, drivers         |
| Keep the existing model but increase capex.         | Before: performance only. Now: build_dcf, sensitivity, with no number invented; the reader is told to give an amount | sensitivity (capex x margin), drivers |
| Explain why DCF and comparable valuations disagree. | Before: both models, no reconciliation. Now: adds `reconcile`                                                        | reconcile first                       |

**New reconciliation.** The added reconciliation reports each multiple's implied value per share against the DCF's. It also reports the DCF's EV as a multiple of trailing EBITDA and revenue against the peer medians, the terminal share, and the terminal value's implied exit multiple. It never averages the two methods.

### Production gap found: follow-ups never reached the model

A follow-up such as "Change WACC to 10%" names no company, so the engine resolved no ticker and built no valuation. The component fixture worked; production did not. The fix:

- `telemetry.js` keeps a small `report.modelSnapshot` with each run: spec, snapshot ids and engine version, about 3 KB, in the existing jsonb column, so no migration.
- For a stored parent the caller owns, `research/route.js` parses the follow-up deterministically. If it is an assumption change, it passes `modellingFollowUp: { ticker, previousModel }`.
- `engine.js` uses that ticker when the question resolves none, and passes the snapshot through `fetchDeepValuation` and `buildValuationModel` to `buildModelling`.
- `buildModelling` reruns from the parent's frozen spec, so facts, other assumptions and engine version are preserved. It compares with freshly fetched data only to disclose drift ("Company data has since updated (baseline, bridge)").

Tested: one assumption changes, facts identical, diff `changedAssumptions: ['wacc']`, `changedFacts: []`, same engine version.

**Still true:** the valuation, and so the recalculation, runs only in deep mode. A parent run saved before this commit has no `modelSnapshot`, so its follow-up rebuilds on fresh facts and still changes only the named assumption. None of this has been exercised against live providers in this QA.

## 4. Snapshots and Research Dossiers

| Question                           | Actual state                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generated only in memory?          | Snapshot ids (FNV-1a of facts and assumptions) are computed per run. Edits in the workbench editor exist only in browser memory and are lost on reload.                                                                                                                                                                                                                                                           |
| Stored in a database?              | From this commit, the base snapshot is stored per run in `sonar_research_runs.report.modelSnapshot`. Org runs already stored the full research state (including the valuation and modelling bundle) in `sonar_research_runs.snapshot`. Saved answers (`/api/sonar/saved`) and org Sonar reports store the reader's snapshot, which includes `valuation.modelling`. No private keys collide with modelling fields. |
| Reopenable across sessions?        | Yes, through a saved answer or an org Sonar report (the full model re-renders, and its editor recalculates from the stored spec). A browser edit is not saved.                                                                                                                                                                                                                                                    |
| Shareable within an organization?  | Yes, through org Sonar reports (RLS, visibility rules) and the dossiers' existing `source_kind = 'sonar_report'` link.                                                                                                                                                                                                                                                                                            |
| Exportable as a research artifact? | Not as a standalone model file.                                                                                                                                                                                                                                                                                                                                                                                   |

**Lightweight dossier integration (documented, not built).** The dossier model already accepts `sonar_report` documents by `sonar_report_id`, so saving a valuation run as an org Sonar report and adding it to a dossier needs no new persistence. To keep a modified model, the next step would be an "Add to dossier" action on the workbench that saves the run as an org Sonar report with the modified snapshot spec in its payload. That uses the existing report and dossier routes, with no migration and no second storage path.

## 5. Performance

**Calculation.** Node, average of repeated runs:

| Operation                                                       | Time    |
| --------------------------------------------------------------- | ------- |
| One DCF                                                         | 0.01 ms |
| Three scenarios                                                 | 0.03 ms |
| Attribution (both walks)                                        | 0.13 ms |
| All sensitivity tables (75 full reruns)                         | 0.94 ms |
| One browser edit (model, scenarios, sensitivities, attribution) | 0.90 ms |
| Full server modelling bundle with 6 peers                       | 1.81 ms |

**Model calls.** Opening the workbench and recalculating call no Anthropic model and make no network request. This was verified in the browser and by source scans of `finmodel` and the workbench.

**Provider fetching.** Cold deep run, all through `fmp()` with a 6-hour L1 and L2 cache keyed by path and params:

| Source                                                 | Calls    |
| ------------------------------------------------------ | -------- |
| Subject statements, caps and estimates                 | 6        |
| Subject profile and ratios                             | 4        |
| Treasury                                               | 1        |
| Per selected peer (max 6): 4 ratio rows + 2 statements | up to 36 |

- **No unbounded N+1.** The fan-out is capped by the six selected peers.
- **No duplicate statement fetches.** Subject (28 quarters) and peer (8 and 5 quarters) requests are different tickers.
- **Fixed: serial peer waves.** Peer statements waited for the peer ratio wave to finish although they only need the ticker. Both now run in one parallel wave.
- **Not fixed:** a ticker fetched as a peer and later as a subject uses different `limit` keys, so it does not reuse the cache. Minor.

## 6. Tests and checks

| Check                                                | Result                                                   |
| ---------------------------------------------------- | -------------------------------------------------------- |
| `npm run test:sonar-6-6`                             | 59 passed, 0 failed (44 original, 15 new QA regressions) |
| `check-sonar-valuation.mjs`                          | 22 passed                                                |
| All 73 `check-sonar-*` and `check-org-sonar*` suites | 1,240 passed, 0 failed                                   |
| `next lint` on changed files                         | clean                                                    |
| `check-branding.mjs`                                 | clean                                                    |
| `next build`                                         | passes                                                   |
| Browser runs                                         | 31: 0 console errors, 0 overflow after fixes             |

## 7. Remaining limitations

- **Peer market data:** dates come from the provider's current trailing snapshot, without an observation date. This is disclosed, but they cannot be matched exactly.
- **Server follow-up:** needs deep mode and a parent run saved after this commit to use the frozen snapshot.
- **Browser edits:** not persisted and not exportable on their own.
- **Equity risk premium:** a fixed, labelled 5% convention.
- **Not implemented:** dividend-discount, residual-income, sum-of-the-parts, NAV and FFO models are classified but not built.
- **QA scope:** browser QA used a fixture harness, not the deployed app shell, signed-in session or live data.

## 8. Production readiness

**Ready:** the deterministic engine and the workbench rendering. The financial gaps above are fixed and pinned by tests, the page shows one DCF with one scenario range, and the layout holds at 390 to 1440 px in both themes with no console errors.

**Before calling the experience production-verified:**

1. Run one deep research question, and a follow-up on it, on the deployed preview.
2. Confirm `report.modelSnapshot` is written and the follow-up shows "Recalculated from the model you were viewing".
3. Do a short visual pass inside the real Sonar answer layout.

Neither step needs a paid benchmark. A single deep research run does use the normal research pipeline, including its model calls, so it needs the owner's go-ahead.

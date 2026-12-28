# Sonar 6.7 production acceptance (Nov 29 2026)

**Readiness: not ready for production acceptance yet.** The code is implemented, tested, and the prior repair is deployed. Two kinds of validation are still missing: a signed-in session on the real routes, and a live research run.

Each claim below carries one of five statuses.

| Status                        | Meaning                                            |
| ----------------------------- | -------------------------------------------------- |
| Code implemented              | The change is on `main`                            |
| Fixture validated             | Checked with production components on fixture data |
| Deployed                      | Confirmed in a Vercel production deployment        |
| Authenticated route validated | Checked on the real signed-in routes               |
| Live research validated       | Checked with a real, paid research run             |

## 1. Commit and deployment verification

**Prior repair (deployed).** Production deployment `dpl_3zJeqz5RuT5DvvAPMPqR7iVWAuhj` in project `ezana-finance3` is READY and current. Vercel reports:

- `githubCommitSha` `bdab797268212d5b249778fbc0e010232657311b` (the response repair), built from `main`;
- the previous production deployment was `404bf26` (the 6.7 refinements), also READY.

**Runtime errors.** I checked the Vercel runtime errors for the last 6 hours. None are on a Sonar route: `/sonar`, `/api/sonar/*`, research runs and saved research had no errors. The project errors that do exist are unrelated and are listed as outstanding in section 13.

**Database compatibility.** The repair and this release add no migration and no new table or column. Saved snapshots use the existing `snapshot` JSON. `stateFromRunRow` and `fitSnapshot` read older contracts unchanged.

**This release (deployed).** Commit `b3da854` is production deployment `dpl_8LWimDYMpTd9iDqfnfGwqJyfxZUn`: READY and aliased to `ezana.world`, built from `main` in about 5 minutes.

## 2. Authenticated testing status

**Not validated.** The built-in browser opened `https://ezana.world/sonar` and was redirected to `/auth/signin`: there is no signed-in session. Entering a password is not something I can do, and I did not try.

Fixture validation uses the real production components:

- `ResearchReport`, then `ResearchBoard` and `SonarAnswerFrame`;
- the real query bar (`SonarRunPingBar`), Back, the tools row and the contents menu.

They are mounted on representative saved-result contracts (`src/lib/sonar/dashboard/fixtures.js`, engine-shaped specs) and run the same composition code as production.

**To complete this:** sign in to ezana.world in the Claude desktop app's built-in browser and ask for the check. Opening saved and history runs costs nothing. A new run is paid (see section 12).

## 3. Microsoft DCF composition evidence (fixture validated)

Question: _"Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex."_

The engine classifies it as a deep investment memo. The board composes it (`isBoardReport`), not the legacy memo document. The spec is valid and 6 of 6 requested dimensions are covered.

| #   | Required                            | Card                                                                                                  |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | Desk Summary                        | `exec` (first, one only)                                                                              |
| 2   | Valuation KPI row                   | `valuation-kpis`: value per share, market comparison (withheld with its reason), WACC, terminal share |
| 3   | Enterprise and equity bridge        | `valuation-summary`                                                                                   |
| 4   | Forecast free cash flow             | `valuation-forecast`, and FCFF bars in `valuation-capex`                                              |
| 5   | Historical capex intensity          | `valuation-capex` (reported windows)                                                                  |
| 6   | Modelled capex assumptions          | `valuation-capex` (model path) and `valuation-assumptions`                                            |
| 7   | Capex sensitivity                   | `valuation-sensitivity`, preselected on the capex against operating margin grid                       |
| 8   | Valuation drivers                   | `valuation-drivers`                                                                                   |
| 9   | Bull, base and bear scenarios       | `valuation-scenarios`                                                                                 |
| 10  | Assumption editor                   | in `valuation-assumptions`                                                                            |
| 11  | Supporting evidence and methodology | team, methodology and limitations, collapsed memo detail, evidence explorer                           |
| 12  | Contextual follow-ups               | 4 suggestions (2 recalculate the model, 1 follow-up, 1 new research)                                  |

**One model.** Every valuation card reads one `WorkbenchProvider` state. The writer and the audit read the same 6.6 figures through `valuationMetrics` (since `bdab797`).

In the fixture, a 3-point capex edit moved the KPI value, the sensitivity base cell and the capex chart together, from $163.58 to $144.64, with 0 network requests. No figure is hardcoded: the tests recompute from the model.

Screenshots: `docs/sonar/6-7-acceptance/msft-dcf-1440.webp`, `-1024`, `-390`, and `msft-capex-fcf-row.webp`.

## 4. The eleven methodology checks (code implemented, reproduced on the contract)

I reproduced the screenshot's failures on a representative Microsoft contract: the 6.6 model, a fiscal 2025 10-K record, a current close and a stale consensus record. The script is `scripts/check-sonar-6-7-acceptance.mjs`.

| Check                 | 404bf26 (before)         | Draft now | Delivered now | Cause and fix                                                                                                                                                                                                                                                                            |
| --------------------- | ------------------------ | --------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| numbers_traced        | fail (f2: 107.32, 230.1) | pass      | pass          | Lineage. 6.6 scenario figures were not computed metrics. Fixed in `bdab797` (`valuationMetrics` emits the 6.6 figures).                                                                                                                                                                  |
| citations_exist       | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| claims_cited          | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| periods_present       | fail (conclusion, f2)    | pass      | pass          | Validator defect. Claims resting on computed metrics were failed even when each metric carries its period ("as of 2026-11-29"). "TTM" and "trailing twelve months" did not count as naming a period. A metric without a period still fails.                                              |
| mixed_dates_disclosed | pass (false pass)        | pass      | pass          | Validator defect. The year pattern missed "FY2025", so mixing a fiscal-year filing with a 2026 price read as single-year. Fixed, and the reader now gets the disclosure: `discloseMixedPeriods` appends "Figures span 2025 and 2026; each source keeps its own period." to that finding. |
| projections_labelled  | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| stale_flagged         | fail (S3)                | fail      | pass          | Validator sequencing. The fix already added "Not current: ..." to the limitations, but the shown result was the pre-fix one. `finalizeAudit` reruns the eleven checks on the delivered report and keeps the draft result beside it.                                                      |
| entities_confirmed    | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| units_consistent      | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| analyst_rules         | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |
| evidence_diversity    | pass                     | pass      | pass          |                                                                                                                                                                                                                                                                                          |

**Totals: before 8 of 11 (with one false pass), draft 10 of 11, delivered 11 of 11.**

No check was weakened:

- **Periods:** the period requirement now reads the metric periods; it does not skip claims.
- **Mixed dates:** the check is stricter and catches fiscal labels.
- **Delivered result:** it is computed on the report the reader sees, and the draft result stays visible ("The writer's draft passed 10 of 11; resolved: ...").
- **Confidence:** it is still judged on the draft audit.

**Freshness, by data type:**

- Stale records are flagged in the limitations.
- The technical panel labels a last session more than five days old.
- The KPI card withholds the market comparison unless the price has a source, an as-of date and a currency.

The real screenshot's data (its share price, consensus and capex records) could not be inspected without the saved run (section 2). The analyst-consensus figure is exactly the kind of record the stale check flags.

## 5. Historical free cash flow (code implemented, fixture validated)

**Source.** The valuation history already loads 28 quarters of cash-flow statements (FMP `cash-flow-statement`, quarterly, from SEC filings). `history.js` now builds `cashFlowHistory`:

- `FCF = operating cash flow − capital expenditure`, with capex taken as a positive outflow whatever the sign convention;
- summed over four consecutive quarters (`trailingSums` refuses gaps, so no cumulative or missing quarter enters);
- **fiscal years** (windows ending in Q4, labelled `FY2026`) when the statements carry fiscal periods, otherwise trailing windows exactly a year apart.

**Guards:**

- Windows never overlap; the latest TTM is not shown beside a fiscal year it shares quarters with.
- A window with mixed reporting currencies is dropped.
- Each window keeps its quarter ends and filing links (`finalLink`).

`buildValuationModel` keeps only windows in the model currency. `valuationMetrics` gives the writer `fcf_reported_<label>` with its own period.

**Chart.** In "Capex intensity and free cash flow":

- reported FCF draws as outlined bars, and projected FCFF (unlevered, model) as filled bars;
- a divider labelled "Reported | Model" separates them;
- the legend and the note say they are different measures, not one series;
- filing links are listed under the chart.

When no complete window exists, the card says so and keeps the capex-only history. Nothing is interpolated, and no backfill was started.

## 6. Technical-analysis data contract (code implemented, fixture validated, deployed in `b3da854`)

**Root cause.** Only the adaptive landing route (`runAdaptive` B01) loaded daily bars and built `ohlcv_technical`. The research engine behind `/sonar` standard and deep runs never did, so its board's technical card had no data.

**Fix.** `src/lib/sonar/engine/technical-panel.js`:

- A technical question (the dashboard's own theme rules) about one listed company now loads its bars beside retrieval.
- It uses the same provider path (`lib/prices/daily-bars getDailyOhlcv`) and the same indicator code (`adaptive/technical.js`).
- Limits: one request, a 6 s timeout, standard and deep runs only, never a frozen replay. No model call and no feature flag; `SONAR_PRICE_CONTRACT` and `SONAR_PRICE_SYNC` are untouched.
- The section reaches the board as `panels.technical` and is kept in saved copies until last.

**What is drawn, and when:**

| Element                                                  | Drawn when                                                    |
| -------------------------------------------------------- | ------------------------------------------------------------- |
| Candles                                                  | Bars carry open, high and low                                 |
| Line                                                     | Closes only (never synthesized candles)                       |
| Volume                                                   | Present in the bars                                           |
| RSI, 50 and 200 averages, MACD, ATR, realized volatility | History is long enough; otherwise null                        |
| Adjustment basis                                         | Always stated from the source                                 |
| Stale label                                              | The last session is more than five days old                   |
| "Not available" limitation (with reason)                 | Fewer than 30 bars, a failure or a timeout; nothing estimated |

## 7. Research toolbar and sidebar (fixture validated)

Across 60 renders (10 cases at 1440, 1280, 1024, 768, 390 and 320 px):

- the query bar, Back, the tools row (Research controls, Evidence and sources, Next steps) and Ping render;
- the contents menu is level with the query bar at every width of 1024 px and above;
- no horizontal overflow and no console errors;
- sidebar entries point at rendered cards (`subNavFor`; tested).

## 8. Suggested follow-ups (fixture validated)

The rules are deterministic and make no model call. Model changes ("How does a 10% WACC change the valuation?") are sent with `parentRunId`, so the saved DCF snapshot is reused; others start a new run. There are 2 to 4 per answer, query-specific, with no near-duplicates.

## 9. Cross-query dashboard results (fixture validated)

The ten families each compose a distinct, valid dashboard with one Desk Summary, relevant charts and suggestions:

| Family              | Cards                                                                  |
| ------------------- | ---------------------------------------------------------------------- |
| Microsoft DCF memo  | 13                                                                     |
| NVIDIA technical    | 7 (technical card replaces the separate RSI line and the bare candles) |
| Palantir government | 9                                                                      |
| AI lobbying         | 8                                                                      |
| Apple ownership     | 8                                                                      |
| Rates and dollar    | 8                                                                      |
| NVIDIA succession   | 6                                                                      |
| Megacap comparison  | 8                                                                      |
| Supply chain        | 6                                                                      |
| Geopolitical        | 6                                                                      |

Selected and rejected cards with reasons are in `docs/SONAR_DASHBOARD_INTEGRATION_VALIDATION.md`. Fixture results say nothing about provider or live-research correctness.

## 10. Browser screenshots and viewport checks (fixture validated)

`docs/sonar/6-7-acceptance/`:

- `msft-dcf-1440`, `msft-dcf-1024`, `msft-dcf-390`;
- `msft-capex-fcf-row`;
- `nvda-technical-1440`, `nvda-technical-320`;
- `pltr-government-768`;
- `geo-exposure-1280`.

**Checked:** overflow (none), clipping (sensitivity corner label wraps; tables scroll inside their card), sidebar alignment, focus reachability (suggestions and disclosures), console (clean).

**Not checked:** hydration errors and layout shift. They need the signed-in Next.js page, not the client-mounted fixture.

## 11. Test outcomes

| Check                          | Result                |
| ------------------------------ | --------------------- |
| All `scripts/check-sonar*.mjs` | 74 suites, 0 failures |
| 6.6                            | 59                    |
| 6.7                            | 63                    |
| valuation                      | 22                    |
| response repair                | 13                    |
| research board                 | 13                    |
| 6.7 acceptance (new)           | 12                    |
| saved                          | 10                    |
| workspace, follow-up context   | 25                    |
| ESLint on changed files        | clean                 |
| Branding guard                 | clean                 |
| `npm run build`                | compiled successfully |

## 12. Model-call costs

**Zero.** No paid model request, benchmark, judge or retry was made. Local model edits and dashboard recomposition run in the browser with 0 network requests, and the test suites fail on any model request.

**Live validation: prepared, not run, approval required.**

Steps:

1. A deep run of the Microsoft DCF question.
2. "Change WACC to 10%." as a follow-up.

**Route.** The `current` routing profile (`resolveModelRouting`). Deep roles go to the strong and deep models of that profile (Sonnet 5.5 or Opus 5.5 by role), with the standard writer and specialists on Haiku 5.5. Profile D, D-Efficient, S55W and other experiments stay off.

**Estimated maximum.** About $1.50 for the deep run and about $0.60 for the follow-up, about $2.10 total. This is a rough upper estimate, not a measurement. The Nov 28 benchmark measured the standard writer alone at $0.03 to $0.05 a run, and a deep run adds several strong-model roles.

**Controls required before running:**

- a hard cap of $5 total;
- retries and the fallback model disabled for that run;
- your explicit approval in chat;
- a signed-in session (section 2).

**What it would establish:**

- the model persists in the saved run;
- the follow-up carries the parent run id;
- the WACC is applied and every valuation card moves together;
- reported facts are unchanged;
- the dashboard recomposes;
- no contradictory values appear;
- citations and assumptions stay available.

## 13. Outstanding issues

- No signed-in session in the built-in browser. Authenticated route, saved, history and organizational checks wait on it.
- No live research run; it needs approval and a cap.
- Personal history runs (`stateFromRunRow`) store no panels, so a reopened history run shows the answer without the valuation or technical cards. Saved copies do keep them.
- Unrelated production errors seen in Vercel:
  - `/api/cron/politician-realized-returns` inserts a UUID into a bigint column (6 times over 7 days);
  - lobbying page and Echo cache revalidations time out.
- The real screenshot's specific records (price, consensus, capex) are unverified until the saved run can be opened.

## 14. Actual production-readiness status

| Area                                                                               | Status                                        |
| ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Composition repair (`bdab797`)                                                     | Code implemented, fixture validated, deployed |
| Methodology checks, historical FCF, technical panel, saved-copy panels (`b3da854`) | Code implemented, fixture validated, deployed |
| Authenticated route                                                                | Not validated (no signed-in session)          |
| Live research                                                                      | Not validated (approval required)             |

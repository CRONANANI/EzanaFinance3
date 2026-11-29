# Sonar chart visibility audit (Nov 29 2026)

This is the per-chart audit the universal dashboard handoff asks for, completed from `validation/CHART_VISIBILITY_AUDIT_TEMPLATE.csv`.

**Every row is fixture-validated, not production.** Here is how each environment was checked:

| Environment | Status | Why |
| --- | --- | --- |
| Fixture | Done | Production components (`ResearchReport`, then `ResearchBoard` and `SonarAnswerFrame`) mounted in Chrome on engine-shaped research states (`src/lib/sonar/dashboard/fixtures.js`), with the DOM measured |
| Saved response | Not done | Reading the saved Microsoft run from `sonar_research_runs` and `sonar_saved_research` was refused in this session (the database read was denied as unauthorized), so no real saved contract was opened |
| Authenticated production | Not done | The built-in browser has no signed-in ezana.world session; `/sonar` redirects to `/auth/signin` |
| Live paid research | Not run | Approval required |

"Visible" means: mounted in `.srb-grid`, not inside a closed disclosure, a nonzero box, and chart marks (SVG marks, HTML bar rows, table rows or a canvas). That is the same rule as `lib/sonar/dashboard/visibility.js`, which the development inspector runs on demand ("Measure card visibility").

## The template, completed (1440 px)

| Query family | Requested dimension | Card type | Source / contract | Valid data available | Candidate generated | Selected by composer | Spec validated | DOM mounted | Visible, nonzero (1440 px) | Authenticated route checked | Reason when absent | Remediation | Test / screenshot |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Microsoft DCF | Historical/forecast free cash flow | cash_flow_trend → `valuation-cashflow` | `history.cashFlowHistory` (FMP quarterly cash-flow statements, OCF minus capex, fiscal years) + 6.6 `dcf.result.years[].fcff` | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 767 x 457 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | Capital expenditure intensity | capex_intensity → `valuation-capex` | `cashFlowHistory[].capex/revenue` (reported) + model `years[].capex/revenue` | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 573 x 394 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | Capex sensitivity | capex_sensitivity → `valuation-sensitivity` (capex x margin grid preselected) | 6.6 `sensitivity.capexMargin` (every cell a full recalculation) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 573 x 394 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | Model assumptions | valuation_assumptions → `valuation-editor` (+ collapsed `valuation-assumptions`) | 6.6 `dcf.snapshot.spec.assumptions` with sources | Fixture: yes | yes | yes | yes | yes | yes (values, not a chart), 379 x 457 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | Valuation scenarios | valuation_scenarios → `valuation-scenario_tiles` | 6.6 `scenarios[]` (bear and bull illustrative) | Fixture: yes | yes | yes | yes | yes | yes (values, not a chart), 379 x 233 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | EV-to-equity bridge | valuation_bridge → `valuation-bridge` | 6.6 `pvForecast`, `terminal.pv`, `bridge.components`, `equity`, `shares` | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 379 x 233 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| Microsoft DCF | Terminal contribution | terminal_value → `valuation-terminal` | 6.6 `terminal.pv`, `terminal.value`, `terminal.shareOfEv` (PV TV / EV) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 379 x 233 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `msft-dcf-1440.webp` |
| NVIDIA technical | Price and RSI | technical_chart → `chart:technical` | `panels.technical` (getDailyOhlcv + technicalSnapshot, engine technical-panel.js since b3da854) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 573 x 783 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `nvda-technical-1440.webp` |
| Government contracts | Agency concentration | agency_concentration → `chart:pltr_agency` | award ranking (fixture) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 670 x 316 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `pltr-government-1440.webp` |
| Lobbying | Expenditure ranking | lobbying_ranking → `chart:lob_rank` | LDA expenditure ranking (fixture) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 573 x 290 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `ai-lobbying-1280.webp` |
| Institutional ownership | 13F holders | ownership_chart → `chart:aapl_top` | 13F holder ranking (fixture) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 573 x 360 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, audit run only |
| Macroeconomics | Aligned time series | macro_trend → `chart:mac_dxy` | aligned macro series (fixture) | Fixture: yes | yes | yes | yes | yes | yes, with chart data, 1156 x 360 | **No** (no signed-in session) | n/a | n/a | `check-sonar-universal-dashboard.mjs`, `rates-dollar-1024.webp` |

## Every family's visible cards (1440 px, fixture)

| Family (fixture key) | Visible composed cards, in order |
| --- | --- |
| msft-dcf-memo | exec, valuation-cashflow, valuation-editor, valuation-capex, valuation-sensitivity, valuation-scenario_tiles, valuation-bridge, valuation-terminal, valuation-drivers, findings, team, limits |
| nvda-technical | exec, chart:technical, chart:nvda_rel, findings, team, limits |
| pltr-government | exec, chart:pltr_alloc, chart:pltr_agency, chart:pltr_hist, findings, team, unavailable, limits |
| ai-lobbying | exec, chart:lob_rank, chart:lob_filings, chart:lob_trend, findings, team, limits |
| aapl-ownership | exec, chart:aapl_top, chart:aapl_held, chart:aapl_changes, findings, team, limits |
| rates-dollar | exec, chart:mac_board, chart:mac_y2, chart:mac_dxy, findings, team, limits |
| nvda-succession | exec, chart:lead_exec, findings, team, limits |
| megacap-compare | exec, chart:cmp_margin, chart:cmp_growth, chart:cmp_table, findings, team, limits |
| aapl-supply-chain | exec, chart:aapl_sup_geo, findings, team, limits |
| geo-exposure | exec, chart:geo_cap, findings, team, limits |

Across 60 renders (10 families at 1440, 1280, 1024, 768, 390 and 320 px):
- every family had four KPI cards above the Desk Summary;
- no horizontal page overflow and no console errors;
- the contents menu was level with the query bar at 1024 px and above;
- suggested follow-ups appeared on every family.

## Where charts disappear in production, and the fix for each path

These are traced from the code, not from a saved run (see the access note above). Each path ends with no valuation chart for a DCF question.

| Path | What happened | Fix (this commit or earlier) |
| --- | --- | --- |
| Memo answer (`format: 'investment_memo'`, deep or risk single-company questions) | `ResearchReport` and `DeepResearch` sent memos to the legacy document; the composer never ran | `isBoardReport` (bdab797) |
| Deep run, model slower than 2 s after retrieval | `engine.js` raced the valuation model against 2 s and dropped it silently | When the question asks for the model (6.6 plan ops), the wait is 6.5 s; when it still fails, `panels.valuationStatus` carries the reason and the board shows it |
| Standard run of a DCF question | The model is built on deep runs only (an entitlement); the board showed no valuation card and no reason | `valuation_gap` card under the Desk Summary: "The valuation model runs on Deep Research", the requested dimensions it would show, and the deep action; coverage marks them `requires_deep_research` |
| Reopened history entry (`stateFromRunRow`) | History keeps the written answer only, with `panels: {}` | `origin: 'history'` and a `valuation_gap` card saying charts are kept in saved copies |
| Saved copy over the size cap | `fitSnapshot` dropped all panels first | The dataset panels go first; the valuation and technical panels are kept until last (b3da854) |
| Technical question on a standard or deep run | The engine never loaded daily bars | Engine technical panel (b3da854) |
| Valuation parts present but collapsed | (risk only) | Coverage counts only visible cards; collapsed model detail never satisfies a requested dimension |

# Sonar universal dashboard repair (Nov 29 2026)

This implements the "Universal Intelligent Dashboard" handoff on top of the 6.7 composer, the refinements (`404bf26`), the response repair (`bdab797`) and production acceptance (`b3da854`). It adds no new dashboard engine. The per-chart evidence is in `docs/SONAR_CHART_VISIBILITY_AUDIT.md`; screenshots against the approved wireframe are in `docs/SONAR_DASHBOARD_VISUAL_ACCEPTANCE.md`.

## Verification status

| Level                    | Status                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| Code                     | Implemented on `main` (this commit)                                                          |
| Fixture                  | Validated: production components in Chrome, 10 families at 6 widths, DOM visibility measured |
| Deployed                 | `b3da854` confirmed READY on ezana.world; this commit's deployment is in the final report    |
| Saved response           | **Not verified.** The read of the saved Microsoft run was refused in this session            |
| Authenticated production | **Not verified.** No signed-in session in the built-in browser                               |
| Live paid research       | **Not run.** Needs approval (plan in `docs/SONAR_6_7_PRODUCTION_ACCEPTANCE.md` §12)          |

## Root cause, by response path

Each of these paths ends with a DCF question showing prose instead of its charts:

- **Memos bypassed the board.** Fixed in `bdab797`.
- **Deep runs could lose the model silently.** The model was cut after 2 s.
- **Standard runs never build a model.** This is by entitlement, but the board said nothing.
- **History entries have no panels.**
- **Saved copies dropped panels first.** Fixed in `b3da854`.

The table in `docs/SONAR_CHART_VISIBILITY_AUDIT.md` names each function and the fix. None of these is a styling problem: on these paths, the card candidates never existed.

## Architecture changes

1. **KPI quartet above the Desk Summary, for every answer.**
   - `kpiQuartet` (research-board.js) always returns four slots in one order: primary metric, confidence class, entities screened, methodology checks.
   - Each slot has an honest fallback: "No headline figure", "Not rated", sources reviewed, "Not run".
   - The checks tile opens its failed checks and links to the methodology.
   - `ResearchBoard` renders the quartet before the grid, and the generic KPI strip no longer enters the composed grid.
2. **Approved DCF primitives.** New parts in `valuation-parts.js`, each a `ModellingWorkbench` view on the one `WorkbenchProvider` state:

   | Primitive         | Span (12 columns) | What it shows                                                                                                                                                             |
   | ----------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `CashFlowTrend`   | 8                 | Reported FCF (OCF minus capex, levered) and model FCFF (unlevered) as two series, never one line                                                                          |
   | `ValuationEditor` | 4                 | WACC, terminal growth, latest reported FCF, capex share, horizon; WACC and terminal-growth inputs, with growth, margin and capex shifts behind "Growth, margin and capex" |
   | `CapexCashFlow`   | 6                 | Reported capex bars, model capex outlined, capex share of revenue on a labelled right axis                                                                                |
   | Sensitivity       | 6                 | The capex grid preselected when the question names capex                                                                                                                  |
   | `ScenarioTiles`   | 4                 | Bear, base and bull per share; illustrative labels; price comparison only when verified                                                                                   |
   | `EquityBridge`    | 4                 | PV of FCFF, PV of terminal value, each reported claim, equity, per share                                                                                                  |
   | `TerminalValue`   | 4                 | Undiscounted and PV terminal value; the ring is PV TV over EV, two parts of one whole                                                                                     |
   - The year-by-year forecast, the scenario assumption table and the full assumptions with integrity checks stay as collapsed "Model detail" under the dashboard.
   - The old summary and KPI parts are rejected as `covered_by_primitives`.

3. **Coverage counts only what the reader sees.** `compositionCoverage` ignores collapsed (supporting) cards. A requested dimension with no model is labelled with the gap's code, not `missing_data`.
4. **`valuation_gap` card.**
   - When a question asks for the model and the answer has none, a card right under the Desk Summary says why. The cases are: a standard run (with the deep action), a history entry, or a model that could not be built.
   - It lists the dimensions that are not shown.
5. **Engine.**
   - A question that asks for the model (6.6 plan ops) waits up to 6.5 s for it after retrieval.
   - If the model still fails, the engine emits `panels.valuationStatus` with the reason.
   - `stateFromRunRow` marks `origin: 'history'`.
6. **DOM visibility audit.** `lib/sonar/dashboard/visibility.js` (`classifyVisibility`, `measureBoard`) feeds a "Measure card visibility" table in the development inspector. It reads the DOM only and sends nothing.
7. **Surfaces.**
   - On the dark ground, cards are 80% opaque through `color-mix(... 80%, transparent)` on the background colour only, so text and charts stay opaque.
   - A 55% scrim sits under the board, so the dotted globe never shows behind labels.
   - Valuation cards follow the same surface.

## Chart inventory and grammar

Sonar draws its cards with its own SVG and HTML components:

- `SonarTechnicalChart` for candles, volume, RSI and averages;
- the ranked HTML bars and planner charts in `ResearchChart` / `SonarAdaptiveVisual`;
- the valuation SVGs in `ModellingWorkbench`.

No chart library was replaced or added. The three 21st.dev references informed spacing, compact tiles and the dark bento rhythm only. None of their demo data, random walks, gradients or business widgets was copied.

The grammar is unchanged from 6.7 (`SONAR_6_7_VISUALIZATION_GRAMMAR.md`), plus three additions:

- reported and model cash flows never form one series;
- capex dollars and capex share use two labelled axes;
- a ring is used only for two parts of one whole (PV terminal value plus PV forecast equals EV).

## All-family behaviour (fixture)

Each family keeps the same shell: KPI row, Desk Summary, chart rows, findings and methodology, suggestions. Only the supporting cards differ:

| Family             | Supporting cards                                                                      |
| ------------------ | ------------------------------------------------------------------------------------- |
| Microsoft DCF      | Cash flow, editor, capex, capex grid, scenarios, bridge, terminal value, then drivers |
| Standard-run DCF   | A valuation gap card instead of model cards                                           |
| NVIDIA             | Technical card (candles, volume, RSI) and relative performance                        |
| Palantir           | Allocation, agency ranking, award history, coverage limits                            |
| Lobbying           | Spending ranking, filings, trend                                                      |
| Apple ownership    | Top holders, holders count, changes                                                   |
| Rates and dollar   | Macro board, the two yield series                                                     |
| NVIDIA succession  | Executive table                                                                       |
| Megacap comparison | Margin and growth bars, comparison table                                              |
| Supply chain       | Exposure bars                                                                         |
| Geopolitical       | Capacity bars                                                                         |

## Financial integrity

- **One model.** Base scenario, sensitivity base cell, bridge per share and the terminal share all read one live result; the tests check them against `recalculate`.
- **Edits.** A WACC edit to 10% moved them together from $163.58 to $134.42, and the terminal share from 75% to 70%. Year-5 FCFF stayed at $80.3B, as it should, with **0 network requests**.
- **Guards kept.**
  - Price comparisons need a verified price.
  - Bridge claims that are not reported are not deducted.
  - Missing values are never zero.
  - Bear and bull stay labelled illustrative.
  - The SUPN and government-contract safeguards are untouched.
- **No new financial model, schema, migration, flag, cron or routing change.**

## Files

**Library**

- `src/lib/sonar/research-board.js`: `kpiQuartet`.
- `src/lib/sonar/dashboard/valuation-parts.js`: primitives, selection, model detail.
- `compose.js`: supporting spans and groups.
- `cards.js`: `valuation_gap`.
- `coverage.js`: primitive mapping, visible-only coverage, `valuationGap`.
- `grammar.js`: `covered_by_primitives`.
- `visibility.js`: new.
- `fixtures.js`: `msft-dcf-standard`.
- `src/lib/sonar/engine/engine.js`: model wait and status.
- `src/lib/sonar/saved.js`: history origin.

**Components and CSS**

- `src/components/sonar/research/ResearchBoard.jsx`: KPI row above the Desk Summary, gap card, model-detail labels.
- `src/components/sonar/valuation/ModellingWorkbench.jsx`: the primitives and `AssumptionControls`.
- `src/components/sonar/dashboard/ValuationPartCard.jsx`.
- `SonarCompositionInspector.jsx`: visibility table.
- `research-board.css`, `valuation.css`: surfaces, scrim, primitives.

**Tests**

- New: `scripts/check-sonar-universal-dashboard.mjs` (12 tests).
- Updated: `check-sonar-6-7.mjs`, `check-sonar-response-repair.mjs`, `check-sonar-6-7-acceptance.mjs`; `package.json`.

## Tests

| Check                          | Result                |
| ------------------------------ | --------------------- |
| All `scripts/check-sonar*.mjs` | 75 suites, 0 failures |
| universal dashboard            | 12                    |
| 6.7 acceptance                 | 12                    |
| response repair                | 13                    |
| 6.7                            | 63                    |
| 6.6                            | 59                    |
| valuation                      | 22                    |
| saved                          | 10                    |
| research board                 | 13                    |
| ESLint on changed files        | clean                 |
| Branding guard                 | clean                 |
| `npm run build`                | compiled successfully |

## Remaining caveats

- Production rendering is not demonstrated (no signed-in session, and the saved-run read was refused).
- No live paid run has been made.
- The Research team card and the Methodology card still both list approach, period and sources. This duplication predates this work; consolidating it is a follow-up.
- The four KPI cards carry no sparklines. The wireframe's sparklines would need a sourced series per slot, and none is drawn without one.

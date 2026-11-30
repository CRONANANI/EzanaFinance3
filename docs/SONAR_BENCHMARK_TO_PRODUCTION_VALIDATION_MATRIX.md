# Sonar benchmark-to-production validation matrix (Nov 30 2026)

**Ground truth:** benchmark captures in `docs/sonar/benchmarks/` (02 to 05) and the approved
screening artifact `docs/sonar/canonical/exemplary-semiconductor-screen.*` (01), with
`.claude/skills/sonar-dashboard-composition/references/ADAPTIVE_LAYOUT.md`. The `.dc.html`
sources are not in the repository; the captures were used.

**What "production" means here.** Two kinds of evidence, never mixed:

| Evidence | How | What it proves |
| --- | --- | --- |
| Routing trace | `scripts/sonar-benchmark-trace.mjs` runs each benchmark question through the production modules (canonical intent, research mode, answer contract, Composer inference, model planner, technical panel, dashboard theme). Deterministic, no network. | Route and family decisions are exactly what production makes. |
| Rendered dashboard | The production `ResearchBoard` and its cards, rendered from the dashboard fixtures (`src/lib/sonar/dashboard/fixtures.js`) in a local harness at six widths. | Composition, layout, shell, responsiveness. Fixture data, not live data. |
| Live signed-in run | Not available from this session (no signed-in browser; reading users' runs is not permitted). | Nothing. Every "data correctness" cell below says so. |

No row is marked Pass unless both the routing trace and the rendered composition match the
benchmark; live data correctness is listed separately and is unverified for all five.

## Matrix

| Field | 01 Screening | 02 Correlation | 03 Valuation | 04 Technical | 05 Government contracts |
| --- | --- | --- | --- | --- | --- |
| Benchmark file | `canonical/exemplary-semiconductor-screen.html` | `benchmarks/02-correlation.webp` | `benchmarks/03-valuation.webp` | `benchmarks/04-technical.webp` | `benchmarks/05-government-contracts.webp` |
| Benchmark query | Semiconductor margins above 25% and rising 13F breadth | How closely the big chip stocks moved together in 2026 | Microsoft DCF: FCF assumptions, capex intensity, discount rate, terminal value, sensitivity to capex | Is NVIDIA overbought or oversold (capture: "What is NVIDIA's chart saying?") | Palantir dependence on US government spending (capture: "How has Palantir's federal contract business changed?") |
| Expected lead visual | Ranked margin bars and the funnel | Correlation matrix (tall, in a 3/4/5 bento) | Full-width cash generation against investment (FCF and capex stacked, capex % line) | Full-width candles with volume and averages | Coverage banner, then fiscal-year award bars with no-record years hatched |
| Expected cards | 4 KPI, margin bars, added/left, scatter, funnel, table, checks, gaps (7) | 4 KPI, scope panel, return and volatility, matrix, pair ranking, scatter with fit, rebased lines (6) | 3 KPI, cash generation, sensitivity 7 + bridge 5, inputs table (4) | 4 KPI, candles 12, RSI 8 + levels 4 (3) | 3 KPI, banner 12, FY bars 6 + award timeline 6, awards table 12 (4) |
| Production route (trace) | `multi_stage_screen` → standard research with `financial-screen:supported`; Quick shows "Screen required" in the shell | Before: no family (02) or `multi_stage_screen` with no screen attached (02b, Quick "Screen required" card). **Fixed:** family and theme `correlation`, not computed | `dcf_valuation`; plan `financial_statements, normalize_periods, build_dcf, sensitivity`; theme valuation | 04: technical panel, theme technical. Before: 04b `general`, no technical panel. **Fixed** | 05: `government_contract_dependency`, `government-dependence:conditional`; 05b: theme government, no Composer analysis |
| Production result (fixture render) | `ScreenDashboard`: every benchmark card present | No correlation computation and no matrix card exist; the board would compose from whatever evidence retrieval returns | Cash-flow line (historical and model) + assumptions, sensitivity grid with tabs, scenarios, bridge, terminal value, 52-week range, TTM FCF | Candles + volume + RSI in one card beside a relative-return chart; key findings | Award-type split, agency bars, obligations-by-FY area chart, "Not shown" disclosure |
| Shell | Match | Not rendered (no fixture, no renderer) | Match | Match | Match |
| Visual match | Match | Fail | Partial (lead differs) | Partial (lead not full width; no levels card) | Partial (no coverage banner card; no hatched no-record years) |
| Composition match | Match | Wrong composition | Partial (more cards than benchmark; benchmark lead missing) | Partial | Partial |
| Data / analytical correctness | Definitions and missing-data rules verified in tests; live figures unverified | Not built | One authoritative DCF (6.6 tests pass); live figures unverified | Indicators from validated OHLCV (tests); live unverified | Obligations never revenue; coverage disclosed in prose; live unverified |
| Interaction | Compose suggestions, overlay, validation, sortable table: Pass | n/a | Assumption editor recalculates: Pass (6.6 tests) | Chart/table toggles: Pass | Chart/table toggles: Pass |
| Responsive (1440 to 320) | No page overflow, no console errors | n/a | No page overflow, no console errors | No page overflow, no console errors | No page overflow, no console errors |
| **Final** | **Partial** (live run outstanding) | **Fail** | **Partial** | **Partial** | **Partial** |
| Severity | Medium | High | Medium | Medium | High (coverage must lead) |
| Required fix | Signed-in run of the benchmark query | Build the correlation panel and cards (backlog R-1) | Lead with the cash generation chart (backlog C-1) | Full-width candles, RSI 8 + levels 4 (backlog C-2) | Coverage banner card first, hatched no-record years, awards table (backlog C-3) |
| Owner / code | `composer/analytics-server.js` runScreen, `ScreenDashboard.jsx` | new `engine/correlation-panel.js`, card in `dashboard/cards.js` | `dashboard/valuation-parts.js`, `cards.js` VISUAL_SPANS | `dashboard/technical.js`, `TechnicalCard.jsx`, `layout.js` | `dashboard/coverage.js`, `cards.js`, government parts |

## Shell across families

Search pill, Research controls, Evidence and sources, Next steps, left navigation, Desk
Summary, follow-up suggestions and input: present on every rendered family (screen, valuation,
technical, government, lobbying, ownership, comparison, macro, supply chain, geopolitical) at
all six widths. The Quick "Screen required" state now renders inside the same frame.

## Fixed during this validation (low risk, tested)

| Finding | Fix | File |
| --- | --- | --- |
| A screen condition ("operating margins above 25%") was parsed as a DCF assumption change: planner asked for `recalculate_dcf`, and as a follow-up on a valuation run it would rerun the parent's model with a 25% margin | Screen text over a set of companies is never an assumption change | `finmodel/plan.js`, `api/sonar/research/route.js` |
| The methodology card said "Rank by each country's latest observation" for any answer with a bars chart (Palantir agencies, NVIDIA relative return) | Country wording only for a country ranking; otherwise the chart's own method | `research-board.js` `methodologyLines` |
| "What is NVIDIA's chart saying right now?" routed to general research; no technical panel | Chart-reading wording is technical (tasks theme and family) | `dashboard/tasks.js`, `answer-contract.js` |
| Correlation questions had no family; "which pairs moved most alike" was handed off as a screen with nothing to screen | `correlation` family, contract and dashboard theme; the landing hand-off obeys the contract | `answer-contract.js`, `dashboard/tasks.js`, `landing-query/route.js` |
| KPI strip filled with "1 Company screened", "Not run", "Not rated" when the run computed several measures | Measure-led strip when two or more measures exist; filler tiles dropped | `research-board.js` `kpiQuartet`, `ResearchBoard.jsx` |

Tests: `npm run test:sonar-benchmark-validation` (8). Screenshots: `docs/sonar/benchmark-validation/`.

## Final integration pass (Nov 30 2026)

The per-family, per-dimension matrix (route, financial computation, evidence, coverage,
composition ownership, card relevance, chart rendering, layout fidelity, shell, interactions,
responsive, live verification) now lives in `docs/SONAR_6_7_RELEASE_ACCEPTANCE.md`. Fixture
screenshots from this pass: `docs/sonar/benchmark-validation/final-*.webp` (1440 and 390).
Trace and design notes: `docs/SONAR_6_7_FINAL_INTEGRATION_REPORT.md`.

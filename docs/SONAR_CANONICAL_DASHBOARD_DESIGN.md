# Sonar canonical dashboard design (Nov 30 2026)

**Design authority:** the approved Claude Design artifact "Ezana Sonar exemplary answer:
semiconductor screen", kept with its screenshot in `docs/sonar/canonical/`
(`exemplary-semiconductor-screen.html`, `exemplary-semiconductor-screen.png`). It is the
reference for presentation quality and structure. Its figures are a design sample, never a
source of financial truth: every value Sonar shows comes from a validated research output.

## Information hierarchy (applies to every answer)

1. **Question:** what the reader is trying to learn ("Read as": Subject, Instruction, and any
   reading that changes meaning, with Edit to the query bar).
2. **Answer:** the Desk Summary headline states the conclusion in one sentence.
3. **Context:** four KPI cards above the Desk Summary establish it.
4. **Explanation:** charts explain the comparison, the relationship and the change.
5. **Limitations:** checks and coverage gaps that could change the conclusion.
6. **Next action:** query-aware follow-ups and the follow-up input.

## Shared shell (SonarAnswerFrame, every route)

Header, left research navigation aligned with the toolbar, the search pill, then the three
header controls to its right: **Research controls, Evidence and sources, Next steps**
(`workspaceTools`). All three are always present (Quick, standard, deep, saved, history,
organizational). A control with nothing to list says so ("No source was cited in this
answer."); background-only retrieval is listed apart from cited evidence.

## KPI cards

Four cards when four meaningful measures exist (`screenKpis` for screens, `kpiQuartet`
otherwise): value in mono, label, one supporting line with the period. Never a filler
statistic, fake confidence score, progress bar or sparkline without observations. A screen's
quartet: matches "N of M", the median of each condition among matches, comparable filers.

## Desk Summary

Headline, short interpretation with citations, Key takeaways, Evidence and sources,
Save/Share. **Whitespace fix:** the body is a top-aligned two-column grid (answer, 270px
rail). When the rail is taller than the answer the row took the rail's height and the answer
column ended in an empty band (the artifact shows it). `useRailPlacement` measures both
columns in the side-by-side layout and, when the rail is more than 40px taller, places it
under the answer as a two-column strip. It is re-decided on every width change and when
content grows, so it never oscillates and works for any question. Nothing is hidden and no
height is forced.

## Charts (one grammar)

Title (16px, 700), one-line subtitle naming the period, the plot, a compact legend, a source
footer above a hairline. Emerald (`--chart-cat-1`) is the answer; slate is context (near
misses, comparison sets); blue (`--chart-cat-3`) is the opposing flow; gold (`--gold`, dashed)
is a threshold or benchmark. Mono axis labels at 11px. A chart without its inputs says why in
its own card; it is never replaced with other data.

## Tables and method

Qualifying results first, near misses (passed every condition but one, failed that one
outright) under a labelled divider, then **Screen checks** (what was verified, each with its
outcome) beside **Coverage and data gaps**. Missing values read N/A. A filed operating income
above revenue is kept as filed and flagged for review (concept, one-time items,
classification), never silently excluded. A SIC universe is stated as such and is not
presented as complete for every industry question.

## Surfaces and spacing

Charcoal panels at the board's 80% surface token (`--srb-panel`), radius 12, padding 16 to
18px, 10px between cards, 8px inside dense groups. The surface carries the translucency;
text, charts and icons stay fully opaque. No glow, heavy shadow or decorative background
behind dense figures.

## Adaptation by query family

The shell and the language are fixed; the analytical cards follow the question and the data:

| Family               | Primary cards                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Financial screen     | Ranked measure bars with threshold and prior period, holder flows, condition scatter, funnel, matches and near misses, checks, gaps (`ScreenDashboard`) |
| DCF and valuation    | Cash-flow trend, capex intensity, assumption editor, sensitivity heatmap, scenarios, equity bridge, terminal value (6.6 single model)                   |
| Technical            | Price and volume from validated OHLCV, RSI, moving averages, MACD where supported                                                                       |
| Government contracts | Exposure, agency concentration, fiscal-year obligations (never revenue), coverage                                                                       |
| Lobbying             | Spend trend, rankings, issue concentration, filings                                                                                                     |
| Ownership            | Manager counts, position changes, concentration, comparable periods                                                                                     |
| Macro                | Series, country comparisons, drivers, events                                                                                                            |

## Anti-patterns

Generic "Top matches" that do not answer the question; generic dataset cards in the answer;
charts invented to fill a grid; a fourth KPI with no meaning; an empty band under the
conclusion; components with unrelated visual styles; figures copied from the reference.

## Acceptance

Fixture `semis-screen` (`src/lib/sonar/dashboard/fixtures.js`, synthetic tickers) is the
visual regression case, with `msft-dcf`, `nvda-technical`, `pltr-government` and
`rates-dollar` for other families. At 1440, 1280, 1024, 768, 390 and 320: no page overflow,
no console errors, three controls, four KPI cards above the Desk Summary, every chart card
visible with data. Screenshots: `docs/sonar/canonical/fixture-semis-screen-1440.png`,
`fixture-semis-screen-390.png`, `desk-summary-rail-below-1440.png`. Fixture results are not
production validation.

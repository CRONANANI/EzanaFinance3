# Sonar dashboard rendering acceptance (P0, Nov 30 2026)

## Semiconductor screen

Question: "Which semiconductor companies have operating margins above 25% and increasing
institutional ownership breadth?"

Path: standard research. The research route attaches the inferred `financial-screen`
(universe SIC 3674, margin > 25%, comparable 13F managers change > 0). `runScreen` computes
the table; `CompositionReport` renders, in order:

1. KPI tiles: companies passing, median operating margin, median change in 13F managers
   (each with the count of companies without the value).
2. Charts (`ScreenVisuals`, from `dashboard/screen-charts.js`): ranked operating-margin bars,
   ranked breadth-change bars, and operating margin against breadth change (scatter).
3. Screening funnel (how many companies each condition kept and why the others left).
4. Top matches table (the screen's own columns).
5. "How this was calculated" (methodology and limitations).

Nothing in the charts is hardcoded: every bar and point is a row of the computed table. A
missing value is left out of that chart and counted under it, never drawn as zero.

## Release gates

- No generic dataset card in the main answer (DatasetCardMatches is background and hidden for
  computed questions).
- No macro row in a company screen unless the question names a macro series.
- `scripts/check-sonar-correctness-repair.mjs` (13 tests): root causes, contract, Compose
  suggestion, 12-query matrix, adversarial wording, routes, UI wiring, chart derivation.

## Validation levels

- Fixture: chart derivation and contract tests on synthetic rows (labelled as fixture).
- Authenticated production: not run from this session (no signed-in browser session, and
  reading users' research runs is not permitted). The live check is to run the question on
  /sonar after the deploy: Quick shows the screen-required state; standard runs the screen.

# Sonar dashboard visual acceptance (Nov 29 2026)

**Reference:** `APPROVED_EZANA_SONAR_DCF_WIREFRAME.png` (1536×1024, from the handoff). Its numbers are illustrative and none were copied: every value in our screenshots comes from the 6.6 model on a fixture history.

**All screenshots are fixture renders.** They mount the production components on engine-shaped states. None is a signed-in production render (see "Not verified" below).

## Side by side

`docs/sonar/universal-dashboard/wireframe-vs-msft-1440.webp`: the approved wireframe on the left, our Microsoft DCF memo answer at 1440 px on the right.

| Wireframe element                                                                       | Ours                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query pill with Research controls                                                       | Query pill, then Research controls and Next steps                                                                                                                                                                     |
| Four KPI cards above the Desk Summary (revenue, confidence, companies screened, checks) | Same four slots, from the run: $281.7B TTM revenue, MEDIUM, 1 company screened, checks ("Not run" in the fixture, which has no audit)                                                                                 |
| Desk Summary with sources panel                                                         | Desk Summary with Key takeaways and the Evidence and sources panel                                                                                                                                                    |
| Historical and forecast cash flow (8) and assumptions (4)                               | `CashFlowTrend` (8): reported FCF solid, model FCFF dashed, divider "Reported / Model". `ValuationEditor` (4): WACC, terminal growth, reported FCF FY2026, capex share, horizon, with WACC and terminal-growth inputs |
| Capex vs revenue (6) and capex sensitivity (6)                                          | Capex reported bars and model outline bars with capex share line (6); capex against operating margin grid, base cell outlined (6)                                                                                     |
| Scenarios (4), bridge (4), terminal value (4)                                           | Bear, base and bull tiles (illustrative labelled); PV FCFF, PV TV, cash, debt, equity bars with per share; 75% ring with TV and PV TV                                                                                 |
| Key insight, evidence, next questions, methodology                                      | Findings, team, methodology and limitations, collapsed model detail, suggested follow-ups (2 recalculate the model)                                                                                                   |

**Deliberate differences:**

- **Price comparisons.** The wireframe's "vs last close" figures appear only with a verified price. In the fixture, the price has no named source, so the tiles say why it is withheld.
- **KPI sparklines.** These are not drawn: there is no sourced series for each slot.
- **Sensitivity grid.** It keeps its own axes (capex share change against operating margin change, every cell a recalculation). The wireframe's WACC axis is the separate "WACC against terminal growth" grid, one tab away.

## Surfaces and spacing

| Element            | Value                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Card background    | `color-mix(in srgb, var(--sonar-surface) 80%, transparent)`, alpha on the background colour only |
| Scrim              | 55% of `--bg-primary` behind the board                                                           |
| Gaps               | 10px grid, 8px KPI                                                                               |
| Radius and padding | Card radius and 16 to 18px padding from the Sonar tokens                                         |

No `opacity` is set on any card, so text, axes and chart marks are fully opaque.

## Responsive (fixture, 10 families at each width)

| Width | Overflow | Console errors | KPI row above summary | Menu level with query bar |
| ----- | -------- | -------------- | --------------------- | ------------------------- |
| 1440  | none     | none           | yes (4 across)        | yes                       |
| 1280  | none     | none           | yes                   | yes                       |
| 1024  | none     | none           | yes                   | yes                       |
| 768   | none     | none           | yes (2×2)             | menu collapses            |
| 390   | none     | none           | yes (stacked)         | menu collapses            |
| 320   | none     | none           | yes (stacked)         | menu collapses            |

Screenshots are in `docs/sonar/universal-dashboard/`:

- `msft-dcf-1440`, `-1280`, `-1024`, `-768`, `-390`, `-320`;
- `msft-dcf-wacc10-1440`;
- `nvda-technical-1440`, `pltr-government-1440`, `ai-lobbying-1280`, `rates-dollar-1024`;
- `aapl-supply-chain-320`, `megacap-compare-1440`.

**Interaction, Microsoft memo at 1440 px.** Setting WACC to 10% moved four things together, from $163.58 to $134.42:

- the base scenario tile;
- the sensitivity base cell;
- the bridge per share;
- the terminal ring, from 75% to 70%.

There were 0 network requests.

## Not verified

- **Real saved Microsoft response.** The database read of the saved run was refused in this session.
- **Signed-in /sonar, saved, history and organizational routes.** The built-in browser has no ezana.world session.
- **Hydration and layout-shift checks.** These need the signed-in Next.js page.

To finish, sign in to ezana.world in the Claude desktop app's built-in browser and ask for the check. Opening saved runs costs nothing.

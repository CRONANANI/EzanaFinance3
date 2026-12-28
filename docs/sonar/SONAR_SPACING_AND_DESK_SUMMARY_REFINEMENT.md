# Sonar spacing and Desk Summary refinement

Date: Dec 1 2026. This is a presentation-layer change only. No calculation, threshold, CUSIP mapping, evidence contract, entitlement or RLS rule changed.

## 1. One external card gap

**Reference measured, not assumed.** In the semis screen at 1440, the gap from the Desk Summary to the first chart row is 10px. The gap between "Operating margin, latest fiscal year" and "Who added and who left" is also 10px.

**Before (measured on the five fixtures):**

| Where                                               | Gap   | Cause                           |
| --------------------------------------------------- | ----- | ------------------------------- |
| KPI row to Desk Summary                             | 22px  | 10px margin plus 12px board gap |
| KPI tiles                                           | 8px   |                                 |
| Follow-ups, the follow-up composer, each deep block | 22px  | A margin added to the board gap |
| Around the follow-up composer                       | 100px | A margin added to the board gap |
| Correlation cards                                   | 16px  |                                 |
| Technical chart to its price levels                 | 0px   |                                 |

**Token.** `--sonar-research-card-gap: 10px` is declared in `src/components/sonar/sonar-tokens.css` and is the same at every width. `--sonar-gap` and `--sonar-section-gap` read it. On phones, only the inner dense gap and the card padding tighten.

**Applied to:**

- the board column (`.srb`);
- the KPI row;
- grid cells holding two cards;
- the screen rows and columns;
- the correlation dashboard;
- the ownership report;
- the adaptive-library grid.

**Margins.** The board's direct children no longer carry margins: Read As, the KPI row, follow-ups, the data inspector, the follow-up composer and the deep blocks. A margin can therefore never compound the gap.

**Internal padding is unchanged.** It still reflects content density: 16 to 18px in cards, 20 to 22px in the Desk Summary, 12 to 14px on phones.

**After.** Every card-to-card gap measures 10px on the five fixtures at 1440, with three exceptions:

- **Up to 4px more under paired charts (semis screen).** In a pair, the two sides end within 4px of each other (the convergence tolerance). The card under the shorter side therefore sits 12 to 14px below it.
- **MSFT DCF valuation scenarios.** This card keeps its natural height beside the taller sensitivity table. That is the bento packer's existing rule ("a card much shorter than its row keeps its natural height"). The area under it is a gap in the grid, not a margin; see the remaining differences in the acceptance report.
- **The data inspector bar** sits between the follow-ups and the composer, one gap from each.

## 2. Desk Summary composition

`SonarDeskSummary.jsx` is now one grid with two columns.

**Left:**

- the Desk Summary heading;
- provenance ("3 sources used");
- the headline conclusion, which stays dominant;
- the interpretation paragraphs;
- Key takeaways;
- then the board's actions and Market Context, where present.

**Right:**

- Save, Share and More on the heading row;
- Evidence and sources directly beneath them, top-aligned.

The length of the summary therefore never pushes the evidence down, and there is no empty area beneath the actions.

**Columns by card width:**

| Card width   | Columns                                                                             |
| ------------ | ----------------------------------------------------------------------------------- |
| Above 960px  | `minmax(0, 1fr) minmax(260px, 32%)`                                                 |
| 600 to 960px | `minmax(0, 1fr) minmax(230px, 38%)`                                                 |
| Below 600px  | Stacked; the actions stay on the heading row and the evidence follows the takeaways |

At the 1024px viewport, the Desk Summary measures 724px wide and still shows two columns. At 390px it stacks.

**Kept as it was:**

- the evidence list is not duplicated;
- the evidence registry, citation markers and "View all sources" are unchanged;
- Save, Share and More are the same `SonarSaveActions` component.

**Removed:** the earlier rail logic (`useRailPlacement`). It moved takeaways and sources under the summary when they were taller, and it is no longer needed now that the right column holds only the evidence.

**Skeleton.** The loading skeleton follows the same structure.

## 3. Read As

- The two Read As lines stay above the KPI row, below the search pill and suggested follow-ups:
  - the subject and instruction line;
  - the explanatory line, with Edit.
- They are not hidden or collapsed.
- Spacing is now the board gap, with no extra margin.
- Over the brightest part of the Sonar ground, the muted label and the explanatory line measured 4.5:1, so they now take the secondary text colour (7:1 or better there). The subject and instruction keep the primary colour.
- Verified visible at 1440, 1024 and 390 (screenshots in `docs/sonar/glass-cards/after/`).

## 4. Key takeaways

**Removed:**

- the hairline above the block (an inset box-shadow on `.sds-card`);
- the row separators between items (an inset box-shadow on each `li`, plus its `:last-child` reset).

**How the block is separated now:**

- spacing (4px before the block, 4px of padding per item);
- the quiet mono label.

**Kept:** the status markers (emerald answer, slate missed, amber dashed held).

Table and chart dividers elsewhere are untouched.

## 5. Chart proportions

- **Margin against breadth (bubble scatter).**
  - The encodings, the size key and "n =" moved from above the plot to a key row under it. The axis titles already name x and y.
  - The frame's top pad drops from 100 to 34 units. The frame is 36 units shorter, and the plot is 30 units taller.
  - The size key uses smaller round values ($20B and $2B), still drawn at the chart's true scale, so a ring never needs the space of the largest bubble.
  - The zone's name returns to the band's top edge.
  - `keyBelow` defaults on for every Sonar scatter. `keyBelow={false}` gives the Echo arrangement, and Echo's own component is unchanged: all 8 Echo bubble figures are byte-identical.
- **Who added and who left.** Beside a taller margin chart, the rows take up to 6px more each, so the card ends with its neighbour instead of leaving an empty band. At 1440 the two sides are 526 and 530px; before, they were 526 and 475px.
- **Pairing.** `PairRow` now lets either side grow, by at most 35% of its natural height. The scatter grows beside the funnel and checks; the flows grow beside the margin chart.
- **Funnel, checks and table.** These keep their compact sizes. The funnel is not stretched.
- **Layout estimate.** `screenLayoutCards` follows the trimmed scatter frame.

## 6. Files

**Components**

- `src/components/sonar/SonarDeskSummary.jsx`
- `src/components/sonar/research/ScreenDashboard.jsx`
- `src/components/sonar/charts/SonarBubbleScatter.jsx`

**Styles**

- `src/components/sonar/sonar-desk-summary.css`
- `src/components/sonar/sonar-tokens.css`
- `src/components/sonar/research/research-board.css`
- `src/components/sonar/research/screen-dashboard.css`
- `src/components/sonar/research/correlation-dashboard.css`
- `src/components/sonar/research/ownership-report.css`
- `src/components/sonar/charts/sonar-research-library.css`
- `src/components/sonar/charts/sonar-bubble-scatter.css`

**Logic**

- `src/lib/charts/bubble-scatter-model.js` (`sizeKeyCompact`)
- `src/lib/sonar/dashboard/screen-charts.js` (scatter estimate)

**Tests:** seven existing suites updated where they encoded the superseded rules:

- borderless takeaways with row rules;
- the rail;
- the opaque surface;
- the 12px section gap;
- the emerald Desk Summary frame.

**Docs**

- skill `sonar-dashboard-composition`, `DESIGN_STANDARD.md`
- `docs/EZANA_BRANDING_GUIDE.md`

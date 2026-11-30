# Invariant design, adaptive layout

Sonar never uses one fixed dashboard layout. The semiconductor screen sets the standard for
visual quality, density, type, card treatment, spacing, chart styling and presentation. It
does not set an arrangement or a fixed set of cards.

Visual benchmarks: the design canvas "Ezana Sonar dashboard visual benchmarks" (claude.ai,
Nov 30 2026) and its captures in `docs/sonar/benchmarks/` (template 04 is the screening
benchmark). The inspiration image the founder supplied is
`docs/sonar/benchmarks/inspiration-cohort-dashboard.webp`: taken for density and composition
(scope panel, ranked bars, correlation matrix, scatter with a fit, multi-line timeline), not
for its colours or data.

## Layer 1: invariant on every answer

Search pill · Research controls · Evidence and sources · Next steps · left navigation ·
Desk Summary · Ezana type and colour · one card surface, radius and gap scale · one chart
style (palette, 11 px mono ticks, source footer, number formatting) · follow-up suggestions
and input · accessible responsive reflow. These come from the shared components in
SKILL.md section 1 and are never rebuilt per answer.

## Layer 2: decided per question

1. The questions the answer must settle.
2. The evidence and calculations that exist.
3. The metrics that earn a KPI tile, and how many (three or four; never filler).
4. The chart forms that fit the data (SKILL.md section 3).
5. How many cards. There is no fixed number; drop what is redundant.
6. Each card's width, height and grid position.
7. Which visual leads (full width, or the tall cell of a bento).
8. Which cards sit together, and which move below the main dashboard.
9. What is redundant or unnecessary, and is left out rather than used to fill a grid slot.

The composer (`lib/sonar/dashboard/compose.js`, spans in `cards.js` `VISUAL_SPANS`, packing
in `layout.js`) makes these decisions; the board only renders the spec.

## Layout capabilities the engine must support

| Capability                                                | Used by                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Full-width primary visual (span 12)                       | Valuation cash-flow history, technical candles, coverage banner                     |
| Half-width pairs (6 + 6)                                  | Screening charts, correlation scatter and lines, contracts                          |
| Mixed-span bento (3 + 4 + 5) with tall cells (row span 2) | Correlation: scope panel and matrix beside stacked cards                            |
| Asymmetric pairs (7 + 5, 8 + 4)                           | Sensitivity grid beside the bridge; RSI beside levels                               |
| Compact metric tiles                                      | KPI row (3 or 4) and in-card stat rows                                              |
| Variable heights at natural size                          | `layout.js` stacks and natural-height rule (no stretched, half-empty cards)         |
| Responsive reflow                                         | 12 → 6 columns at mid width, 1 column on phones; spans collapse, tall cells release |
| Query-dependent density                                   | Card counts from 3 (technical) to 7 (correlation) in the benchmarks                 |

## The five benchmarks (acceptance)

| #   | Family                     | Question                                                | Leads with                                  | Grid pattern                                             | Cards |
| --- | -------------------------- | ------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------- | ----- |
| 01  | Financial screening        | Semiconductor margins above 25% and rising 13F breadth  | Ranked margin bars and the funnel           | 4 KPI · 6+6 · 6+6 · table · 6+6 checks                   | 7     |
| 02  | Quantitative relationships | How closely semiconductor stocks moved together in 2026 | Correlation matrix (tall)                   | 4 KPI · 3 / 4 / 5 bento with tall scope and matrix · 6+6 | 6     |
| 03  | Company valuation          | Microsoft DCF given its capex surge                     | Full-width cash-flow and capex history      | 3 KPI · 12 · 7+5 · 12 table                              | 4     |
| 04  | Technical analysis         | NVIDIA's chart now                                      | Full-width candles with volume and averages | 4 KPI · 12 · 8+4                                         | 3     |
| 05  | Government contracts       | Palantir's federal awards over time                     | Coverage banner, then fiscal-year bars      | 3 KPI · 12 banner · 6+6 · 12 table                       | 4     |

Five families, five lead visuals, five grid patterns, one design language. A new family
added to Sonar is accepted only when its dashboard is shown beside these and reads as the same
product with a structure that fits its own question.

Data in the benchmarks is Ezana's own (SEC XBRL, 13F, price store, contract awards) as of
Nov 27, 2026. The valuation grid and bridge show `[value]` and are marked sample: their cells
must come from the one authoritative DCF, never from a presentation component.

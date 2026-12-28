# Sonar space composition refinement

Date: Dec 1 2026. This refines how the existing composer places cards. There is no second composer: `screenBlueprint` still decides which cards exist, and the new functions only decide how they sit.

## Problem (measured at 1440 before the change)

- **Equal-height stretching.** The grid stretched each row to its tallest card:
  - the margin chart and the flows card were both 589px tall;
  - the scatter and the funnel were both 607px tall.

  The shorter card in each pair carried a large empty block.

- **Oversized text.** The bar and flow charts used a fixed 560-unit viewBox scaled up to the card width, so their text grew with the card.

## Changes

1. **Width-aware charts.** `MarginChart` and `FlowsChart` measure their box (a `ResizeObserver` hook) and draw at true pixel size:
   - 24px per category row;
   - 12px bars;
   - 11px mono ticks.

   The chart height is driven by the category count, not by the neighbouring card.

2. **Layout contracts.** `screenLayoutCards(bp, detail)` in `screen-charts.js` gives each card that the blueprint can draw an id, a role, a span (7 or 5 of 12) and a natural height computed from its content:
   - bar rows plus the review group;
   - flow rows;
   - the 680 by 520 Echo aspect for the scatter;
   - funnel steps;
   - wrapped check labels.
3. **Content-aware pairing.** `screenLayout(cards)` pairs each wide primary card with the run of narrow cards whose stacked height is closest to the primary's. Rows are `pair`, `split` or `full`.

   For the semis screen, this gives:
   - margin next to flows;
   - scatter next to the funnel stacked on the checks.

4. **No forced heights.** Rows are top-aligned (`align-items: start`), so a short card ends where its content ends.

   `PairRow` measures both sides after render. When the stacked column is taller, it lets a growable primary (the scatter) take up the gap. That growth is capped at 35% of the primary's natural height, and is applied exactly, so a measuring loop converges in one step.

   At 1440 the result is:
   - 669x741 for the scatter;
   - 478x741 for the funnel plus checks column.

5. **Breakpoints.** Pairs apply from 900px of board width (7fr/5fr; a split is 1fr/1fr). At 1280 the board measures 995px, which is why the breakpoint is 900 rather than 1,000. Below 900px every card takes the full width in the same reading order.
6. **Compact funnel and compact flows.**
   - **Funnel:** one row per step, with the count right-aligned and the "without the data" note inline. The steps are slate and the result is emerald.
   - **Flows:** mirrored, closed against opened, with the net change at the end of each row.
7. **Bubble scatter.**
   - **Size key:** two rings set above the plot, at round revenue values ($200B and $20B).
   - **"n =":** moves into the legend when the key shows.
   - **Held for review:** these tickers are named in the legend ("off the scale (not drawn)") instead of being plotted at a false position.
   - **Zone label:** the zone's name sits inside its band, in space reserved from the point labels, so the earlier NVEC and "Both conditions met" collision cannot recur.
8. **Smaller fixes.**
   - An empty `srb-block` card is hidden.
   - The data-gaps list runs in two columns at 1000px and above.
   - The margin chart's top padding grows by 4px, so the "25% bar" label sits inside its SVG.

## Measured after

| Width | Layout                                      | Overflow | Page h-scroll | SVG text outside its box |
| ----- | ------------------------------------------- | -------- | ------------- | ------------------------ |
| 1440  | margin \| flows; scatter \| funnel + checks | 0        | none          | 0                        |
| 1280  | the same pairs                              | 0        | none          | 0                        |
| 1024  | stacked (board under 900)                   | 0        | none          | 0                        |
| 768   | stacked                                     | 0        | none          | 0                        |
| 390   | stacked                                     | 0        | none          | 0                        |
| 320   | stacked                                     | 0        | none          | 0                        |

These were measured on the five reference fixtures: semis screen, MSFT DCF, NVDA technical, semis correlation and PLTR government. Each was run at all six widths with three checks:

- element overflow (`ovf3`);
- page horizontal scroll (`hscroll`);
- rendered SVG text boxes (`svgclip2`).

The other families keep their own owners and layouts. They inherit the colour system, but not the screen layout.

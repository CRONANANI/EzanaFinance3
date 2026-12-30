# Ezana Design System

The design rules for every signed-in page of Ezana: retail, datasets, partner and university council pages, and settings. Owner's direction, December 28 2026.

**The signed-in Home page (`/home`) is the visual reference.** Other pages are brought into line with it. It is not redesigned to match them. Where an older wireframe or document disagrees with Home, Home wins, unless a rule below says otherwise.

[`EZANA_BRANDING_GUIDE.md`](EZANA_BRANDING_GUIDE.md) holds the brand, copy, chart and page-type detail. If the two differ on an application page, this document decides.

---

## 1. Principles

1. **Space and type do the work.** A heading and the room around it make a component. A box does not.
2. **One pattern, one place.** Reuse the shared piece. If a page needs something different, change the shared piece or write down why.
3. **Real data only.** A missing figure reads `N/A`. Nothing decorative stands in for data.
4. **Same layout in light and dark.** Only token values change.

## 2. Page containers

| Element           | Rule                                                                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Width and margins | The app shell sets them: 1600px at most, 32px gutters (16px on phones). A page root sets neither `max-width` nor side padding. Checked by `scripts/check-page-canvas.mjs`. |
| Edges             | The first text on a page starts on the left gutter and the last control ends on the right one.                                                                             |
| Heights           | Content decides. No fixed heights to fill a row, except charts.                                                                                                            |
| Header            | Function only: a heading, one line at most, and the page's controls. No illustrations, landscapes, dotted grounds or fake charts.                                          |

## 3. Spacing

| Between                   | Desktop                                                                             | Phone         |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------- |
| Rows of the page          | 40px (`--db-row-gap`)                                                               | 32px          |
| Components side by side   | 24px (`--db-gap`)                                                                   | 32px, stacked |
| Metrics in a strip        | 24px                                                                                | 16 to 24px    |
| A heading and its content | 16px                                                                                | 16px          |
| Inside a component        | None. 20 to 24px only where it has a fill (a banner, a nested item uses 12 to 16px) | Same          |

Two columns of different content are two independent stacks. Neither is stretched to match the other, and a row of the page never waits for the taller side.

## 4. Cards have no outline and no shadow

This is the rule most often broken.

- A component card has **no border, outline, ring, glow, accent stripe or shadow**, in either theme, at rest or on hover. It does not lift.
- Charts, tables and groups of metrics are not wrapped in a box, and a card never holds another card.
- **Do not trade the outline for a grey box.** The default surface is the page itself.
- Do not bring an outline back in dark mode because surfaces look close. Use space.
- No full-height vertical rule between components. A short hairline between metrics in a strip, and one beside a side column, are as far as it goes.

`--card-border` is transparent in every theme and stays so.

**One quiet fill exists**, `--surface-nested`, for an item that must read as a separate object inside a section: a comment, a task on a board, a note. Never for a page section.

### Enforcement

`npm run lint:cards` runs in CI. It reads every stylesheet the app loads and fails a full border or an outer shadow on a content container. Real exceptions are listed by reason in `scripts/card-border-exceptions.json` (section 13).

Inline styles are not read by the guard. Do not write `border:` or `boxShadow:` on a container in JSX.

## 5. Buttons

| Kind        | Look                                                                                                      | For                                            |
| ----------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Primary     | Solid emerald, light text. **Never black.** One per group.                                                | Trade, Create Post, Save changes, Run analysis |
| Secondary   | Neutral 1px outline, no fill. **Never an emerald outline.**                                               | Export, Cancel, Manage, View portfolio         |
| Tertiary    | Emerald text, optional arrow, no box.                                                                     | View all, Learn more, View badges              |
| Icon        | One Bootstrap Icon, 40px box (32px compact), no fill. An active icon turns emerald, never a black square. | Bookmark, menu, refresh, close                 |
| Destructive | Negative text on a light red fill, confirmed in a dialog.                                                 | Delete, Reset                                  |

- New code uses `ActionButton` (`@/components/ds`): `variant="primary" | "secondary" | "row"`, `size="sm"`.
- Older buttons with `btn` or `button` in the class name get the same look from `src/styles/affect-buttons.css`. Its tokens (`--abtn-primary`, `--abtn-selected`, `--abtn-shadow`) are the only place to change it.
- The top navigation, the floating Sonar assistant and the public landing page keep their own buttons. They are outside this system.
- Partner pages use gold where retail pages use emerald. The tokens do this. Do not write gold by hand.

## 6. Tabs, periods and selected states

- Tabs, view switches and period selectors are text only. The selected one is emerald text.
- A selected button or pill is emerald text on a light emerald tint. No black fill.
- Use `Segmented` (dashboard kit) for tabs and `DateSelector` (`src/components/ui`) for periods. The order is `1D 1W 1M 3M 6M 1Y 3Y 5Y 10Y ALL`, using only ranges that have data.

- Several tools that share one input (stress test, allocation models, simulation) sit behind one row of tabs, not one under another. Use `Segmented` with `tabs`. Panels stay mounted, so inputs and results survive a change of tab. A result from earlier inputs says so.
- A tool shows its inputs first. There is no empty results panel before a run.

Two switches are filled with Ezana green (`--ezana-green-fill`) under white text: the section bar on Company Research and Crypto / Commodities on Alternative Markets. A layer over the page (notifications) has no outline: it fades from the page's own ground at the centre to clear at the edges.

## 7. Charts

Home's portfolio comparison (`PortfolioComparisonChart`) is the reference.

- A thin line and a soft gradient beneath it that fades to nothing. **No glow, neon or blur**, in either theme.
- Comparison lines are lighter or dashed. Faint dashed gridlines. 11px axis labels.
- No frame, no background and no shadow around the plot.
- Take shared settings from `CHART` in `src/lib/chart-theme.js`. Tooltips are an overlay, so they keep a solid surface and a thin line.
- `SeriesLegend` for legends, `Sparkline` for small lines, `DonutLegend` for donuts.
- A rating that changes only on an event (LearningELO) is a **stepped** line. Do not smooth it.

- A chart's period control sits in the chart's own header. If it also changes other figures, the chart says which.

Return heat maps (Home's portfolio, US Equities) take their fill from `returnTileFill` in `src/lib/charts/return-fill.js`, so a rise or a fall is the same colour on both.

## 8. Tables

- 52 to 56px rows, 40px header, a hairline between rows, no outer frame and no zebra stripes.
- The first and last columns are flush with the text above.
- Text left, figures right in tabular mono.
- `<Table variant="finance">` with `TH` and `TD numeric`. The heading row sits on the page ground, never on grey. Mock Trading's positions, activity and movers use it too. On phones the table scrolls sideways inside its own area.

## 9. Metrics

The row of figures at the top of a dashboard is one component everywhere: `SummaryMetrics` holding `SummaryMetric` (`src/components/ds/SummaryMetric.jsx`, styles under "Summary metrics" in `src/components/ds/ds.css`). Never write a new KPI tile.

```jsx
<SummaryMetrics label="Portfolio summary">
  <SummaryMetric label="Market value" context="9 holdings">
    $4.92M
  </SummaryMetric>
  <SummaryMetric label="1Y change" tone="pos" context="Simulated return">
    +18.4%
  </SummaryMetric>
</SummaryMetrics>
```

| Part       | Standard                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| Height     | 104px, never under 96px. Every metric in a row is the same height                                       |
| Order      | Label, value, one line of context, all centred                                                          |
| Padding    | 14px 20px (12px on phones)                                                                              |
| Gap        | 24px between metrics (12px on phones)                                                                   |
| Surface    | `--surface-nested` with `--radius-lg`. No outline, shadow, stripe or glow, in light or dark             |
| Columns    | Equal, chosen from how many metrics the row holds. Five sit in one row on desktop and wrap when narrow  |
| Colour     | `tone` only when the sign or state means something. The sign is always in the text too                  |
| Missing    | `na` with N/A and a reason in the context. Never zero and never a guess                                 |
| Loading    | `loading`, or `SummaryMetricsSkeleton` for the row. Same height, so nothing moves                       |
| Long notes | A sentence goes in a line under the row, not in the tile. A stale-price warning is visible, not a hover |

`plain` on `SummaryMetrics` drops the tile: figures on the page itself, left aligned, one size across the row, with a hairline between them. The Dashboard uses it for both of its rows (owner's decision, December 30, 2026), and so do My Profile and the Learning Center. Use it where the row sits directly above a chart or a table that it belongs to.

Variants: `icon`, `visual` (a small chart under the context) and `words` (the value is a phrase). Council pages use `OrgKpi`, a thin wrapper over the same component.

Not summary metrics, and so not this component: the eight-figure grid inside Risk diagnostics, dense report strips in Quant Lab, clickable tiles that act as buttons (Global Empire), figures drawn over a map, and the ledger's strip on Home, which is the reference page.

## 10. Search, filters and fields

- Page search is `SearchCombo`: 40px tall, neutral 1px outline, `--radius-md`, visible focus.
- Fields and selects keep their outline (`--border-input`). `EzDropdown` is the dropdown: 8px corners, no shadow, never a pill.
- An empty search field shows a blinking line before its placeholder, on every page (December 30, 2026). The rule is in `src/components/ds/ds.css` and applies by itself to `type="search"` and to a placeholder that starts with "Search". Any other wording needs `data-search-caret` on the input. It holds still under reduced motion.
- One search per page. It searches what the page is showing, and its placeholder says so. US Equities uses "Search company or ticker", "Search sectors or sector ETFs" and "Search portfolio holdings", one per view. A table on that page does not add a second search.
- A row that holds a search and a view switch puts the field on the left margin and the switch on the right. The switch is outside the field.
- A dropdown that says its own value ("Mock portfolio") needs no visible label beside it. It keeps an accessible name through `label`.

A search field is never dark on a light page: its caret is one rule in `ds.css`, and no page sets the field's own background. Sonar's Ping field has a neutral edge that turns green in use, with no frame around it.

## 11. Icons, themes and accessibility

- Bootstrap Icons only.
- Colours come from tokens in `src/app/theme-variables.css`. No raw brand hex.
- Every control shows a focus ring for keyboard users. Never remove one without replacing it.
- Touch targets are at least 44px on phones. Status is never shown by colour alone. Motion respects `prefers-reduced-motion`.
- Check light and dark at 1920, 1440, 1280, 1024, 768 and 390px. Nothing scrolls sideways.

## 12. Where things live

| Piece                                                     | Location                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Tokens                                                    | `src/app/theme-variables.css`                                                                          |
| Page, `Card`, `Segmented`, `SearchCombo`, states          | `src/components/dashboard/kit/`                                                                        |
| `SummaryMetric`, `ActionButton`, `Table`, dialogs, fields | `src/components/ds/`                                                                                   |
| App-wide button skin                                      | `src/styles/affect-buttons.css`                                                                        |
| Charts and legends                                        | `src/components/charts/`, `src/components/home/PortfolioComparisonChart.jsx`, `src/lib/chart-theme.js` |
| Period selector, dropdown                                 | `src/components/ui/DateSelector.jsx`, `EzDropdown`                                                     |
| Older pages placed on the canvas                          | `src/styles/home-canvas.css` (imported last)                                                           |
| Dataset page alignment                                    | `src/app/datasets/ds-align.css`                                                                        |
| Sonar palette and layout                                  | `docs/sonar/design/SONAR_WHITE_THEME.md`                                                               |

## 13. Lines that stay, and why

| Kept                                                        | Why                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| Secondary buttons, fields, search, dropdowns, choice tiles  | You need to see what can be pressed or typed in      |
| Focus rings, selected and dragged states, error marks       | They carry state                                     |
| Hairlines between table rows, list rows and posts           | They separate records                                |
| Chart gridlines, map tiles, chart annotations               | They are part of the picture                         |
| Dialogs, drawers, menus, tooltips and floating map controls | They sit above the page and must stand apart from it |
| Small labels and status marks                               | The line is the size of a word                       |

Adding to `scripts/card-border-exceptions.json` needs one of these reasons. "It looks better" is not one.

## 14. Examples

Correct:

```jsx
<Card title="My holdings" tools={<ActionButton variant="secondary">Export</ActionButton>}>
  <Table variant="finance">…</Table>
</Card>
```

```css
/* An item inside a section */
.note {
  padding: 12px 16px;
  border-radius: var(--radius-md);
  background: var(--surface-nested);
}
```

Prohibited:

```css
/* A boxed card */
.my-card {
  border: 1px solid var(--border-primary);
  box-shadow: var(--shadow-sm);
}

/* A box by another name */
.my-section {
  background: var(--bg-tertiary);
  padding: 24px;
}

/* A blanket reset. It also strips fields, focus rings and tables. Fix the rule that draws the line. */
* {
  border: none !important;
}
```

## 15. Outside this system

Public, editorial, sign-in and document pages reuse the controls (buttons, fields, dropdowns) and keep their own layouts. This includes the landing page, pricing, Ezana Echo, the help center and the API guide.

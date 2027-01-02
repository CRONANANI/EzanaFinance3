# Ezana Design System

The design rules for every signed-in page of Ezana: retail, datasets, partner and university council pages, and settings. Owner's direction, December 28 2026.

**The signed-in Home page (`/home`) is the visual reference.** Other pages are brought into line with it. It is not redesigned to match them. Where an older wireframe or document disagrees with Home, Home wins, unless a rule below says otherwise.

**When two things disagree, the first of these wins** (owner's decision, December 30, 2026):

1. What the current task asks for.
2. This document.
3. The shared components in section 12.
4. Home.
5. Documents about one feature.
6. How a page happens to look today.

An odd page is not a precedent. If a feature needs an exception, write the reason and how far it goes in section 13.

[`EZANA_BRANDING_GUIDE.md`](EZANA_BRANDING_GUIDE.md) holds the brand, copy, chart and page-type detail. Ezana Echo articles follow [`EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md`](EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md). If they differ from this document on an application page, this document decides.

---

## 1. Principles

1. **Space and type do the work.** A heading and the room around it make a component. A box does not.
2. **One pattern, one place.** Reuse the shared piece. If a page needs something different, change the shared piece or write down why.
3. **Real data only.** A missing figure reads `N/A`. Nothing decorative stands in for data.
4. **Same layout in light and dark.** Only token values change.

## 2. Page containers

| Element           | Rule                                                                                                                                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Width and margins | The app shell sets them: 1600px at most, 32px gutters (16px on phones). A page root sets neither `max-width` nor side padding. Checked by `scripts/check-page-canvas.mjs`.                                                                                                                 |
| Edges             | The first text on a page starts on the left gutter and the last control ends on the right one.                                                                                                                                                                                             |
| Heights           | Content decides. No fixed heights to fill a row, except charts.                                                                                                                                                                                                                            |
| Header            | No title block (owner, December 31 2026): no label, page name or sentence in the top left. The page opens with its controls or its first section, and its `h1` is hidden for screen readers (`VisuallyHidden`, or `k.srOnly`). The name of a person, company or fund is content and stays. |

The top bar has no line, border or shadow under it, on any page, for members, councils or partners (owner, January 1, 2027). Sonar's white bar and the partner bar follow the same rule.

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

**A dialog stands on the page's own ground** (`--bg-primary`): white in light mode, never `--bg-secondary`, which is grey there. Its fields have no fill of their own.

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

- A button changes colour on hover and nothing else: no lift, glow or gradient. Corners are `--radius-md`. A filter, a benchmark or an analysis control is never a full pill.
- New code uses `ActionButton` (`@/components/ds`): `variant="primary" | "secondary" | "row"`, `size="sm"`.
- Older buttons with `btn` or `button` in the class name get the same look from `src/styles/affect-buttons.css`. Its tokens (`--abtn-primary`, `--abtn-selected`, `--abtn-shadow`) are the only place to change it.
- The top navigation, the floating Sonar assistant and the public landing page keep their own buttons. They are outside this system.
- Partner pages use gold where retail pages use emerald. The tokens do this. Do not write gold by hand.

## 6. Tabs, periods and selected states

- Tabs, view switches and period selectors are text only. The selected one is emerald text. There is no grey track behind the group and no line around it.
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

| Part       | Standard                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| Height     | 80px, more only when the words need it. Nothing is clipped                                           |
| Order      | Label, value, one line of context, all centred                                                       |
| Gap        | 24px between columns, 20px between rows (12 and 16px on phones)                                      |
| Surface    | The page itself. No fill, outline, shadow, stripe or line between figures, in light or dark          |
| Columns    | Equal, from how many figures the row holds. Up to six in one line, three on a tablet, two on a phone |
| Colour     | `tone` only when the sign or state means something. The sign is always in the text too               |
| Missing    | `na` with N/A and a reason in the context. Never zero and never a guess                              |
| Loading    | `loading`, or `SummaryMetricsSkeleton` for the row. Same height, so nothing moves                    |
| Long notes | A sentence goes in a line under the row. A stale-price warning is visible, not a hover               |

This replaced the grey tile and the separate `plain` strip on December 31, 2026. There is one look.

`edges` puts the first figure on the row's left edge and the last on its right one. Use it where the row sits directly above a table or chart of the same width (Key figures and Portfolio overview on the Dashboard).

**Four looks, one component** (January 2, 2027). A new size or a local class is not a fifth.

| Look          | How                                       | Where                                                          |
| ------------- | ----------------------------------------- | -------------------------------------------------------------- |
| Standard      | `SummaryMetrics`                          | The row at the top of a retail, partner, dataset or admin page |
| Institutional | `OrgKpi` in `OrgPageTop` or `OrgKpiStrip` | Council pages. One row, folds away (section 18)                |
| Analytical    | `SummaryMetrics variant="analytical"`     | Figures inside a section. Smaller, left aligned, no 80px       |
| Featured      | `SummaryMetric variant="featured"`        | The one figure a section is about. At most one in a section    |

**Numbers.** Every figure is written by `src/lib/format/financial.js`: `money` and `signedMoney` (cents), `percent` and `signedPercent`, `points` (the gap between two percentages, "+1.20 pp"), `basisPoints`, `multiple` ("24.1x"), `ratio`, `count`. Zero has no sign, a missing figure is N/A, and a module never writes its own `toFixed`. When a figure is shortened with `moneyCompact`, pass `full={fullMoney(v)}`, so the exact amount is there on hover and to a screen reader.

Other props: `icon`, `visual` (a small chart under the context) and `words` (the value is a phrase). Council pages use `OrgKpi`, a thin wrapper over the same component, inside `OrgPageTop`, which keeps them in one row that can be folded away (section 18).

Not summary metrics, and so not this component: the eight-figure grid inside Risk diagnostics, dense report strips in Quant Lab, clickable tiles that act as buttons (Global Empire), figures drawn over a map, the overview on Alternative Markets (each figure's name is its picker), and the ledger's strip on Home.

## 10. Search, filters and fields

- Page search is `SearchCombo`: 40px tall, neutral 1px outline, `--radius-md`, visible focus.
- Fields and selects keep their outline (`--border-input`). `EzDropdown` is the dropdown: 8px corners, never a pill. **Every menu is solid**: nothing behind it shows through. Notifications are the one layer that lets the page show, at its edges.
- An empty search field shows a blinking line before its placeholder, on every page (December 30, 2026). The rule is in `src/components/ds/ds.css` and applies by itself to `type="search"` and to a placeholder that starts with "Search". Any other wording needs `data-search-caret` on the input. It holds still under reduced motion.
- Do not focus a search field when the page opens. The placeholder names what is searched: courses, members, holdings, the active market.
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
| Watchlist board (six columns, Watchlist page only)        | `src/components/watchlist/board/`, rules in `src/lib/watchlist/board.js`                               |
| Star and "Add to watchlist" dialog for any asset name     | `src/components/watchlist/add/AddToWatchlist.jsx`, prediction in `src/lib/watchlist/predict-list.js`   |
| `SummaryMetric`, `ActionButton`, `Table`, dialogs, fields | `src/components/ds/`                                                                                   |
| App-wide button skin                                      | `src/styles/affect-buttons.css`                                                                        |
| Charts and legends                                        | `src/components/charts/`, `src/components/home/PortfolioComparisonChart.jsx`, `src/lib/chart-theme.js` |
| Company logos                                             | `AssetLogo` (`src/components/ds/`), one address: `companyLogoUrl` in `src/lib/logo-plate.js`           |
| A member's display choices                                | `src/lib/user-preferences/display.js`                                                                  |
| Notification categories                                   | `src/lib/notifications/category.js`                                                                    |
| Council page top, figures, sidebar preference             | `src/components/org/shared/` (`OrgPageTop`, `OrgKpi`, `useOrgWorkspace`), `src/lib/org-workspace/`     |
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

## 16. Working with this system

**Before building**, settle these without writing them up:

- Whose page is it (member, council, partner, admin, public), what does the person come to do, and what do they need to see first?
- Which container, which existing components and which tokens apply? Is a new component really needed, or a variant of one?
- What is the one primary action? What do loading, empty, error and disabled look like?
- Light, dark, 390px, keyboard.
- Is the data real, is missing or stale data shown as such, and are the permissions unchanged?

**When a correction is asked for**, decide what it is before changing anything:

| It is about                                    | Change it in                                                   |
| ---------------------------------------------- | -------------------------------------------------------------- |
| A principle (no grey boxes)                    | This document, the token or shared rule, and a check           |
| A shared piece (search, figures, tables, menu) | The component, so every page gets it. Then look at three pages |
| One product (Sonar, Echo)                      | That product's own document and shared files                   |
| One page                                       | The page                                                       |
| A choice of the moment (which article leads)   | The setting or the record. Never a rule                        |

A pattern seen wrong on one page is looked for on the others. A single preference is not turned into a rule for everything.

**When something new is reusable**, it goes into the shared folder, gets a line in section 12, and replaces copies of itself. A variant exists for a different job, not to restyle one page.

**Checks.** `npm run lint:design` (CI) holds the rules that kept being broken: figures without a box, buttons without lift or glow, switches without a track, table headings on the page, solid menus, the search caret, one heat map scale, and no new hand-made search field or figure strip. Files that had their own before are listed in `scripts/design-baseline.json`; the list may only shrink (`node scripts/check-design-governance.mjs --update`). `lint:cards`, `lint:branding`, `lint:type` and `check-page-canvas` cover the rest. Never add a file to the list to get past the check.

## 17. Sonar answers: one system, two densities

A Sonar answer is drawn in two places from one set of results: the research page (`ResearchBoard.jsx`) and the assistant (`src/components/sonar/answer/`). They differ in space and in what is folded away, never in a figure, a period or a conclusion. Which figure and which chart lead is decided once, by fixed rules, in `src/lib/sonar/presentation/emphasis.js`. No model chooses a layout.

| Space            | Every full page (`sonar-shell.css`)              | Assistant (`sonar-answer.css`)           |
| ---------------- | ------------------------------------------------ | ---------------------------------------- |
| Between sections | `--sonar-row-gap` 40px, 32px on phones           | `--sda-gap-section` 22px                 |
| Side by side     | `--sonar-col-gap` 24px                           | `--sda-gap`                              |
| Inside a section | none: a heading and its content on the page      | none                                     |
| Figures          | `AnswerFigures`, under the answer                | one large figure, then a two-column grid |
| Charts           | the board's 12 columns, heights from the content | `--sda-chart`, 120 to 180px              |
| Next questions   | rows, two columns when wide                      | rows of 36 to 44px                       |

The assistant follows the account's theme; the page is always white. Rules for both:

- **Order.** The conclusion, the figure it rests on, the chart that shows it, what explains it, what speaks against it, what is missing, what to ask next. A part with nothing to say is left out and its space closes.
- **Seven parts, always in this order on a full page** (`src/lib/sonar/dashboard/skeleton.js`): desk summary, key figures, primary analysis, supporting analysis, interpretation and risks, evidence and methodology, follow-up. The three in the middle share one grid, so an explanation can stand beside its chart. They have links in the list beside the answer and no heading of their own. An empty part has no link and no space.
- **A valuation** leads with the market value beside each case, marked, on one scale. The cases, the grid and the peers follow as tables. In the assistant they open on request. A calculated bar is never drawn as an observed one: its label says model.
- **Say a figure once.** A sentence whose every figure is already on screen is dropped (`withoutRepeats`).
- **A figure earns its place.** The run's confidence, its checks and "1 company screened" are about the run. They stand in the methodology section, never in the row of figures (`informativeTiles`).
- **Enough, not more.** `presentationLevel` reads the question: one figure asked for gets at most two charts, whatever the depth.
- **Colour judges returns only.** A yield, a debt, a share count or an index that fell is not red.
- **A rate moves by points.** 4.12% to 3.66% is down 0.46 points, not 11%.
- **Reserve no space for what may not come.** A chart that has not loaded takes none.
- **An action says what it does.** "Simulate reducing ORCL to 10%", never "Reduce ORCL": nothing is traded by asking.

### The page of an answer (January 2, 2027)

Every full-page answer has the same margins, width and rhythm: research, a ping, a country, a member of Congress, an industry report, a portfolio, a deep run, a stored answer. The subject never decides them. Tests: `npm run test:sonar-answer-shell`.

```
page edge | gutter | research menu | 24px | answer, to the same gutter on the right
```

| Measure           | Token                   | At 1900px | At 1440px | Phone |
| ----------------- | ----------------------- | --------- | --------- | ----- |
| Gutter, each side | `--sonar-page-gutter`   | 48px      | 36px      | 16px  |
| Research menu     | `--sonar-menu-width`    | 212px     | 212px     | row   |
| Menu to answer    | `--sonar-column-gap`    | 24px      | 24px      |       |
| The answer starts |                         | 284px     | 272px     | 16px  |
| Widest page       | `--sonar-workspace-max` | 2200px    | 2200px    |       |

- **One container.** `sonar-shell.css` holds the page. A new answer type adds no wrapper, `max-width`, side padding or gap of its own. The toolbar, the summary, each chart and the follow-up field start on one line.
- **One grid.** Cards go to `AnswerGrid.jsx` in reading order, each with the width it prefers, the least it can be read at, and a height estimated from its own rows. `packRows` (`src/lib/sonar/dashboard/layout.js`) chooses between a full row, two cards, a tall card beside up to three short ones, two and two, or three or four small ones, and takes the cut that leaves the least empty. Nobody writes rows by hand and no model chooses them.
- **Widths belong to a kind of component,** never to a subject: `componentSpan` and `componentHeight` for shared components, `cards.js` and `valuation-parts.js` for the board, `adaptive/section-cells.js` for the adaptive report. A table of more than four columns is never under eight twelfths.
- **The card that answers the question** is the widest of its row, seven twelfths or more.
- **Nothing is held open.** A card that turns out empty is taken out and the rest are packed again. A study that could not be worked out is a line beside the analysis. It is never a section that says "Not calculated".
- **The summary is the answer:** a headline and at most two short paragraphs. Further findings are one card beside the charts (`KeyPoints.jsx`), and only when no finding says them. Deeper research is offered after the answer.
- **Figures** are one strip on the left edge (`AnswerFigures.jsx`). Fewer than four keep the width of four. A multiple of a loss reads "Not meaningful". A return over a period longer than the listing is missing.
- **Evidence** is one section at the foot: what was used, the cited records behind one line, each once, and the limits once.

### What an answer shows, and how large (January 2, 2027)

Subject decides the data. The question decides the method and the lead. The evidence decides what can be shown. The composer decides order and size, and this document decides the look. Tests: `npm run test:sonar-selection`.

- **Every component has a contract** (`src/lib/sonar/presentation/component-contracts.js`): the question it answers, the kinds of question it is evidence for, what it measures and in what shape, the least data it needs, and whether it appears only when asked for. A new view of a panel comes with one. Definition, source and limit stay in `finance/figure-contract.js`, width and height in `dashboard/layout.js`.
- **One selection** (`presentation/select.js`) for the page, the assistant and a stored answer. A component has to be about the question, hold enough data and add something. Each part of a compound question gets its best component before any part gets a second. Data that arrived is not a reason to draw it.
- **Three places:** primary leads, supporting explains or answers a further part, supplementary adds. The page shows them in that order. The assistant folds the third under "Related figures". The place is never shown as a score, a rating or a confidence.
- **Said once.** One measure in one shape is one component, whichever step drew it. Findings, points and limits that say the same thing with no new figure are one. One page is one source.
- **What is missing** is a sentence beside what stands in for it. A figure that is small is left out, unless the question asks about it: then "almost none" is the answer.
- **An estimate is marked** in the chart, in its label and in its note. A member's holdings are estimates from disclosed ranges and say so.
- **Real heights, once.** On a page wide enough for twelve columns, `AnswerGrid` reads the drawn heights before the first paint and repacks only if that closes 15% or more of the empty area. Reading order and least widths hold. Nothing is measured again for the same cards, and nothing moves when a chart loads or a window is dragged.

### What an answer says, and its maps and charts (January 2, 2027)

Tests: `npm run test:sonar-refinement`. One saved result feeds page and assistant, so each rule holds in both.

- **The question is the reader's.** The query field, the history and the saved title hold the words that were typed. How Sonar read them (a topic, an industry) is kept in its own field, `reading`, and never takes their place.
- **Headline:** one statement of 8 to 16 words where the sentence allows it (`conciseHeadline`). What qualifies it moves into the text and is never lost. Under it stand one or two short paragraphs, and the rest opens under "More from the brief". Headline, text and source line share one width.
- **No internal name is ever shown.** A reference to a calculation becomes the source of the figure the sentence states, or goes (`references.js`). Real citations stay. Stored answers pass through it too.
- **A figure has its unit and says what it is** (`presentation/value-text.js`): "$95.30 per barrel", "80th percentile", "+1.20 pp". With four figures on one line, the first is set to the right, the middle two are centred and the last is set to the left, label and note with it. Narrower, all are set to the left.
- **One finding, one drawing** (`presentation/identity.js`). A finding is what was measured, for whom, in which unit and how often. A table, bars and a map of the same leaders are one. A monthly average and a daily close are two. Text that only repeats what is on the page is left out; a limit, a contrary case or a new figure never is.
- **A map is a component and not a banner** (`charts/SonarGeography.jsx`): seven or eight columns of map, four or five of table, 260 to 340px tall, one heading and one source. Pointing at a country marks its row, and a row marks its country. Each country answers by its ISO code. Without a figure it says "No figure on record"; a zero is shown as zero. A share of the world needs the world's own total for the same month.
- **A map leads only a question about places.** In one about a war and a market it is context and follows the history. In one about a company there is none.
- **Every line over time is `charts/SonarTimeSeries.jsx`.** The pointer, a finger or the arrow keys land on an observation, and it reads out the exact date, value, unit and basis. Nothing between two observations is read out or joined across a gap. Ranges appear when the history is long enough.
- **Events are marks on the price.** Each opens what the price did from the month before, its source and its limit. They are the events of `commodity/episodes.js`, and they never claim the event made the whole move. A question on a war and a market leads with this.
- **Two series share a chart only** when unit, basis and frequency agree.

## 18. The council workspace

Every Team Hub page, Trading Desk, Competitions and Council Rankings (owner, January 2, 2027). The space belongs to the analysis: what is not being read can be put away, and putting it away gives all of its room back. `npm run test:org-workspace` holds these rules.

**Key figures: one row, always.**

- `OrgPageTop` is the top of a page with figures: a slim toolbar, then the row. `OrgKpiStrip` is the row alone, for a second set inside a tab; it follows the page's own toggle. There is no third way, and no council page writes `SummaryMetrics` or `ds-smetrics` itself. A page that needs no figures gets none.
- Three figures or nine, on a desktop or a phone, it is one row. Columns are as wide as their words, never forced equal. When they do not fit, the row scrolls sideways inside itself, fades at the edge that holds more, and can be reached with the keyboard. The page never scrolls sideways.
- Label 12px, value 18 to 24px in tabular figures, context 12px. About 65px tall. Starts on the left edge. No fill, outline or line between figures.
- **Folding.** The toggle is the first thing in the toolbar and stays there. Folded, the row has no height, padding or margin. The figures stay mounted, so nothing is fetched again. The choice is kept for each page, and figures are shown until the reader says otherwise. Once a page differs from the rest, a second small control applies its choice to every page.
- **A breach is never folded away.** Give `OrgPageTop` an `alert`, in words: it stands beside the toggle while the figures are folded.
- **Formats.** Section 9's. The gap between two returns is in percentage points ("+36.65 pp") and called excess return. "Alpha" is for a figure adjusted for risk (section 19). Counts read "1 of 4". Colour only when the sign or the state means something.

**Sidebar: three sections, three widths.**

- One sidebar and one list (`ORG_NAV_SECTIONS`, `src/components/org/team-hub-nav.js`): Team Hub is the council's own work, Investment Network is other councils and events, Professional is the member's own. A small heading and a thin line separate them; compact keeps the line. A destination is added when its page works, never before.
- It stays while a member moves between the three (`OrgShell`). A page that others open too gets it only after the membership is verified, and the member's own pages (`own`) only while they are using Organization. Public pages (`/p`, `/c`) never have it.
- Expanded (208px), compact (56px, icons) and hidden (no column and no line). Under 900px it is a slim bar that opens the same list in a side panel.
- Compact keeps the names for screen readers and shows them on hover and on keyboard focus. The current page and the counts stay visible.
- Hidden leaves one small button at the start of the page's toolbar. Nothing floats over the page.
- The choice holds on every council page. Pages size themselves with `@container tcc`, never with the width of the window, so they use the room that is released.

**Both choices are display only.** They live in one cookie (`src/lib/org-workspace/prefs.js`), like the theme, so the first paint is right. No table, no council, no permission. What a member may see is decided on the server whatever the cookie says.

**Toolbar.** Toggle first, then what the figures are about (sample data, prices as of, scope), then the actions on the right. A control for one section stands in that section. A long explanation goes behind an info mark. One line of insight under the figures is enough.

**Space.**

| Between                                  | Room                                               |
| ---------------------------------------- | -------------------------------------------------- |
| A label and its value                    | 4 to 8px                                           |
| Related lines and controls               | 8 to 16px                                          |
| Two sections side by side                | 24px on each side of the hairline                  |
| Two rows of the page                     | 20px above and below the hairline, 40px altogether |
| Independent sections stacked in a column | 32px                                               |

- Two sections share a row through `tcc-row--50`, `--60` or `--65`. Each keeps its own height. A short one is not stretched, and a related section goes under it before space is left empty. Nothing is added only to fill a gap.
- A long table beside short sections shows ten rows and "Show all" (`useFirstRows`). Sorting and searching work on all the rows, not the ten. A table that is still far longer than its neighbours takes the full width under them instead (Sonar Research, All reports).
- Two columns of unequal sections are two stacks, each with its own flow, so a short section on one side does not hold the other down (Compliance).
- A list of counts is a grid across the page, not a narrow column under something taller (Trading Desk, coverage gaps).
- A wide table never drops a column. What does not fit moves to a row that opens under the line, and the first column stays put when the table scrolls (Trading Desk, holdings).
- No `min-height` on a section, except a chart. Find what makes a gap and remove it there: never a negative margin over it.

**Exceptions.** Command Center has no fixed top: its figures are a card, and folding takes the card off the canvas while its place stays saved. Flag inbox, a pitch, a saved Sonar report and a council's own page have no figures at the top. The printed report keeps its own layout.

## 19. Every dashboard: composition, space and width

For retail, partner, council, dataset and admin pages alike (January 2, 2027). `npm run test:dashboard-system` holds what a test can hold.

**Composition.**

1. Say what the page is for, then order its sections: what needs an answer, what explains it, the detail, the record.
2. Width follows content. A table of six columns or more, or a long chart, takes the row. A list of pairs takes a third. Equal widths are for equal content.
3. Put sections beside each other when they are read together and are near the same height. If one is much shorter, give it a related section underneath, or move the long one to its own row. Never stretch it, and never add a card to fill the gap.
4. A component's head is one line: title, then its one note or control on the right. A control that serves one section stands in that section.
5. No figure twice on a page. No figures at the top where they say nothing.

**Space.** The scale is section 18's: 4 to 8px inside a pair, 8 to 16 between related lines, 24 between columns, 32 to 40 between sections. Page padding is the shell's.

- Empty space is a fault with a cause: a fixed or minimum height, `align-items: stretch`, doubled padding, a grid that keeps a place for something hidden, a loading shape taller than what follows. Find it and correct it there. No negative margin, and no rule for one page that hides it.
- Nothing to show takes the room of a sentence. An empty state is a line or two at the start of the section, never a tall box with centred words. A chart with no data gives its height back.
- A loading shape has the size of what replaces it, built from `Skeleton` and `SummaryMetricsSkeleton`.
- What is folded or not allowed for this reader releases its room, its margin and its hairline.

**Width.** Look at 1440, 1280, 1024, 768 and 390px, and on council pages with each sidebar. The page never scrolls sideways; a table may, inside itself. A narrow screen changes the order or the density, and never removes information without a way to open it.

**Borderless.** Sections are told apart by space, type and at most one hairline between rows or columns. No outline, shadow, tinted panel or line around a section or between figures. Exceptions are in section 13.

**What a figure is called.** The name must match the method.

| Name               | Means                                                    | Unit     |
| ------------------ | -------------------------------------------------------- | -------- |
| Excess return      | Return minus the benchmark's over the same days          | pp       |
| Alpha              | What is left after beta: a regression, or Jensen's alpha | % a year |
| Alpha, as reported | A figure someone sent us whose method we do not know     | %        |

A label may be corrected. The stored field, its past values and archived reports are not recalculated or renamed with it.

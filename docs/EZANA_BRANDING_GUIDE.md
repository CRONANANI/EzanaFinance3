# Ezana Branding and UI Guide

> **For application pages, [`EZANA_DESIGN_SYSTEM.md`](EZANA_DESIGN_SYSTEM.md) decides (Dec 28 2026).** The signed-in Home page is the visual reference and that document records its rules: borderless cards, emerald primary buttons, neutral outlined secondary buttons, outlined search fields. This guide has been brought into line with it. If you find a difference, the design system wins.

One guide for how Ezana looks and how its interface is built. Part A is the brand and design rules, for anyone drawing a screen (Claude Design, ChatGPT, a designer). Part B is the UI guide, for anyone building or rebuilding one (Claude Code, an engineer). Read both before a page is redesigned or a new page is built.

This guide replaces every earlier Ezana branding guide and design-system guide. If an older guide, a reference image, or a mock from another tool disagrees with it, this guide wins. Values were read from the live codebase (`src/app/theme-variables.css`, `src/styles/home-canvas.css`, `src/components/ds/`, the Dashboard and the top navigation). Last updated December 27, 2026.

The template for how the whole app looks is the `/home` page. The Dashboard (`/home-dashboard`) is the reference for dashboard pages: **section 28, approved by the owner on December 27, 2026, is the standard for the Dashboard and for every dashboard page redesigned after it. Where section 28 differs from an earlier section, section 28 wins on those pages.** Pages not yet redesigned keep the earlier rules.

---

# Part A: Brand and design rules

## 1. Read this first: the rules that are broken most often

Wireframes drawn from generic dashboard habits get these wrong. Check every artboard and every build against this list.

1. **Cards are flat.** A component card has a transparent background and no border, no outline, no shadow, no rounded panel and no glow. Not in dark mode, not in light mode.
2. **The canvas runs from the Ezana logo to the account icon.** Page content starts on the left edge of the logo and ends on the right edge of the account (profile) icon, the last icon in the top navigation bar.
3. **Card text sits on those two lines.** It is the text inside the cards that aligns to the logo and the account icon, not an inset box around the text. Cards have no side padding at the page's outer edges.
4. **Toggles, tabs and time selectors are text only.** No track, no border, no fill. The selected option is emerald text. The others are grey text.
5. **Three kinds of button.** Primary is a solid emerald fill, never black. Secondary is a neutral 1px outline. Tertiary is plain text.
6. **Search fields have a quiet 1px outline** and a visible focus state. The borderless pill inside the US Equities command bar is the one exception.
7. **No header block at the top of a page.** No eyebrow, no big title, no intro sentence. Go straight to the content.
8. **Bootstrap Icons only.** No other icon set, no emoji, no company logos.
9. **No em dashes anywhere.** Use a comma, a period, a colon or parentheses.
10. **No invented data.** Every number, ticker and name in a wireframe is labelled sample content, and nothing is drawn that the product has no data for.
11. **Nothing drawn ever sits on text.** A selection bar, a rule, a wash, a border or an icon never touches or overlaps a label. See section 6.6.
12. **Every dropdown is the Ezana standard dropdown.** A frosted, fully rounded trigger with a chevron, a frosted menu, and the selected item in bold emerald with a check. It is the one control allowed a border and a rounded trigger on the canvas. See section 6.7.

---

## 2. Brand at a glance

|                |                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company        | Ezana Finance. Product at ezana.world.                                                                                                                                          |
| What it is     | A financial intelligence platform for retail investors and for university student-managed investment funds.                                                                     |
| Logo           | The Walia ibex mark, in emerald. It sits in the centre of the top navigation bar, where it opens the navigation dial, 54px tall on desktop. Never the old bird or pegasus mark. |
| Primary colour | Emerald `#10b981`.                                                                                                                                                              |
| Partner colour | Gold `#d4a853`. Used on the partner version of the app in place of emerald for accents and selected states.                                                                     |
| Modes          | Dark and light. Every screen must work in both. Draw dark first unless asked otherwise.                                                                                         |
| Versions       | Retail, partner and organizational (university funds). The same canvas, card and control rules apply to all three.                                                              |
| Feel           | An institutional research terminal laid out like a broadsheet: one ground, hairline rules, dense and calm. Bloomberg and the Financial Times, not a consumer fintech app.       |
| Voice          | Authoritative, plain, data-first. Descriptive, never advice.                                                                                                                    |

---

## 3. Page canvas and alignment

This is the rule with the least tolerance. Draw guides for it on every artboard.

### 3.1 The envelope

- The top navigation bar and the page content share one envelope: a maximum width of 1600px, centred, with 32px of padding on each side.
- At a 1440px-wide artboard the content runs from x = 32 to x = 1408 (1376px wide). At 1920px it is 1536px wide and centred.
- The navigation bar is 64px tall. Page content starts 24px below it.
- A page never narrows the envelope again. No inner max-width, no extra side padding on the page root.

### 3.2 The two alignment lines

- **Left line:** the left edge of the navigation bar's envelope, where the Ezana logo sat until it moved to the centre of the bar (Nov 18, 2026). Page content did not move. Wherever this guide says "the left edge of the logo", read this line.
- **Right line:** the right edge of the account icon (the log out icon until Dec 2026). This is the edge of the icon glyph itself, not of its 44px tap area. The glyph is about 22px wide and sits flush on the right line.

Everything on the page lives between these two lines, in the retail, partner and organizational versions.

### 3.3 Card text on the lines

- The left-most text on the page (card titles, the first table column, the first KPI, labels) starts exactly on the left line.
- The right-most text or control (the last table column, a "Custom" label, a count, a right-aligned button) ends exactly on the right line.
- Cards therefore have **zero side padding** at the outer edges of the page.
- The first and last columns of a table drop their outer cell padding, so the header text and the cell text are flush with the card.
- A text-only control that ends a card header (a time selector, "Custom") is flush by its label, not by its invisible hit area.
- A filled button (for example Trade) is flush by the edge of its fill.

### 3.4 Space between cards

Because cards have no fill and no side padding, whitespace does the separating.

- Side-by-side cards: 64px between them.
- Stacked cards and rows: 20px between them, with 20px of padding above and below each card's content.

### 3.5 The side column

A page with a side column (an order ticket, a watchlist rail) splits it from the main content with **one vertical rule**.

- The rule runs the full height of the page content, not just the height of the side cards.
- There is 24px of clear space between the rule and the side column's text. The rule never touches text (rule 11).
- On the Watchlist page the rule is emerald (`--emerald`). On other pages it is the grey hairline until the owner asks for emerald there too.
- When the columns stack on a narrow screen, the vertical rule is removed and becomes a horizontal rule above the side column, with 16px of space under it.

### 3.6 What is allowed to break the canvas

- Modals, drawers, menus, tooltips and popovers.
- The inside of a chart (axis labels keep their own small inset).
- Reading columns: an Echo article body is set to a reading width, not the full canvas.
- Sonar, which is a full-bleed white surface (section on the Sonar white identity below). Its research workspace has one shared outer gutter, equal on both sides.

### 3.7 The Watchlist (retired exception)

The dark "Market Monitor" exception of Dec 2026 is retired. Since Dec 27 2026 `/watchlist` follows the dashboard standard (section 28) like the other dashboard pages.

---

## 4. Component cards

### 4.1 The card

| Property           | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Background         | Transparent. The page ground shows through. No grey fill, no green tint. |
| Border and outline | None.                                                                    |
| Shadow and glow    | None. No accent glow in a corner, no emerald-outlined "featured" card.   |
| Corner radius      | 0. There is no panel to round.                                           |
| Side padding       | 0 at the page's outer edges (section 3.3).                               |
| Vertical padding   | 20px.                                                                    |
| Hover              | No lift, no glow, no border change.                                      |

A card is defined by its title and by whitespace. Nested tiles inside a card (stat tiles, event tiles, an index box) are flat too.

### 4.2 Card header

- Title on the left: 18px, weight 700, primary text colour.
- Controls on the right: a time selector, a filter, a link button.
- An optional small info icon after the title (`bi-info-circle`) carries explanatory copy in a tooltip. Do not print explainer paragraphs under titles.
- A single straight hairline above or under the header is allowed (the `/home` pattern). The Dashboard leaves it out. Never draw a box, and never let the hairline curve at its ends.

### 4.3 Hairlines are the only lines

Use a 1px hairline (primary text colour at about 7 to 10 percent opacity) for:

- the rule above or under a card header, when used,
- the rule under a table header and between table rows,
- dividers between cells of a stat strip,
- the vertical rule before a side column (emerald on Watchlist, section 3.5).

Hairlines divide content. They never enclose it.

### 4.4 What keeps a solid surface

Overlays only: modals, dropdown menus, popovers, tooltips, toasts and the mobile menu. They sit above the page, so they keep a solid background, a border and a shadow.

---

## 5. KPI strips and stat tiles

- A KPI strip is compact: about 48px tall, not a row of tall boxes.
- It is only as wide as its content. It does not stretch to fill the row, and page-level action buttons share its row on the right.
- Each KPI: a 28px icon tile, a 12px grey label, an 18px value in the mono font. Cells are separated by vertical hairlines.
- The first KPI starts on the left line.
- Headline metric tiles with a sparkline (for example Bitcoin, Ethereum, Total market cap, Fear and Greed) are about 85px tall: label row on top, the value and its change line stacked on the left, a small sparkline (about 84 by 28) on the right. No coloured corner glow.

---

## 6. Controls

### 6.1 Time period selectors

Applies to every time selector in the app.

- Each period is a plain text button: transparent, no border, no outline, no pill, no grey track behind the group.
- The selected period is **emerald text only** (gold on the partner version). No fill behind it.
- Unselected periods are grey text that darkens on hover.
- Labels are short caps in the mono font, 12px: `1D 1W 1M 3M 6M 1Y 3Y 5Y 10Y ALL`. Use only the ranges the screen needs.
- **Custom** sits at the end of the row: a calendar icon (`bi-calendar3`) and the word "Custom", both always emerald, with no border.

### 6.2 Toggles, segmented controls and tabs

Same treatment as time selectors: text only, no track, no border, no dividers, no fill. Selected is emerald text, the rest grey. This covers view switches (Company / Industry / Portfolio), asset class switches (Crypto / Commodities), Gainers / Losers, filter tabs and tab rows inside cards.

An icon next to a label takes the label's colour: emerald when selected, grey when not.

### 6.3 Buttons

| Kind        | Look                                                                                              | Examples                                    |
| ----------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Primary     | Solid emerald fill, white text, **no border**, 8px radius. No hover glow, no lift. One per group. | Trade, Add asset, Review order, Place order |
| Secondary   | Neutral 1px outline, transparent fill, primary text colour. Never an emerald outline.             | Create list, Deposit funds, Export, Cancel  |
| Text link   | Emerald text, optional trailing arrow.                                                            | View all courses, View full portfolio       |
| Icon button | A single Bootstrap Icon, no border, no fill. Grey, primary text colour on hover.                  | Row menu (`bi-three-dots-vertical`), star   |
| Destructive | Plain text in the negative colour, confirmed in a modal.                                          | Reset portfolio, Delete                     |

- An outline is for a secondary action only. Minor navigation (View all, Learn more) is a text link, not an outlined button.
- No primary button or selected control is black. The shared skin (`src/styles/affect-buttons.css`) fills a primary button with emerald and gives a selected one emerald text on a light emerald tint.
- Buttons on a page are compact: about 30 to 36px tall, 13px semibold text.
- A leading icon sits 6px before the label and takes the label's colour.
- One primary button per group. If two actions compete, one of them is a text button.
- A row of page actions reads: text buttons first, the primary button last, on the right line.

How to build each one is in section 21.

### 6.4 Search pills

Page search is `SearchCombo` from the dashboard kit: a neutral 1px outline, 40px tall, `--radius-md`, and `--border-focus` when focused. US Equities uses it too since Dec 28 2026; there is no pill-shaped search left.

- One search per page, and it searches what the page is showing. The placeholder says what.
- Filters sit beside the field, never inside it. A filter icon (`bi-sliders`) may follow the field, borderless.
- A view switch on the same row goes to the right margin. The selected view is emerald text on an emerald tint, with no container around the group.

### 6.5 Focus and touch

- Nothing shows an outline at rest. Buttons, toggles and tabs still show a ring when reached with the keyboard. Note this in the handoff rather than drawing rings everywhere.
- Touch targets are at least 44px on phones, even when the visible label is smaller.

### 6.6 Selection, and keeping marks off text

Rule 11 in full. Because text is flush with the canvas lines and with column edges, anything drawn at an edge lands on the text unless it is given room.

- **A selected row in a list is emerald text. Nothing else.** No accent bar on its left, no wash behind it. This is the rule for list rows, menu-like rows and side-column rows, where the label starts at the column edge.
- **No accent bar on any row whose text is flush with the row's edge.** A 2px bar at x = 0 and text at x = 0 overlap. This is the fault the Watchlist "My watchlists" card had.
- **A wash is only allowed where the row has its own padding.** A selected table row may carry a faint emerald wash, because table cells are padded. The wash must extend at least 12px past the text on both sides, or it is not used.
- **A rule beside text keeps its distance.** A vertical rule has at least 24px of clear space before the text it sits next to. A horizontal rule has at least 12px above or below.
- **Icons and badges do not crowd labels.** At least 6px between an icon and its label, 8px between a label and a badge or count.
- **Long labels truncate, they do not collide.** A label that would run into the control beside it ends in an ellipsis and shows the full text in a tooltip.

If a mock shows any mark touching a label, it is wrong, whatever tool drew it.

### 6.7 Dropdowns (the standard, Nov 2026)

Every dropdown in the app (a field that picks one value from a list) uses one design, built as `EzDropdown` (`src/components/ui/ez-dropdown.jsx`, styles in `src/styles/ez-dropdown.css`, loaded app-wide).

**Trigger**

- 8px corners (`var(--radius-md)`), a 1px border at 14% of the text colour, a translucent ground (60% of the page ground) with a 12px backdrop blur, and no shadow. Never a pill.
- Label in the body sans at 14px in the text colour; a placeholder in muted grey.
- A chevron on the right in muted grey that turns over when the menu is open. An optional leading icon (Bootstrap Icons, or a flag in the language selector only).
- Hover deepens the ground slightly. Keyboard focus shows a 2px emerald ring with a 2px offset. Disabled is 55% opacity.
- Sizes: `sm` 32px, `md` 36px (default), `lg` 44px. On phones every trigger and option is at least 44px tall with 16px text, so iOS does not zoom.

**Menu**

- Opens 8px below the trigger, at least as wide as the trigger (192px minimum), aligned to its start (or end with `align="end"`).
- `var(--radius-lg)` corners, the same border, a 92% opaque ground with a 20px backdrop blur, `var(--shadow-lg)`, 4px inner padding. Scrolls past 320px (or 60% of the screen).
- Options are 36px rows with `var(--radius-sm)` hover wash. The selected option is **bold emerald text with a check on the right**; nothing else marks it. An option may carry a grey hint line under its label.
- Fades in over 0.14s with a 2px drop; no motion under reduced motion.

**Colour adapts to the page, with no props.** The component resolves the page's own tokens on itself, so it is right on light pages, dark pages, areas that stay dark in light mode (`.force-dark-theme`) and Sonar, which is always white (`.sonar-theme`). Never pass colours in, and never hard-code a light or dark variant.

**Behaviour.** Enter, Space or Down opens it; arrows, Home and End move; Enter or Space picks; typing a letter jumps to the next match; Escape or a tap outside closes it and focus returns to the trigger. It is announced as a combobox with a listbox.

**Native selects.** Every existing `<select>` takes the same trigger look from `ez-dropdown.css` (appearance only; its width and layout stay with the page). The open list of a native select is drawn by the browser and cannot match, so new work uses `EzDropdown`, and pages move to it as they are touched. `class="ez-native-plain"` opts a select out, for rare cases such as a select inside a third-party widget.

**Not this control.** Time period selectors stay as text buttons (6.1), toggles and tabs stay text only (6.2), and action menus ("More", row menus) use the library's `Dropdown` and `MenuItem` (section 20).

---

## 7. Colour

Wireframes may show hex values. Handoffs must name the token, because the code never uses raw hex.

### 7.1 Ground and text

| Token              | Dark      | Light     | Use                                                                |
| ------------------ | --------- | --------- | ------------------------------------------------------------------ |
| `--bg-primary`     | `#0a0e13` | `#ffffff` | Page ground and navigation bar. Cards do not get their own colour. |
| `--text-primary`   | `#f0f6fc` | `#0f172a` | Titles, values                                                     |
| `--text-secondary` | `#e2e8f0` | `#1e293b` | Body text                                                          |
| `--text-muted`     | `#8b949e` | `#64748b` | Labels, unselected controls, axis text                             |
| `--text-faint`     | `#6b7280` | `#94a3b8` | Captions, timestamps                                               |

### 7.2 Emerald

| Token             | Dark      | Light     | Use                                            |
| ----------------- | --------- | --------- | ---------------------------------------------- |
| `--emerald`       | `#10b981` | `#059669` | Primary button fill, chart line, brand         |
| `--emerald-text`  | `#34d399` | `#047857` | Emerald used as text: selected controls, links |
| `--emerald-hover` | `#059669` | `#047857` | Primary button hover                           |

Emerald means two things only: positive or growing, and interactive (selected, hover, primary action). Do not use it as decoration, as a card tint or as a card border. The one structural use is the Watchlist side-column rule (section 3.5).

### 7.3 Gold, status and accents

| Token                    | Dark      | Light                 | Use                                                          |
| ------------------------ | --------- | --------------------- | ------------------------------------------------------------ |
| `--gold` / `--gold-text` | `#d4a853` | `#b8922f` / `#92731d` | Partner accent and selected states, the "Paper account" pill |
| `--positive`             | `#10b981` | `#059669`             | Gains                                                        |
| `--negative`             | `#ef4444` | `#dc2626`             | Losses, Log out, destructive text                            |
| `--warning`              | `#fbbf24` | `#d97706`             | Cautions, caps being approached                              |
| `--cyan`                 | `#06b6d4` | same                  | Live data indicator                                          |
| `--purple`               | `#a78bfa` | same                  | Tertiary chart series                                        |

Colour is never the only signal. A gain or loss always carries a plus or minus sign. A warning always carries an icon and words.

---

## 8. Typography

| Family                          | Token          | Use                                                                                                                                |
| ------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Plus Jakarta Sans               | `--font-sans`  | All interface text: titles, labels, body, buttons, navigation                                                                      |
| JetBrains Mono, tabular figures | `--font-mono`  | Every number a user reads at a glance: prices, percentages, quantities, dates in tables, tickers, time-selector labels, axis ticks |
| Newsreader                      | `--font-serif` | Ezana Echo headlines only                                                                                                          |

Do not use Space Grotesk, IBM Plex Mono, Inter or any other family.

| Element                  | Size       | Weight     | Notes                            |
| ------------------------ | ---------- | ---------- | -------------------------------- |
| Card title               | 18px       | 700        | Slightly tight tracking          |
| Section heading          | 22px       | 700        |                                  |
| Body                     | 14 to 15px | 500        |                                  |
| Caption, KPI label       | 12px       | 500        | Grey                             |
| Caps label, table header | 11px       | 600        | Uppercase, tracking 0.08em, grey |
| Large value              | 24 to 36px | 600 to 700 | Mono                             |
| KPI value                | 18px       | 600        | Mono                             |
| Table value              | 13 to 14px | 500 to 600 | Mono                             |

Number rules:

- Money shows two decimals (`$4,919,865.21`). Whole-dollar figures are a drawing shortcut and should not be used. Large headline values may be compact (`$4.92M`).
- Changes are signed: `+9.33%`, `-0.92%`, `+$419,865.21`.
- Missing values read `N/A`. Never a dash, never a zero, never a made-up figure.

---

## 9. Tables

- No fill on the header row. Header labels are 11px caps in grey over one hairline.
- Rows are separated by hairlines. No zebra striping, no cell borders.
- Text columns are left-aligned. Number columns are right-aligned in the mono font.
- Tickers are mono and semibold. Company names are sans.
- The first and last columns are flush with the card edges (section 3.3).
- A row hover is a very faint wash (primary text at about 3 percent). A selected row may use a faint emerald wash, under the conditions in section 6.6. No accent bar on the row's edge.
- A wide table scrolls sideways inside its own card. The page never scrolls sideways.
- Pagination sits in a footer line under the table: "Showing 1 to 10 of 24 holdings" on the left, page buttons on the right.

---

## 10. Charts

- Main line in emerald, thin, with a soft gradient fill fading to transparent. Losses in the negative colour. **No glow** in either theme (the dark-mode line glow was removed on Dec 28 2026).
- A benchmark or comparison line is neutral grey and dotted, so it differs by pattern as well as by colour.
- Axis ticks are 11px grey mono. Gridlines are faint and dashed. No chart border, no chart background.
- A donut is centred in its card, with its total in the middle and its legend beneath. Legend rows share the row rhythm of the table beside them, and the last legend row ends level with the last table row.
- Echo articles use the Echo chart palette: blue neutral, green positive, orange watch or projected, a separate chart red for decline, purple tertiary.
- Echo article layout, components and chart choice: `docs/EZANA_ECHO_EDITORIAL_DESIGN_SYSTEM.md`.
- **Ezana Echo is white (Dec 15 2026).** The Echo home, the archive and every article are brand-locked light for every reader (`isMarketingBrandLockedLightPath`, the root layout's first-paint script). The page, cards, figures and globe use light tokens. On Echo routes the end of `theme-variables.css` steps the accent and figure inks down to text-safe depths (dark emerald text, `--echo-chart-*` at AA depth, darker muted and faint slate), because those hues double as label text. When a figure colours a label with a data hue, wrap it in `echoInk()` (`src/lib/echo/ink.js`); fills, strokes and swatches keep the original hue. The photo hero is the only dark panel and keeps the bright brand green. The legacy `light-mode-fixes.css` sheet skips `.eth-root` and `.echo-article-page`.
- **Bubble and scatter charts follow the Echo bubble field** (`EchoBubbleField`, e.g. "Ten largest accounts in Congress" in the Ossoff article). In Sonar, every scatter or bubble chart uses `SonarBubbleScatter` (`src/components/sonar/charts/SonarBubbleScatter.jsx`) and never hand-draws dots. The look is:
  - translucent emerald bubbles whose area is the third value;
  - mono labels that never overlap, with leader lines;
  - faint grid at the minimum, middle and maximum of each axis;
  - dashed threshold lines, and an emerald zone band named on its top edge;
  - serif axis titles, and the "x = / y = / size =" legend with "n =".

  Context points are neutral, and the subject of the question is emphasised. Both components share one label engine (`src/lib/charts/bubble-labels.js`).

- **No chart, sparkline or statistic without real data behind it.** If the product has no series for it, leave it out and say so in the handoff.
- **Answers in the Sonar widget are small dashboards** (Dec 27 2026; `docs/sonar/design/SONAR_WIDGET_RESPONSE_REDESIGN_REPORT.md`). The widget follows the reader's light or dark theme. Its pieces are in `src/components/sonar/answer/` (`sda-`); add to them instead of writing new ones.
  - Order: category, title, conclusion, first picture, figures (two columns), bars, insight, findings, actions, methodology.
  - This is the one place figures and actions sit in cells with a hairline outline and an 8px radius, because the widget is a small overlay. Page cards stay flat (section 4.1).
  - Emerald is the first series, `--warning` amber the second (risk). Neither means good or bad. Losses use `--negative`. No blue bars.
  - Every bar list states its scale and, when it is cut short, how many there are.
- **Sonar is permanently white** (Dec 14 2026; `docs/sonar/design/SONAR_WHITE_THEME.md`). Every Sonar surface (the homepage, every research answer, Deep Research, saved research, loading, empty and error states) carries `.sonar-theme` and renders the same way in light and dark accounts:
  - a pure white page; the green dotted backdrop kept as the signature, at one layer and one opacity (`--sonar-wave-opacity`, softer behind research), decorative, `aria-hidden`, `pointer-events: none`;
  - translucent white cards (`--sonar-card-background`, 93% white) with no outline and no shadow (Dec 28 2026); the background is translucent, never the element; chart cards, tables and overlays are more opaque;
  - near-black ink for primary information, dark green-grey for support, dark emerald for active controls and classifications; values in ink, the change beside them carries the tone; no pale green, white or light grey text;
  - the palette is the `--sonar-*` set in `theme-variables.css` (the only place its values live); never a literal in a component, and never `.force-dark-theme` on a Sonar surface;
  - metric strips are dense: title, period and evidence reference on one line, value and change on the next;
  - new Sonar components inherit all of this from the shared layer (`src/components/sonar/sonar-white.css`); no scenario gets its own light stylesheet.
- **Sonar answer cards use the Sonar card colour system** (Dec 1 2026; one token file, `src/components/sonar/sonar-card-colors.css`, never `:root`; the canonical spec is `docs/sonar/card-colours/spec`). Since Dec 14 2026 the white block of that file is the one Sonar uses; the dark block remains for legacy hosts only. In short:
  - every card is the translucent white surface (`--san-card`, `--sonar-card-background`) with no outline or shadow, 12px radius (more contrast and forced colours put the line back); a panel inside a card is the secondary surface; the opaque card returns for reduced transparency, more contrast and forced colours;
  - cards sit one gap apart, `--sonar-research-card-gap` (10px), at every width;
  - the card's role colour lives only in its header: a 28px icon tile and a mono eyebrow (answer emerald, evidence blue, method slate, caveat amber, explore violet); the Desk Summary keeps emerald there, not as a frame;
  - status chips are separate from roles: pass, flag, load (slate dashed), fail (red, a genuine failure only), no data (dashed), count;
  - source badges: E Ezana, S filing, R research, I registry;
  - chart marks: qualifies emerald, missed slate (never red), held for review amber dashed with no fill, threshold slate dashed;
  - cards in a row are paired by their content height and never stretched to match a neighbour.

  See `docs/sonar/SONAR_CARD_COLOUR_SYSTEM_INTEGRATION.md` and `docs/sonar/SONAR_GLASS_CARD_DESIGN_INTEGRATION.md`.

---

## 11. Icons and imagery

- Bootstrap Icons only (`bi-...`). Common ones: `bi-search`, `bi-sliders`, `bi-calendar3`, `bi-info-circle`, `bi-graph-up`, `bi-briefcase`, `bi-wallet2`, `bi-bar-chart-line`, `bi-download`, `bi-pencil`, `bi-arrow-right`, `bi-check-lg`, `bi-exclamation-triangle`, `bi-box-arrow-right` (logout), `bi-gear-fill` (settings), `bi-person-circle` (profile).
- Icons take the colour of the text beside them.
- Sonar's mark is the front-facing Walia ibex (`SonarMark`, `src/components/sonar/companion/SonarMark.jsx`). It stands alone, with no disc, fill or outline, and is never recoloured or replaced by an icon.
- A suggested Sonar question never covers a component card, text or a control (`docs/sonar/SONAR_QUESTIONS.md`).
- No company logos. A ticker is shown as text, or as a small letter tile.
- No emoji and no decorative glyphs in copy.
- No photography or illustration inside the app. Echo articles are the exception.

---

## 12. Navigation bar

Draw it as it is. Do not redesign it inside a page wireframe.

- **Left:** the notifications bell and the checklist icon.
- **Centre:** the Ezana logo, on the bar's centre line. There are no section buttons in the bar. The logo opens the navigation dial (`NavDial`, `src/components/Layout/NavDial.jsx`): a radial menu with the logo at its hub and one wedge per section (Dashboard, Research, Trading, Sonar, Watchlist, Community, Learning Center). Research and Trading swap the ring for their own pages, and the hub then steps back. The dial is an overlay, so it keeps a solid ground, a hairline and a shadow.
- **Right:** the account icon. It opens the account card (`ProfileMenu`): the user, My profile, Settings, Help Center, Log out (in the negative colour) and the Getting started progress. Its glyph's right edge is the right alignment line. On phones, Settings and Log out stay in the menu drawer.
- 64px tall, on the same ground as the page, with one hairline beneath it.

---

## 13. Page structure

- **No header block.** App pages do not open with an eyebrow, a large title and an intro sentence. The first thing under the navigation bar is content: a search pill, a KPI strip, or the first card. A hidden heading is kept for screen readers, which the build handles.
- The Dashboard's short greeting line is the one exception.
- Page-level actions sit on the first content row, right-aligned, not in a separate banner.
- Order content by what the user came to do. Put the thing they act on (a ticket, a thesis, a search) above supporting detail.
- A page carries only the cards that earn their place. Do not pad the bottom of a page with summary, alert or "learn more" cards that repeat what the page already shows.

---

## 14. Copy

- No em dashes, in any text, ever. Write "3 to 5 years", not a dash range.
- Never name a data vendor, a database or any infrastructure in interface text. Describe the public source only.
- Describe, do not advise. Use "Lines up with", "Within", "Above", "Nearing", "Past". Never "should", "recommend", "good trade", "bad trade".
- Do not claim "real-time". Say when quotes were last updated.
- Sentence case for titles and buttons ("Portfolio snapshot", "View full portfolio"). Caps only for small labels and time-selector codes.
- Short labels. If a control needs a sentence to explain it, put the sentence in a tooltip.

---

## 15. States

Every card needs these drawn or described, and built:

- **Loading:** skeleton bars in the card's final layout, so nothing jumps when data arrives. No spinners.
- **Empty:** one line of copy and one action.
- **Error:** a short inline message with Retry. The rest of the page keeps working.
- **Confirmation:** destructive or irreversible actions confirm in a modal.

---

## 16. Responsive behaviour

- Side-by-side cards stack when the row is too narrow, and each stacked card spans the full canvas.
- A side column moves under the main content, and its vertical rule becomes a horizontal one (section 3.5).
- A KPI strip drops to two columns, then one. Action buttons wrap beneath it, right-aligned.
- When a centred chart and its legend stack on a wide card, both stay centred.
- Tables scroll inside their card.
- On phones the navigation bar collapses to a menu button, and the canvas keeps the same left and right padding as the bar.

---

## 17. Motion

- State changes take 0.15 to 0.2 seconds. Nothing bounces or overshoots.
- No hover lift and no glow on cards or buttons.
- Everything must still read correctly with motion turned off.

---

## 18. What a wireframe handoff must contain

1. A full-page artboard at 1440px wide with the real navigation bar and two vertical guides: logo left edge and account icon right edge.
2. Dark mode at minimum. Light mode for any new component.
3. A token and icon map: every colour named as a token from section 7, every icon as a Bootstrap Icon name.
4. A list of what is sample content. Flag any figure that is internally inconsistent.
5. Loading, empty and error states for each new card.
6. A list of anything drawn that the product has no data for today.
7. A list of design decisions the owner may want to reverse.
8. What on the current page must keep working that the wireframe does not show.

---

## 19. Do not

- Do not draw outlined, rounded, filled or shadowed cards.
- Do not draw an emerald-outlined or glowing "hero" card.
- Do not inset card text from the logo and logout lines.
- Do not draw pill or segmented controls with a track or a filled selected state. (The standard dropdown trigger in 6.7 is the one rounded, bordered control, and only for dropdowns.)
- Do not hand-roll a dropdown, or draw one any other way than section 6.7.
- Do not draw a black primary button, a black selected state or an emerald-outlined secondary button.
- Do not add a page title block or explainer paragraphs under titles.
- Do not put an accent bar, a rule, a wash or a border on or against text.
- Do not use any icon set other than Bootstrap Icons, or any company logo.
- Do not use any typeface other than Plus Jakarta Sans, JetBrains Mono and (Echo only) Newsreader.
- Do not use an em dash.
- Do not draw placeholder charts, sparklines or statistics.
- Do not use colour as the only signal for gain, loss or warning.
- Do not redesign the navigation bar inside a page wireframe.

---

# Part B: UI guide for building pages

Part A says what a screen looks like. Part B says what to build it from. It applies to every new page and every rebuild.

## 20. The component library

Interface elements come from `src/components/ds` (`import { Button, Modal } from '@/components/ds'`). Do not hand-roll an element the library already has.

| Need                        | Component                                                                                   | Notes                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button                      | `Button`                                                                                    | `variant`: primary, secondary, ghost, danger. `size`: sm, md, lg. `icon`, `loading`, `block`.                                                       |
| Icon-only button            | `IconButton`                                                                                | `icon` and a required `label` (read by screen readers).                                                                                             |
| Text field                  | `Input`, `Textarea`                                                                         | `label`, `hint`, `error`. The label is always present, visible or hidden.                                                                           |
| Dropdown field              | `EzDropdown` (`@/components/ui/ez-dropdown`)                                                | `options`, `value`, `onChange`, `label`, `size`, `align`, `block`. The standard (6.7). `Select` remains for existing forms and takes the same look. |
| Checkbox, on/off switch     | `Checkbox`, `Toggle`                                                                        | `label`, `checked`, `onChange`.                                                                                                                     |
| Menu                        | `Dropdown`, `MenuItem`, `MenuDivider`                                                       | `MenuItem` takes `icon` and `danger`. Use for row menus and "More".                                                                                 |
| Dialog                      | `Modal`                                                                                     | `title`, `footer`, `size`. Focus trap, Escape and focus return are built in.                                                                        |
| Tabs                        | `Tabs`                                                                                      | Arrow-key navigation built in. Style as text only on canvas pages (section 6.2).                                                                    |
| Table                       | `Table`, `THead`, `TBody`, `TR`, `TH`, `TD`                                                 | `numeric` on `TH` and `TD` right-aligns and sets the mono font.                                                                                     |
| Number, ticker              | `NumericValue`, `Ticker`                                                                    | `sign`, `decimals`, `colorize`. Use for every figure so formatting stays consistent.                                                                |
| Tooltip                     | `Tooltip`                                                                                   | Carries any explanation longer than a label.                                                                                                        |
| Status label                | `Badge`                                                                                     | `tone` and optional `icon`. Text plus colour, never colour alone.                                                                                   |
| Inline message              | `Alert`                                                                                     | `tone`: info, success, warning, danger. Use for inline errors with a Retry action.                                                                  |
| Empty and error states      | `EmptyState`, `ErrorState`                                                                  | `title`, `description`, `action`. One line and one action.                                                                                          |
| Loading                     | `Skeleton`, `SkeletonText`, `SkeletonTable`, `SkeletonChart`, `SkeletonStatStrip`           | Match the final layout. `Spinner` is not used on pages.                                                                                             |
| Screen-reader-only text     | `VisuallyHidden`                                                                            | For the hidden page heading and icon-only controls.                                                                                                 |
| Person, council, agent      | `MemberAvatar`, `AvatarGroup`, `OrganizationAvatar`, `AgentAvatar`                          | Sizes 20, 24, 32, 40. Colour from a stable id, initials fallback, no presence dot. Rules: `docs/org/ORG_AVATAR_SYSTEM_INTEGRATION.md`.              |
| Several values in one field | `TagInput`, `EmailTagInput`, `ResearchTagInput`, `TickerTagInput`, `TagList`, `MemberChips` | Chips for emails, tags, tickers or verified people. Not for single values or pick-one lists. Rules: `docs/ui/EZANA_TAG_INPUT_SYSTEM.md`.            |

`Card`, `CardHeader`, `PageHeader` and `Eyebrow` exist in the library for overlays and legacy pages. **Do not use them on a canvas page**: cards there are flat sections (section 22) and there is no page header block (section 13).

## 21. Buttons, as built

| Kind        | Build it with                                                                                                                                                                            |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary     | `<Button variant="primary" icon="bi-plus-lg">Add asset</Button>`, or a page-scoped class filled with `var(--btn-primary-bg)` and `var(--btn-primary-fg)`, `var(--radius-md)`, no border. |
| Secondary   | `<ActionButton variant="secondary">` or `<Button variant="secondary">`: neutral 1px outline.                                                                                             |
| Text link   | `next/link` styled as emerald text (`var(--emerald-text)`), optional `bi-arrow-right` after the label.                                                                                   |
| Icon button | `<IconButton icon="bi-three-dots-vertical" label="Actions for clean energy" />`.                                                                                                         |
| Destructive | `<MenuItem danger>` inside a menu, or a text button in `var(--negative)`. Always confirmed in a `Modal`.                                                                                 |
| In a modal  | Footer, right-aligned: a text Cancel, then one primary button. Destructive confirm uses `variant="danger"`.                                                                              |

States every button has: hover (0.15s colour change only), keyboard focus (2px ring in `var(--border-focus)`, 2px offset), disabled (55 percent opacity, not clickable), loading (`loading` prop, which also disables it).

**Known gaps between this guide and the library today.** The library predates the flat canvas, so on canvas pages do not use these as they ship:

- `Button variant="primary"` lifts 1px and glows on hover. The guide says no lift and no glow. Cancel both on canvas pages (`transform: none; box-shadow: none`).
- `Button variant="ghost"` shows a faint wash on hover. The guide says emerald text on hover.

On dashboard pages use `ActionButton` (section 28.3).

## 22. Building a card on the canvas

A card is a `<section>` with a heading and no surface.

- Give the page root the classes `dashboard-page-inset ez-canvas`, and import `@/styles/home-canvas.css` **last** among the page's CSS imports.
- Each card: a `<section aria-labelledby="...">` with an `<h2>` title. No background, border, shadow or radius.
- Prefix every class with the page's own short prefix (`wlm-`, `bs-`, `mock-`, `lc-`). No new global classes and no new global tokens.
- **Radius trap:** `src/app/terminal-theme.css` rounds every element whose class name contains `-card` to 16px. A flat card whose class contains `-card` and carries a hairline will show curved ends. Set `border-radius: 0 !important` on it, as `.wlm-card` does, or avoid `-card` in the class name.
- Selection states follow section 6.6. Never `box-shadow: inset 2px 0 0 ...` on a row whose text is flush with its edge.
- A side column carries the page's side-column class (`wl-side`, `mock-right-col`, `rc-right`) so `home-canvas.css` draws its rule and its 24px of padding.

## 23. Forms, menus and dialogs

- **Fields** always have a label. Hints sit under the field in grey. An error replaces the hint, in the negative colour, with the field marked invalid.
- **Validation** runs on submit and then live on the field that failed. The message says what to change.
- **Menus** open from an icon button or a labelled trigger, close on Escape and on outside click, and return focus to the trigger. Destructive items are last, after a divider.
- **Dropdown fields** are `EzDropdown` (section 6.7): a label above it (or `label` for screen readers when the row already names it), the selected value in bold emerald with a check inside the menu.
- **Dialogs** have one title, one primary action and a text Cancel. Destructive dialogs name what will be lost ("Delete clean energy and its 8 items?").
- **Toasts** confirm an action in one line, last about 3.5 seconds, and offer Undo for a removal (6 seconds).

## 24. Tokens to build with

Colour, type, radius and spacing come from tokens in `src/app/theme-variables.css`. Never a raw hex, and never a hex fallback inside `var()`.

| Group        | Tokens                                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Text         | `--text-primary`, `--text-secondary`, `--text-muted`, `--text-faint`                                                                             |
| Brand        | `--emerald`, `--emerald-text`, `--emerald-hover`, `--emerald-bg-subtle`, `--emerald-bg`, `--emerald-border`                                      |
| Status       | `--positive`, `--negative`, `--warning`, with `--positive-bg` and `--negative-bg` for tiles                                                      |
| Buttons      | `--btn-primary-bg`, `--btn-primary-fg`, `--btn-primary-bg-hover`                                                                                 |
| Canvas rules | `--ez-rule` (hairline), `--ez-rule-subtle` (between rows), `--ez-hover` (row hover), from `home-canvas.css`                                      |
| Focus        | `--border-focus`                                                                                                                                 |
| Radius       | `--radius-sm` 4px, `--radius-md` 8px, `--radius-lg` 12px, `--radius-xl` 16px. Buttons and inputs use `md`. Overlays use `lg`. Cards use none.    |
| Type         | The `--type-*` ramp (card title, section, body, caption, label, value-lg, value-sm) and `--weight-regular`, `--weight-medium`, `--weight-strong` |
| Fonts        | `--font-sans`, `--font-mono`, `--font-serif`                                                                                                     |
| Shadows      | `--shadow-md` for menus, `--shadow-lg` for modals. Never on a card.                                                                              |
| Spacing      | 4, 8, 12, 16, 24, 32, 48 and 64px steps. 64px between side-by-side cards, 20px between stacked cards, 24px beside a side-column rule.            |

These tokens do not exist and must never be used: `--border-color`, `--text-tertiary`, `--mono`, `--sans`.

Charts read their presentation props from `CHART` in `src/lib/chart-theme.js`.

## 25. Accessibility

- Every control is reachable and usable with the keyboard, in a sensible order.
- Every icon-only control has a label. Decorative icons carry `aria-hidden="true"`.
- Selected and current items are marked for screen readers (`aria-current`, `aria-selected`, `aria-pressed`), not by colour alone.
- Sortable column headers are buttons and carry `aria-sort`.
- Regions that update on their own (a refreshed explainer, a toast) are announced politely.
- Text meets contrast in dark and light modes. Check the partner (gold) scope too.
- `prefers-reduced-motion` turns off transitions and skeleton animation.

## 26. Where things live

| What                              | Path                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| Design tokens                     | `src/app/theme-variables.css`                                                      |
| Component library                 | `src/components/ds/`                                                               |
| Flat canvas rules (the template)  | `src/styles/home-canvas.css`, `src/app/(dashboard)/home/`                          |
| Card reference                    | `src/app/(dashboard)/home-dashboard/`                                              |
| Buttons and side-column reference | `src/app/(dashboard)/watchlist/watchlist.css`                                      |
| Search pill reference             | The US Equities page                                                               |
| Standard dropdown                 | `src/components/ui/ez-dropdown.jsx`, `src/styles/ez-dropdown.css` (section 6.7)    |
| Chart presentation props          | `src/lib/chart-theme.js`                                                           |
| Guards                            | `npm run lint:branding`, `lint:ds`, `lint:css`, `test:page-canvas`, `test:em-dash` |

## 27. Checklist before a page ships

1. Page root is on the canvas, and `home-canvas.css` is the last CSS import.
2. Left-most and right-most text sit on the logo and logout lines at 1440px and 1920px.
3. No card has a fill, border, shadow or radius. No hairline curves at its ends.
4. Tabs, toggles and time selectors are text only, emerald when selected.
5. One primary button per group, in emerald. Secondary actions are a neutral outline. No hover lift or glow.
   `npm run lint:cards` passes: no component card has an outline or a shadow.
6. No mark touches text: no accent bar on flush rows, 24px beside a vertical rule (section 6.6).
7. Every element comes from `@/components/ds` where the library has it.
8. Tokens only. No raw hex, no tokens from the "do not exist" list.
9. Bootstrap Icons only. No em dashes. No vendor or infrastructure names in copy.
10. Loading, empty and error states exist for every card.
11. Works in dark and light, in the partner scope, with the keyboard, and at phone width with no sideways scroll.
12. Every figure on the page is real data. Nothing is a placeholder.
13. Every dropdown is `EzDropdown` (or a native select carrying the standard look), checked in light, dark and on Sonar (section 6.7).

---

## 28. Dashboard design standard (Dec 27 2026)

From the owner's approved Dashboard wireframe and brief. `/home-dashboard` is built to it. Use it for every dashboard page that is redesigned from here on, so pages stop defining their own margins, buttons, tables and charts.

### 28.1 What it changes

Cards follow section 4.1 here as everywhere: no outline, fill, shadow or glow, and their text sits on the canvas lines. (From Dec 27 to Dec 28 2026 this section allowed one 1px outline per card. The owner withdrew it.) These differ on dashboard pages only:

| Earlier rule                       | On a dashboard page                                                                                 |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| 64px between cards (3.4)           | 32px between sections in a row, 40px between rows (32px on phones).                                 |
| No company logos (11)              | Small issuer logos (28px, `AssetLogo`) beside a ticker in a holdings table, with a letter fallback. |
| A donut's legend sits beneath (10) | The legend sits to the right when there is room.                                                    |

Page headers carry function only: a small section label, a heading, one supporting line and the page's controls. **No decorative graphics in a dashboard header**: no mountains, financial landscapes, background charts or illustrations (owner's decision, Dec 27 2026). Real charts are not decoration.

Everything else in this guide still applies: no nested boxes, text-only tabs and period selectors, Bootstrap Icons, tokens only, no em dashes, no invented data.

### 28.2 Measurements

| Element            | Standard                                                         |
| ------------------ | ---------------------------------------------------------------- |
| Page margins       | The shell's canvas (section 3). Never set per page.              |
| Between page rows  | 40px (32px on phones)                                            |
| Between components | 24px, and 24px between metrics.                                  |
| Inside a component | No padding. 20px only where a tinted panel (a banner) has a fill |
| Money table row    | 52px, 40px header                                                |
| Action button      | 40px tall, small 32px, table row 30px. All have a 44px tap area. |
| Light and dark     | One layout. Only tokens differ.                                  |

### 28.3 Shared pieces

| Need                   | Use                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Page, cards, metrics   | The dashboard kit (`src/components/dashboard/kit`): `k.page`, `k.row1`, `k.row2`, `Card`, `Metric`, `InfoTip`, `Badge`, `Pager` |
| Tabs and view switches | `Segmented` from the kit: text only, emerald when selected. `large` beside action buttons                                       |
| Action buttons         | `ActionButton` (`@/components/ds`): `variant` primary, secondary or row; `size="sm"`; `icon`, `iconEnd`, `href`                 |
| Money table            | `<Table variant="finance">` with `TH` / `TD numeric`                                                                            |
| Performance comparison | `PortfolioComparisonChart` (`src/components/home/`). Home and the Dashboard share it. Do not restyle a copy.                    |
| Rows for that chart    | `src/lib/home/comparison-rows.js` (every line rebased to 0% on one session)                                                     |
| Legend that toggles    | `SeriesLegend` (`src/components/charts/`)                                                                                       |
| Period selector        | `DateSelector` (`src/components/ui/`), with `disabledRanges` for ranges longer than the history                                 |
| Header and metric band | `k.pageHead` with `k.pageActions`; `SummaryMetrics` for a full-width row of metrics                                             |
| Page search            | `SearchCombo` from the kit: the field, Cmd or Ctrl K, and a grouped result menu. The page supplies the results                  |
| Donut and its legend   | `DonutLegend` (`src/components/charts/`), over `EzDonut`                                                                        |
| Small line of closes   | `Sparkline` (`src/components/charts/`), in tables and in posts (`fluid`)                                                        |
| Donut alone            | `EzDonut` (`src/components/charts/`)                                                                                            |
| Score on a scale       | `ScoreGauge` (`src/components/charts/`), always beside its number and label                                                     |
| Contribution chart     | `ContributionBars` (`src/components/charts/`): losses run left of a shared zero line                                            |

### The Dashboard's layout (owner's decision, December 30, 2026)

- Left: greeting, four figures on one line, then My holdings with Trade, Deposit funds, Rebalance and View full portfolio on its heading line.
- Right: Portfolio overview directly above the performance chart, then Sector distribution under the chart on its left edge and Recent transactions beside it.
- The chart runs to the card's right edge, in line with the last legend figure and the account icon. Its figures are in the legend, so `endTag={false}`.
- The account menu is solid. Nothing shows through it.

### 28.4 Tables

- One figure per column. Never stack a price and a share count in one cell.
- Text columns left, figures right, in tabular mono. The company name takes the spare width and truncates first.
- A missing figure reads `N/A`, never zero and never a stand-in (a position with no live price has no return).
- On phones the table scrolls inside its card and the ticker column stays in view.

### 28.5 Performance charts

- Every line starts at 0% on the same trading session. Days without a session carry the last close.
- The portfolio line is the member's own record or it is not drawn. A sample curve is never shown as theirs. The card says why a line is missing.
- One day is the prior close against the latest price. No intraday path is drawn, because none is stored.
- For linked accounts the line is a change in value, which deposits and withdrawals also move. The info tip says so.

### 28.6 Pages on sample data

Alternative Markets is the reference.

- One disclosure near the top of the page, and a short one on each card that could be mistaken for a feed (charts, on-chain, transfers, community, news).
- A drawn line uses the shared chart with `interactive={false}`: no dates, no tooltip values, no period selector, no high or low.
- A derived figure (dominance, a group average) says what it was worked out from. A figure the data does not have is left out or reads `N/A`.
- Sample wallets and headlines never link anywhere.

### 28.7 Monitoring pages

The Watchlist is the reference.

- Saved lists are a horizontal strip, never a sidebar. The strip scrolls, and past six lists a dropdown of all of them joins it. Rename, settings and delete live in one menu for the open list.
- One asset against a benchmark: both lines as percent from the first close of the range, with the real closes in the tooltip. Never two raw prices on one axis. No benchmark for crypto or commodities.
- A list is not a portfolio: composition is a count of names, unclassified names are their own slice, and the card says so.
- Quarterly filings carry their reporting period and "not current ownership".
- A card with no data source for the selected asset class is left out, not shown empty.

### 28.8 Feed pages

Community is the reference.

- Three columns: the page's own navigation (about 17%), the feed (58%), discovery cards (25%), 32px apart. The header is three elements on the same columns: a compact heading, the search over the feed at its exact width, the actions. No tagline.
- Page navigation is a list of links with an icon and a label, 40px tall. The current one has a light emerald wash with emerald text and carries `aria-current`. Below 1200px it becomes a strip above the feed.
- Posts are divided by a hairline, not boxed. One post layout for every post type: byline, topic, title, preview, one line of financial context, attachments, then actions. Its height comes from its content. A compact chart sits beside the text and moves under it on phones.
- Side columns use `useStickyColumn` (`src/hooks/`): a short column sticks under the top bar, a tall one scrolls until its last card is in view. Never a second scrollbar.
- Poll bars show each option's share. The member's own choice is emerald with a check. The card says it is a member view, not a forecast.
- Topic colours appear only as a 9px square beside the topic name.
- Made-up content carries a Sample tag on every item, beside any note at the top.

### 28.9 Learning pages

The Learning Center is the reference.

- A page with no title opens with its controls. The search, the actions and the workspace share **one grid**, so the search has exactly the width of the centre column. Never match it with margins. The `h1` stays for screen readers.
- A short row of metrics is `SummaryMetrics`, as on every other dashboard. See section 9 of the design system.
- The page search covers everything on offer. A filter inside a list covers that list only, and its card says how many match.
- A rating that moves only when something happens is a **stepped** line (`stepAfter`), with the shared grid, gradient, tooltip, period selector and end tag (`EndTag`). Never smooth it and never fill gaps.
- Structured rows use fixed columns for figures and status, and the text column takes the rest. In a narrow column the figures move under the title (a container query, not a window width).
- Rating tiers say "tier", course levels say "level".
- Status marks that the server sets are circles with a check, never checkboxes.

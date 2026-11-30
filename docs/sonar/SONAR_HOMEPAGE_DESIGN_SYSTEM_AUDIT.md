# Sonar: homepage design system audit (Nov 30 2026)

The signed-in homepage (`/home`, `src/app/(dashboard)/home/page.js`) is the visual reference
for Sonar research responses. This audit records what the homepage actually does, read from
its source, what Sonar did, and what changed. The homepage itself was not modified: no file
under `src/app/(dashboard)/home/`, `src/components/home/`, `src/lib/chart-theme.js` or
`src/app/theme-variables.css` changed.

## Sources read

| Surface | Source |
|---|---|
| Portfolio comparison chart | `src/components/home/PortfolioComparisonChart.jsx` (recharts `AreaChart`), series colours `INDEX_COLORS` in `src/app/(dashboard)/home/page.js`, chart props `CHART` in `src/lib/chart-theme.js`, styles `.bs-cmp-*` and `.bs-chart-tooltip*` in `src/app/(dashboard)/home/broadsheet.css` |
| Financial numbers | `fmtHeroPct` in `page.js`, `formatSignedPct` / `formatPoints` in `src/lib/home/range-measure.js`, `.bs-hero-stat-val`, `.bs-cmp-chip`, `.bs-cmp-num` in `broadsheet.css` |
| For You | `src/components/home/NewsCenter.jsx` (tab `for-you`, `src/lib/home/news-center.js`), `src/components/home/news-center.css` (`.nwc-*`) |
| Calendar | `MiniCalendar` and `EVENT_CATEGORY_META` in `page.js`, `.bs-cal-*` in `broadsheet.css` |
| Range controls | `DateSelector` (`src/components/ui/DateSelector`), used with `size="xs"` |
| Broadsheet tokens | `.bs-shell` and `body:not(.light-mode) .bs-shell` blocks at the top of `broadsheet.css` |

## What the homepage does (read, not assumed)

- **Chart library and fill.** recharts `AreaChart`. Each series is an `Area`; only the lead
  (the portfolio) is filled, through an SVG `linearGradient` (`#bsCmpLeadFill`, vertical,
  `CHART.gradientFromOpacity` 0.25 to `CHART.gradientToOpacity` 0) in the lead's own colour.
  Other series use `fill="transparent"`.
- **Lead colour.** `var(--emerald)` when the lead's last reading is at or above zero,
  `var(--negative)` when below. Stroke 1.75 for the lead, 1.5 for the rest. `type="monotone"`,
  `dot={false}`, `activeDot={{ r: 3, strokeWidth: 0 }}`, `isAnimationActive={false}`.
- **Benchmarks.** `INDEX_COLORS`: S&P 500 `#94928a` (warm grey), NASDAQ `#0e7c4f`,
  Russell 2K `#7c3aed`, Dow Jones `#d97706` (literals in the page).
- **Chrome.** `CartesianGrid` dashed `3 3` on `var(--border-secondary)`, horizontal only; axes
  without lines or tick marks; ticks `var(--text-muted)` at 11px; Y ticks signed one decimal
  with `%`; zero rule dashed `3 4` on `var(--border-primary)`; 1px crosshair on
  `var(--border-primary)`; an end tag pill at the latest value (mono 11/600 on the lead colour).
- **Tooltip.** `.bs-chart-tooltip`: inverted (light ink panel on the dark canvas), radius 6,
  12px, shadow `0 4px 12px` at 20%; date 11px at 0.7 opacity; values mono 14/700 tabular,
  coloured by their series stroke.
- **Numbers.** Signed, two decimals, `+`/`-` (`fmtHeroPct`); mono with tabular numerals;
  `white-space: nowrap`; up `--bs-green`, down `--bs-red`. The change chip is an arrow icon
  (`bi-arrow-up-right` / `bi-arrow-down-right`), the mono figure and the range label at 500
  weight and 0.85 opacity on a 10% tint of its tone.
- **For You.** No card fills and no outlines, hairline rules only. Kind labels are mono caps in
  the eyebrow ramp, in a quiet grey (`--bs-text-label-caps`). The lead title is serif
  (`--font-serif`), 600, `clamp(1.375rem, 1rem + 1vw, 1.75rem)`, `-0.015em`, balanced. Row
  titles 15px/600; deks in body ink (`--bs-text-body`), not label grey. Hover turns the title
  emerald. "Why this is for you" is 12px/500 in green with a `bi-stars` icon.
- **Calendar.** 7-column grid, 2px gaps; day 12px; today a solid emerald fill with dark ink,
  700; selected the same; in-range a 14% emerald wash; hover 10%; past days 0.45 opacity;
  3px category dots; legend 6px dots at 10px. One hue per category: earnings emerald,
  dividends green, IPOs violet, economic and central banks blue, Capitol amber, inflation red.

## Comparison matrix

| Design area | Homepage implementation | Current Sonar implementation (before) | Difference | Required change (done) | Source component |
|---|---|---|---|---|---|
| Page and card surfaces | Cards sit on the canvas; For You has no fill | Sonar cards on `--sonar-surface` (charcoal) | Sonar uses panels by design (approved wireframes) | Kept the panels; removed the boxed tiles inside the Desk Summary side column (hairline rules) | `sonar-tokens.css`, `sonar-desk-summary.css` |
| Colour tokens | `--emerald`, `--negative`, broadsheet `--bs-*` literals | `--sonar-*` layer, emerald for every series | No per-series palette | `--sonar-series-1..6` mapped to theme chart tokens in homepage hue order, `--sonar-series-ref/up/down/inactive` | `sonar-tokens.css` |
| Gradients | Lead-only vertical gradient 0.25 to 0 of the lead colour | Recharts chart: same gradient, always emerald. Board line chart: flat 18% fill | Flat fill; colour ignored direction | Board line chart now uses an SVG gradient from `fillStops()`; both follow the lead's tone | `chart-system.js`, `ResearchBoard.jsx` `LineChart`, `SonarResearchChart.jsx` |
| Typography | Sans body; the For You lead title asks for `--font-serif`; mono eyebrows and numbers | Sans 23px/700 headline | Size, weight and tracking differed | Desk Summary headline takes the For You lead title's rule (`--font-serif`, 600, clamp, -0.015em, balanced). At runtime `--font-serif` resolves to Plus Jakarta Sans app-wide (overridden by `public/assets/theme-variables.css`), so the homepage lead title and the Sonar headline both render in Plus Jakarta Sans; they match whichever way that override is resolved | `sonar-desk-summary.css` |
| Financial numbers | Mono tabular, signed, nowrap, arrow chip | Mono; chips without arrows; some figures could wrap | Chip and wrapping | Arrow chips with 10% tint, nowrap on KPI values, bar values, chips and check badges; correlation cells signed | `research-board.css`, `CorrelationDashboard.jsx` |
| Chart strokes | Lead 1.75 by tone; others 1.5 in benchmark hues; references dotted | All non-reference series emerald | Overlapping series were indistinguishable | `seriesStyles()`: lead by tone, palette for the rest, neutral dotted references | `chart-system.js`, `SonarResearchChart.jsx` |
| Chart fills | Lead only | Lead only (recharts chart) | None | Policy documented in `shouldFill()`: lead only, none when the lead crosses zero or the series is categorical | `chart-system.js` |
| Interpolation | `monotone` | `linear`, by design (reported observations) | Deliberate | Kept linear for reported data; `curveFor()` allows monotone only for dense daily paths (40+ points) | `chart-system.js` |
| Tooltips | Inverted ink card, mono 14/700 values coloured by series | Dark card with an outline, uncoloured values | Style | Shared `.sonar-tip`; recharts tooltip values coloured by series; technical crosshair readout restyled on the board | `sonar-tokens.css`, `sonar-adaptive.css`, `research-board.css` |
| Axes | No lines or ticks, 11px muted | Screen SVGs: sans 11px | Font | Mono tabular 11px on screen charts; recharts axes via `SONAR_CHART.tick` (mono) | `screen-dashboard.css`, `chart-system.js` |
| Gridlines | Dashed 3 3 on `--border-secondary` | Mixed: dashed 2 4 at 8% ink, solid on the board line chart | Inconsistent | All Sonar grids dashed 3 3 on `--sonar-grid` | `research-board.css`, `screen-dashboard.css` |
| Legends | Coloured line keys | Recharts legend keys all emerald | Did not match lines | Keys read each series' colour (`--src-key-c`) | `SonarResearchChart.jsx`, `sonar-adaptive.css` |
| KPI cards | Hero stats: caps label, mono value, tone colour | Mono value tiles (left-aligned since the 6.7 repair) | Wrapping | Values never wrap | `research-board.css` |
| Buttons and pills | `DateSelector` size xs; tabs with emerald underline | Sonar uses the same `DateSelector` | None | No change needed | `SonarResearchChart.jsx` |
| Filter pills | Calendar filter chips | Research Controls | Not compared further (unchanged) | None | n/a |
| Section headers | Mono caps eyebrow, quiet grey | Desk Summary side labels in accent green | Colour | Side labels in quiet caps grey, icon keeps the accent | `sonar-desk-summary.css` |
| Dividers | Hairline rules | Boxed tiles | Style | Takeaways and side blocks separated by hairline rules | `sonar-desk-summary.css` |
| Shadows and glows | Tooltip shadow only | Flat dots | None | A restrained emerald glow on matching scatter points, stronger on hover | `screen-dashboard.css` |
| Icons | Bootstrap icons, arrows for direction | Same set | None | Direction arrows added to chips | `ResearchBoard.jsx` |
| Hover effects | Title to emerald; calendar 10% wash | Suggestion cards changed fill only | Weaker | Suggestions: emerald title, arrow nudge, 10% wash; ranking rows and screen bars lift on hover; reduced-motion respected | `research-board.css`, `screen-dashboard.css` |
| Calendar status colours | Category hues, solid emerald selected, wash for range | Screen checks: green or gold text | No shared status system | `--sonar-status-*` (pass emerald, info blue, pending violet, warn amber, fail negative) and `.sonar-status` badges; screen checks use them | `sonar-tokens.css`, `screen-dashboard.css` |
| Heatmaps | n/a on the homepage | Correlation: emerald vs red | Red-green pair | Diverging emerald (positive) and blue (negative), capped at 70% for text contrast, signed values, a scale legend | `chart-system.js` `divergingCell`, `correlation-dashboard.css` |
| Responsive spacing | Grid gaps collapse on phones | Sonar container queries | None | Unchanged | `sonar-tokens.css` |

## Not done in this pass

- The brief attached to the request ends mid-sentence in section 6.1 ("Keep major numbers
  visually prominent without making every"). Sections 1 to 6.1 are implemented; anything
  after that point was not received.
- Valuation sensitivity matrices keep their current colours; they were not re-checked against
  the diverging scale.
- Ranking cards now print money and shares as the homepage figures ($812.0M, 44.6%) when the
  ranking states its unit; rankings without a unit keep grouped figures.
- Sonar's ranking bars keep their horizontal emerald gradient (the homepage has no bar chart
  to copy); only spacing, hover and figures changed.
- The calendar-derived status badges are applied to screen checks only. Fiscal period
  selectors, filing and contract timelines and freshness indicators can adopt `.sonar-status`
  next.
- Verified on the dev QA page (fixtures) and with the tests below, not on live signed-in runs.

## Tests

`npm run test:sonar-homepage-design` (`scripts/check-sonar-homepage-design.mjs`) checks that
the platform chart theme the homepage reads is unchanged, the token layer and chart system
exist and follow the homepage values, and that the Sonar charts use them.

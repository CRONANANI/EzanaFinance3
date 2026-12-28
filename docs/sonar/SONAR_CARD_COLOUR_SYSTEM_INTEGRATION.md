# Sonar card colour system: integration

Date: Dec 1 2026. Source: `sonar-card-colors.zip` from Claude Design, supplied by Noah. The
JSON and README are copied into `docs/sonar/card-colours/spec/` as the reference. The preview
and the `.dc.html` artboards were used as visual reference only, and their canvas runtime was
not copied.

Reference ping: "Which semiconductor companies have operating margins above 25% and increasing
institutional ownership breadth?"

## 1. One authoritative token file

`src/components/sonar/sonar-card-colors.css` is the only place the canonical values are declared.

- **Scope.** The file is scoped to the Sonar answer, not `:root`:
  - `.force-dark-theme :is(.san, .srb, .srr, .sfu)`;
  - the same four classes when they carry `.force-dark-theme` themselves.
- **Other pages are unaffected.** The homepage, Echo and every other page keep the app theme.
- **No re-declarations.** No other stylesheet re-declares the canonical names. The test `check-sonar-card-colors.mjs` enforces this.
- **What it declares.** Every value from the ZIP JSON, exactly:
  - surfaces: canvas, card, inset, plot, frame, frame hover, divider;
  - text: primary, secondary, muted and faint. Faint is `#7d8796`, which replaces `#6b7280`.
  - five roles, each with ink, solid, tint and border;
  - the answer frame;
  - six status chips;
  - four source badges;
  - the chart marks.
- **Theme tokens mapped onto the palette.** Inside the scope, the theme tokens the components already read now resolve to the canonical palette:
  - `--card-bg`;
  - `--text-primary`, `--text-secondary`, `--text-muted`, `--text-faint`;
  - `--sonar-surface`, `--sonar-surface-2`, `--sonar-surface-3`;
  - `--sonar-rule`, `--sonar-grid`, `--sonar-axis-text`.
    Components that do not opt into a class still land on the right colours.
- **Branding guard.** The file is on the `scripts/check-branding.mjs` EXEMPT list, because it is the colour source. Component CSS still uses tokens only.
- **Imports.** `SonarAnswerFrame.jsx` imports the file after `sonar-tokens.css`, and `ResearchBoard.jsx` imports it for saved reports.

## 2. Classes

| Class                                                                               | What it is                                                                         |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `.role-answer`, `-evidence`, `-method`, `-caveat`, `-explore`                       | Set `--role-ink`, `--role-tint` and `--role-border` on a header                    |
| `.sonar-card__icon`                                                                 | A 28px tile with 8px radius and a 16px Bootstrap icon, in the role tint and border |
| `.sonar-card__eyebrow`                                                              | A mono 11px uppercase label in the role ink                                        |
| `.status` plus `.status--pass`, `--flag`, `--load`, `--fail`, `--nodata`, `--count` | A pill that reads `--chip-*`; load and nodata are dashed                           |
| `.source-badge` plus `--ezana`, `--filing`, `--research`, `--registry`              | A 20px letter tile that reads `--badge-*`                                          |

Component rules read these variables, with their earlier look as the fallback. A component rule
therefore never has to win a specificity contest against the token file.

## 3. Where each role is used

- **Answer (emerald):**
  - the Desk Summary, the only card with the emerald frame;
  - key metrics;
  - findings;
  - the margin chart, the flows chart and the scatter;
  - key data visualizations.
- **Evidence (blue):**
  - Evidence and sources;
  - the evidence strip;
  - the evidence explorer and relationship headings.
- **Method (slate):**
  - How the screen narrowed;
  - Screen checks;
  - Research team;
  - Methodology and source quality;
  - Methodology and limitations;
  - the universe KPI tiles (`kind: 'base'`).
- **Caveat (amber):**
  - Coverage and data gaps;
  - verification gaps;
  - material risks.
- **Explore (violet):**
  - Suggested follow-ups;
  - the follow-up composer.

## 4. Status and source mapping (pure, tested)

- **Screen checks.** `STATUS_CHIP` in `src/lib/sonar/dashboard/screen-charts.js` maps:
  - pass to pass;
  - warn to flag;
  - load to load;
  - fail to fail;
  - nodata to nodata.

  The industry classification that is still loading used to show as a red-looking warning. It is now `load`, the slate dashed chip. Red is reserved for a genuine failure.

- **Source badges.** `sourceType()` and `CATEGORY_SOURCE_TYPE` in `src/lib/sonar/desk-summary.js` choose the badge:
  - **I (registry):** registry text.
  - **S (filing):** SEC, EDGAR, XBRL, 13F, 10-K or 10-Q.
  - **R (research):** web, news or research.
  - **E (Ezana):** everything else.

  The letter comes from `SOURCE_BADGE`. The Desk Summary, the tools row, the skeleton and the board's evidence strip all use the same function.

- **Takeaway markers.** `takeawayStatus()` reads each takeaway's own words:
  - held for review gives an amber dashed ring;
  - missed a condition gives a slate dot;
  - otherwise the marker is emerald.

## 5. Chart marks

| Mark                  | Token                                  | Value                           |
| --------------------- | -------------------------------------- | ------------------------------- |
| Qualifies             | `--chart-qualifies-fill` / `-stroke`   | rgba(16,185,129,.28) / #10b981  |
| Missed                | `--chart-missed-fill` / `-stroke`      | rgba(100,116,139,.22) / #64748b |
| Held for review       | `--chart-held-stroke`, dashed, no fill | #f59e0b                         |
| Threshold             | `--chart-threshold`, dashed            | #475569                         |
| Zone                  | `--chart-zone`                         | rgba(16,185,129,.05)            |
| Funnel steps / result | `--chart-funnel-step` / `-result`      | #64748b / #10b981               |

These marks apply in the following places:

- **Margin bars:**
  - matches are qualifies;
  - near misses are missed;
  - SMTK, held for data review with a margin above 100%, is drawn amber dashed in its own group;
  - the 25% bar is the slate threshold.
- **Flows:** the chart is mirrored. Closed positions are slate on the left, opened positions are emerald on the right, and the net change sits at the end of each row.
- **Scatter:**
  - qualifies and missed tones;
  - held tickers are named in the legend as "off the scale (not drawn)";
  - a size key with two round revenue values;
  - the zone named inside its band, in space reserved from the point labels.
- **Funnel:** the steps are slate and the final result is emerald.

## 6. Shared engine change (Echo unchanged)

- `bubble-scatter-model.js` now computes the size key, the zone band and the zone label position.
- `bubble-labels.js` `layoutLabels` accepts `reserved` boxes. The default is none, so Echo passes nothing.
- All 8 Echo bubble figures render byte-identical before and after this change (`/tmp/eq` harness, `renderToStaticMarkup`).

## 7. Files

**New**

- `sonar-card-colors.css`
- `scripts/check-sonar-card-colors.mjs` (11 tests, chained into `npm test`)
- `docs/sonar/card-colours/` (spec, before and after screenshots)

**Changed**

- `ResearchBoard.jsx`, `research-board.css`
- `ScreenDashboard.jsx`, `screen-dashboard.css`
- `SonarDeskSummary.jsx`, `sonar-desk-summary.css`
- `SonarToolsRow.jsx`, `sonar-tools-row.css`
- `SonarSkeleton.jsx`
- `SonarFollowUp.jsx`, `sonar-follow-up.css`
- `ResearchReport.jsx`, `research-report.css`
- `SonarBubbleScatter.jsx`, `sonar-bubble-scatter.css`
- `bubble-scatter-model.js`, `bubble-labels.js`
- `screen-charts.js`, `desk-summary.js`, `research-board.js`
- `SonarAnswerFrame.jsx`
- `check-branding.mjs`
- six existing test suites, whose design rules were updated to the new system:
  - borders are now token hairlines;
  - the 80% panel is now the opaque card;
  - letter initials are now source badges;
  - the 12-column grid is now content-aware rows.
- skill `sonar-dashboard-composition`: thresholds are now slate rather than gold, and a card frame is now a hairline rather than no border.
- `docs/EZANA_BRANDING_GUIDE.md`

No financial number, benchmark or fixture value changed.

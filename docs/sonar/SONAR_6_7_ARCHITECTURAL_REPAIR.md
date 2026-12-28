# Sonar 6.7 architectural repair

## Current status (Nov 30 2026, evening reconciliation)

Both repair passes are on `main` and compatible: `61f0597` (release blockers: overflow root
causes, span clamps, correlation evidence, contract-year states, price levels) and `28cf239`
(live semiconductor benchmark fidelity). The later commit was rebased onto the earlier one; the
span clamps (`clampSpan`, wide at most 12, mid at most 6), the Additional context mid span (6),
the price-levels card and the correlation evidence records from `61f0597` are all present, and
the screen work from `28cf239` sits on top of them without reverting any of it.

| Area                                                         | Status                                                                                                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Composition ownership, relevance gate, one evidence registry | Done (morning pass, below)                                                                                                                                                                              |
| Data quality (review, not invalid; reasons name the anomaly) | Done                                                                                                                                                                                                    |
| CRDO                                                         | Mapped (`sec_cusip_map` G25457105 -> CRDO, applied 18:28 UTC) and present: 158 -> 164 comparable managers, +6; see the reconciliation below                                                             |
| Light-mode accounts (forced-dark Sonar run)                  | Done: 48 tokens restated inside the run; computed contrast checked in app-dark and app-light accounts                                                                                                   |
| Sources                                                      | The registry lists distinct sources (SEC XBRL financial data and SEC Form 13F lead for a screen); the strip below the answer now says what each number counts: sources, evidence records, records cited |
| Run deeper research button                                   | Fixed this pass (see below)                                                                                                                                                                             |
| Visual parity with `01-screening.dc.html`                    | Not passed: remaining differences listed below                                                                                                                                                          |
| Live production, signed in                                   | Not verified by this work                                                                                                                                                                               |

### Run deeper research: why the button was sometimes missing

`SonarAnswerFrame` renders the card's button only when the CTA has an `href` (sign-up or
upgrade) or the frame receives `onDeep`. For a reader whose plan includes deep research the CTA
has no `href`, so the button depended on `onDeep`, which `DeepResearch.jsx` passed as
`onRunDeep` only when an `estimate` existed. The estimate (`POST /api/sonar/estimate`) is stored
keyed to the exact text typed in the hero search bar (`SonarExperience` `estimateFor(query)`),
so a run started from the in-answer ping bar, a follow-up chip, a shared link or the history had
no estimate, and the card read "Your plan includes them" with nothing to click. Entitlement and
CSS were not involved. Fix: the button no longer waits for an estimate; it is withheld only when
an estimate says deep research is unavailable (quota spent or disabled), and in that case the
card says so instead of promising a button. The server still enforces entitlement and quota on
the run.

### ScreenDashboard: requirements for other metric combinations (not built)

`ScreenDashboard.jsx` lays out a fixed sequence (margin bars 7 | manager flows 5, scatter 7 |
funnel 5, table 12, checks 6 | coverage 6), and the parent composer sees it as one
`composition_result` card. It is right for margin plus breadth and degrades for anything else.
To let the authoritative composer (`dashboard/compose.js`) arrange other screens:

1. Expose each part as its own candidate (`screen_measure_bars`, `screen_flows`,
   `screen_relationship`, `screen_funnel`, `screen_table`, `screen_checks`, `screen_coverage`)
   with the data it needs, its preferred and minimum spans, and an intrinsic height estimate
   (rows times row height), so the composer pairs cards by height as well as width.
2. Choose the measure chart per condition type: ranked bars for a level (margin, growth,
   P/E), a signed bar or diverging chart for a change (breadth, contract change), a count chart
   for event conditions (insider or congressional purchases), never a chart for a condition
   that only filters (exists).
3. Draw the relationship chart only for two numeric conditions with comparable units; with one
   condition, the funnel pairs with the checks instead; with three or more, a small-multiple
   strip replaces the scatter.
4. Keep the table, checks and coverage as fixed, full-fidelity parts; keep the review group and
   the comparable-only scale rules for every measure that can be extreme.
5. Units, periods and sources travel with each part (as `screenSources` does now), so every
   chart's source is in the registry whatever the combination.
6. Fixtures and the browser check for at least: margin only, growth plus valuation, contracts
   plus insider purchases, a three-condition screen.

### Remaining visual differences from `01-screening.dc.html` (fixture render, 1440 px)

Not a pass. Data differences (89 vs 90 companies, CRDO, SMTK held for review) are expected and
not listed.

1. KPI tiles: the benchmark puts the icon in a tinted square left of a stacked value and label;
   production puts a small icon inline with the value.
2. Desk Summary: the benchmark keeps Key takeaways and Evidence and sources in a right column
   beside the summary; production moves them below when the column is taller than the summary
   text (`useRailPlacement`), which happens now the summary is two paragraphs. The benchmark
   also has a "Computed from filings · 13F data as of · fiscal years ending" meta line that
   production lacks, and three takeaways where production has four.
3. Headline: capped at the benchmark's 24 px this pass (it had grown to 28 px with the For You
   type).
4. Manager flows: the benchmark's chart is taller per bar with readable 11 px axis labels;
   production scales the chart to its row, so its labels render near 9 px at 1440.
5. Scatter: the benchmark has y ticks every 5% and x ticks at 20/40/60/80; production labels
   only the ends.
6. Funnel: the benchmark places the data-quality step before the breadth step ("After
   data-quality check, 11"); production adds "Verified comparable figures" after it, and its
   steps are spread more loosely to fill the card.
7. Follow-ups: the benchmark puts the follow-up input inside the same card as the chips;
   production keeps them as two cards.
8. Coverage card: the benchmark names specific exclusions (TSMC files a 20-F; KLA, Lam, ASML
   and Qualcomm sit outside SIC 3674); production states counts.
9. Production adds an "Additional context" disclosure and a sources strip the benchmark does
   not have (intentional: relevance gate and record counts).

### Tests (this pass)

Inventory as in `docs/sonar/benchmark-validation/release/TEST_INVENTORY.md` (same selection,
plus `compose` and `homepage` scripts added since): 100 scripts, 1,778 passed, 1 failed
(`test:quant`, failing since it entered the repo, unrelated, as in `61f0597`). Browser check
(`scripts/sonar-live-regression-browser.mjs`): 4 cases x 6 widths in an app-dark account and
2 widths in an app-light account, no overflow, and computed text contrast of at least 4.5:1
(3:1 for large text) on cards, numbers, buttons, an open dropdown and a chart tooltip.

## History: morning pass (Nov 30 2026, commit 18b76d7)

The approved repair for the live semiconductor screen ("Which semiconductor companies have
operating margins above 25% and increasing institutional ownership breadth?", run a9baf844),
which rendered a computed screen under a stack of legacy generic cards built from unrelated
retrieval.

### What changed

| Decision                                                                                                                                                                                                                                                                                                                                                                                                 | Where                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| One analytical owner per answer. A computed screen or ownership ranking owns the board; a requested valuation model or a validated technical chart owns it on its own question. Owned answers drop the ranking snapshot, generic findings, research team, data-gaps strip and (when the owner reports its own coverage) the methodology card. No owner: the legacy layout is unchanged, as the fallback. | `src/lib/sonar/dashboard/ownership.js`, `compose.js` step 2b, `ResearchBoard.jsx`        |
| Relevance gate. Every retrieved visual and evidence item is `direct`, `context` (collapsed under "Additional context") or `unrelated` (not drawn, not counted). For the screen: federal contracts, revenue by region, price performance and Form 4 filings are unrelated; generic 13F holder rankings are context.                                                                                       | `ownership.js` (`visualDomain`, `relevanceOf`, `answerEvidence`)                         |
| One evidence registry. The Evidence and sources panel now receives the same list the Desk Summary counts, so "No source was cited" can no longer sit beside "12 sources". The meta line names a lead source only when that ranking is part of the answer.                                                                                                                                                | `ResearchBoard.jsx` (`workspaceTools` sources, `metaRank`)                               |
| Data quality. Every screen row has `quality.status` (comparable, review, invalid). A margin above 100% is kept as filed, held in "Pending data review", and left out of the verified ranking and chart scale. Small revenue or holder bases are disclosed, never excluded; no default revenue floor or manager minimum. A 0 to 1 holder change counts.                                                   | `composer/screen-detail.js` (`rowQuality`, `reviewMatches`, `verifiedCount`)             |
| Outlier-aware charts. The margin scale comes from verified rows; a review row is capped at the axis with an off-scale marker and its filed value. KPI and funnel show all qualifying and the verified subset ("6 of 90", "7 qualify; 1 pending data review").                                                                                                                                            | `dashboard/screen-charts.js`, `ScreenDashboard.jsx`                                      |
| Facts-first Desk Summary. A screen-owned answer's headline, summary and takeaways come from the screen record (`screenDesk`); the model's text (which carried the false claims) is not shown.                                                                                                                                                                                                            | `screen-charts.js` (`screenDesk`), `ResearchBoard.jsx`                                   |
| Coverage scope. The 280 "unchecked" count was every listed company without an SEC industry code, across all industries. It is now reported as a classification backlog with that scope and no longer added to `unchecked`.                                                                                                                                                                               | `composer/analytics-server.js` (`screenCoverage`, `boundedLine`), `evidence-contract.js` |
| Writer instruction. A computed two-quarter change is a measured change, never "a single observation" or "missing history", and never a sustained trend.                                                                                                                                                                                                                                                  | `insight/intent.js`                                                                      |
| Layout. Margin bars 7 + manager changes 5, scatter 7 + funnel 5, full-width table, checks 6 + coverage 6, on a 12-column grid; a lone card takes the full row. KPI tiles are left-aligned.                                                                                                                                                                                                               | `screen-dashboard.css`, `research-board.css`                                             |
| Units. Every generic chart carries `unit`, `format` and `scale`, inferred from its metric and values when the payload has none; otherwise it is marked `unitUnknown`.                                                                                                                                                                                                                                    | `dashboard/units.js`                                                                     |

### Tests

- `npm run test:sonar-live-regression` (`scripts/check-sonar-live-regression.mjs`): the live run as a fixture (`live-semis-screen` in `dashboard/fixtures.js`) through ownership, the candidate pool, `composeDashboard` and validation. Asserts one composition, no unrelated cards, card order, evidence consistency, SMTK held for review, scale and units, KPI and funnel counts, the facts-first summary, the coverage scope, and that valuation and technical owners also suppress the legacy cards.
- `scripts/sonar-live-regression-browser.mjs`: Playwright against the dev QA page (`/dev/sonar-dashboards`, `SONAR_DEV_FIXTURES=1`) at 1440, 1280, 1024, 768, 390 and 320 px for the live screen, the Microsoft DCF, the NVIDIA technical and the Palantir government cases: no horizontal overflow, left-aligned KPIs, no empty evidence panel, exactly one screen dashboard, none of the unrelated titles or false sentences, and "Additional context" collapsed.

### Open at the time (superseded, see Current status)

- Verified on fixtures and a local render only. The live production response has not been re-run against this build.
- (Resolved 18:28 UTC the same day.) CRDO was missing because its CUSIP (G25457105) was unmapped in `sec_cusip_map`; `docs/sonar/sql/SQL_01_crdo_cusip_mapping.md` has since been applied.
- Government contracts, correlation and other families without a validated owner still use the legacy layout (the deliberate fallback). They need their own owner definition and live-run fixtures.
- Opened and closed manager counts were not captured from the live run, so the fixture's "Who added and who left" card shows its "not returned" note.
- The legacy Sources card can still list sources a second time on answers with no owner.

## History: second live audit (Nov 30 2026, afternoon, commit 28cf239)

The second live capture of the semiconductor screen was compared with `01-screening.dc.html`
and with Codex's audit. Changes:

| Finding                                                           | Root cause                                                                                                                                                                                                                                                                                                                      | Fix                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Follow-up cards white with near-invisible text; dim green figures | On a light-mode account the page is light and the Sonar run forces dark, but the forced-dark scope in `theme-variables.css` did not restate 48 colour tokens the light block overrides (`--surface-tinted`, `--emerald-text`, `--positive`, `--negative`, the chart palette, ...). They kept their light values on dark panels. | A scoped block (`body.light-mode .sdr-run.force-dark-theme`) restates those tokens with their dark values, only inside the Sonar run. Follow-up chips read from `--sonar-surface-2`. The browser check now measures computed contrast (4.5:1) on key text in both an app-dark and an app-light account. Without the fix it fails (follow-ups 1.03:1). |
| SEC XBRL missing from the source list                             | The registry was built from retrieval evidence only; the screen's own datasets lived in chart captions.                                                                                                                                                                                                                         | `screenSources()` registers SEC XBRL financial data and SEC Form 13F holdings as the answer's leading sources; duplicate generic 13F entries and the composer itself are not listed again; the "sources used" count reads the same registry.                                                                                                          |
| Company column showed tickers                                     | The screen had no names (13F detail rarely carries one).                                                                                                                                                                                                                                                                        | Names from `company_industry.entity_name`, shown as plain names (`displayName`). The headline names the companies, as the benchmark does.                                                                                                                                                                                                             |
| Empty space under "Who added and who left" and the funnel         | Widths were paired, heights were not.                                                                                                                                                                                                                                                                                           | The flows chart takes the height of its row with a manager-count scale (as in the benchmark); the funnel spreads its steps over the card.                                                                                                                                                                                                             |
| Scatter labels overlapped (CRDO, ADI)                             | Labels were always placed right of their dot.                                                                                                                                                                                                                                                                                   | Labels avoid other labels and other dots (right, left, then a line down).                                                                                                                                                                                                                                                                             |
| 280-company caveat repeated three to four times                   | Each section wrote its own coverage text.                                                                                                                                                                                                                                                                                       | Stated once in full in Coverage and data gaps; Screen checks refer to it; the Desk Summary no longer repeats it; the universe note that duplicated the bounded line is removed server-side.                                                                                                                                                           |
| One explanation for every extreme margin                          | The review reason assumed income above revenue.                                                                                                                                                                                                                                                                                 | Reasons name the anomaly: income larger than revenue (above 100%) or a loss larger than revenue (below -100%). Both stay review triggers.                                                                                                                                                                                                             |
| Freshness note between the answer and the charts                  | The memory note was a lead card.                                                                                                                                                                                                                                                                                                | For an owned answer it moves below the analysis, above the sources.                                                                                                                                                                                                                                                                                   |
| Follow-ups as large cards                                         | Grid of tiles.                                                                                                                                                                                                                                                                                                                  | Compact chips, as in the benchmark.                                                                                                                                                                                                                                                                                                                   |

### CRDO reconciliation

The CUSIP fix (`SQL_01_crdo_cusip_mapping.md`) was applied at 2026-11-30 18:28 UTC
(`sec_cusip_map`, `G25457105 -> CRDO`, `source = manual`), which is why CRDO now appears.
The two sets of figures measure different things:

- **159 -> 170 (earlier):** every manager holding the CUSIP in each quarter, from the investigation before the mapping. Re-run today it reads **161 -> 172**, because more Q3 filings and amendments have loaded since then.
- **158 -> 164, +6 (live):** the screen's figure. It counts only managers that filed in _both_ quarters, the comparable-filer rule shown in the Screen checks. Re-run today against `sec_13f_effective_filings` it gives 158 and 164 exactly.

The universe count also moved from 89 (benchmark) to 90 (live) as filed figures loaded. The
benchmark is a historical reference; production figures are not forced to match it.

### Open at the time (see Current status)

- The Evidence and sources strip under the answer still counts evidence records by category (for example "Corporate filings 5"). The Desk Summary counts distinct sources. They measure different things and are labelled the same; they should be renamed or merged.
- The "Run deeper research" card in the left column showed no button in the capture. Not investigated.
- ScreenDashboard still lays out its own cards inside the composition. The parent composer does not measure them.

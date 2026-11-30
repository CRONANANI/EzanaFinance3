# Sonar 6.7 architectural repair (Nov 30 2026)

The approved repair for the live semiconductor screen ("Which semiconductor companies have
operating margins above 25% and increasing institutional ownership breadth?", run a9baf844),
which rendered a computed screen under a stack of legacy generic cards built from unrelated
retrieval.

## What changed

| Decision | Where |
|---|---|
| One analytical owner per answer. A computed screen or ownership ranking owns the board; a requested valuation model or a validated technical chart owns it on its own question. Owned answers drop the ranking snapshot, generic findings, research team, data-gaps strip and (when the owner reports its own coverage) the methodology card. No owner: the legacy layout is unchanged, as the fallback. | `src/lib/sonar/dashboard/ownership.js`, `compose.js` step 2b, `ResearchBoard.jsx` |
| Relevance gate. Every retrieved visual and evidence item is `direct`, `context` (collapsed under "Additional context") or `unrelated` (not drawn, not counted). For the screen: federal contracts, revenue by region, price performance and Form 4 filings are unrelated; generic 13F holder rankings are context. | `ownership.js` (`visualDomain`, `relevanceOf`, `answerEvidence`) |
| One evidence registry. The Evidence and sources panel now receives the same list the Desk Summary counts, so "No source was cited" can no longer sit beside "12 sources". The meta line names a lead source only when that ranking is part of the answer. | `ResearchBoard.jsx` (`workspaceTools` sources, `metaRank`) |
| Data quality. Every screen row has `quality.status` (comparable, review, invalid). A margin above 100% is kept as filed, held in "Pending data review", and left out of the verified ranking and chart scale. Small revenue or holder bases are disclosed, never excluded; no default revenue floor or manager minimum. A 0 to 1 holder change counts. | `composer/screen-detail.js` (`rowQuality`, `reviewMatches`, `verifiedCount`) |
| Outlier-aware charts. The margin scale comes from verified rows; a review row is capped at the axis with an off-scale marker and its filed value. KPI and funnel show all qualifying and the verified subset ("6 of 90", "7 qualify; 1 pending data review"). | `dashboard/screen-charts.js`, `ScreenDashboard.jsx` |
| Facts-first Desk Summary. A screen-owned answer's headline, summary and takeaways come from the screen record (`screenDesk`); the model's text (which carried the false claims) is not shown. | `screen-charts.js` (`screenDesk`), `ResearchBoard.jsx` |
| Coverage scope. The 280 "unchecked" count was every listed company without an SEC industry code, across all industries. It is now reported as a classification backlog with that scope and no longer added to `unchecked`. | `composer/analytics-server.js` (`screenCoverage`, `boundedLine`), `evidence-contract.js` |
| Writer instruction. A computed two-quarter change is a measured change, never "a single observation" or "missing history", and never a sustained trend. | `insight/intent.js` |
| Layout. Margin bars 7 + manager changes 5, scatter 7 + funnel 5, full-width table, checks 6 + coverage 6, on a 12-column grid; a lone card takes the full row. KPI tiles are left-aligned. | `screen-dashboard.css`, `research-board.css` |
| Units. Every generic chart carries `unit`, `format` and `scale`, inferred from its metric and values when the payload has none; otherwise it is marked `unitUnknown`. | `dashboard/units.js` |

## Tests

- `npm run test:sonar-live-regression` (`scripts/check-sonar-live-regression.mjs`): the live run as a fixture (`live-semis-screen` in `dashboard/fixtures.js`) through ownership, the candidate pool, `composeDashboard` and validation. Asserts one composition, no unrelated cards, card order, evidence consistency, SMTK held for review, scale and units, KPI and funnel counts, the facts-first summary, the coverage scope, and that valuation and technical owners also suppress the legacy cards.
- `scripts/sonar-live-regression-browser.mjs`: Playwright against the dev QA page (`/dev/sonar-dashboards`, `SONAR_DEV_FIXTURES=1`) at 1440, 1280, 1024, 768, 390 and 320 px for the live screen, the Microsoft DCF, the NVIDIA technical and the Palantir government cases: no horizontal overflow, left-aligned KPIs, no empty evidence panel, exactly one screen dashboard, none of the unrelated titles or false sentences, and "Additional context" collapsed.

## Not done, stated plainly

- Verified on fixtures and a local render only. The live production response has not been re-run against this build.
- CRDO is missing from the screen because its CUSIP (G25457105) is unmapped in `sec_cusip_map`. The fix is `docs/sonar/sql/SQL_01_crdo_cusip_mapping.md`; it has not been applied.
- Government contracts, correlation and other families without a validated owner still use the legacy layout (the deliberate fallback). They need their own owner definition and live-run fixtures.
- Opened and closed manager counts were not captured from the live run, so the fixture's "Who added and who left" card shows its "not returned" note.
- The legacy Sources card can still list sources a second time on answers with no owner.

## Second live audit (Nov 30 2026, afternoon)

The second live capture of the semiconductor screen was compared with `01-screening.dc.html`
and with Codex's audit. Changes:

| Finding | Root cause | Fix |
|---|---|---|
| Follow-up cards white with near-invisible text; dim green figures | On a light-mode account the page is light and the Sonar run forces dark, but the forced-dark scope in `theme-variables.css` did not restate 48 colour tokens the light block overrides (`--surface-tinted`, `--emerald-text`, `--positive`, `--negative`, the chart palette, ...). They kept their light values on dark panels. | A scoped block (`body.light-mode .sdr-run.force-dark-theme`) restates those tokens with their dark values, only inside the Sonar run. Follow-up chips read from `--sonar-surface-2`. The browser check now measures computed contrast (4.5:1) on key text in both an app-dark and an app-light account. Without the fix it fails (follow-ups 1.03:1). |
| SEC XBRL missing from the source list | The registry was built from retrieval evidence only; the screen's own datasets lived in chart captions. | `screenSources()` registers SEC XBRL financial data and SEC Form 13F holdings as the answer's leading sources; duplicate generic 13F entries and the composer itself are not listed again; the "sources used" count reads the same registry. |
| Company column showed tickers | The screen had no names (13F detail rarely carries one). | Names from `company_industry.entity_name`, shown as plain names (`displayName`). The headline names the companies, as the benchmark does. |
| Empty space under "Who added and who left" and the funnel | Widths were paired, heights were not. | The flows chart takes the height of its row with a manager-count scale (as in the benchmark); the funnel spreads its steps over the card. |
| Scatter labels overlapped (CRDO, ADI) | Labels were always placed right of their dot. | Labels avoid other labels and other dots (right, left, then a line down). |
| 280-company caveat repeated three to four times | Each section wrote its own coverage text. | Stated once in full in Coverage and data gaps; Screen checks refer to it; the Desk Summary no longer repeats it; the universe note that duplicated the bounded line is removed server-side. |
| One explanation for every extreme margin | The review reason assumed income above revenue. | Reasons name the anomaly: income larger than revenue (above 100%) or a loss larger than revenue (below -100%). Both stay review triggers. |
| Freshness note between the answer and the charts | The memory note was a lead card. | For an owned answer it moves below the analysis, above the sources. |
| Follow-ups as large cards | Grid of tiles. | Compact chips, as in the benchmark. |

### CRDO reconciliation

The CUSIP fix (`SQL_01_crdo_cusip_mapping.md`) was applied at 2026-11-30 18:28 UTC
(`sec_cusip_map`, `G25457105 -> CRDO`, `source = manual`), which is why CRDO now appears.
The two sets of figures measure different things:

- **159 -> 170 (earlier):** every manager holding the CUSIP in each quarter, from the investigation before the mapping. Re-run today it reads **161 -> 172**, because more Q3 filings and amendments have loaded since then.
- **158 -> 164, +6 (live):** the screen's figure. It counts only managers that filed in *both* quarters, the comparable-filer rule shown in the Screen checks. Re-run today against `sec_13f_effective_filings` it gives 158 and 164 exactly.

The universe count also moved from 89 (benchmark) to 90 (live) as filed figures loaded. The
benchmark is a historical reference; production figures are not forced to match it.

### Not changed in this pass

- The Evidence and sources strip under the answer still counts evidence records by category (for example "Corporate filings 5"). The Desk Summary counts distinct sources. They measure different things and are labelled the same; they should be renamed or merged.
- The "Run deeper research" card in the left column showed no button in the capture. Not investigated.
- ScreenDashboard still lays out its own cards inside the composition. The parent composer does not measure them.

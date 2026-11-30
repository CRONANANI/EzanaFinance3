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

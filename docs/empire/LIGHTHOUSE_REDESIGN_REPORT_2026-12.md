# Global Empire Lighthouse redesign and Lobbying layout: report

26 December 2026

## A. Design references used

Political Tracker, Campaign Finance Records and Lobbying were read, not changed (Lobbying only as
asked). Reused: the shared dataset canvas and gutters, the page-published ticker, the frameless KPI
strip, text-only toggles, `EzDropdown`, `EzRadar`, `CountryFlag`, `HubQueryLink`, the EzanaQL bar and
its row actions. Bootstrap Icons only. No new dependency.

## B. Global Empire Lighthouse

| Before                                                  | After                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Gold bordered cards in a 1320px column                  | Flat cards on the shared 1600px canvas                                                       |
| Clipped strip under the ticker                          | Toolbar: back link, snapshot status, EzanaQL, share                                          |
| Country codes on the ranking axis, four bar colours     | Full names, flags, one colour plus gold for the second compared country, fixed 0 to 100 axis |
| Separate scorecard, composite and dimension walls       | One explorer (table, scorecards, strength matrix), 12 rows a page                            |
| World Bank and OECD moves ranked across units and years | Grouped by indicator; comparable year, latest available, or historical extremes              |
| Page height at 1440px: 10,206px                         | 6,279px                                                                                      |

Order: ticker, toolbar, five headline counts, search and filters, rankings and comparison, country
profile (when opened), explorer, dimensions, momentum, scale and debt charts, macro, geopolitical risk
and sanctions, connected datasets, EzanaQL, coverage and methodology. Old links with `?dim=`,
`?country=`, `?layers=` and `?scope=` still work; `?year=` is new.

## C. The clipped component

It was the old hero strip, `.er-hero`. Its link and badge were absolutely positioned, its title had
become screen-reader only, and a shared rule had set its top padding to zero. With nothing in flow and
`overflow: hidden`, it collapsed to a sliver that cut off its own content. It is removed, not hidden;
the link and status are in the toolbar. A test stops it returning.

## D. Scoring audit

See `POWER_SCORE_AUDIT_2026-12.md`. Published weights, normalization and scores are unchanged.

## E. Lobbying Activity

| Width      | Pulse tile before | After | Reduction |
| ---------- | ----------------- | ----- | --------- |
| 1920, 1440 | 158px             | 62px  | 61%       |
| 1280       | 174px             | 62px  | 64%       |
| 1024       | 158px / 118px     | 62px  | 61% / 48% |
| 768        | 174px / 118px     | 62px  | 64% / 48% |
| 390        | 158px / 118px     | 62px  | 61% / 48% |

All five measures and the spend note remain. The Pressure Map is full width, directly under Influence
Pulse, rendered once with one request. It used to load only when scrolled near, so narrow screens now
make that request on arrival because the map is near the top.

## F. Data integrity

- Four counts are kept apart: registered, with data, scored, ranked.
- "Only UN members are ranked" was wrong and is gone. The default ranks every eligible registered
  economy; the text now comes from the scope rules.
- Unranked countries show the real reason. "Indicators not loaded yet" is separate from "no data".
- A missing score is never drawn as zero; it is listed as not compared.
- Sanctions are ordered by OFAC's publication date, with Ezana's load date shown beside it.
- Changes between percentages are in percentage points.
- The ticker always shows the published snapshot, whatever the filters.

## G. Performance

- The browser makes no data request on arrival; everything arrives with the page.
- The page renders per request because the site layout reads request headers. Snapshot reads were
  repeated on every visit; they are now cached for an hour. Measured on the test database: 22 reads
  without the cache, 0 with it. Data loading: 807 ms cold, 4 to 5 ms warm.
- Data sent to the page: 384 kB before compression.

## H. Validation

- Empire 94 of 94 tests, Lobbying 23 of 23, plus help, API, sanctions, geopolitical risk, EzanaQL,
  security, em-dash and page-canvas suites. Lint, branding, accessibility, design-system and architecture
  gates pass.
- Already failing before this work, and not caused by it: `lint:css` (Echo home), `lint:type` (Sonar and
  others), one chart-axis check (Research portfolio). `test:reliability` could not run here fully: the
  sandbox database lacks the pgvector extension.
- Both pages were rendered at 1920, 1440, 1280, 1024, 768 and 390px. No page overflow at any width.
  Below 900px wide tables scroll sideways inside their own card.
- Dark mode: dataset pages are locked to light for visitors, so dark was checked by switching the theme
  by hand. In that forced state the shared green nav's links are dark; the nav was not touched.
- Limits: rendered against an export of production data, not production itself. The risk sparklines had
  only two months in that export, and the lobbying figures were samples.

## I. Repository

New: page sections in `src/app/datasets/global-empire-lighthouse/`, `lighthouse-model.js`,
`lighthouse.css`, `src/lib/empire/{dimension-labels,movers-model,page-data,shadow-composite}.js`,
`scripts/{check-empire-lighthouse,empire-shadow-composite}.mjs`, two documents in `docs/empire/`.
Changed: the page and its client, the public Empire store (labels, history), the scores API (labels),
three Lobbying files, help articles, tests. Removed: `empire-rankings.css`. No migration, no database
write, no permission change.

## J. Decisions for you

1. **Load the scoring indicators for all 219 economies?** Writes to production; every rank will move.
2. **Use the latest value within 5 years, instead of the snapshot year only?** Roughly halves rank
   swings. A new methodology version.
3. **Winsorized and log scaling, and like-for-like concepts?** Best judged after item 1.
4. **Add governance, reserve currency and finance dimensions?** Governance data is already loaded.

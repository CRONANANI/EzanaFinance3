# Consumer Spending Trends: U.S. Census retail sales integration

Dec 4 2026. Consumer Whispers, free dataset API integration #2.

## Where it lives

`/datasets/alternative?dataset=spending`, a second view of the existing Consumer Whispers
page. No new page or route. `/datasets/alternative` with no parameter still opens Search
Interest & Attention (Wikipedia) exactly as before. The **Consumer Spending Trends** menu
entry links to `?dataset=spending`; the **Search Interest & Attention** entry still links to
`/datasets/alternative`.

## Source selection

| Candidate                           | Tested URL                                                                                                                                               | Result                                                                                                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Census time-series API, MARTS       | `https://api.census.gov/data/timeseries/eits/marts?get=cell_value,data_type_code,time_slot_id,error_data,category_code,seasonally_adj&time=from+2026-01` | **Needs a key.** Keyless data queries return HTTP 302 to `https://api.census.gov/data/missing_key.html` (HTTP 200, `text/html`, "Missing Key"). Only metadata (`variables.json`) is keyless. Not used. |
| Census time-series API, MRTS        | `.../timeseries/eits/mrts?...`                                                                                                                           | Same redirect. Not used.                                                                                                                                                                               |
| Census machine-readable file, MARTS | `https://www.census.gov/econ_getzippedfile/?programCode=MARTS` (linked from `https://www.census.gov/econ_datasets/`)                                     | **Keyless.** HTTP 200, `application/octet-stream`, `Content-Disposition: inline; filename=MARTS-mf.zip`, 238 KB. Zip: `MARTS-mf.csv` (1.2 MB) and `README`. **Used.**                                  |
| Census machine-readable file, MRTS  | `https://www.census.gov/econ_getzippedfile/?programCode=MRTS`                                                                                            | Keyless, 740 KB zip, 4.0 MB CSV, 63 categories incl. sub-industries and inventories, but its latest month trails MARTS. Not used in this release.                                                      |
| FRED                                | n/a                                                                                                                                                      | API needs a key; not considered.                                                                                                                                                                       |

Production check: the macro-sync rotator downloaded and parsed the MARTS file on Vercel at
2026-12-04 18:17 UTC in about 4 seconds (no key, no error).

MARTS was chosen because it carries the most recent (advance) month, covers all twelve
priority categories with official codes, and is a single small file. Census data is public
domain.

## File format and fields

Sections, each a title line then a CSV header: `CATEGORIES` (cat_idx, cat_code, cat_desc,
cat_indent), `DATA TYPES` (SM = Sales - Monthly, unit `MLN$`; MPCSM = Sales - Monthly
Percent Change, `PCT`), `ERROR TYPES` (CVs, SEs), `GEO LEVELS` (US only), `TIME PERIODS`
(`Jan-1992`...), `NOTES`, `DATA UPDATED ON` (the release timestamp, e.g.
`Tuesday, 17-Nov-26 07:30:44 EST`), and `DATA` (per_idx, cat_idx, dt_idx, et_idx, geo_idx,
is_adj, val).

- Units: SM is millions of current dollars (nominal). The parser rejects any other unit.
- Seasonal adjustment: `is_adj` 1 (seasonally adjusted) or 0 (not adjusted). Kept separate.
- Missing values: `NA` (not available), `(S)` (suppressed) are skipped; `Z` (rounds to zero)
  is skipped and counted, never stored or shown as a level. Error-measure rows (et_idx > 0)
  are not stored.
- History: January 1992 to the latest month (October 2026 at the Nov 17 2026 release).
- Advance vs revised: the file's own note says the most recent month is an advance
  estimate, superseded in later months by revised estimates from the full survey. The page
  labels that month "advance estimate" from the file metadata.
- Release date: taken from `DATA UPDATED ON`, never from the retrieval time.

## Normalized storage (existing infrastructure, no new table)

Rows go into `public.macro_series_values` through the existing macro-sync engine
(`src/lib/macro-sync/engine.js`), the same table and engine every other official macro
source uses. Primary key `(source, series_key, period)`; RLS enabled; server-only reads.

| Column       | Value                                                                               |
| ------------ | ----------------------------------------------------------------------------------- |
| source       | `census-marts`                                                                      |
| series_key   | `MARTS.SM:{category code}:{SA\|NSA}` (e.g. `MARTS.SM:44X72:SA`)                     |
| country_iso3 | `USA`                                                                               |
| period       | `YYYY-MM`                                                                           |
| value        | sales, millions of USD                                                              |
| series_name  | `Retail sales: {Census description} (seasonally adjusted\|not seasonally adjusted)` |
| unit         | `USD millions (nominal)`                                                            |
| frequency    | `M`                                                                                 |
| dataset      | `MARTS`                                                                             |
| fetched_at   | retrieval time (engine)                                                             |

File metadata (release timestamp and date, advance month, notes, parse counts, retrieval
time) is stored in `public.dataset_snapshots` under `census:marts:meta`.

Loaded on Dec 4 2026: 17,556 observations, 42 series (21 categories, both adjustment
bases), 1992-01 to 2026-10, no nulls, no duplicates.

## Categories (official MARTS codes)

| Code  | Shown as                                | Market context (reference only)           |
| ----- | --------------------------------------- | ----------------------------------------- |
| 44X72 | Total retail and food services          | Broad consumer demand                     |
| 441   | Motor vehicles and parts dealers        | Consumer discretionary (autos)            |
| 442   | Furniture and home furnishings          | Consumer discretionary                    |
| 443   | Electronics and appliance stores        | Consumer discretionary                    |
| 444   | Building materials and garden equipment | Consumer discretionary (home improvement) |
| 445   | Food and beverage stores                | Consumer staples                          |
| 446   | Health and personal care stores         | Consumer staples (drug retail)            |
| 447   | Gasoline stations                       | Fuel retail                               |
| 448   | Clothing and accessories stores         | Consumer discretionary (apparel)          |
| 452   | General merchandise stores              | Consumer discretionary and staples        |
| 454   | Nonstore retailers                      | Consumer discretionary (e-commerce)       |
| 722   | Food services and drinking places       | Consumer discretionary (restaurants)      |

All 21 published categories are stored; the page shows these 12. The market context is a
reference to how the category is usually read, not a sector classification of the data, and
no tickers are assigned.

## Calculations (`src/lib/census-retail/metrics.js`)

On seasonally adjusted, nominal sales of one category:

- MoM: `(current / previous month - 1) * 100`
- YoY: `(current / same month a year earlier - 1) * 100`
- Three-month momentum: average of the latest three months against the average of the three
  before, as a % change (needs six consecutive months).

Any needed month missing gives `null` (shown as N/A); gaps are never filled. The tests check
that the computed MoM matches Census's own published monthly % change (MPCSM, in the same
file) to 0.1 point for every month of the fixture (more than 180 comparisons).

## Revisions

Each refresh upserts every month in the file, so a revised month replaces the earlier value
in place (same key, no duplicate). Earlier vintages are not kept; the page shows the latest
published value for every month and says so.

## Architecture and refresh

```
census.gov MARTS zip --(macro-sync rotator, hourly cron, adapter due once a day)-->
  src/lib/macro-sync/sources/census.js  (bounded download, src/lib/census-retail/marts.js parse)
    --> macro_series_values (upsert)  +  dataset_snapshots census:marts:meta
    --> revalidateTag('census-retail')
page /datasets/alternative?dataset=spending
  --> src/lib/census-retail/store.js (unstable_cache 1 h, tag census-retail; Supabase only)
  --> ConsumerSpendingClient (no provider requests from the browser)
```

- Download: 30 s timeout, one retry on timeout, 429 (honouring Retry-After up to 10 s) or
  5xx, which are marked retryable so the engine resumes and the rotator backs off. A redirect
  to an HTML page (e.g. `missing_key.html`) or an HTML body is an error. Zip and entry size
  limits (8 MB / 32 MB). A file with fewer than 5,000 sales observations is refused.
- A failed run throws before anything is written: the last good observations stay and the
  page keeps showing them.
- `refreshAfterDays: 1`: one 238 KB download a day; Census publishes MARTS once a month.
- Empty database (before the first run): the page says the data has not been loaded yet and
  shows no figures (verified in production before the first ingest).

## Page

Facts line (source, latest month and advance status, frequency, adjustment, release date,
coverage), four metrics (total sales, MoM, YoY, strongest category by YoY, each with its
months), the sales timeline (category picker, 1Y/3Y/5Y/All, gaps left as gaps, advance
month marked in the tooltip), the category table (latest sales, MoM, YoY, three-month
momentum, month; search and sorting; a row charts that category), category context
(factual notes and the market-context reference), YoY bars with a zero line (total shown as
the reference, categories without a comparable month listed), coverage and methodology with
links to the Census documentation.

The page title and description are kept for screen readers rather than shown, in line with
the other dataset pages' no-visible-title convention.

## Files

| File                                                      | Change                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/lib/census-retail/categories.js`                     | New. Browser-safe constants: categories, codes, units, docs links, series keys. |
| `src/lib/census-retail/marts.js`                          | New. Zip reader and MARTS file parser, rows for the engine.                     |
| `src/lib/census-retail/metrics.js`                        | New. MoM, YoY, momentum, gaps, summaries.                                       |
| `src/lib/census-retail/store.js`                          | New. Server-only cached read for the page.                                      |
| `src/lib/macro-sync/sources/census.js`                    | New. Engine adapter (download, validate, metadata).                             |
| `src/lib/macro-sync/index.js`                             | Registers `censusMarts` with the rotator.                                       |
| `src/app/datasets/alternative/page.js`                    | `?dataset=spending` view; attention stays the default.                          |
| `src/app/datasets/alternative/ConsumerSpendingClient.jsx` | New. The spending view.                                                         |
| `src/app/datasets/alternative/consumer-spending.css`      | New. `csp-` styles, tokens only.                                                |
| `src/lib/datasets/taxonomy.js`                            | Consumer Spending Trends: link to the view, live, source and description.       |
| `src/lib/sonar/sources/registry.js`                       | `alternative?dataset=spending` in `EXCLUDED` with its reason.                   |
| `src/lib/cron/dispatch-registry.js`                       | One-off first-ingest slot (added, then removed).                                |
| `scripts/check-consumer-spending.mjs`                     | New. 17 tests.                                                                  |
| `scripts/fixtures/census-marts-sample.csv`                | New. The real file, data rows trimmed.                                          |
| `docs/DATASETS_ROADMAP.md`                                | Status of the datasets made live in Dec 2026.                                   |

## Sonar

Not Sonar-accessible yet, by design. The rows are in `macro_series_values`, so the
`macro_series_latest` view Sonar reads includes them, but the Sonar macro catalogue
(`src/lib/sonar/macro/catalog.js`) only cites series families it can name, and it has no
retail-sales family. Adding one (cues, naming, period and unit statements, evaluation cases)
is a separate Sonar change; the dataset is listed in `EXCLUDED` with that reason.

## Testing

- `scripts/check-consumer-spending.mjs`: 17 pass. Real-file parsing (categories, unit,
  release date, latest month, notes), category code mapping, SA/NSA separation, NA/(S)/Z,
  invalid periods and duplicates, unit change, missing section, HTML instead of CSV, zip
  reading with size limits and truncation, MoM reconciled with Census MPCSM, YoY and
  momentum on the real total, missing comparison months, empty data, download success,
  redirect to the missing-key page, HTML body, 401, 429 retry, 5xx, timeout, size limit,
  the minimum-size guard, the engine writing each observation once, a revision overwriting in
  place, and failed runs (503, HTML, changed unit) leaving stored data untouched.
- Existing suites: macro-sync, Sonar macro, macro fresh data, macro rank, Sonar dataset
  coverage, datasets-Sonar, cron dispatch and every taxonomy check pass. Branding guard,
  ESLint and dependency-cruiser clean.

### Production validation (ezana.world, Dec 4 2026)

- Empty state before the first ingest: honest message, no figures.
- First ingest by the hourly rotator at 18:17 UTC: 17,556 rows, release Nov 17 2026, latest
  month October 2026 (advance).
- Stored values match the Census file (e.g. total SA Oct 2026 748,220; Sep 2026 746,637;
  Oct 2025 700,427; Jan 1992 159,177; nonstore Oct 2026 128,232).
- Page figures match SQL on the stored rows: total $748.2B, MoM +0.2% (0.21), YoY +6.8%
  (6.82), strongest YoY gasoline stations +30.3% (68,608 vs 52,637), nonstore +11.8%.
- Ranges (1Y Nov 2025 to Oct 2026, 5Y from Nov 2021, All from Jan 1992), category picker,
  table row selection, sorting, search, and the menu link all work. No browser request to
  census.gov.
- Search Interest & Attention unchanged at `/datasets/alternative` (25 companies).
- Responsive (measured): 1440, 1024, 768 and 390 px with no page overflow; the narrow-screen
  label column for the YoY bars was added after the 390 px check, and 320 px was checked after
  that deploy.
- Visual QA: screenshots could not be captured (the browser window on the verifying machine
  was covered, so the screenshot tool timed out); layout was verified by measurement only.

## Known limitations

Source:

- Survey estimates of business sales, not transactions; nominal dollars; retail and food
  services only, not total consumption. The latest month is an advance estimate.
- MARTS has no state or metro detail.

Engineering (not done here):

- Revision history is not kept (latest value per month only).
- Unadjusted series are stored but not charted.
- MRTS sub-industries and inventories are not loaded.
- No Sonar macro family yet.

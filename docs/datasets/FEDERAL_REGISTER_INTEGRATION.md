# Federal Register integration: Government Agency Rulings & Decisions

Dec 4 2026. Regulatory Winds, free dataset API integration #1.

## Page updated

`/datasets/agency-rulings` (existing page; no new page, dimension or Supabase table). The
preview (`DatasetPreviewPage slug="agency-rulings"`, labelled sample rows) is replaced by
real Federal Register documents.

## API

|                |                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------- |
| Endpoint       | `GET https://www.federalregister.gov/api/v1/documents.json`                                   |
| Authentication | None. No key, token or environment variable.                                                  |
| Called from    | The server only (`src/lib/federal-register/source.js`). The browser never calls the provider. |

### Query parameters (verified against the live API, Dec 4 2026)

| Parameter                           | Value                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `per_page`                          | `1000` (the API maximum)                                                                                                                         |
| `page`                              | 1 to 3 (bounded)                                                                                                                                 |
| `order`                             | `newest`                                                                                                                                         |
| `conditions[publication_date][gte]` | today minus 60 days (UTC)                                                                                                                        |
| `conditions[type][]`                | `RULE`, `PRORULE`, `NOTICE` (or `RULE`, `PRORULE` for the rules-only group)                                                                      |
| `conditions[agencies][]`            | the tracked agency slugs (27; see `AGENCIES` in `normalize.js`)                                                                                  |
| `fields[]`                          | `document_number, title, abstract, agencies, type, action, publication_date, effective_on, comments_close_on, docket_ids, html_url, significant` |

Two queries per refresh:

1. **all-types**: 20 agencies, rules, proposed rules and notices.
2. **rules-only**: SEC, FERC, Department of Energy, NRC, FAA, FMCSA, FRA. Their notices
   are mostly routine filings (in the 30 days to Dec 4: SEC 228 notices against 4 rules and
   proposed rules; FERC 130; DOE 151), which would bury everything else.

### Source response verification (live, Dec 4 2026)

- HTTP 200, no key. `Cache-Control: no-store` from the provider; no rate-limit headers.
- Response: `{ description, count, total_pages, next_page_url, results: [...] }`.
- An empty window returns `{ description, count: 0 }` with **no** `results` array; handled as
  an empty dataset. An invalid agency slug returns HTTP 400 `{ errors: { agencies } }`;
  handled as an error.
- 60-day window: group 1 returned 604 of 604 (1 page), group 2 208 of 208 (1 page);
  812 unique documents, 0 duplicates. Types: 239 rules, 188 proposed rules, 385 notices.
  540 had no `effective_on`.
- Every `html_url` matched `https://www.federalregister.gov/documents/YYYY/MM/DD/<number>/<slug>`.
- Multi-agency documents carry the parent department and the sub-agency
  (`Health and Human Services Department` + `Food and Drug Administration`).
- Quirk found: some **proposed rules** carry `effective_on` equal to the publication date
  (SEC 2026-23951). The page never shows an effective date for a proposed rule.
- A real-response fixture is kept at `scripts/fixtures/federal-register-sample.json`.

## Normalized contract

`normalizeDocument()` in `src/lib/federal-register/normalize.js`:

```js
{
  id,               // official document number (stable identifier)
  title,
  abstract,         // the source abstract, or null (never generated)
  action,           // the source action line ("Final rule.", "Proposed rule."), or null
  agencyNames: [],  // every agency, in source order
  agencySlugs: [],
  primaryAgency,    // the tracked sub-agency when there is one
  documentType,     // 'RULE' | 'PRORULE' | 'NOTICE'
  publicationDate,  // YYYY-MM-DD, validated; a document without one is dropped
  effectiveDate,    // rules only; null when not stated
  commentsCloseOn,  // rules and proposed rules; null when not stated
  docketIds: [],
  significant,      // true | false | null as supplied
  sectors: [],      // finance | healthcare | technology | energy | industrials
  relevanceReason: [{ sector, basis: 'agency' | 'keyword', detail }],
  officialUrl,      // validated html_url, else https://www.federalregister.gov/d/<number>, else null
  source: 'Federal Register'
}
```

Missing values stay `null` or `[]`. Dates are never defaulted to today. No tickers or
company associations are assigned.

## Filtering and classification

1. **Agency (primary, official metadata).** Each tracked agency maps to one or more sectors:
   - Financial services: SEC, CFTC, Federal Reserve, OCC, FDIC, CFPB, FinCEN, NCUA, FHFA.
   - Healthcare: FDA, CMS.
   - Technology: FCC, BIS (export controls), NTIA, NIST, FTC.
   - Energy: EPA, FERC, Department of Energy, NRC, BOEM, PHMSA (also industrials).
   - Industrials & transportation: FAA, FMCSA, FRA, NHTSA, Surface Transportation Board, PHMSA.

   Reason recorded: `Published by <agency>`.

2. **Keywords (secondary).** Specific phrases in the title or abstract can add a sector
   (for example "semiconductors", "natural gas", "bank holding company", "medical device",
   "railroad"). Reason recorded: `Mentions "<phrase>" in the <title|abstract>`.
3. **Administrative notices excluded and counted:** titles matching Paperwork Reduction Act
   collections, meeting and Sunshine Act notices, Privacy Act systems of records, advisory
   committees and nominations. In the Dec 4 window this was 183 of 385 notices (185 at the
   first production load). The page states the number excluded.
4. Documents are deduplicated by document number across the two queries.

A sector tag means the document concerns that part of the market. It does not mean an
effect on any particular company.

## Caching

- The whole normalized dataset is cached with `unstable_cache` for **30 minutes**
  (`revalidate: 1800`, tag `federal-register`). Page views and filter changes never call the
  provider; filtering, sorting and search run in the browser on the loaded rows.
- The page payload omits abstracts. `GET /api/datasets/agency-rulings/:id` returns one
  document's abstract and reasons from the same cache (rate-limited, id validated,
  `s-maxage=900`).
- Each upstream request has a 15 s timeout and one retry on timeout, 429 (honouring
  `Retry-After`, capped at 5 s) or 5xx. Invalid JSON and unexpected schemas are errors.
- If a refresh fails after a good load, the last good dataset keeps being served. A first
  load that fails shows an error state; no preview or invented rows are ever shown.
- Normalized dataset size is well under the 2 MB data-cache item limit (about 627 documents);
  no size warnings in the production logs.

## Files changed

| File                                                      | Change                                                                                             |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/lib/federal-register/normalize.js`                   | New. Contract, classification, exclusions, dataset builder.                                        |
| `src/lib/federal-register/source.js`                      | New. Bounded fetch, retries, schema checks, cache.                                                 |
| `src/app/datasets/agency-rulings/page.js`                 | Reads the cached dataset instead of the preview.                                                   |
| `src/app/datasets/agency-rulings/AgencyRulingsClient.jsx` | New. The page UI.                                                                                  |
| `src/app/datasets/agency-rulings/agency-rulings.css`      | New. `far-` styles, tokens only.                                                                   |
| `src/app/api/datasets/agency-rulings/[id]/route.js`       | New. Abstract on demand from the cache.                                                            |
| `scripts/check-federal-register.mjs`                      | New. 15 tests.                                                                                     |
| `scripts/fixtures/federal-register-sample.json`           | New. Real API responses.                                                                           |
| `src/lib/datasets/taxonomy.js`                            | Agency Rulings `live: true`, source and description; Regulatory Winds blurb.                       |
| `src/lib/sonar/sources/registry.js`                       | `agency-rulings` in `EXCLUDED` with its reason.                                                    |
| `src/app/datasets/sonar/derive.js`                        | Retired the regulatory "on the roadmap" override (its guard required it once a dataset went live). |

## Page

- KPI strip: documents loaded, rules, proposed rules, notices (labelled as counts for the
  loaded window, not Federal Register totals).
- Regulatory developments table: title and action line, agency, type, sectors, published,
  effective (rules only), source link. Search (title, agency, docket, document number),
  sector, agency, type and date-range filters, sorting, 50 rows at a time.
- Detail panel: official title, action, agencies, publication, effective and comment dates,
  document number, docket, significance when marked, the source abstract, why it is in the
  dataset, link to the official record. Proposed rules carry a "not in force" note.
- Regulatory activity over time: one stacked bar per publication day, by type or sector;
  days with no issue are not drawn; the sector view says it counts tags.
- Sector exposure: unique documents and total sector tags stated separately; selecting a
  sector filters the table.
- Coverage and methodology, and the source footer.

## Data coverage (production, Dec 4 2026 15:18 UTC)

627 documents published Oct 5 to Dec 4 2026: 239 rules, 188 proposed rules, 200 notices.
Sector tags: financial services 103, healthcare 108, technology 58, energy 147,
industrials & transportation 233. Window complete (every reported document loaded).

## Testing

- `scripts/check-federal-register.mjs`: 15 pass. Covers normalization on real responses,
  null effective dates, proposed rules without effective dates, multi-agency handling,
  keyword reasons, invalid dates and types, URL validation, administrative exclusion,
  deduplication, query parameters (no key), bounded pagination with a capped window
  reported, 429 retry, 5xx failure, invalid JSON, unexpected schema, empty window, and that
  the page uses no preview samples and the client makes no provider requests.
- Taxonomy, Sonar coverage, datasets-Sonar and cron checks pass; branding guard clean;
  ESLint and dependency-cruiser clean on the new files.
- Production (ezana.world, deployment of `50c64c7a`), checked with real data:
  type filter (188 proposed rules, none with an effective date), sector filter
  (healthcare 108), agency filter (SEC: rules and proposed rules only), search (the
  consolidated audit trail proposal), date range (November: 309), sorting both ways, the
  detail panel (abstract loaded, proposal note, official link), the document API
  (200 / 400 on a bad id / 404 on an unknown one), official links resolve, all 50 visible
  links on federalregister.gov, last refresh time unchanged across reloads (cache).
- Responsive (production, measured): 1440, 1280, 1024, 768, 390 and 320 px all have no
  horizontal page overflow. The detail panel sits beside the table at 1280 and above and
  above it below that; the table scrolls inside its own container; the stats become a
  2 by 2 grid on phones.
- Screenshots: not captured. The browser pane on the verifying machine was covered by
  another window, so the screenshot tool timed out; layout was verified by measurement.

## Known limitations

- Coverage is what the Federal Register publishes. Many FDA product approvals, enforcement
  actions and investigations never appear there; the page says so.
- Classification is by agency plus a short keyword list; a document can concern a sector
  without matching, and the keywords can occasionally tag a document loosely. Every tag
  shows its reason.
- Notices from the SEC, FERC, DOE, NRC, FAA, FMCSA and FRA are not loaded.
- 60-day window, read live (no Supabase history). Longer history would need persistence.
- Not yet a Sonar source: listed in `EXCLUDED` until an adapter exists.

## Commits and deployment

- `50c64c7a`: the page, provider module, API route and tests. Deployed to production and
  verified against live data on ezana.world.
- The follow-up commit containing this document switches the taxonomy entry to live and
  adds the Sonar exclusion.

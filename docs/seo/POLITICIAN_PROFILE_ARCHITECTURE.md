# Politician profile architecture

## Routes

| Route                    | File                                     | Notes                                                                                                                                                                    |
| ------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/politicians/[slug]`    | `src/app/politicians/[slug]/page.js`     | Server component. 200 for a known member, 404 for an unknown slug, 308 from a bioguide id (`/politicians/p000197`) or a mixed-case slug to the canonical lowercase slug. |
| `/politicians`           | `src/app/politicians/page.js`            | Directory of indexable members (House and Senate tables).                                                                                                                |
| `/politicians/[slug]/og` | `src/app/politicians/[slug]/og/route.js` | 1200×630 social image from the same cached profile.                                                                                                                      |

Not under any protected prefix, so anonymous requests render; robots.txt does
not disallow them. `/inside-the-capitol` stays signed in.

## Identity and slugs

`buildSlugMap` (`src/lib/politicians/public-profile.js`) builds one canonical
slug per bioguide id from `congress_members.full_name`:

- `nancy-pelosi` for a unique name;
- `mike-rogers-al` / `mike-rogers-mi` when two members share a name (the bare
  name resolves to nobody);
- `name-state-bioguide` if two share name and state.

Former members are in the table (`in_office = false`) and get profiles marked
"(former member)". The display name is never the identity: the slug maps to a
bioguide id, and every query runs on the id. A name change changes the slug;
the bioguide redirect always reaches the current one. Unknown slugs 404; no
profile is invented.

## Data flow

`src/lib/politicians/public-profile-store.js` (server only), each read wrapped
in `unstable_cache` with tag `politician-profiles`:

| Function                            | Reads                                                                                                                                                                                          | TTL |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| `getMembers` / `getSlugIndex`       | `congress_members` (paged, ≤5,000)                                                                                                                                                             | 6 h |
| `getIndexableMembers`               | `politician_rankings` RPC over all disclosures, filtered by `passesIndexGate`                                                                                                                  | 1 h |
| `getProfile(bioguide)`              | member row; `congress_trades` (≤6,000 rows); filing dates from `house_disclosure_filings` / `senate_disclosure_filings` by URL; asset codes from `house_trades` by report id; committee roster | 1 h |
| `getFreshness`                      | last `ingest-congress-trades` run; newest House PTR in the index                                                                                                                               | 1 h |
| `getConnections(tickers, fy, year)` | contract rollup (bounded `ilike` per mapped ticker), lobbying reports for verified ticker clients                                                                                              | 6 h |
| `getLastChanged`                    | newest `created_at` per indexable member, for the sitemap                                                                                                                                      | 6 h |

`/api/cron/ingest-congress-trades` calls `revalidateTag('politician-profiles')`
after each run, so profiles and sitemap dates follow new disclosures.

The service client is used because the tables are closed to the anonymous
role (as for the tracker). Only public disclosure fields are returned; no
credentials or private tables reach the page.

## Rendering

- All headings, figures, tables, links and FAQ answers are server HTML. No
  client component on the page; charts are server SVG with hidden text
  tables. Works with JavaScript off.
- Filters (`side`, `owner`, `ticker`, `options`), sorting (`sort`, `dir`) and
  pages (`page`, 200 rows per page) are plain links. Pelosi fits on one page.
- Filtered or re-sorted views: `noindex, follow`, canonical to the base
  profile. Page 2+ of the unfiltered table: self canonical with `?page=`.
- Errors reading the database throw (a 500) rather than serving an empty 200.

## Indexability threshold

`passesIndexGate`: at least 12 disclosures and 3 distinct securities on file
(the RPC's per-member counts). 187 of 650 ranked members pass today. The
sitemap and the page use the same `getIndexableMembers()` set, so no sitemap
URL is noindex. Members below the threshold, or with no disclosures, still
render (200) for readers but are `noindex, follow`.

## Model rules (`public-profile.js`)

- Ranges stay ranges (`rangeLabel`); amounts under $1,001 are flagged "check
  filing".
- Filing date, notification date and transaction date are separate fields;
  delay = filing − transaction.
- Owner from the filing code (or recovered from the parsed name); otherwise
  "Not stated".
- Asset type from the filing's code only; options rows are those coded OP.
- Duplicates across reports merge to the earliest filing; identical lines in
  one report stay.

## Deferred

- Politician–ticker pages (`/politicians/nancy-pelosi/nvda`): NVDA has 15
  Pelosi rows (6 option lines). A separate page would need original analysis
  (price context around filing dates, option details from the PDFs) to be
  more than a filtered table, which the profile already offers through
  `?ticker=NVDA` (noindex). Not built.
- Forward returns: needs a price table and an options-aware method; omitted
  and explained on the page.
- Senate asset codes (only House lines carry `asset_type`).
- Option details (strike, expiry) are in the PDF description line, which the
  parser does not keep.

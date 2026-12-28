# SEO measurement plan

No Search Console or analytics data was available from this session; nothing
here reports traffic or rankings.

## Setup (owner)

1. Search Console: confirm the ezana.world property (Domain property by DNS
   TXT, or the HTML tag via `GOOGLE_SITE_VERIFICATION`, already supported in
   `src/app/layout.js`).
2. Submit `https://ezana.world/sitemap.xml`.
3. URL Inspection on `https://ezana.world/politicians/nancy-pelosi`: check
   "URL is available to Google", the rendered HTML includes the disclosure
   table, and the canonical Google selected matches ours. Request indexing.
4. Inspect `/politicians` and two other profiles the same way.
5. Rich Results Test on the Pelosi URL (breadcrumbs); Schema.org validator
   for the full graph.

## Weekly report (same structure each week)

| Section         | Source                                        | Fields                                                             |
| --------------- | --------------------------------------------- | ------------------------------------------------------------------ |
| Indexing        | GSC Pages report, filtered to `/politicians/` | submitted, indexed, crawled not indexed, reasons                   |
| Queries         | GSC Performance, query filter                 | impressions, clicks, CTR, average position for the query set below |
| Pages           | GSC Performance, page filter `/politicians/`  | same metrics per page                                              |
| Core Web Vitals | GSC CWV report and Vercel Speed Insights      | LCP, CLS, INP for `/politicians/*`                                 |
| Freshness       | `ingest_runs`, newest House index filing      | days since last ingest; index lag                                  |

Query set: nancy pelosi trades · nancy pelosi stock trades · nancy pelosi
stock portfolio · nancy pelosi latest trades · pelosi nvidia trades · pelosi
congressional disclosures · paul pelosi stock options.

Record numbers as observed with the date range; compare week over week;
expand the query set to other members once the Pelosi page is indexed.

## Signals to act on

- Crawled not indexed on profiles → strengthen unique content or raise the
  threshold.
- Canonical mismatch → check filtered URLs are not linked as primary.
- High impressions, low CTR on the Pelosi page → revise the description
  (keep it factual; no dates that are not in the data).

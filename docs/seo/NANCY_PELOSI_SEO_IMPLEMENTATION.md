# Nancy Pelosi profile: implementation

URL: https://ezana.world/politicians/nancy-pelosi (bioguide P000197)

## Content (from production data, Dec 7 2026)

- 198 rows on file → 189 transactions after merging 9 re-reported ones.
- Coverage: transactions Nov 5 2014 to Oct 7 2026; reports filed Jan 12 2015
  to Nov 9 2026; 63 reports; 49 distinct securities.
- 121 purchases, 66 sales (34 partial), 2 exchanges; 52 option lines (filing
  code OP); 35 rows without a readable asset code.
- Owner: spouse 170, joint 2, not stated 17.
- Median filing delay: 25 days across 189 dated rows.
- Most disclosed: AAPL 30, NVDA 15, V 12, AMZN 10, DIS 9, GOOGL 8, MSFT 8.
- Latest report on file: Nov 9 2026 (WBD sale, transaction Oct 7 2026); newest
  report in the House Clerk index held: Aug 21 2026.

## Sections

A research header (H1 "Nancy Pelosi Stock Trades & Congressional
Disclosures", office, party, coverage, latest report with PDF link, latest
transaction, source, records last checked, spouse note) · B overview strip ·
C disclosure table (traded, filed, security, asset type, transaction, owner,
disclosed value, delay, filing PDF) with text filters · D most disclosed
securities, transactions by year, rows by value range · E federal contracts
(FY2025) and lobbying reports (2025) for the most disclosed companies, with
provenance and a no-inference statement; committee assignments · F why no
return figure · G six questions answered from the data and official sources ·
H related research and other member profiles.

Paul Pelosi is never named as the trader: the page states what share of rows
name the spouse and that a disclosure does not mean the member placed the trade.

The page opens with a heading and a one-line summary, an exception to the
branding guide's "no header block" rule, because a public research page needs
a visible H1 that names its subject.

## Metadata

- Title: "Nancy Pelosi Stock Trades & Congressional Disclosures | Ezana"
  (stable; no month or year).
- Description: counts and year span from the data, plus "Latest report on file:
  Nov 9, 2026" only when a dated report exists.
- Canonical `https://ezana.world/politicians/nancy-pelosi`; `index, follow`;
  Open Graph `profile` and Twitter large card with `/politicians/nancy-pelosi/og`.

## Structured data

`@graph` with `WebPage` (dateModified = last record change), `BreadcrumbList`
(Home › Politicians › Nancy Pelosi), `Person` (name, given/family name, job
title from the member row, sameAs the Bioguide entry) and `Dataset` (temporal
coverage = first to last transaction, variables measured). No `FAQPage`. All
values are shown on the page. Validate after deploy with Google's Rich Results
Test and the Schema.org validator (not reachable from this session).

## Verification

- Rendered from the real Pelosi rows (fixture exported from production) in
  dark and light at 1440px and at 390px: `docs/seo/screens/`.
- `npm run test:politician-profiles`: 14 tests on the real records.
- Anonymous production fetch after deploy: see the final report in the commit
  conversation.

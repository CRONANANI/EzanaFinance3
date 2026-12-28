# Congressional trading SEO audit (Dec 7 2026)

Target query: "Nancy Pelosi trades". This audit covers what existed before the
public profile work and what was found in the data.

## 1. Existing routes

| Route                                           | Auth                                                                                                                                         | What Googlebot gets                                                                                                                                                                                | Verdict                                                                                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/inside-the-capitol/[slug]`                    | Signed in (`/inside-the-capitol` is in `USER_DASHBOARD_ROUTES`; middleware sends anonymous visitors to sign-in) and `Disallow` in robots.txt | A redirect to sign-in                                                                                                                                                                              | Not indexable. The page is also a client component with hardcoded performance chart paths, so it was not a candidate to open up. Left protected. |
| `/inside-the-capitol`                           | Signed in, disallowed                                                                                                                        | Redirect                                                                                                                                                                                           | Same.                                                                                                                                            |
| `/datasets/politician-tracker`                  | Public, in the sitemap                                                                                                                       | Title "Politician tracker \| Ezana", canonical `/datasets/politician-tracker`. The ranking table is client-rendered: the anonymous HTML (fetched Dec 7) had ten empty rows and "Loading dataset…". | Indexable but thin in HTML.                                                                                                                      |
| `/datasets/politician-tracker?member=P000197`   | Public                                                                                                                                       | Same HTML; the member panel is client-only; canonical drops `?member=` (root layout rule)                                                                                                          | Correctly consolidated to the tracker. No Pelosi content in HTML.                                                                                |
| `/datasets/government/contracts/dossier/[slug]` | Public route, but its payload is invented (`contractor-mock.js`) and gated to admin/demo                                                     | Not-connected state                                                                                                                                                                                | Not linked from the new pages.                                                                                                                   |

No public URL carried Nancy Pelosi's trades in server HTML before this change.

## 2. Robots, sitemap, metadata

- robots.txt (`src/app/robots.js`) disallows `/api/` and every signed-in prefix; nothing blocked `/politicians` (new).
- The sitemap listed `/datasets/politician-tracker` but no member pages.
- The root layout gives every page a self-referencing canonical with the query string dropped. The new pages set their own.
- Sitemap entries elsewhere use `lastModified: now`; the new member entries use the date the member's records last changed.

## 3. Data (production, Dec 7 2026)

- Tables: `congress_members` (1,147 rows, 539 in office), `congress_trades` (56,614 rows: House Clerk 52,081, Senate eFD 1,946, a commercial feed 2,587). Written by the daily cron `/api/cron/ingest-congress-trades`; the last successful run is logged in `ingest_runs` (Dec 7 06:46 UTC).
- Members are keyed by bioguide id. Two names are shared by two members (Robert Menendez, Mike Rogers).
- Nancy Pelosi (P000197): 198 rows, Nov 5 2014 to Oct 7 2026, 36 tickers, every row has a source PDF on disclosures-clerk.house.gov.

### Problems found and how the profile handles them

| Problem                                                                                    | Evidence                                                                                                                                                                | Handling                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `disclosure_date` on House rows is the report's **notification** date, not the filing date | Dec 30 2025 trades show disclosure Dec 30 2025, but they are in report 20033725 filed Jan 23 2026                                                                       | The real filing date is joined from `house_disclosure_filings.filing_date` by PDF URL (Senate: `senate_disclosure_filings`). Delay is computed from that.                                                                                                            |
| Duplicate ingestion of re-filed reports                                                    | Jan 21 2022 AAPL/AXP/DIS/PYPL and Jan 27 AB appear in 20020515 and again in 20020561 with the owner left inside the asset name ("2000090456 SP Apple Inc.")             | Names are cleaned and the owner recovered; same date, security, type, range and owner across two reports is one transaction, the earliest filing kept, the later report noted. Identical lines inside one report stay separate. Pelosi: 198 rows → 189 transactions. |
| Parser noise in names                                                                      | "Tempus AI, Inc. - Class A Common ID Owner Asset Transaction Date Notification Amount Cap. Type Date Gains > ? Stock"                                                   | Header text stripped.                                                                                                                                                                                                                                                |
| Owner missing on 2014 to 2016 rows                                                         | 17 rows with no owner code                                                                                                                                              | Shown as "Not stated"; never assumed to be the member.                                                                                                                                                                                                               |
| Options not distinguishable in `congress_trades`                                           | Asset names read "Common Stock" for option lines                                                                                                                        | The filing's own asset code is joined from `house_trades.asset_type` (`[OP]`, `[ST]`, …). 52 Pelosi rows carry OP. Rows with no code are "Not classified".                                                                                                           |
| Odd amounts                                                                                | $1, $9 and $15 values (an exchange and unreadable bands)                                                                                                                | Shown as "$15 (check filing)", grouped as "Other amounts" in the range chart.                                                                                                                                                                                        |
| House Clerk index lag                                                                      | The newest PTR in `house_disclosure_filings` is dated Sep 24 2026; Pelosi's Oct 2 and Nov 9 reports arrive through the feed, still linking the official PDF             | The page names those rows as feed rows and the FAQ states the newest report in the Clerk index separately. **Follow-up: check why the House index sync stopped adding filings after Sep 24 (`sync-house-bq` runs show failures).**                                   |
| Committee roster                                                                           | Pelosi has no rows in `congress_committee_members`                                                                                                                      | The page says no current assignments are listed in the roster.                                                                                                                                                                                                       |
| Contract rollup                                                                            | `gov_contract_recipient_rollup` holds the top 1,000 recipients per FY, last synced Jul 25 2026; `getContractorExposure` reads it with the anon client, which RLS denies | The profile reads it with the server client and uses the latest fiscal year synced after it closed (FY2025 today), labelled as top-1,000 only.                                                                                                                       |

### Licensing

House and Senate periodic transaction reports are public records published by
the Clerk and the Secretary of the Senate; the page links each original. The
commercial feed rows are shown as rows, linked to the official PDF, without the
vendor's name. Contracts come from USAspending.gov (public) and lobbying from
the Senate LDA API (public).

### Organic traffic

Search Console access is not available from this session; no traffic figures
are claimed. See SEO_MEASUREMENT_PLAN.md.

## 4. Priorities (done in this change unless noted)

1. Public server-rendered profile at `/politicians/[slug]` (done).
2. Real filing dates, dedupe, owner and options handling (done, in the read layer).
3. Sitemap and robots for quality-gated profiles (done).
4. Internal links from the tracker (done).
5. House index sync stall (open, see above).
6. Forward-return methodology (deferred; see the architecture doc).

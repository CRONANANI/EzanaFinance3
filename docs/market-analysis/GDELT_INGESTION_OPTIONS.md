# GDELT Ingestion Options: Evaluation and Recommendation

Review of the city news GDELT integration at commit `1f3ae7e`, Dec 4 2026. Nothing was provisioned and no code changed. Every figure below was measured on Dec 4 2026, against production or GDELT's live servers.

## Summary

- **Recommended primary source:** GDELT's raw 15-minute GKG files, fetched by the existing Vercel cron.
  - One real file (18:00 UTC) held 1,402 English articles. All had a headline and 65% had a precise publication time.
  - The unchanged production classifier placed 17 of them under map cities.
  - Classifying the whole file took under a second.
  - The files come from GDELT's static download server, not the throttled search API (DOC API).
  - The download hasn't yet been tried from Vercel's network. The first production run is the test.
- **The DOC API is no longer at zero, but it isn't reliable.**
  - Two runs since 17:29 UTC got through (132 and 24 articles).
  - 8 GDELT articles are now stored. One is city-specific: "Delta Singapore return raises premium threat to Singapore Airlines" (CNBC).
  - The drawer's production data endpoint serves that story in Singapore's City section.
  - I could not sign in, so it is not yet confirmed on the authenticated page.
- **Macro-sync** uses the same DOC API, so it competes for the same per-address limit, but it was idle all day, so it didn't cause today's throttling.
- **Why 15 articles placed nothing:** chance, given how few were returned, plus filtering that is meant to happen. The evidence rules are not too strict. Section 5 has the detail.
- **Cloud Run with a fixed outbound address** would work for about $4 to $8 a month. It is no longer the first step.

## 1. GDELT's raw 15-minute files

### What exists (checked on data.gdeltproject.org)

`/gdeltv2/lastupdate.txt` lists the newest three files every 15 minutes, each with its size and MD5 checksum. At 18:00 UTC:

| File                                    | Zipped   | Contents                                                |
| --------------------------------------- | -------- | ------------------------------------------------------- |
| `20261204180000.export.CSV.zip`         | 77 KB    | Events (who did what to whom, CAMEO codes)              |
| `20261204180000.mentions.CSV.zip`       | 127 KB   | Article mentions of events                              |
| `20261204180000.gkg.csv.zip`            | 5.8 MB   | **Global Knowledge Graph: one row per English article** |
| `…translation.gkg.csv.zip` (other list) | 10–13 MB | The same for machine-translated non-English articles    |

- **Access:** none needed. No key and no sign-up. HTTPS works. GDELT's terms require attribution, which the drawer already gives.
- **Rate limit:** none documented for these files. The 5-second limit applies to `api.gdeltproject.org`, which is a different service.
- **Recent files are always available.** Sizes over the day ranged from 3.8 to 7.3 MB zipped.

### GKG 2.1 format: one real file

Real-file numbers come from parsing the 18:00 UTC file in a browser.

| Property                                             | Measured                                                                                                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rows (articles)                                      | 1,402, every row with 27 tab-separated columns                                                                                                      |
| Unzipped size                                        | 17.7 MB                                                                                                                                             |
| Headline (`<PAGE_TITLE>` in the extras column)       | 1,402 of 1,402 (100%), with HTML entities to decode                                                                                                 |
| Publication time (`<PAGE_PRECISEPUBTIMESTAMP>`, UTC) | 905 of 1,402 (65%). The DOC API never gives a publication time, only when GDELT saw the article.                                                    |
| Share image                                          | 1,243 rows. Not used, because image rights are not assumed.                                                                                         |
| Also included                                        | Canonical URL, publisher domain, themes (e.g. `ECON_STOCKMARKET`, `ECON_CENTRALBANK`), geocoded locations down to city, organisations, people, tone |
| Not included                                         | Article description or body text. Neither has the DOC API.                                                                                          |

### Does it carry what the city classifier needs?

The classifier works from the headline, an optional description and the publisher. The DOC API gives headline, URL, domain, language and first-seen time. The GKG file gives all of those except language (it is English by definition), and adds publication time and GDELT's own location and organisation tags. **For the current classifier it is a superset of the DOC API.** No classifier change is needed.

### Is it relevant to financial-city news? (production classifier on real data)

I ran the 18:00 UTC file through the production `normalizeGdelt` → `dedupeArticles` → `classifyForAllCities` path at `cn-1.4`, with nothing changed:

| Measure                                  | Result                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Unique articles after syndication dedupe | 1,107 (295 were syndicated copies)                                                                                  |
| Placed under at least one city           | **17** (1.5%)                                                                                                       |
| Placements by type                       | 1 City, 3 Company, 31 Regional                                                                                      |
| Placements by city                       | Mumbai 6, Boston 5, San Francisco 5, New York 4, Miami 4, Chicago 4, Shanghai 2, Toronto 2, Montreal, Tokyo, Moscow |
| Articles with finance themes             | 69 unique, of which 8 placed                                                                                        |
| Classifier time for the whole file       | 928 ms, 91 MB RSS                                                                                                   |

Examples placed:

- "Banks Raise Lending Rates as RBI Hikes Repo Rate by 50 Basis Points": Mumbai, regional.
- "Notice: Ontario Securities Commission and Hao Quach, File No. 2026-41": Toronto, city.
- "US economy unexpectedly loses 6,000 jobs in November": the US cities, regional.
- "Hitachi and Wajax win Troilus fleet deal": Tokyo, company.

At about 17 per file and 96 files a day, that is a few hundred placed stories a day before cross-file dedupe. Today the DOC API has produced 8 all day.

### Limits

- **English only for now.** The translation GKG keeps the headline in its original language: Spanish 487, German 267, Italian 220, Portuguese 214, Russian 194, Chinese 153 rows in the 17:00 UTC file. The English evidence dictionaries can't read those headlines. The file's English themes and locations could be used later, but that would be a classifier change.
- **Translation files have gaps.** The 17:15, 17:30 and 17:45 UTC translation files were listed in `lastupdate-translation.txt` but returned 404. The English files for the same times were all present.
- **Coverage stays US, UK and India-heavy.** International centres such as Frankfurt, São Paulo and Seoul depend on English-language coverage of them.
- **Data volume on Vercel:** about 6 MB downloaded every 15 minutes (about 17 GB a month), inflated in memory. That is well within a 300-second, 1 GB function.

## 2. Cloud Run worker with a fixed outbound address

**How it works** (Google's static outbound IP guide):

- A Cloud Run service or job sends all its traffic into a VPC through Direct VPC egress or a Serverless VPC Access connector.
- A Cloud NAT gateway in that VPC holds a reserved static address.
- Google notes that Direct VPC egress with Cloud NAT can add cold-start delays of 30 seconds or more, and recommends a connector when startup speed matters.
- For a scheduled job, a slow start doesn't matter.

**Cost at current DOC API volume:** about 12 requests per 15-minute run, 96 runs a day, roughly 1,150 requests a day.

| Item                             | Rate (published)                                    | Monthly estimate                                       |
| -------------------------------- | --------------------------------------------------- | ------------------------------------------------------ |
| Static address used by Cloud NAT | $0.005 per hour                                     | $3.65                                                  |
| NAT gateway                      | $0.0014 per hour per instance using it              | Up to $1.02 (one instance all month)                   |
| NAT data processing              | $0.045 per GiB                                      | Under $0.20 (about 3 GiB of JSON)                      |
| Cloud Run job compute            | Free tier 240,000 vCPU-s, then $0.000018 per vCPU-s | $0 to $2 (runs are mostly waiting out the 8 s spacing) |
| Cloud Scheduler                  | 3 jobs free per billing account                     | $0 to $0.10                                            |
| **Total**                        |                                                     | **About $4 to $8 a month**                             |

**Assessment:**

- It would very likely get clean 5-second throughput, because GDELT says it limits by address. That is not proven until it is tried.
- It adds a second deploy target and a service account that can write to Supabase.
- It needs a key or service-account secret and paid Google Cloud resources, so it needs your approval.
- It only fixes the DOC API. That still returns about 5% placeable articles and no publication times.

## 3. Macro-sync and the shared GDELT limit

**What macro-sync does with GDELT:**

- `src/lib/macro-sync/sources/events.js` calls the same DOC API (`timelinevol` and `timelinetone`) for 40 countries: 80 requests per pass.
- It spaces requests 6 seconds apart and refreshes every 7 days.
- It runs in the hourly rotator (`/api/cron/macro-sync`, minute 17).

**Production state** (`macro_ingest_state`, source `gdelt`):

- The last pass started Nov 28 03:17 UTC and finished Dec 3 19:18 UTC.
- 80 requests took 5.7 days, which suggests it is throttled too.
- 66 series are stored, the latest dated Dec 2.

**Does it compete?**

- Yes. It uses the same service, and Vercel runs both jobs from the same shared address pool.
- But it was idle on Dec 4: its pass had finished and it isn't due again until about Dec 10. It did not cause today's throttling. Other Vercel customers on the same addresses did.
- When it is due, it sends up to about 35 requests an hour at minute 17. Each one can trigger GDELT's minutes-long block, and the city news cron would then hit it at minute 26.
- No other code calls GDELT. The ISR feed only mentions GDELT in a comment and serves a seed list.

**A correction to the earlier docs:** the runtime logs show every city news run on Dec 4 executing in `iad1`. That includes the runs after the route was pinned to `sfo1`. Neither the region config nor `preferredRegion` moved the cron invocation, so the "pdx1" and "sfo1" labels in the coverage report's region column are wrong. Either way, the region didn't matter: the address pool was throttled.

## 4. Shared GDELT ingestion architecture

```
                  ┌──────────────────────── Vercel cron (existing, 4/26/41/56) ─────────────────────┐
data.gdeltproject.org ──► GKG lane: lastupdate.txt → newest unprocessed gkg.csv.zip (≤2 per run)  │
   (static files)         inflate (node:zlib) → rows → normalizeGdeltGkg()                       │
                                                       │                                           │
api.gdeltproject.org ───► DOC lane (supplementary, ≤4 targeted units per run)                     │
   (rate-limited)         one shared client + one shared cooldown row, also used by macro-sync     │
                                                       ▼                                           │
                          dedupeArticles → classifyForAllCities (cn-1.4, unchanged)               │
                                                       ▼                                           │
                          storeMatched → market_city_news_* (unchanged schema)                     │
                          deliverBreaking / digest (unchanged) → revalidateTag(city-news:<id>)    │
                  └─────────────────────────────────────────────────────────────────────────────┘
```

- **One download per file, for all consumers.**
  - The GKG lane is the only reader of the raw files.
  - Its position is a state row (`market_city_news_provider_state`, provider `gdelt-gkg`), with `cursor` holding the file slot number: Unix time ÷ 900 s. That is about 1.97 million and fits the existing integer column, so no migration is needed.
  - Missed files are caught up two at a time.
- **No duplicate API requests.**
  - Every DOC API call, from city news or macro-sync, goes through one client that reads and writes one shared cooldown.
  - Macro-sync would wait out a city news cooldown instead of spending its hour on retries.
- **Storage stays the same:**
  - Rows keep `source_provider = 'gdelt'`, so attribution, display and the "first seen" wording don't change.
  - `provider_ids` gains `{ gkg: "<record id>" }`.
  - `published_at` is filled from `PAGE_PRECISEPUBTIMESTAMP` when present.
  - `seen_at` is the file time.
- **The schedule stays the same.**
  - GKG files appear at :00, :15, :30 and :45. The existing cron minutes 4, 26, 41 and 56 each pick up the newest file.
  - The worst-case delay is about 26 minutes, inside the spec's 30 to 60 minutes for tier-1 cities.
- **The DOC API lane is kept but cut back** to targeted queries for international centres the English file covers thinly. It always respects the cooldown.
- **If a fixed address is approved later,** only the DOC client's base URL changes, to a Cloud Run relay. Nothing else in the pipeline moves.

## 5. Why 15 articles produced zero matches

**The 15 articles:**

- They came from the 16:07 UTC run.
- Headline logging only started at 16:56, so those exact headlines weren't recorded.
- The full-text DOC API matches anywhere in an article's body. The classifier needs evidence in the headline, by design.
- Since 16:56, 156 more DOC API articles arrived (132 + 24) and 8 were placed, about 5%.
- At that rate, 15 articles would be expected to yield fewer than one placement. **Zero is consistent with sample size alone.**

**The 24 rejected headlines logged at 17:29 and 17:44 UTC:**

| Kind of rejection                               | Count | Examples                                                                                                                              | Verdict                                     |
| ----------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Not financial, or no financial-centre link      | 17    | "Nigeria records 5.3 million new family planning acceptors…", "Canada Introduces Tough New Gun Rules…", "Ghana: OSP Splits SML Case…" | Correct: the full-text match put these here |
| Global, with no city or country in the headline | 4     | "Gold falls along with stocks after crypto-driven haven rally", "OECD lifts global growth forecasts…", billionaire counts             | Correct by design                           |
| Missing vocabulary                              | 2     | "Dollar heads for sixth weekly gain as bets on **Fed** tightening grow"; "**National Bank** increases its common share dividend…"     | Narrow dictionary gaps                      |
| Uncertain                                       | 1     | "Vancouver and Surrey bid for defence bank HQ…" (Vancouver isn't a map marker)                                                        | Correct: no marker                          |

The raw-file run confirms the pattern. Among unplaced finance headlines, a few were missed only for lack of a dictionary term:

- "FTSE 100 tops 11,000…" has the UK index but no word the topic detector reads as "markets".
- "U.S. Lost 6,000 Jobs" and "US employers shed jobs" have no US term in the national list: it has "u.s. economy", not a bare "U.S.", and nothing for "jobs".
- "…Chance of a 25-Basis-Point Fed Hike": "Fed" isn't listed; only "federal reserve" is.
- "bp sets up $6.1 billion Deepwater Horizon trust": only the uppercase ticker "BP" and the alias "bp plc" are listed.

**Conclusion:** mostly sampling and intended filtering. The rules are not too strict.

The gaps above could be filled by adding exact terms to the dictionaries: "Fed", "U.S.", "FTSE 100" as a markets term, and "bp". That would add evidence without lowering any threshold. It isn't needed to get GDELT flowing, so it is left for a separate decision.

**Mistakes the real data exposed (recorded, not fixed):**

- "National Bank of Canada…" also counts "bank of canada" as national evidence, because the name contains it.
- "Fidelity Emerging Markets Limited", a London-listed trust, matched Boston through the bare "fidelity" alias.
- "…grill Nvidia CEO over Trump ties, China…" placed under Shanghai as regional.

## 6. Ranked recommendation

| Rank | Option                                                                               | Reliability                                                                    | Monthly cost                                       | Complexity                                                                    | Public-market relevance                                                      |
| ---- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1    | **GKG 15-minute English files on the existing Vercel cron**                          | High: static files, no documented limit; access from Vercel still to be proven | $0 new                                             | Low: one provider module, built-in zlib, existing state row                   | High volume: about 17 placed per file; publication time on 65%; English only |
| 2    | Keep the DOC API as a small supplementary lane, sharing one cooldown with macro-sync | Low on shared addresses (2 of about 10 runs today got through)                 | $0                                                 | Low: already built; adds coordination                                         | Targeted international queries when it gets through                          |
| 3    | Email GDELT about Ezana's small, fixed volume                                        | Unknown                                                                        | $0                                                 | None                                                                          | Would improve rank 2                                                         |
| 4    | Cloud Run job with Cloud NAT and a static address, for the DOC API                   | High for DOC API throughput (limit is per address); untested                   | About $4–8                                         | Medium to high: new infrastructure, service account, secrets, deploy pipeline | Same content as rank 2, just reliable                                        |
| 5    | GDELT in BigQuery (`gdelt-bq.gdeltv2`)                                               | High                                                                           | Variable: billed by data scanned, needs a cost cap | Medium: Google Cloud credentials in Vercel                                    | Same data as rank 1, at a cost                                               |

## Smallest change that makes GDELT appear reliably

1. **Add a GKG provider to `runCityNewsIngest`.** It reads `lastupdate.txt`, then downloads and inflates the newest unprocessed `gkg.csv.zip` with `node:zlib`, at most two per run.
2. **Map each row to the existing GDELT article shape:**
   - `<PAGE_TITLE>`, HTML-decoded, becomes the headline.
   - The document URL and source domain are used as they are.
   - `<PAGE_PRECISEPUBTIMESTAMP>` becomes the publication time.
   - The file time becomes `seen_at`.
3. **Run the rows through the unchanged pipeline:** dedupe, the `cn-1.4` classifier, `storeMatched`, notifications and cache revalidation.
4. **Track position in a new provider-state row** (`gdelt-gkg`), with no migration. Statuses are `ok`, `empty`, `no_new_file`, `download_failed` and `invalid_file`.
5. **Cut the DOC API lane back** to a few targeted units per run.

That is about 150 lines plus tests, no new service, no key and no cost. The first production run proves whether Vercel can download the file. After that, the check is a signed-in look at the drawer for a city that has GKG-sourced stories.

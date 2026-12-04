# GDELT Global Financial News Integration

Global Market Analysis (`/market-analysis`), Dec 4 2026. GDELT is the primary international discovery layer for the city news drawer. It runs inside the city news engine described in `CITY_NEWS_ENGINE_ARCHITECTURE.md`; it is not a second news system.

## 1. Endpoint

- **Endpoint:** `GET https://api.gdeltproject.org/api/v2/doc/doc`. This is the free GDELT DOC 2.0 API, not the paid GDELT Cloud API.
- **Parameters,** built with `URLSearchParams` in `gdeltUrl()` (`src/lib/city-news/queries.js`):

| Parameter    | Value                                                               |
| ------------ | ------------------------------------------------------------------- |
| `query`      | One family query (section 3), always ending in `sourcelang:english` |
| `mode`       | `artlist`                                                           |
| `format`     | `json`                                                              |
| `maxrecords` | `50`                                                                |
| `sort`       | `datedesc`                                                          |
| `timespan`   | `1d`                                                                |

- **User-Agent:** `EzanaFinance/1.0 (+https://ezana.world; city news)`.
- **Timeouts:** 20 seconds per request.
- **Server only:** GDELT is called only from the ingestion cron. Client components never call it, and opening a drawer never starts a GDELT search.

## 2. Behaviour verified against the live API (Dec 4 2026)

Observed directly, not taken from documentation:

| Observation                                                                                                                                                                                                                                                                       | Consequence in code                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Records have `url, url_mobile, title, seendate, socialimage, domain, language, sourcecountry`. **There is no publication time and no summary.**                                                                                                                                   | `seendate` is stored as `seen_at` and shown as "first seen". It is never copied into `published_at`. `description` stays null and no summary is made up.                                                                                                                                                   |
| **Matching is full-text.** A query for London returned "Japan is finally breaking out of its decades-long torpor" and "Cyber risks moving too fast for world finance watchdogs", because London appeared in the body.                                                             | The classifier requires headline evidence before a story counts as City-specific. Real GDELT headlines are used as test cases.                                                                                                                                                                             |
| GDELT GKG theme filters (`theme:ECON_STOCKMARKET`) are accepted and can be OR'd together, but still match on the body.                                                                                                                                                            | Not used. Keyword families with institution names are more precise.                                                                                                                                                                                                                                        |
| **The throttle** is a plain-text body, "Please limit requests to one every 5 seconds or contact ...". It arrived as **HTTP 429**; GDELT's documentation also mentions HTTP 200.                                                                                                   | Both are detected and reported as `rate_limited`.                                                                                                                                                                                                                                                          |
| **The throttle persists.** After one violation, further requests were refused for several minutes, even when spaced well beyond 5 seconds.                                                                                                                                        | Requests are 8 seconds apart. The first throttle of a run walks a 30/60/90 s backoff ladder; a later one gets a single 30 s step; then GDELT stops for the run and cools down for 6 minutes. A 200 s deadline protects the 300 s function. The cursor stays on the throttled unit, so it is retried first. |
| **Vercel's shared egress is throttled almost constantly.** Eight production runs on Dec 4 2026 sent 16 requests; 1 got through (an empty result). This happened in pdx1, and in sfo1 after the route was pinned there. Ezana's macro sync also calls GDELT at :17 past each hour. | City news runs at minutes `4,26,41,56`, away from the macro sync. Queries are batched so each successful request covers many cities. Real throughput still needs dedicated egress (see `GDELT_CITY_COVERAGE.md`, section 4).                                                                               |
| Titles come tokenized: "U . S . stocks end Mixed Thursday , Dow drops", "decades - long", "( COIN )".                                                                                                                                                                             | `cleanGdeltTitle()` restores the publisher's spacing only. No word is added, removed or reordered.                                                                                                                                                                                                         |
| Heavy syndication: one Big News Network story appeared on more than 12 sister domains with an identical headline.                                                                                                                                                                 | Identical headlines of 30 or more characters collapse to the earliest copy (`syndicatedCopies` keeps the count). Different headlines from different publishers stay separate.                                                                                                                              |
| No results comes back as `{}`.                                                                                                                                                                                                                                                    | Treated as a successful empty search, not a failure.                                                                                                                                                                                                                                                       |

## 3. City query configuration

Queries are built from the canonical registry. `CITIES` in `src/config/cityNewsSources.js` is the city list. `CITY_EVIDENCE` in `src/lib/city-news/evidence.js` extends it, keyed by the same IDs, with:

- names and alternative spellings, plus ambiguity flags;
- local exchanges and market bodies;
- companies headquartered in the city;
- national central banks, currencies and benchmark indices.

National regulators are in `REGULATORS` in `queries.js`. Tests require every registry ID to have evidence, and every map marker to resolve to a registry city.

**Families** (`buildGdeltQuery`):

| Family                              | Unit                     | Query shape                                                                               |
| ----------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Stock exchanges and market bodies   | city                     | `("london stock exchange" OR "london metal exchange" OR "canary wharf" ...)`              |
| Equity markets                      | city                     | `toronto (stocks OR shares OR equities OR index OR trading OR investors)`                 |
| Significant corporate developments  | city                     | `(jpmorgan OR "goldman sachs" ...) (shares OR earnings OR profit OR acquisition ...)`     |
| Banking and financial institutions  | city                     | `<city> (bank OR banks OR banking OR lender ...)`                                         |
| Commodities and energy              | city (commodity centres) | `dubai (commodities OR metals OR gold OR copper OR "natural gas")`                        |
| Central banks                       | country                  | `"bank of japan" ("interest rate" OR rates OR inflation OR "monetary policy" ...)`        |
| Macroeconomic announcements         | country                  | `("south africa" OR "south african" ...) (inflation OR economy OR unemployment ...)`      |
| Sovereign debt and currency markets | country                  | `("united kingdom" OR britain ...) ("bond yields" OR "government bonds" OR currency ...)` |
| Financial regulation                | country                  | `"securities and exchange board of india" (regulator OR regulation OR rules OR fine ...)` |

Rules:

- **Ambiguous names always get their country.** For example `lagos "nigeria" (...)` and `london "united kingdom"`.
- **No bare acronyms and no words under 4 characters.** They are short and ambiguous in full text, and GDELT rejects short phrases.
- **Quoting.** Phrases, and names containing an apostrophe, ampersand, dot or hyphen, are quoted.
- **No overly broad queries.** There are no city-name-only queries, and no generic "technology" or "finance".

## 4. Schedule and refresh rate

- **Cron:** `/api/cron/city-news-ingest`, minutes 4, 26, 41 and 56 of every hour.
- **Region:** pinned to `sfo1` (`preferredRegion`). It is about 20 ms from the us-west-2 database and uses a different egress pool from the project's default pdx1.
- **Locking:** `cronRoute` (Bearer `CRON_SECRET`, single-flight lock, `ingest_runs`).
- **Batched schedule** (`gdeltSchedule()`): **62 units**.
  - **Batch units:** each family is an OR group of up to 9 phrases from several cities, with `maxrecords=250`. Families are exchanges, equity markets, corporate, banking and commodities for cities, and central banks, macroeconomics, debt and currency, and regulation for countries.
  - **Single units:** ambiguous-name cities get their own units, with the country added.
- **Order:** units interleave across families, so a throttled day still reaches every family early.
- **Cursor:** `market_city_news_provider_state.cursor` only ever increases.
- **Run size:** 12 units per run, or 6 once the backoff ladder has been used.
- **Cadence:**

| Throttle conditions    | Full cycle                       | A query touching any tier-1 city |
| ---------------------- | -------------------------------- | -------------------------------- |
| Unthrottled            | 90 minutes                       | about every 23 minutes           |
| Observed on Dec 4 2026 | not reachable from shared egress | not reachable from shared egress |

- **One ingest serves everyone.** It serves every visitor and every follower. Following a city never adds an upstream request.
- **Self-healing reclassification.** When the classifier version changes (now `cn-1.3`), stored matches from older versions are re-run, up to 300 articles per run.

## 5. Statuses

Each provider records one of:

| Status             | Meaning                                                |
| ------------------ | ------------------------------------------------------ |
| `ok`               | Results returned                                       |
| `empty`            | A successful search with no results                    |
| `partial`          | Some requests succeeded and others failed              |
| `rate_limited`     | Throttled                                              |
| `cooldown`         | Skipped because of a recent throttle                   |
| `invalid_query`    | GDELT rejected the query text                          |
| `invalid_response` | The body was not valid JSON or had an unexpected shape |
| `provider_error`   | HTTP error, timeout or network failure                 |
| `not_configured`   | No key for the provider                                |
| `budget`           | The daily slice is used up                             |
| `db_failure`       | The store step failed                                  |

These go to `market_city_news_provider_state.last_error`. Non-ok statuses also go to the run's `errors`, so `ingest_runs` marks the run as partial or failed. An empty result is never mistaken for success with data, and never for a failure.

The drawer shows:

- **"Not updated yet"** when no provider has ever succeeded;
- **"Stale, updated Xh ago"** when there has been no success for 3 hours;
- **"News sources are not responding right now"** when every provider that ran in the last hour failed.

## 6. Normalization and deduplication

`normalizeGdelt()`:

- canonical URL (https, no tracking, no fragment) with a sha1 ID;
- title with spacing restored;
- publisher is the GDELT `domain`, with `publisherUrl` `https://<domain>`;
- `seenAt` from `seendate`, `publishedAt` null;
- language.

**Images are not stored.** Article images are not assumed to be licensed for reuse.

`dedupeArticles()` merges, across GDELT, Marketaux, Finnhub, the official feeds and the Massive / Alpha Vantage cache:

- the same canonical URL;
- the same publisher with the same headline;
- syndicated copies.

## 7. Relevance classification

GDELT articles go through the same deterministic classifier as every other source (`classify.js`, `cn-1.1`), against every registered city. No model is used.

- **City-specific** needs the city's name in the headline, or a local exchange or market body. These alone are **never** enough:
  - the country is mentioned;
  - the publisher is based there (GDELT's `sourcecountry` is kept as metadata and never used);
  - a company headquartered there is named;
  - its ticker trades on the city's exchange;
  - the city is mentioned somewhere in the body.
- **Changes in cn-1.1 to cn-1.3, all driven by production data:**
  - "(NYSE: AXP)" and "TSX:RY" listing notation, and "listed on the ..." phrases, are removed before matching;
  - "Wall Street" counts as a US national term, because it is used for the US market and analyst consensus;
  - "goldman" is recognised as Goldman Sachs;
  - analyst terms ("upgraded", "price target") count as markets topic words;
  - **cn-1.2:** the listing regex is now a literal. The production minifier had compiled the `new RegExp` template into a string containing a backspace character, so stripping never ran in production. A guard test now blocks that pattern;
  - **cn-1.3:** a city name inside a company or national-institution name is not city evidence ("Toronto-Dominion Bank", "Monetary Authority of Singapore"), and multi-exchange listing clauses ("listed on the NYSE and the TSX", "(NYSE, Nasdaq: VZ)") are stripped.

## 8. Attribution and rights

- **GDELT's terms** allow unlimited and unrestricted use for academic, commercial or governmental purposes, with a citation and link to the GDELT Project. The publisher still holds the rights to each article.
- **What is shown:** only the headline, the publisher domain, the first-seen time and a link to the original article. No article text or image is reproduced.
- **Credit:** the drawer footer always credits "GDELT Project" with a link to gdeltproject.org while GDELT is active.
- **Stored per article:** `source_provider`, `provider_ids`, `original_source_url` and `source_rights`.

## 9. Integration with existing providers

| Provider                    | Role                                                                                                                                                                                                                                                                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finnhub                     | Company news for city-headquartered US listings, 6 calls per run. More than 400 articles were stored on Dec 4. Finnhub's `url` is its own redirect (`finnhub.io/api/news?id=...`), which forwards to the publisher. It is shown as given, and it means the same story from Finnhub and another provider doesn't deduplicate by URL. |
| Marketaux                   | **Not configured in production.** The first run reported `not_configured`, because no `MARKETAUX_API_TOKEN` is set on Vercel. The code stays ready and inside its 20-a-day slice.                                                                                                                                                   |
| Alpha Vantage and Massive   | Read from `news_articles_cache` with no outside call.                                                                                                                                                                                                                                                                               |
| Official central-bank feeds | Six feeds, each fetched at most hourly (see `CITY_NEWS_SOURCE_AUDIT.md`).                                                                                                                                                                                                                                                           |

## 10. Subscriptions

Subscriptions are unchanged from `CITY_NEWS_SUBSCRIPTIONS.md`. GDELT articles become eligible for breaking alerts and digests through the same matches table. They need:

- the relevance threshold (city-specific, score 55 or more);
- freshness (first seen within 6 hours);
- a valid https link;
- per-article deduplication across cities and providers;
- per-user caps.

City news notifications open `/market-analysis?city=<id>`.

## 11. Known limitations

- **GDELT is not live yet.** Vercel's shared egress is throttled. No GDELT article has been stored or displayed in production. See `GDELT_CITY_COVERAGE.md`, section 4, for the options.
- **No publication time from GDELT.** Cards show "first seen", which GDELT indexes in 15-minute steps.
- **Full-text matching keeps precision low.** Many GDELT hits are dropped by the classifier. That is intended: an empty city-specific section is better than a wrongly placed story.
- **Shared IP throttling.** The schedule above is a target. Real throughput depends on how often GDELT throttles Vercel's shared egress. Runs record `rate_limited` and `cooldown` honestly, and the coverage report gives the real numbers.
- **English only** (`sourcelang:english`). Coverage of Addis Ababa, Lagos and São Paulo depends on English-language reporting.
- **Hamilton (Bermuda)** is in the registry but has no map marker. It gets no GDELT queries until a marker exists.

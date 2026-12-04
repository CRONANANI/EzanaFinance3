# GDELT City Coverage Report

This covers every marker on the Global Market Analysis world map (`src/components/ui/world-map.tsx`, 35 markers), mapped through `PANEL_ID_TO_CITY_ID` to the canonical `CITIES` registry (36 cities).

**Hamilton (Bermuda)** is in the registry but has **no map marker**. A test pins this, and Hamilton gets no GDELT queries.

## 1. GDELT query coverage per marker

Queries run as batched families (`gdeltSchedule()` in `src/lib/city-news/queries.js`): 62 units per cycle.

- **Batched units:** each covers up to 9 phrases from several cities, with `maxrecords=250`.
- **Single units:** cities with ambiguous names get their own units, always paired with the country.
- **Unthrottled cadence:** at 12 units per run, every 15 minutes, a full cycle takes **90 minutes**, and a query touching any tier-1 city runs about **every 23 minutes**.

| City          | Marker `panelId` | Tier | GDELT units touching the city per cycle | Families                                                           |
| ------------- | ---------------- | ---- | --------------------------------------- | ------------------------------------------------------------------ |
| New York      | `newyork`        | 1    | 4                                       | exchange, markets, corporate, banking                              |
| London        | `london`         | 1    | 7                                       | exchange (2), corporate (2), single: markets, banking, commodities |
| Tokyo         | `tokyo`          | 1    | 4                                       | exchange, markets, corporate, banking                              |
| Hong Kong     | `hongkong`       | 1    | 4                                       | exchange, markets, corporate, banking                              |
| Singapore     | `singapore`      | 1    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Frankfurt     | `frankfurt`      | 1    | 4                                       | exchange, markets, corporate, banking                              |
| Toronto       | `toronto`        | 1    | 4                                       | exchange, markets, corporate, banking                              |
| Paris         | `paris`          | 1    | 5                                       | exchange, corporate (2), single: markets, banking                  |
| Shanghai      | `shanghai`       | 1    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Mumbai        | `mumbai`         | 1    | 4                                       | exchange, markets, corporate, banking                              |
| Sydney        | `sydney`         | 1    | 4                                       | exchange, corporate, single: markets, banking                      |
| Dubai         | `dubai`          | 1    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Addis Ababa   | `addisababa`     | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Auckland      | `auckland`       | 2    | 3                                       | markets, corporate, banking                                        |
| Bogotá        | `bogota`         | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Boston        | `boston`         | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Buenos Aires  | `buenosaires`    | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Chicago       | `chicago`        | 2    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Dublin        | `dublin`         | 2    | 3                                       | exchange, corporate, single: markets                               |
| Geneva        | `geneva`         | 2    | 4                                       | markets, corporate, banking, commodities                           |
| Johannesburg  | `johannesburg`   | 2    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Lagos         | `lagos`          | 2    | 5                                       | exchange (2), corporate (2), single: markets                       |
| Lima          | `lima`           | 2    | 3                                       | exchange, corporate, single: markets                               |
| Medellín      | `medellin`       | 2    | 3                                       | markets, corporate, banking                                        |
| Melbourne     | `melbourne`      | 2    | 2                                       | corporate, single: markets                                         |
| Miami         | `miami`          | 2    | 4                                       | markets, corporate (2), banking                                    |
| Montreal      | `montreal`       | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Moscow        | `moscow`         | 2    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Nairobi       | `nairobi`        | 2    | 4                                       | exchange, markets, corporate, banking                              |
| San Francisco | `sanfrancisco`   | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Santiago      | `santiago`       | 2    | 3                                       | exchange, corporate, single: markets                               |
| São Paulo     | `saopaulo`       | 2    | 5                                       | exchange, markets, corporate, banking, commodities                 |
| Seoul         | `seoul`          | 2    | 4                                       | markets, corporate (2), banking                                    |
| Stockholm     | `stockholm`      | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Tel Aviv      | `telaviv`        | 2    | 4                                       | exchange, markets, corporate, banking                              |
| Hamilton      | none             | n/a  | 0                                       | none (no marker)                                                   |

Every country with a marker city is also covered by:

- central-bank batches (central bank names: "bank of canada", "banco de la república", "banque de france" and so on);
- macroeconomic batches;
- sovereign debt and currency batches;
- financial regulation batches (one national regulator each).

## 2. Detailed checks for the required centres

These are classifier checks against each city's own exchange, run in `npm run test:city-news` with test headlines:

| Centre       | Headline evidence that makes a story City-specific                     | Ambiguity guard                                                                       |
| ------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| New York     | "new york stock exchange", NYSE, "nasdaq stock market", "new york fed" | "Wall Street" counts as a US national term; "(NYSE: XYZ)" listing notation is ignored |
| Toronto      | "toronto stock exchange", TSX, "tmx group", OSC                        | "Toronto-Dominion" is a company name, not the city                                    |
| London       | "london stock exchange", LSEG, LME, "canary wharf", "city of london"   | "London, Ontario" is excluded; counts at half weight without UK context               |
| Frankfurt    | "frankfurt stock exchange", "deutsche börse", Xetra                    | "Eintracht Frankfurt" is excluded                                                     |
| Tokyo        | "tokyo stock exchange", "japan exchange group"                         | "Tokyo Olympics" is excluded                                                          |
| Hong Kong    | HKEX, "hang seng index"                                                | "Hong Kong Monetary Authority" counts as regional                                     |
| Mumbai       | BSE, "national stock exchange of india", "dalal street"                | Bare "NSE" (also Nairobi) is not used                                                 |
| Singapore    | SGX, "singapore exchange"                                              | "Monetary Authority of Singapore" counts as regional                                  |
| Dubai        | "dubai financial market", DIFC, "nasdaq dubai"                         | none needed                                                                           |
| Lagos        | "nigerian exchange", NGX                                               | "Lagos, Portugal" is excluded; queries always pair it with "nigeria"                  |
| Johannesburg | JSE, "johannesburg stock exchange"                                     | none needed                                                                           |
| São Paulo    | Ibovespa, "B3 exchange"                                                | Accent-insensitive ("sao paulo")                                                      |
| Addis Ababa  | "ethiopian securities exchange", ESX                                   | none needed                                                                           |

## 3. Production coverage on Dec 4 2026

These are real rows in `market_city_news_matches` at 15:58 UTC, last 7 days, after the first production runs (14:19 to 15:56 UTC). Classifier versions were mixed while reclassification ran.

| City                                                                                                                 | City-specific | Related company | Regional | Sources                                 |
| -------------------------------------------------------------------------------------------------------------------- | ------------- | --------------- | -------- | --------------------------------------- |
| New York                                                                                                             | 9             | 148             | 22       | Finnhub, Federal Reserve                |
| Toronto                                                                                                              | 9             | 51              | 6        | Finnhub, Bank of Canada                 |
| London                                                                                                               | 0             | 5               | 3        | Finnhub, Alpha Vantage, Bank of England |
| San Francisco                                                                                                        | 0             | 82              | 25       | Finnhub, Federal Reserve                |
| Boston                                                                                                               | 0             | 53              | 23       | Finnhub, Federal Reserve                |
| Chicago                                                                                                              | 0             | 33              | 29       | Finnhub, Federal Reserve                |
| Miami                                                                                                                | 0             | 22              | 30       | Finnhub, Federal Reserve                |
| Montreal                                                                                                             | 0             | 4               | 23       | Finnhub, Bank of Canada                 |
| Frankfurt                                                                                                            | 0             | 5               | 11       | Finnhub, ECB                            |
| Paris                                                                                                                | 0             | 0               | 12       | Finnhub, ECB                            |
| Dublin                                                                                                               | 0             | 0               | 11       | ECB                                     |
| Tokyo                                                                                                                | 0             | 1               | 8        | Finnhub, Bank of Japan                  |
| Shanghai                                                                                                             | 0             | 1               | 5        | Finnhub                                 |
| Johannesburg                                                                                                         | 1             | 0               | 1        | Finnhub                                 |
| São Paulo                                                                                                            | 0             | 5               | 1        | Finnhub                                 |
| Santiago                                                                                                             | 0             | 6               | 0        | Finnhub                                 |
| Bogotá                                                                                                               | 0             | 4               | 2        | Finnhub                                 |
| Medellín                                                                                                             | 0             | 1               | 2        | Finnhub                                 |
| Moscow                                                                                                               | 0             | 0               | 2        | Finnhub                                 |
| Mumbai                                                                                                               | 0             | 1               | 0        | Finnhub                                 |
| Lima                                                                                                                 | 0             | 1               | 0        | Finnhub                                 |
| Sydney                                                                                                               | 0             | 1               | 0        | Finnhub                                 |
| Melbourne                                                                                                            | 0             | 0               | 1        | Finnhub                                 |
| Addis Ababa, Auckland, Buenos Aires, Dubai, Geneva, Hong Kong, Lagos, Nairobi, Seoul, Singapore, Stockholm, Tel Aviv | 0             | 0               | 0        | none yet                                |

**GDELT articles stored so far: 0.** See section 4.

**Reading the table:**

- Coverage today is US- and Canada-heavy. Finnhub's free plan only covers US listings, and the Federal Reserve and Bank of Canada feeds are national.
- The empty cities are exactly where GDELT is meant to add international coverage, which it can't yet (section 4).
- Marketaux, the other international source, has no token on Vercel.

## 4. GDELT from production: what actually happened

GDELT requests from the ingestion cron on Dec 4 2026 (from `market_city_news_provider_state` and `ingest_runs`):

| Run (UTC) | Region                 | Requests | Outcome                                                                                                                |
| --------- | ---------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| 14:19     | pdx1 (project default) | 1        | `rate_limited` on the first request                                                                                    |
| 14:34     | pdx1                   | 1        | `rate_limited` on the first request                                                                                    |
| 14:41     | pdx1                   | 0        | `cooldown`                                                                                                             |
| 14:56     | pdx1                   | 2        | `rate_limited`, including a 20 s retry                                                                                 |
| 15:04     | pdx1                   | 0        | `cooldown`                                                                                                             |
| 15:26     | pdx1                   | 5        | **1 success** (an empty result for the Johannesburg exchange query), then `rate_limited` through the 30/60/90 s ladder |
| 15:41     | pdx1                   | 4        | `rate_limited` through the full ladder                                                                                 |
| 15:56     | sfo1 (route pinned)    | 3        | `rate_limited` through the full ladder                                                                                 |

Correction (Dec 4, later the same day): the region column above is wrong. Runtime logs show every one of these runs executing in `iad1`, including the runs after the route was pinned to `sfo1`. The runs at 17:29 and 17:44 UTC then got through (132 and 24 articles), and 8 GDELT articles were stored, one of them city-specific. See `GDELT_INGESTION_OPTIONS.md` for the follow-up evaluation.

In total, **3 of 31** GDELT requests got through. They returned 15 articles, and the classifier, working as designed, placed none of them. From the 16:56 run on, the ingest logs the headlines GDELT returned that it didn't place (`[city-news] gdelt unplaced`), so those decisions can be audited.

**Conclusion:**

- GDELT limits by IP. Vercel's shared egress, in both pdx1 and sfo1, is throttled almost all of the time, often before Ezana has sent any request.
- The code now respects this exactly: it backs off, cools down, never skips a unit, and records every outcome honestly. But it cannot get meaningful throughput from shared egress.
- **The integration is therefore not live:** no GDELT article has been ingested, stored and displayed.

**Ways to unblock it** (this needs a decision; nothing has been changed outside the repo):

1. **Dedicated egress.** Run the GDELT fetch from infrastructure with its own IP, such as the existing Ezana Google Cloud project (Cloud Run with Cloud NAT and a static IP), and have the Vercel cron read from it.
2. **Ask GDELT.** The throttle message invites high-volume users to contact them. Ezana's volume is small: about 12 requests every 15 minutes.
3. **GDELT through BigQuery** (`gdelt-bq` public datasets), queried from the Ezana Google Cloud project. There is no rate limit, but queries are billed by bytes scanned. That needs a cost cap before use.

The other city news sources keep working regardless: Finnhub, the six central-bank feeds and the Massive / Alpha Vantage cache.

# City News Engine: Architecture

Global Market Analysis (`/market-analysis`), Dec 4 2026. The financial-centre markers on the dotted map open a city news drawer. The drawer reads articles that a scheduled job has already fetched, classified and stored, so opening the drawer does not call any news provider.

## 1. What was reused

| Existing piece                                                              | How it is used now                                                                                                                                                  |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/config/cityNewsSources.js` (`CITIES`, 36 cities)                       | Still the canonical city list. Its `rss` arrays are now filled from verified official feeds (`src/config/cityNewsFeeds.js`). Nothing new was added to the registry. |
| `src/lib/marketaux/client.js`                                               | The token reader (`getMarketauxToken`) is reused. Marketaux is called only from the ingestion job, inside a daily budget.                                           |
| `FINNHUB_API_KEY`                                                           | Pulls company news for city-headquartered companies listed in the US, a few calls per run.                                                                          |
| `public.news_articles_cache` (Massive and Alpha Vantage pollers)            | Read as a source with no outside call. It is **not** extended (see section 4).                                                                                      |
| `notification_delivery_log` + `claimDeliveries` / `releaseDelivery`         | Prevents duplicate alerts.                                                                                                                                          |
| `user_notifications` + `insertNotificationAndPush` + `sendPushNotification` | Delivers alerts to the nav bell, to phones and to browsers.                                                                                                         |
| `PERSONA_NOTIFICATION_CAPS`, `notification_prefs`                           | Daily caps per user, plus a new global `city_news` switch.                                                                                                          |
| `cronRoute` (Bearer `CRON_SECRET`, lock, run log)                           | Both new cron routes use it.                                                                                                                                        |
| `.ma-city-panel` drawer shell                                               | Keeps the same position, width, slide-in animation and light-mode glass. Only the inside of the drawer was rebuilt.                                                 |

## 2. Files

**New**

- `src/lib/city-news/evidence.js`: the city evidence lexicon. For each city: its names, ambiguity flags, phrases to exclude, local exchanges and market bodies, and companies headquartered there. Also national terms for each country.
- `src/lib/city-news/normalize.js`: the article model, provider normalizers, canonical URLs and deduplication.
- `src/lib/city-news/classify.js`: the deterministic, explainable classifier.
- `src/lib/city-news/labels.js`: topic and relationship labels shared with the client.
- `src/lib/city-news/queries.js`: query building, work rotation and quota planning (pure).
- `src/lib/city-news/providers.js`: adapters for GDELT, Marketaux, Finnhub, official RSS and the news cache.
- `src/lib/city-news/ingest.js`: the ingestion pipeline.
- `src/lib/city-news/store.js`: Supabase reads and writes.
- `src/lib/city-news/read.js`: the drawer payload, the live fallback and source attribution.
- `src/lib/city-news/notify.js`: breaking alerts and digests.
- `src/lib/city-news/subscriptions.js`: subscription validation and city ID resolution.
- `src/config/cityNewsFeeds.js`: six verified central-bank feeds.
- `src/app/api/cron/city-news-ingest/route.js`: runs at minutes 4, 19, 34 and 49 of every hour.
- `src/app/api/cron/city-news-digest/route.js`: runs daily at 12:41 UTC.
- `src/app/api/market-analysis/city-subscriptions/route.js`: GET, PUT and DELETE.
- `src/components/market-analysis/city-news/{CityNewsDrawer,FollowCity}.jsx`, `useCitySubscriptions.js`, `city-news-drawer.css`.
- `src/components/settings/CityNewsSubscriptions.jsx`.
- `supabase/migrations/20261204090000_market_city_news.sql`.
- `scripts/check-city-news.mjs` (run with `npm run test:city-news`).

**Changed**

- `src/app/api/market-data/city-news/route.js`: rewritten as the reader for the drawer.
- `src/app/api/news/city/route.js`: city mode now resolves any city ID form. Echo's free-text `?q=` mode is unchanged.
- `src/app/(dashboard)/market-analysis/page.js`:
  - markers open `CityNewsDrawer`;
  - `?city=<id>` opens a city directly;
  - the old panel now serves only Power Map country clicks.
- `src/components/settings/NotificationPreferences.jsx`: adds a City News switch and section.
- `src/components/NavNotifications.jsx`, `src/components/nav/NotificationTray.jsx`, `src/lib/notifications/destination.js`: handle the `city_news` notification type.
- `vercel.json`: two cron entries.
- `package.json`: `test:city-news`.

## 3. Pipeline

`runCityNewsIngest` in `ingest.js`, every 15 minutes:

1. **Select bounded work.** Each provider has a rotation cursor and a daily call counter in `market_city_news_provider_state`.
   - GDELT: 10 work units per run. There are 65 units in total (36 cities and 29 countries), so the whole set refreshes about every 105 minutes.
   - Marketaux: at most 2 calls per run and 20 per day. The daily limit can be changed with `CITY_NEWS_MARKETAUX_DAILY_CALLS`.
   - Finnhub: 6 calls per run.
   - Official feeds: each one at most once an hour.
   - News cache: the last 2 hours, read from the database.
2. **Fetch within limits.** Every request has a timeout. A 429 or 503 response with a `Retry-After` of 10 seconds or less is retried once. GDELT requests run one after another, 6 seconds apart. GDELT's plain-text throttle reply stops the GDELT part of the run. Marketaux usage-limit and authentication errors stop the Marketaux part. No paid fallback exists.
3. **Normalize.** See section 5.
4. **Validate.** Records without an https URL or a title are dropped.
5. **Deduplicate.** Records with the same canonical URL are merged, whatever the provider. Records from the same publisher with the same headline are merged. Different publishers covering the same event are all kept.
6. **Classify.** See section 6. The scope is limited to the countries that the work unit covers. News-cache rows have no country scope, so they are classified against every city.
7. **Store.** Only articles that matched at least one city are stored, with their matches. An article that is already stored keeps its first `discovered_at`.
8. **Record provider health.** Calls today, last success, last error and consecutive failures. The drawer turns this into its "Updated / Stale" line; coverage counts as stale after 3 hours without a successful run.
9. **Send alerts.** Breaking alerts go out for matches that were stored for the first time in this run.
10. **Clean up.** Articles older than 30 days are deleted in the 03:00 UTC run.

The run is idempotent: article IDs are hashes of the canonical URL and matches are upserted. Alerts are claimed per user and article, so running the job again does not send anything twice.

## 4. Why `news_articles_cache` was not extended

`news_articles_cache.region` and `region_label` are `NOT NULL` and belong to the Massive poller's own regional scheme. The table is cleared after 14 days. Adding city columns would couple two pollers to one table and break its constraints for GDELT and RSS records. Instead, the engine reads the cache as a source and stores only the subset that matched a city, under the same canonical-URL key. That way one story is stored once, without copying the whole cache.

## 5. Article model

```js
{
  (id,
    canonicalUrl,
    title,
    description,
    publisher,
    publisherUrl,
    publishedAt,
    seenAt,
    discoveredAt,
    sourceProvider,
    providerIds,
    language,
    imageUrl,
    tickers,
    financialTopics,
    originalSourceUrl,
    sourceRights,
    official,
    officialCountries);
}
```

- `id` is `sha1(canonicalUrl)`, 32 hex characters. The canonical URL forces https, lower-cases the host, removes `www`, the fragment and tracking parameters (`utm_*`, `fbclid`, `gclid` and others), sorts the query and trims trailing slashes.
- `publishedAt` is the publisher's own time. **GDELT provides no publication time.** Its `seendate` is stored as `seenAt`, and the UI labels it "first seen". It is never copied into `publishedAt`. `discoveredAt` is when Ezana first ingested the article.
- Fields are filled only from provider data. A missing publisher stays `null`. The card then shows the URL's host, which comes from the link itself.

## 6. Classification model (`cn-1.0`)

Each match has one of three relationships, from strongest to weakest:

| Relationship                | Evidence required                                                                                                                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `city`, City-specific       | City evidence of at least 40 points: the city's name in the headline (40), or a local exchange or market body (50 in the headline, 30 in the summary). A name that appears only in the summary (20) is not enough on its own. |
| `company`, Related company  | A company headquartered in the city is named (35 in the headline, 20 in the summary), or the provider tagged one of its tickers (15). This is coverage of a related company, never proof that an event happened in the city.  |
| `regional`, Regional market | National evidence only: central bank, currency, benchmark index, national regulator or country name (25 in the headline, 12 in the summary), or an official release from that country's central bank.                         |

Rules:

- **A financial topic is required.** The article must match one of markets, central banks, economy, companies or regulation. The exceptions are an exchange or market body being named, or an official release.
- **Broad words never count as city evidence.** "tech", "finance", "AI", "energy" and "American" are not in any city lexicon.
- **Company links use headquarters only.** Companies are tied to a city by public, stable headquarters. Some use `basis: 'metro'` (the metropolitan area) or `'operational'` (operating headquarters). No company is tied to a city because of where it is listed. This corrected several old ticker lists: Palantir under San Francisco, Enbridge under Toronto, Vale under São Paulo, Infosys under Mumbai, Nestlé under Geneva and Toyota under Tokyo.
- **Ambiguous names are guarded.** London, Paris, Dublin, Sydney, Melbourne, Lagos, Santiago and Lima count at half weight unless the text also has evidence for the city's country. Each city also has exclusion phrases, such as "London, Ontario", "Paris Agreement" and "Santiago de Compostela".
- **Official releases are scoped.** A release counts only for the countries its feed covers. An ECB release counts for Frankfurt, Paris and Dublin, and for no other city.
- **Score (0 to 100).** The relationship's base points (capped at 70), plus 10 for a financial topic, plus 0 to 10 for recency, plus a source-quality bonus: 5 for a known financial publisher, 10 for an official release.
- **Evidence is stored.** The full evidence list, the classifier version and a one-line reason (for example "Names toronto stock exchange in the headline") are kept with every match. The drawer shows the reason.
- **Labelled as machine-classified.** The drawer footer says that placement is classified by Ezana from the headline and summary, and is not a verified location.

## 7. Reading path

`GET /api/market-data/city-news?city=<id>` (`read.js`):

- **Normal path.** Reads stored matches for the last 7 days, up to 20 per section, plus the coverage time from provider state. CDN cache: 120 seconds.
- **Before the migration exists.** A keyless live fallback runs for that one city: one GDELT request plus the country's official feeds, classified the same way. CDN cache: 15 minutes. Marketaux and Finnhub are never called from a drawer open.
- **No placeholders.** An empty section is returned empty. The old `{ id: 'no-news', url: '#' }` placeholder is gone.

## 8. Known gaps

- GDELT returns headlines without summaries, so most GDELT records are classified on the headline alone.
- Finnhub's free plan covers US listings, so only plain US symbols are used. Company news for non-US companies comes from Marketaux and GDELT.
- Marketaux's free plan returns 3 articles per request. At 20 calls a day that is about 60 Marketaux articles a day for city news. A paid plan raises this without code changes.
- No official feed was verified for 21 of the 29 countries. Those cities rely on GDELT, Marketaux and the cache.
- Quiet hours are not implemented anywhere in Ezana's notification system, so they cannot be respected yet.

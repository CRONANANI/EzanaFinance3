# City News Engine: Visual QA, Tests and Coverage

## How the screenshots were made

The real `CityNewsDrawer` component was rendered by a local esbuild and Playwright harness with the app's own stylesheets: `theme-variables.css`, `affect-buttons.css`, the market-analysis world-monitor CSS and the drawer CSS. Two fixture payloads were used. **Every headline in them is labelled "Sample headline" and is not live news.** Sign-in, push permission and the API were stubbed.

These screenshots check layout and behaviour only. They are **not** production acceptance.

| Screenshot                                      | Viewport   | State                                                                                                       |
| ----------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| `screenshots/1440-dark.png`                     | 1440 x 900 | Dark, signed in, not following, all three sections                                                          |
| `screenshots/1440-push-denied.png`              | 1440 x 900 | Push ticked, browser permission denied: saved as in-app, notice shown, button now "Following"               |
| `screenshots/1280-popover.png`                  | 1280 x 800 | Following, subscription popover open (Unfollow, Pause, Save)                                                |
| `screenshots/1024-light.png`                    | 1024 x 768 | Light mode                                                                                                  |
| `screenshots/768-dark.png`                      | 768 x 1024 | Tablet portrait, full-width drawer                                                                          |
| `screenshots/844x390-phone-landscape.png`       | 844 x 390  | Phone landscape                                                                                             |
| `screenshots/568x320-small-phone-landscape.png` | 568 x 320  | Smallest phone landscape, full-width drawer                                                                 |
| `screenshots/844x390-light-signedout.png`       | 844 x 390  | Light mode, signed out ("Follow city" links to sign-in)                                                     |
| `screenshots/1440-empty-stale.png`              | 1440 x 900 | Empty city ("No recent financial news found for this city."), stale coverage warning, regional publications |
| `screenshots/1440-loading.png`                  | 1440 x 900 | Skeleton rows, no spinner                                                                                   |

### Real production data (GDELT integration pass, Dec 4 2026)

These are real `/api/market-data/city-news` payloads, captured from production at 16:50 UTC and rendered by the same harness. The page itself needs a sign-in, so it could not be screenshotted directly.

| Screenshot                                | Viewport   | City                                                                                                                      |
| ----------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `screenshots/real-london-1440.png`        | 1440 x 900 | London: no city-specific stories, Bank of England releases under Regional, Diageo, GSK and others under Related companies |
| `screenshots/real-newyork-1280.png`       | 1280 x 860 | New York: Verizon New York subway stories under City-specific, S&P 500 and Fed stories under Regional                     |
| `screenshots/real-newyork-1024-light.png` | 1024 x 768 | New York, light mode                                                                                                      |
| `screenshots/real-london-844x390.png`     | 844 x 390  | London, phone landscape                                                                                                   |
| `screenshots/real-addis-1440-empty.png`   | 1440 x 900 | Addis Ababa: the real empty state, with regional publications and GDELT attribution                                       |

No page errors, and no horizontal overflow at any size.

### Notes on phone portrait (390 and 320 wide)

The Market Analysis page already replaces the whole page with its "rotate your device" prompt on phones held upright (`.ma-rotate-prompt` in the world-monitor CSS, at 900px wide and below in portrait). The drawer is therefore checked in landscape on phones. Tablets at 768px and wider in portrait show the page, and were checked.

### Checks, all passing at every viewport

- No horizontal page overflow.
- The drawer is 380px wide on desktop and full width at 768px and below. Its header, topic filters and sections stay usable.
- Topic filters narrow every section. "Central banks" on the London fixture leaves 1 card.
- Escape closes the Follow popover first, then the drawer. Focus returns to the Follow button.
- No console errors or page errors.
- Branding:
  - topic filters are text only, with the selected one in emerald;
  - no card fills or section borders, only hairline rules;
  - buttons use the app-wide affectUI look (`affect-buttons.css`);
  - Bootstrap Icons only;
  - no em dashes (`npm run check:no-em-dash`);
  - branding guard clean (`npm run lint:branding`).

## Automated tests

`npm run test:city-news` (`scripts/check-city-news.mjs`): **46 tests, 46 passing** after the GDELT integration pass. That pass added real GDELT behaviour, batching, marker mapping, listing notation, company-name shadows and the minifier guard. They cover:

- **Registry and feeds:** every registry city has an evidence profile; official feeds are https and dated, and are attached by country.
- **Normalization:**
  - canonical URLs;
  - stable IDs;
  - GDELT's first-seen time kept separate from publication time;
  - missing publisher, time or description never invented;
  - no `#` URLs.
- **Deduplication:** the same URL across providers and syndicated copies are merged; different publishers covering one event are kept.
- **Classification:**
  - exchange news is city-specific for its own city only (Toronto, London, Chicago);
  - central-bank news is regional for every city in the country (Toronto and Montreal);
  - same-country cities are kept apart (New York against Boston, Miami, Chicago and San Francisco; Sydney against Melbourne; Montreal against Toronto);
  - a ticker alone gives related-company coverage, and a listing alone gives nothing (Palantir is no longer placed under San Francisco);
  - headquartered companies give related-company coverage;
  - broad words alone never place a story;
  - non-financial stories are dropped;
  - ambiguous names are guarded (London, Ontario; Santiago de Compostela; Sydney);
  - a city named only in the summary is not city-specific;
  - official releases are scoped to their own countries;
  - evidence and a reason are stored with every match.
- **The 15 required centres:** New York, Toronto, Montreal, London, Frankfurt, Tokyo, Hong Kong, Singapore, Mumbai, Dubai, Johannesburg, Lagos, Addis Ababa, São Paulo and Sydney each recognise their own exchange.
- **Queries and quotas:** every GDELT query is bounded and quoted; rotation wraps; daily budgets are respected; Finnhub gets only US symbols; the full GDELT cycle is 105 minutes or less.
- **Provider failures:** GDELT's throttle text and bad bodies; network errors; 429 with a long `Retry-After`; HTTP 500 from a feed; RSS 2.0 and RSS 1.0 parsing; BoJ spreadsheets skipped; the live fallback classifies and never returns placeholders.
- **Subscriptions:** validation of city, topics, frequency and channels; email refused; `all` collapses other topics; pause; city ID resolution from legacy and panel IDs.
- **Notifications:**
  - breaking eligibility;
  - per-article fingerprints (dedupe across cities, runs and providers);
  - daily and weekly digest timing;
  - digest ordering and topic filtering;
  - notification rows open `/market-analysis?city=<id>` through the tray's own resolver.

Other gates run on this change:

- `npm run lint:branding`: clean.
- `npm run check:no-em-dash`: clean.
- `npm run test:security`: 20 of 20.
- `test:cron-dispatch`: passing.
- `check-notification-destination`: 6 of 6.
- `lint:arch`: no errors.
- ESLint on the new files: no findings.
- `next build`: success.
- Route budgets: `/market-analysis` and `/settings` within budget.

## Coverage by city

The table shows the evidence each city can be matched on. Every city also gets GDELT discovery (city and country units), Marketaux (by country) and the news cache.

| City          | Country | Local exchange or market-body terms | HQ companies | Ambiguous name | Official feed             |
| ------------- | ------- | ----------------------------------- | ------------ | -------------- | ------------------------- |
| Addis Ababa   | ET      | 2                                   | 3            | no             | none                      |
| Auckland      | NZ      | 0                                   | 4            | no             | none                      |
| Bogotá        | CO      | 3                                   | 2            | no             | none                      |
| Boston        | US      | 2                                   | 5            | no             | Federal Reserve Board     |
| Buenos Aires  | AR      | 4                                   | 2            | no             | none                      |
| Chicago       | US      | 8                                   | 5            | no             | Federal Reserve Board     |
| Dubai         | AE      | 7                                   | 4            | no             | none                      |
| Dublin        | IE      | 2                                   | 7            | yes            | European Central Bank     |
| Frankfurt     | DE      | 4                                   | 3            | no             | European Central Bank     |
| Geneva        | CH      | 0                                   | 6            | no             | none                      |
| Hamilton      | BM      | 2                                   | 3            | no             | none                      |
| Hong Kong     | HK      | 5                                   | 5            | no             | none                      |
| Johannesburg  | ZA      | 2                                   | 5            | no             | none                      |
| Lagos         | NG      | 3                                   | 5            | yes            | none                      |
| Lima          | PE      | 3                                   | 1            | yes            | none                      |
| London        | GB      | 10                                  | 11           | yes            | Bank of England           |
| Medellín      | CO      | 0                                   | 4            | no             | none                      |
| Melbourne     | AU      | 0                                   | 5            | yes            | Reserve Bank of Australia |
| Miami         | US      | 0                                   | 4            | no             | Federal Reserve Board     |
| Montreal      | CA      | 3                                   | 7            | no             | Bank of Canada            |
| Moscow        | RU      | 2                                   | 4            | no             | none                      |
| Mumbai        | IN      | 5                                   | 6            | no             | none                      |
| Nairobi       | KE      | 2                                   | 3            | no             | none                      |
| New York      | US      | 7                                   | 11           | no             | Federal Reserve Board     |
| Paris         | FR      | 2                                   | 7            | yes            | European Central Bank     |
| San Francisco | US      | 2                                   | 7            | no             | Federal Reserve Board     |
| Santiago      | CL      | 3                                   | 5            | yes            | none                      |
| São Paulo     | BR      | 4                                   | 3            | no             | none                      |
| Seoul         | KR      | 0                                   | 4            | no             | none                      |
| Shanghai      | CN      | 5                                   | 4            | no             | none                      |
| Singapore     | SG      | 2                                   | 6            | no             | none                      |
| Stockholm     | SE      | 2                                   | 5            | no             | none                      |
| Sydney        | AU      | 2                                   | 5            | yes            | Reserve Bank of Australia |
| Tel Aviv      | IL      | 2                                   | 4            | no             | none                      |
| Tokyo         | JP      | 3                                   | 8            | no             | Bank of Japan             |
| Toronto       | CA      | 6                                   | 7            | no             | Bank of Canada            |

### Corrections to the registry

- **Geneva:** the registry lists Geneva's exchange as "SIX", but SIX Swiss Exchange is in Zurich, so Geneva has no exchange evidence.
- **Seoul:** Korea Exchange is headquartered in Busan, so Seoul has no exchange evidence.
- **Auckland:** NZX is headquartered in Wellington, so Auckland has no exchange evidence.
- **Cities without local exchange terms** (Auckland, Geneva, Medellín, Melbourne, Miami, Seoul): these can get city-specific matches only from the city's name in a headline.

## Production verification (Dec 4 2026)

Commits `8691536` (feature) and `debeabf` (provider retry and timeout) are on `main`. Vercel production deployments `dpl_dCE2Hn6N5NpX7kdkejuzEyUxwusT` and `dpl_2XE5Wxz6B3vq81TJqmh4Jek48LFT` are both READY.

Checked against the live route `GET https://ezana.world/api/market-data/city-news?city=<id>` (public; the page itself needs sign-in):

- **The migration is not applied yet.** Every response has `mode: "live"`, the keyless fallback.
- **Official feeds work in production.**
  - Toronto: 1 regional item from the Bank of Canada.
  - London: 2 from the Bank of England.
  - Tokyo: 7 from the Bank of Japan, with statistical spreadsheets filtered out.
  - Frankfurt: 11 from the ECB.
  - New York: 1 from the Federal Reserve.
  - Each item has a real publisher, publication time, link and the reason "Official release from ...".
- **GDELT does not answer within the drawer's 8 second budget.** Responses report `coverage.degraded: ["gdelt timeout"]`. An earlier deployment, without a retry, reported `fetch_failed`.
  - Ezana's macro sync does reach GDELT from Vercel: `macro_series_values` has GDELT rows to Dec 2 2026. That job allows long waits and several retries.
  - The ingestion cron allows 20 seconds per request, sends one request at a time, and retries a dropped connection once.
  - **Whether GDELT ArtList queries succeed inside the cron has not been verified.** The cron cannot run until the migration exists.
- **Lagos and Mumbai:** empty sections and the correct empty state, with no placeholder articles.
- **Not yet verifiable in production:** Follow City, the subscriptions API, stored matches, breaking alerts and digests all need the migration. They are covered here only by the automated tests and the local render.

**Next step:** apply `docs/market-analysis/SQL_city_news_engine.md` in Supabase. Then check, in this order:

1. the next `city-news-ingest` run in `ingest_runs` and `market_city_news_provider_state` (especially GDELT's `last_error`);
2. that the drawer reports `mode: "stored"`;
3. a test follow from a signed-in account.

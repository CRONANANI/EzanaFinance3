# City News Engine: Subscriptions and Notifications

## Data model

`public.market_city_subscriptions` (migration `20261204090000_market_city_news.sql`):

| Column           | Notes                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `user_id`        | References `auth.users`. Rows are deleted with the user.                                                                   |
| `city_id`        | Canonical registry ID. The format is checked: `^[a-z]+(-[a-z]+)*$`.                                                        |
| `enabled`        | `false` means paused.                                                                                                      |
| `topics`         | Any of `all`, `markets`, `central-banks`, `economy`, `companies`, `regulation`. At least one.                              |
| `frequency`      | `breaking`, `daily` or `weekly`.                                                                                           |
| `channels`       | Any of `in_app`, `push`. `email` is accepted by the schema but refused by the API until email delivery exists (see below). |
| `last_digest_at` | Set by the digest job.                                                                                                     |

- One subscription per user per city: `UNIQUE (user_id, city_id)`.
- RLS: separate select, insert, update and delete policies, all `user_id = auth.uid()`.
- The API uses the user-scoped client and also filters on `user_id`, so a user can never read or change another user's rows. The service role is used only by the cron jobs.
- Each user can follow up to 25 cities. This cap prevents abuse and has nothing to do with any provider quota.

## API: `/api/market-analysis/city-subscriptions`

| Method   | Body or query                                      | Effect                                                                                       |
| -------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET`    |                                                    | Lists the signed-in user's followed cities.                                                  |
| `PUT`    | `{ cityId, topics, frequency, channels, enabled }` | Follow, edit, pause (`enabled: false`) or resume. This is an upsert on `(user_id, city_id)`. |
| `DELETE` | `?city=<id>`                                       | Unfollow.                                                                                    |

- Signed-out requests get 401.
- If the migration has not been applied, the API answers 503 with `code: not_provisioned`. The drawer and Settings then say "not available yet".
- Validation lives in `src/lib/city-news/subscriptions.js` and is covered by tests. Unknown cities, topics, frequencies or channels are rejected, not silently dropped.

## Drawer: Follow City

- **Signed out:** "Follow city" links to sign-in and returns the user to `/market-analysis?city=<id>`.
- **Not following:** "Follow city" opens the popover:
  - **Topics:** "All relevant topics" or individual topics.
  - **Frequency:** Breaking news only, Daily digest, Weekly digest.
  - **Delivery:** In-app (on by default), Browser push (or "Push to this phone" in the apps), and Email digests, shown disabled as "not available yet".
- **Following:** the button reads "Following" (or "Paused"). The popover adds Pause or Resume, and Unfollow with an inline confirmation.
- **Push consent:** push permission is requested **only** when the user has ticked push and pressed Save. In the apps this calls `enableNativePush()`; on the web it calls `useNotifications().subscribe()`. Following a city never prompts for permission. If permission is declined, the subscription is saved without push and the popover says so.
- Changes save straight away through the API and update both the drawer and Settings.

## Settings > Notifications

- **"City News" switch:** in the existing list (`notification_prefs.city_news`). Turning it off stops all city alerts and digests.
- **"City news" section:** lists each followed city with its topics, channels and Active or Paused status. Each row has a frequency dropdown (EzDropdown), Pause or Resume, Manage (opens the city drawer) and Unfollow.
- **Independent of inferred interests:** following a city does not depend on the behavioural interest profile. Following London means London news, whether or not London was ever inferred from activity.

## Breaking alerts

These are sent by the ingestion job after each run (`deliverBreaking`). A match is eligible when:

- it was stored for the first time in this run; and
- it is fresh: published, or first seen, in the last 6 hours; and
- it is either city-specific with a score of 55 or more, or an official central-bank release for that country.

Delivery rules:

- Only subscribers with `frequency = 'breaking'`, `enabled = true` and a matching topic receive it.
- **One alert per user per article.** The fingerprint is `city-news:<articleId>`, claimed in `notification_delivery_log`. An article that matches two followed cities, is ingested again, or comes from two providers alerts the user once.
- At most 3 breaking city alerts per user per run.
- The persona's daily cap counts everything the user received that day.
- **Notification row:** `type: 'city_news'`. Title: `"<City>: <Topic>"`. The content holds the headline, then `publisher · topic · relationship · published <UTC time>` (or `first seen ...`), then `↳ /market-analysis?city=<id>`. The notification tray opens that city's drawer.
- **Push:** only when the subscription's channels include `push`. Phones get it through `insertNotificationAndPush` (which has its own cap of 20 a day); browsers through `sendPushNotification`.

## Digests

These are sent by `/api/cron/city-news-digest`, daily at 12:41 UTC (`deliverDigests`).

| Frequency | Window   | When sent                                                          |
| --------- | -------- | ------------------------------------------------------------------ |
| Daily     | 24 hours | When 20 or more hours have passed since `last_digest_at`           |
| Weekly    | 7 days   | On Mondays, when 6 or more days have passed since `last_digest_at` |

- **Selection is deterministic.** Articles are filtered by the subscriber's topics, then ordered: city-specific, then related company, then regional; within each, by score, then recency. The top 5 are used. No text-generation model is involved.
- **Content:** title `"<City> daily digest · N stories"`; the lead headline with its publisher, then "Plus N more stories", then `↳ /market-analysis?city=<id>`.
- **Empty digests are not sent.** `last_digest_at` still advances, so the next period starts fresh.
- **Deduplication:** the fingerprint is `city-digest:<frequency>:<city>:<YYYY-MM-DD | ISO week>`. Daily caps and the `city_news` switch apply.

## Known gaps

- **Email:** Ezana's email rules require each notification-class email to have a settings switch, a one-click unsubscribe category and a postal address footer (`docs/EMAIL_RULES.md`). None of these exists yet for city news, so email delivery is refused until they are added.
- **Quiet hours:** no quiet-hours setting exists in Ezana yet.
- **Web push daily cap:** web push follows the per-run and persona caps but has no separate daily cap. Native push keeps its cap of 20 a day.

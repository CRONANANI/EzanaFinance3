# Demo access for prospects

A prospect gets a private link. One press opens a demo account: the Personal version of Ezana, with no sign-up, no
password and no email. The link ends on its date, or the moment an administrator switches it off.

## Giving one out

1. Open **Admin, Demo access** (`/admin/demo-access`).
2. Press **New demo link**, say who it is for and choose 7, 14 or 30 days.
3. Copy the link. It is shown once. Send it to that one person.

The same page shows each link: whether it was opened, how often, when last, and when it ends. **Switch off** stops the
link and signs out whoever is using it. **Start again** deletes what was done in that demo, and the same link opens a
fresh account until the same date.

To stop every demo at once, set `DEMO_ACCESS=off` in the server's environment.

## What a demo account opens

| Open                                                              | Closed                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------- |
| Home, Dashboard, US Equities, Global Markets, Alternative Markets | Inside the Capitol, Quant Lab, Betting, Kairos, Centaur       |
| Sonar, Watchlist, Datasets, Ezana Echo                            | Real Estate                                                   |
| Trading home and the practice portfolio, Learning Center          | Opening a brokerage account, real orders, payments and plans  |
| Community with sample posts, its own profile, Professional drafts | Posting, messages, follows, other members' profiles, Settings |
| Help Center and the public pages                                  | Leaderboard, Badges, Terminal, Financial Analytics, exports   |
|                                                                   | Everything for councils, partners and administrators          |

The lists are in `src/lib/auth/demo-scope.js`. Everything else is closed, pages and APIs alike, so something new is
closed until it is added there on purpose. A new API inside a group that is already open, such as Sonar or the Learning
Center, follows its group. The middleware applies them to every request, and the menus leave out what is
closed.

## What keeps it apart

- **From members:** the database refuses a demo account every write outside its own work (`docs/security/sql/25_DEMO_ACCESS.md`).
  It sees sample posts in the community, marked as samples, and no member's post or name there. Members do not see it.
- **From the numbers:** it is marked `is_demo`, which the member counts already leave out. Visits are counted on the admin page only.
- **From costs:** 40 questions a day for each demo and 150 a day for all of them together, 15 of a demo's questions to Sonar and 2 of
  those deep research. When the count cannot be read, no question is asked. 150 requests a minute.
- **From payments and email:** no payment, brokerage or message API is open to it, and it has no mailbox.

## Where it is

| What                             | Where                                                        |
| -------------------------------- | ------------------------------------------------------------ |
| Which pages and APIs, and limits | `src/lib/auth/demo-scope.js`, applied in `src/middleware.js` |
| Links and accounts               | `src/lib/demo/access.js`                                     |
| Opening a link                   | `/demo/open/[token]`, `POST /api/demo/open`                  |
| The admin page                   | `/admin/demo-access`, `/api/admin/demo-access`               |
| Table and database rules         | `docs/security/sql/25_DEMO_ACCESS.md`                        |
| Tests                            | `npm run test:middleware`                                    |

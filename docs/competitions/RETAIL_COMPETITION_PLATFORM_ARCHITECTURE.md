# Hosted (retail) competitions: architecture

Stock market games that Ezana partners with hosting turned on run for regular users. Games are **unrated** (no Elo) and offer **no prizes** in v1.

## Why separate tables

Host games live in `hosted_competitions*`, not in `public.competitions`:

- The Elo scorer cron scores every ended row of `public.competitions`. Host games must never be rated.
- `public.competitions` is readable by every signed-in user. Private and invite-only games must not be.
- The organisational investment council competition workflows (`/org-competitions`, council rankings) are untouched.

## Layers

| Layer                                                                                                                    | Where                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Rules, presets, parity catalog (pure)                                                                                    | `src/lib/competitions/retail/rules.js`                                                                        |
| NYSE calendar 2026 to 2027, hours, early closes (pure)                                                                   | `market-calendar.js`                                                                                          |
| Order checks, valuation, drawdown, ledger replay (pure)                                                                  | `engine.js`                                                                                                   |
| Ranking and tie rules (pure)                                                                                             | `leaderboard.js`                                                                                              |
| Game phase from dates and status (pure)                                                                                  | `phase.js`                                                                                                    |
| Server quotes: provider order and refusals (`price-sources.js`), last saved price in `market_last_prices` (`pricing.js`) | `price-sources.js`, `pricing.js`                                                                              |
| Host and participant checks                                                                                              | `access.js`                                                                                                   |
| Competitions: create, copy, publish, lists                                                                               | `service-games.js`                                                                                            |
| Registration, sign-up, leaving, the funnel                                                                               | `service-entry.js`, `invite-cookie.js`, `entry-copy.js`                                                       |
| Invitations: links, emails, lists                                                                                        | `service-invites.js`, `qr.js`                                                                                 |
| Outbox and delivery reports                                                                                              | `messages.js`, `resend-webhook.js`                                                                            |
| Close, findings, final results                                                                                           | `cron.js`, `results.js`, `integrity.js`                                                                       |
| Desk, orders, resets, standings                                                                                          | `service-trading.js`                                                                                          |
| Host console, announcements, reports                                                                                     | `service-host.js`                                                                                             |
| Partner invites                                                                                                          | `partner-invites.js`                                                                                          |
| Scheduler (every three hours)                                                                                            | `cron.js`, job `retail-competitions` in `src/lib/cron/dispatch-registry.js`                                   |
| Fictional demo game                                                                                                      | `demo.js`                                                                                                     |
| Competition-only scope                                                                                                   | `src/lib/auth/competition-scope.js`, enforced in `src/middleware.js`                                          |
| Database                                                                                                                 | `supabase/migrations/20261207100000_hosted_competitions.sql` (copy-paste scripts in `docs/competitions/sql/`) |

All tables have RLS on and **no policies**: only the service role reads or writes them, through `/api/retail-competitions/*`, which check host, co-host or participant on the server.

## Order flow

1. The browser sends symbol, side, type, size and a `clientRequestId`. It never sends an executable price.
2. The server fetches a quote (`pricing.js`), rejects a stale quote (older than 20 minutes), a non-US-equity exchange, or a likely mutual fund.
3. `evaluateOrder()` applies the game's rules: market hours, minimum price, position limit, day-trading rule, max trades a day, cash or buying power, short collateral.
4. `hosted_competition_place()` checks that trading is open, the person is in and the account has not moved since step 3, then `hosted_competition_execute()` runs in the same transaction: it locks the account row, re-checks cash and holdings, writes the order, the immutable fill and the ledger entry, and updates holdings. A repeated `(participant, clientRequestId)` returns the first result.
5. Orders placed while the market is closed, and limit or stop orders that have not triggered, rest. The job, and the first person to open their portfolio (at most every five minutes), re-price them during market hours and fill them through `hosted_competition_fill_checked()`.

## Scheduler

Every three hours, idempotent, under the cron lock:

1. Lifecycle (`hosted_competition_advance()`, also run when anyone opens a page after the moment has passed): published to active at the trading start (practice accounts reset first, recorded in the ledger); active to ended at the trading end (open orders expire).
2. Open orders: fill resting orders that trigger.
3. From 20 minutes after the close until the next open: margin interest and borrow fees (idempotent per account and day), then one valuation snapshot per account, storing the positions and prices used, and a provisional standings snapshot.
4. Reconciliation: each account's cash must equal the sum of its ledger; a mismatch goes to the game's audit log.
5. Results: an ended competition with the valuation of its last trading day becomes `finalized`, and everyone is emailed. An open finding holds it for up to three days.
6. Reminders and the outbox (`INVITATIONS_AND_COMMUNICATIONS.md`).

## Pages

| Page                                                | Who                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/c`                                                | Public directory of public games                                                                  |
| `/c/[slug]`                                         | Game page: sign up, sign in, confirm email, join, trade, standings, rules, announcements          |
| `/c/full-access`                                    | Where a competition-only account lands if it tries the rest of Ezana                              |
| `/partner/join`                                     | Private partner invite redemption (password only)                                                 |
| `/partner-dashboard/welcome`                        | Six-step partner walkthrough, ending on the studio                                                |
| `/partner-dashboard/competitions`                   | The competitions a host runs: search, states, templates; an invented example before the first one |
| `/partner-dashboard/competitions/new`, `/[id]/edit` | Six-step creation studio                                                                          |
| `/partner-dashboard/competitions/[id]/published`    | The links and QR codes to share                                                                   |
| `/partner-dashboard/competitions/[id]`              | Host console                                                                                      |
| `/admin/partner-invites`                            | Admins create and revoke partner invites                                                          |

## Before it works

The migrations `20261207100000_hosted_competitions.sql` and `20261231200000_hosted_competitions_launch.sql`; `SQL_05` and `SQL_07` verify. Until then every endpoint answers "not enabled yet" and the pages show an empty state.

Day-to-day running, scale and known limits: `OPERATING_A_COMPETITION.md`.

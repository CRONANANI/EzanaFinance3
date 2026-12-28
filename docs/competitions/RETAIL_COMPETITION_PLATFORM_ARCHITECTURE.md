# Hosted (retail) competitions: architecture

Stock market games that Ezana partners with hosting turned on run for regular users. The first host is Anwar Husain. Games are **unrated** (no Elo) and offer **no prizes** in v1.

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
| Games, joining, sign-up                                                                                                  | `service-games.js`                                                                                            |
| Desk, orders, resets, standings                                                                                          | `service-trading.js`                                                                                          |
| Host console, invites, messages, exports                                                                                 | `service-host.js`                                                                                             |
| Partner invites                                                                                                          | `partner-invites.js`                                                                                          |
| Scheduler (every 5 minutes)                                                                                              | `cron.js`, job `retail-competitions` in `src/lib/cron/dispatch-registry.js`                                   |
| Fictional demo game                                                                                                      | `demo.js`                                                                                                     |
| Competition-only scope                                                                                                   | `src/lib/auth/competition-scope.js`, enforced in `src/middleware.js`                                          |
| Database                                                                                                                 | `supabase/migrations/20261207100000_hosted_competitions.sql` (copy-paste scripts in `docs/competitions/sql/`) |

All tables have RLS on and **no policies**: only the service role reads or writes them, through `/api/retail-competitions/*`, which check host, co-host or participant on the server.

## Order flow

1. The browser sends symbol, side, type, size and a `clientRequestId`. It never sends an executable price.
2. The server fetches a quote (`pricing.js`), rejects a stale quote (older than 20 minutes), a non-US-equity exchange, or a likely mutual fund.
3. `evaluateOrder()` applies the game's rules: market hours, minimum price, position limit, day-trading rule, max trades a day, cash or buying power, short collateral.
4. `hosted_competition_execute()` runs in one transaction: it locks the account row, re-checks cash and holdings, writes the order, the immutable fill and the ledger entry, and updates holdings. A repeated `(participant, clientRequestId)` returns the first result.
5. Orders placed while the market is closed, and limit or stop orders that have not triggered, rest. The cron re-prices them during market hours and fills them through `hosted_competition_fill_open()`.

## Scheduler

Every 5 minutes, idempotent, under the cron lock:

1. Lifecycle: published to active at the trading start (practice accounts reset first, recorded in the ledger); active to ended at the trading end (open orders expire).
2. Open orders: fill resting orders that trigger.
3. After the close: margin interest and borrow fees (idempotent per account and day), then one valuation snapshot per account, storing the positions and prices used, and a provisional standings snapshot.
4. Reconciliation: each account's cash must equal the sum of its ledger; a mismatch goes to the game's audit log.
5. Finalization: an ended game with its last valuation in gets a final standings snapshot and status `finalized`.

## Pages

| Page                                                | Who                                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `/c`                                                | Public directory of public games                                                         |
| `/c/[slug]`                                         | Game page: sign up, sign in, confirm email, join, trade, standings, rules, announcements |
| `/c/full-access`                                    | Where a competition-only account lands if it tries the rest of Ezana                     |
| `/partner/join?invite=`                             | Private partner invite redemption (password only)                                        |
| `/partner-dashboard/welcome`                        | Six-step partner walkthrough, ending on the studio                                       |
| `/partner-dashboard/competitions`                   | A host's games, plus the fictional demo game                                             |
| `/partner-dashboard/competitions/new`, `/[id]/edit` | Six-step creation studio                                                                 |
| `/partner-dashboard/competitions/[id]`              | Host console                                                                             |
| `/admin/partner-invites`                            | Admins create and revoke partner invites                                                 |

## Before it works

Run `docs/competitions/sql/SQL_01` to `SQL_04` in Supabase, then `SQL_05` to verify. Until then every endpoint answers "not enabled yet" and the pages show an empty state.

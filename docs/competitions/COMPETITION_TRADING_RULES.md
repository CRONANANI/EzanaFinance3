# Competition trading rules

The engine is `src/lib/competitions/retail/engine.js` (checks) and `hosted_competition_execute()` (the transaction). Both apply the same arithmetic; the tests replay one sequence through both and compare cash to the cent.

## Supported in v1

| Rule                  | Behaviour                                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Universe              | US stocks and ETFs on NASDAQ, NYSE, NYSE American, NYSE Arca, Cboe. Likely mutual funds (5 letters ending in X) are refused.                                                                                                      |
| Price                 | Fetched by the server from the providers in `COMPETITION_PRICE_SOURCES`, in order (default FMP). Quotes older than 20 minutes are refused. The browser never sends an executable price.                                           |
| Missing or late price | An order waits or is refused; it never fills on a saved price. Holdings show the last saved price with its time, or cost when there is none, and the desk, standings and host console say so. Daily results wait for live prices. |
| Hours                 | NYSE regular session, America/New_York, with the 2026 to 2027 holidays and early closes. Orders outside hours rest until the open.                                                                                                |
| Order types           | Market, limit, stop. Resting orders are checked every three hours and when a participant opens their portfolio (at most every five minutes), and fill at the price of that moment.                                                |
| Minimum price         | Separate minimums to buy and to short.                                                                                                                                                                                            |
| Fractional shares     | On or off.                                                                                                                                                                                                                        |
| Commission            | Flat dollars or a percentage of the trade, or zero.                                                                                                                                                                               |
| Position limit        | Maximum share of the portfolio in one stock, checked at order time.                                                                                                                                                               |
| Day trading           | When off, a position bought today cannot be sold today. Optional max trades a day.                                                                                                                                                |
| Short selling         | Requires collateral (a percentage of the short value); optional annual borrow fee, charged daily.                                                                                                                                 |
| Margin                | Borrow up to a percentage of starting cash; annual interest charged daily on a negative cash balance; a margin-call level.                                                                                                        |
| Resets                | Optional, limited per player, with an optional last date.                                                                                                                                                                         |
| Practice period       | Optional; reset at the trading start.                                                                                                                                                                                             |

## Not supported (shown off with a reason)

Mutual funds (end-of-day fill model not built), OTC (coverage not verified), Toronto stocks and CAD accounts (coverage and FX not verified), sector cap, minimum holdings, prizes (contest-law review).

No rule is described as working until it passes execution, settlement, valuation and leaderboard tests.

## Integrity

- **Immutable fills and cash.** Fills, the cash ledger and rule versions are append-only: triggers block UPDATE and DELETE. A correction is a new ledger entry.
- **Transaction-safe cash.** Each order runs in one database function that locks the account row; a repeated `clientRequestId` returns the first result instead of filling twice.
- **Resets keep history.** A reset closes positions by writing a `reset` ledger entry whose `detail` stores the cash before and the positions given up. Earlier fills stay.
- **Versioned rules.** Every rules change is a new version; each order records the version it ran under.
- **Reproducible standings.** Each daily valuation stores the positions and prices it used. `replayAccount()` rebuilds cash and holdings from the ledger and fills alone, and the cron checks every account's cash against its ledger each day.

- **Splits and dividends are not applied.** A price that falls or rises by about half or more in a day is raised as a finding before results are final.

## Ranking and ties

Ranked by total return on starting cash. Ties are broken in this order:

1. Higher total return.
2. Lower maximum drawdown, **only when both players have at least 5 days of valuations** (`MIN_DRAWDOWN_DAYS`). Drawdown on fewer days says little, so it is skipped.
3. Fewer trades (the explicit fallback when there is not enough history).
4. Still level: the rank is shared.

Players below the game's minimum trades are listed as unranked. Live standings are provisional; the final standings use the closing prices of the last trading day. Someone who left, was removed or was disqualified holds no rank.

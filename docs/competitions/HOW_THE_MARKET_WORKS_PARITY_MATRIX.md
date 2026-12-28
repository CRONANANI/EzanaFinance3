# How the Market Works parity matrix

Every setting in the How the Market Works (HTMW) contest form, what HTMW does, and what Ezana hosted competitions do. The source of truth is `SETTINGS_CATALOG` in `src/lib/competitions/retail/rules.js`; `npm run test:retail-competitions` fails if a row here goes missing.

A setting that is not built is shown switched off in the studio with its reason, and `normalizeRules()` forces it to its safe value whatever a browser sends.

| Setting                      | HTMW                                    | Ezana                                                                                 | Status                               |
| ---------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------ |
| Contest name and description | Yes, used for search                    | Yes, plus banner image and host profile                                               | Supported                            |
| Group type                   | Required, for HTMW stats                | Optional tag (class, club, community, friends, council)                               | Supported                            |
| Expected number of users     | An estimate only                        | An estimate, plus an optional hard player cap                                         | Supported                            |
| Currency                     | Chosen; FX applied on every trade       | USD accounts. CAD accounts and FX wait on TSX data                                    | Blocked by market-data coverage      |
| Initial cash                 | $10,000 to $500,000                     | $1,000 to $10,000,000, with presets                                                   | Supported                            |
| Registration dates           | Separate from trading dates             | Same, editable until trading starts                                                   | Supported                            |
| Practice period              | No                                      | Optional: trade from registration, reset at the trading start                         | Supported                            |
| Trading dates                | Start and end                           | Start and end; end can be extended while running                                      | Supported                            |
| Weekly standings emails      | No                                      | Planned                                                                               | Requires extension                   |
| Public or private            | Public, or private with password        | Open, request to join, invite link only, password; public or unlisted                 | Supported                            |
| Host sees all trades         | Yes                                     | Yes, in every join mode                                                               | Supported                            |
| Minimum price to buy         | Host-set                                | Host-set, default $1.00                                                               | Supported                            |
| Minimum price to short       | Host-set, default $3.00                 | Host-set, default $3.00                                                               | Supported                            |
| Margin                       | On/off, borrow up to initial cash at 8% | On/off; host sets borrow limit, rate and margin-call level                            | Supported                            |
| Short selling                | On/off, no margin requirement           | On/off, with collateral requirement and optional borrow fee                           | Supported                            |
| Day trading                  | On/off (same-day round trip)            | Same, plus an optional max trades per day                                             | Supported                            |
| US stocks and ETFs           | Yes                                     | Yes (NYSE, Nasdaq, NYSE American, NYSE Arca, Cboe)                                    | Supported                            |
| US mutual funds              | Yes                                     | Off: end-of-day fill model not built                                                  | Requires a new execution model       |
| US OTC                       | Yes                                     | Off: provider coverage not verified                                                   | Blocked by market-data coverage      |
| Toronto stocks               | Yes                                     | Off: TSX coverage and FX not verified                                                 | Blocked by market-data coverage      |
| Commission                   | Flat $ per trade                        | Flat $ or % per trade; zero allowed                                                   | Supported                            |
| Position limit               | Max % of portfolio in one stock         | Same                                                                                  | Supported                            |
| Sector cap                   | No                                      | Planned: needs sector data at order time                                              | Requires extension                   |
| Minimum number of holdings   | No                                      | Planned: final-eligibility rule                                                       | Requires extension                   |
| Portfolio resets             | On/off                                  | On/off, with a reset limit and a last-reset date                                      | Supported                            |
| Fractional shares            | No                                      | On/off                                                                                | Supported                            |
| Order types                  | Market and limit                        | Market, limit and stop                                                                | Supported                            |
| Assignments                  | Track tasks on the site                 | Trade, trade count and thesis tasks tracked; lesson, watchlist and reflection planned | Partially implemented                |
| Edit after creating          | Yes                                     | Yes; every change logged, announced and versioned; trading rules lock at the start    | Supported                            |
| Sharing                      | Link and Join Contest search            | Share link, invite links, public game directory; email invites planned                | Partially implemented                |
| Prizes                       | Contests with prizes (separate product) | Not offered: needs a Canadian contest-law review                                      | Blocked by licensing or legal review |

## Totals

- Supported: 21
- Partially implemented: 2
- Requires extension: 3
- Requires a new execution model: 1
- Blocked by market-data coverage: 3
- Blocked by licensing or legal review: 1

## Beyond HTMW

- Request-to-join, invite-link-only and password join modes, with per-link use limits, expiry and auto-approval.
- Co-hosts, a host console with integrity flags (players trading in lockstep), rejected-order review and CSV exports.
- Versioned rules: every change is stored, announced to players, and results-changing settings lock at the trading start.
- Published ranking and tie rules, daily valuation snapshots and a reproducible leaderboard.
- Stop orders, fractional shares, percentage commission, margin interest and short borrow fees.

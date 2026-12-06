# Competition creation studio

`/partner-dashboard/competitions/new` (and `/[id]/edit`), component `src/components/competitions/retail/Studio.jsx`.

## Steps

1. **Basics**: name, group type, description, tags, banner link, expected players.
2. **Dates**: registration open and close, trading start and end, optional practice period (players trade from registration; portfolios reset at the trading start, recorded in the ledger).
3. **Cash and securities**: preset (Casual, Classroom, Strict), starting cash ($1,000 to $10,000,000), minimum buy price, securities (US stocks and ETFs on; mutual funds, OTC and Toronto shown off with the reason), fractional shares, limit and stop orders.
4. **Trading rules**: short selling (minimum price, collateral, borrow fee), margin (borrow limit, interest, margin-call level), day trading, max trades a day, flat or percentage commission, position limit, portfolio resets (limit and last date). Sector cap and minimum holdings are shown off with the reason.
5. **Joining**: open, request to join, invite link only, or password; public or unlisted; player cap; minimum trades to be ranked.
6. **Review**: the plain-language rule list players will see, then Save draft or Publish.

## Behaviour

- New games keep a local draft in the browser (never the password) until saved.
- The server re-validates everything with `normalizeRules()`; a failed save jumps to the step with the first error.
- Publishing needs both trading dates, with the end in the future.
- After trading starts, results-changing settings (`LOCKED_AFTER_START`) are locked in the form and refused by the server. Other changes bump the rules version, are stored in `hosted_competition_rule_versions` and announced to players with an optional change note.

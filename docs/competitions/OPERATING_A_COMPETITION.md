# Operating a competition

For whoever supports a host. What the host sees is in the help center, under Hosting Stock Market Competitions.

## Bring a host on

1. `/admin/partner-invites`: name, email, hosting on. Send the link. It works once, for 14 days.
2. The host chooses a password (or signs in, if they already have an account), confirms their email with a code, and lands on the tour.
3. Check `/admin/partner-invites`: the invite shows as used. Hosting is `partners.can_host_competitions`, set only by the server. No host has any other right.

## First competition

1. Competitions, Create competition, the University classroom or Beginner template.
2. Registration open from publication, trading from a Monday 9:30 a.m. New York time, at least a week of trading.
3. Private invitation for a class, open registration for a public one.
4. Publish, copy the private link, and open it in a private window to see what people see.
5. Invite a few people first. Overview shows visits, registrations and first trades.

## While it runs

- Overview lists what needs a decision. Trading activity holds findings and refused orders.
- The job runs every three hours (`retail-competitions`): start and end, resting orders, the daily close, results, reminders, the outbox. Opening a portfolio also checks that competition's resting orders, at most every five minutes, and a start or end that is due happens the moment anyone opens the page.
- The close is settled from 20 minutes after the market closes, and any run before the next open catches up. A missing price holds the day; it is never filled in at cost.

## Results

Results are the standings at the closing prices of the last trading day. They become final by themselves. With an open finding they wait up to three days for the host, who can also publish them from Overview.

## When something is wrong

| What                        | Where to look                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| A day without valuations    | `prices_missing` in the record of the competition, and the run log: which provider refused |
| Cash and ledger disagree    | `reconciliation_mismatch` in the record. Nothing corrects it by itself                     |
| Emails stay queued          | the run log and the email provider's quota; the next run sends them                        |
| Emails never show Delivered | `RESEND_WEBHOOK_SECRET` is missing or wrong                                                |
| Someone cannot get in       | the page names the reason. The host sends a new invitation or raises the limit             |

## Scale

Sized for competitions of up to a few hundred active participants, and tested with concurrent registration on a real database. Lists are paged, standings come from one query and are kept for 30 seconds, prices are shared by everyone. What limits it first is the price plan (one request for each batch of held stocks, every 30 seconds while someone looks) and the email plan. Ask before a host expects more than 1,000 people.

## Known limits

- Stock splits and dividends are not applied to holdings. A price that jumps like a split is a finding.
- Limit and stop orders are checked several times a day, not every second, and fill at the price of that moment.
- The market calendar ends with 2027. Trading stops on dates it does not cover.
- US stocks and ETFs in US dollars only. No assignments, sector cap or minimum holdings in the console.
- The account of a host with competitions cannot be deleted until the competitions have another owner. Participants' accounts can: their trades stay, without their name.

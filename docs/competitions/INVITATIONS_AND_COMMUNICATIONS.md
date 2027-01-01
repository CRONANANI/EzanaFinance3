# Invitations and communications

Code: `service-invites.js`, `service-entry.js`, `invite-cookie.js`, `messages.js`, `resend-webhook.js`, `qr.js` in `src/lib/competitions/retail/`.

## Two kinds of invitation

|                | Link                    | Email                                           |
| -------------- | ----------------------- | ----------------------------------------------- |
| For            | a group                 | one address                                     |
| Uses           | no limit, or the host's | one                                             |
| Who can use it | whoever holds it        | only the address it was sent to                 |
| Shown again    | no, replace it          | no, send it again (after an hour) or replace it |

The database holds a SHA-256 hash, never the link. The token of an emailed invitation is worked out from the message when it is sent (an HMAC), so a retry sends the same link and nothing readable is stored.

## What opening a link does

1. The middleware moves the token from the address into an HTTP-only cookie and redirects to the clean address. It never reaches the page, analytics, a referrer or a log line of ours.
2. Nothing is used. Link previews and mail scanners run no script and change nothing.
3. The page says what stands in the way, in words from `entry-copy.js`, with one next step.
4. Registering locks the competition and the invitation in one transaction (`hosted_competition_register`): limit, use count, address, approval and opening cash are decided together.
5. What was typed is kept in `hosted_competition_registrations` until the email is confirmed, so someone can finish tomorrow or on another device. Kept for 30 days.

## Accounts

- New people get a competition-only account and a waitlist entry that names the competition.
- People with an account keep it and everything it opens.
- Nobody takes part before their email address is confirmed by code. There is no sign-in by email link or code: a code confirms an address, it is not a way to sign in.

## The outbox

Every email is a row in `hosted_competition_messages` with a dedupe key, so a repeated job or a double click sends nothing twice. `drainMessages()` claims rows (`for update skip locked`), sends them with the row's id as the provider's idempotency key, and records the answer. Failed sends wait longer each time, five times at most; an exhausted quota waits six hours without counting a try.

`queued`, `sending`, `sent`, then `delivered`, `bounced` or `complained` from the provider's signed report (`/api/webhooks/resend`), or `failed` or `suppressed`. **Sent is not delivered**, and the console says so. A bounce or a complaint puts the address in `email_suppressions`.

| Email                                                                             | Class                                                              | When              |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------- |
| Invitation, and a reminder 48 hours before registration closes                    | carries its own way to say no                                      | the host sends it |
| Registered, request received, approved, declined, removed, disqualified, restored | operational                                                        | at once           |
| Change of rules or dates, cancelled, final results                                | operational                                                        | at once           |
| Starts tomorrow, ends tomorrow, announcement, weekly rank                         | optional: unsubscribe link and the Competitions switch in Settings | at the time       |

## Limits

200 addresses at a time; 200 invitations a host and day (`COMPETITION_INVITES_PER_DAY`, at most 5,000); three emailed announcements a day; one address at most once an hour. No web addresses in a personal message.

## Settings it needs

| Variable                              | For                                                                                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | sending                                                                                                                                                                                                      |
| `EMAIL_UNSUBSCRIBE_SECRET`            | invitation tokens and opt-out links. Changing it makes emailed invitations not yet sent, and opt-out links already sent, invalid; invitations already sent keep working, because only their hash is compared |
| `RESEND_WEBHOOK_SECRET`               | delivery reports. Without it emails stay at Sent                                                                                                                                                             |
| `COMPETITION_INVITES_PER_DAY`         | optional                                                                                                                                                                                                     |

In Resend, add a webhook to `https://ezana.world/api/webhooks/resend` for `email.delivered`, `email.bounced`, `email.complained` and `email.failed`, and put its signing secret in `RESEND_WEBHOOK_SECRET`.

# Competition security and RLS

## Database

- RLS is on for every `hosted_competition*` table and `email_suppressions`, with no policies. Only the service role can read or write them. Browser Supabase clients get nothing.
- Every function (`hosted_competition_*`, `claim_partner_invite`, `release_partner_invite`) is revoked from `public`, `anon` and `authenticated` and granted to `service_role` only.
- `partners_guard_hosting` blocks signed-in JWTs from changing the hosting permission.
- Fills, the cash ledger and rule versions are append-only.
- Registration, decisions, the start and end of trading, orders and results each run in one function that locks the competition or the account first, so a limit, an invitation or a balance cannot be passed by two requests at once (`npm run test:competition-launch-db` runs them against a real Postgres, in parallel).
- An order is refused where it executes when trading is closed, the person is not in, or the account moved since the rules were checked.
- Deleting an account removes the person from a competition and keeps the trades (`hosted_competition_forget_user`).
- The bucket `competition-banners` is readable by everyone and written by the server only, after the picture has been decoded and drawn again.
- `docs/competitions/sql/SQL_05_verify_install.md` checks all of the above after install.

## APIs

- Every route under `/api/retail-competitions` authenticates (`withApiGuard` or `getAuthUser`), except account sign-up (IP rate-limited, 5 per 10 minutes) and opting out of invitations (a signed link; opening it changes nothing). Joining is rate-limited too.
- Host handlers call `requireHostedGame()`; participant handlers check an approved entry.
- Private game passwords are scrypt hashes; invite tokens are stored as SHA-256 hashes and shown once.
- An unlisted competition by invitation answers with nothing but "by invitation", not even its name, until the visitor holds a working invitation.
- An invitation never appears in a page, an analytics event, a log or a redirect (`invite-cookie.js`).
- Host lists and reports check hosting on every request and hold only that competition's people. Cells that start like a formula are made harmless, and each download is noted.
- `/api/webhooks/resend` accepts only a fresh, signed report.
- Responses carry `Cache-Control: private, no-store`.

## Competition-only accounts

A player who signs up on a game page gets `app_metadata.access_scope = 'competition'` (set by the server with the admin API; a user cannot edit `app_metadata`). The middleware enforces it:

- **APIs**: any route outside `/api/retail-competitions`, `/api/partner-invite`, `/api/auth/` and `/api/health` answers 403. The scope is read from the session cookie claims, or from a Bearer token's claims.
- **Pages**: every protected page and `/trading` redirect to `/c/full-access`.

The scope is lifted when the waitlist entry is approved (`upgradeCompetitionAccount`) or the user is granted partner access. Both clear the name: the account service merges what it is given, so leaving a name out would keep it.

**Known follow-up.** Older tables that are readable by the `authenticated` role through RLS policies are still readable by a competition-only token through direct Supabase REST calls. Adding `access_scope` checks to those policies is the next hardening step; the new competition tables are not affected (service role only).

## Email ownership

Joining requires `profiles.email_verified`, confirmed with the existing six-digit code (`/api/auth/send-verification`, `/api/auth/verify-code`). Partner accounts go through the existing first-sign-in code gate.

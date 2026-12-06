# Competition security and RLS

## Database

- RLS is on for all 16 new tables, with no policies. Only the service role can read or write them. Browser Supabase clients get nothing.
- Every function (`hosted_competition_*`, `claim_partner_invite`, `release_partner_invite`) is revoked from `public`, `anon` and `authenticated` and granted to `service_role` only.
- `partners_guard_hosting` blocks signed-in JWTs from changing the hosting permission.
- Fills, the cash ledger and rule versions are append-only.
- `docs/competitions/sql/SQL_05_verify_install.md` checks all of the above after install.

## APIs

- Every route under `/api/retail-competitions` authenticates (`withApiGuard` or `getAuthUser`), except account sign-up, which is IP rate-limited (5 per 10 minutes). Joining is rate-limited too.
- Host handlers call `requireHostedGame()`; participant handlers check an approved entry.
- Private game passwords are scrypt hashes; invite tokens are stored as SHA-256 hashes and shown once.
- Responses carry `Cache-Control: private, no-store`.

## Competition-only accounts

A player who signs up on a game page gets `app_metadata.access_scope = 'competition'` (set by the server with the admin API; a user cannot edit `app_metadata`). The middleware enforces it:

- **APIs**: any route outside `/api/retail-competitions`, `/api/auth/` and `/api/health` answers 403. The scope is read from the session cookie claims, or from a Bearer token's claims.
- **Pages**: every protected page and `/trading` redirect to `/c/full-access`.

The scope is lifted when the waitlist entry is approved (`upgradeCompetitionAccount`) or the user is granted partner access.

**Known follow-up.** Older tables that are readable by the `authenticated` role through RLS policies are still readable by a competition-only token through direct Supabase REST calls. Adding `access_scope` checks to those policies is the next hardening step; the new competition tables are not affected (service role only).

## Email ownership

Joining requires `profiles.email_verified`, confirmed with the existing six-digit code (`/api/auth/send-verification`, `/api/auth/verify-code`). Partner accounts go through the existing first-sign-in code gate.

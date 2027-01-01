# Partner host access and private invites

## Hosting is a permission, not a partner type

Any partner can host when `partners.can_host_competitions` is true. It is **server-authoritative**:

- The `partners_guard_hosting` trigger rejects any change to `can_host_competitions` or `host_enabled_at` from an `anon` or `authenticated` JWT. Only the service role (the admin flow and invite redemption, through `grantPartnerAccess({ canHost })`) can set it.
- `hostStanding()` reads the flag on every host request. Every host handler calls `requireHostedGame(db, user, id)`, which also requires the user to be the game's host or a co-host who can host.
- A host never needs, and never gets, global admin rights. No host route reads `ADMIN_LOCK_SECRET` (the test suite checks), and no admin right is granted from an email string.

Hosts can manage only their own games (and games where they are a co-host). They cannot change balances or trades, override scoring, or see other hosts' games.

## Private partner invite

1. An admin opens `/admin/partner-invites`, enters a name and email, leaves "Turn on competition hosting" on, and creates the invite. The link is shown once; only the SHA-256 hash of its token is stored. Valid 14 days, single use.
2. The invitee opens the link. The middleware keeps its token in an HTTP-only cookie and shows `/partner/join`. The page shows their name and email and asks only for a password (no LinkedIn, documents, spreadsheets or accreditation), plus the age and terms boxes.
3. On submit the server:
   - **claims** the invite with `claim_partner_invite(hash)`: one atomic `UPDATE ... WHERE used_by IS NULL ... RETURNING`, so exactly one of any number of concurrent requests wins;
   - creates the account (questionnaire marked complete, `user_metadata.partner_invite_id` set, the address not yet confirmed) or, if an account with that email exists, upgrades it **only** when the caller is signed in as that account;
   - grants partner access with hosting on, and removes any competition-only scope;
   - on any failure calls `release_partner_invite()` so the same link can be retried.
4. A retry after a partial failure is idempotent: an account already created by this invite (matched by `partner_invite_id`) is reused, never duplicated.
5. The browser signs in and goes to `/partner-dashboard/welcome`. A code to the inbox confirms the address first.
6. A link that no longer works says why: used, expired, withdrawn, or being used right now.

## Onboarding walkthrough

`/partner-dashboard/welcome` has six steps (welcome, finding your way, Competitions, creating a competition, running it, fair by design). It can be skipped and replayed from Competitions. The last step opens the studio on the beginner template.

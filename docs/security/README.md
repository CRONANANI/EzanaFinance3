# Security: administrators, private data and the rules that hold them

Start with `docs/AUTH_AND_APPLICATION_CONTEXT.md` for how a person signs in and which version of
Ezana they use. This page covers administrative rights, the security log and what to do when
something goes wrong. `ADMIN_ROUTES.md` lists every administrative operation; `sql/` holds the
database changes, each with its check and its undo.

## Administrators

| Question                         | Answer                                                                            |
| -------------------------------- | --------------------------------------------------------------------------------- |
| Who decides?                     | The `admin_users` table, by user id. Only the service role can read or write it   |
| Which roles?                     | Platform staff, Administrator, Super Admin (`src/lib/admin/capabilities.js`)      |
| How is a route protected?        | `withAdmin('operation', handler)` from `src/lib/admin/guard.js`, and nothing else |
| When does a change apply?        | On the next request. Admin tools read the role every time                         |
| What if the role cannot be read? | Access is refused                                                                 |

**Until the table has a Super Admin**, the `ADMIN_EMAILS` list still decides, exactly as before,
and a confirmed address is required. The two never add up: once the table decides, the list and
`app_metadata.role` count for nothing. The list can then be deleted from Vercel.

An administrative role never makes someone a partner or a council member and never opens another
person's portfolio, conversations, drafts or council. No capability does that, and none may be
added that does.

Testing without a plan (`testing.paid_features`) and past Sonar's daily limits
(`testing.sonar_limits`) are capabilities of their own. They skip a price or a limit, never an
ownership check.

## Machines

| Credential     | Setting                       | May do                                                            |
| -------------- | ----------------------------- | ----------------------------------------------------------------- |
| `cron`         | `CRON_SECRET`                 | The maintenance jobs marked in `ADMIN_ROUTES.md`                  |
| `monitor`      | `ADMIN_LOCK_SECRET`           | Read operator health details. It no longer stands in for a person |
| `competitions` | `COMPETITIONS_SERVICE_SECRET` | Start and score a competition. Not create or cancel one           |

`COMPETITIONS_SERVICE_SECRET_EXPIRES` (a date) ends that credential by itself. The daily scorer is
`/api/cron/competition-scorer` and needs only `CRON_SECRET`.

## Two-step sign-in

- An account with a second step must use it, on pages and on every API. `MFA_ENFORCED=false` is the
  emergency switch for both.
- Changing roles always needs a second step from the last hour.
- `ADMIN_MFA_ENFORCED=true` asks for one on every admin tool, and a recent one for sensitive
  actions. **Leave it off until every administrator has set one up**, or they lose the tools until
  they do.
- Changing a password signs out every other device.

## Refusals in the middleware

A refusal copies its headers with `refusalHeaders()` in `src/middleware.js` and never from
`response.headers`. A response made by `NextResponse.next()` carries a header that tells Next.js to
run the route anyway, whatever the status says. Until December 27, 2026 that made the
locked-account and overall rate-limit refusals on APIs do nothing. The simulated browser in the
tests now decides this the way Next.js does.

## The security log

`security_audit_log` records who did what, on what, from which version of the app, whether it was
allowed and whether it worked. "Allowed" and "worked" are separate fields. It holds ids and short
codes, never request bodies, addresses, keys or research.

| Situation                                        | What happens                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| A sensitive action cannot be recorded first      | It does not run                                                   |
| An ordinary change worked but cannot be recorded | The change stands; the server log has the entry                   |
| Someone signed out tries an admin route          | Refused and rate limited; not stored, so it cannot fill the table |

Read it at `GET /api/admin/audit` (`audit.read`), 100 rows at a time.

## If the owner is locked out

1. Sign in to the Supabase dashboard (separate from Ezana's own sign-in).
2. Open the SQL editor and run step 2 of `sql/1_ADMIN_ROLES.md` with the right user id.
3. If the second step is lost: in Supabase, Authentication, Users, remove that account's factor,
   then set up a new one.
4. If roles cannot be read at all, run its undo: the `ADMIN_EMAILS` list decides again.

There is no back door in the app. Keep two people able to reach the Supabase project.

## Adding or changing an administrative tool

1. Add it to `src/lib/admin/operations.js` with the narrowest capability.
2. Wrap the handler in `withAdmin` and name what it touches with `audit.target()`.
3. Run `npm run report:admin-routes` and `npm run test:admin-security`.

## What the automatic checks can and cannot see

`npm run test:admin-security` fails when an admin route goes around the guard, is not listed, or
changes something without an audit entry; when code reads an admin setting, a token role, a partner
flag or `user_metadata` to decide access; when the old version cookie comes back; when a permission
check is not awaited; or when a service-role query on a council or personal table names no owner.

It cannot tell whether a filter is the right one. **Changes to these need a person's security
review and a test that shows the wrong person being refused:** anything in `src/lib/admin`,
`src/lib/app-context`, `src/lib/auth`, `src/middleware.js`, billing access, council membership, a
new service-role query on private data, and any access rule in the database.

On GitHub these run in their own job, "Security gates", so an unrelated formatting problem cannot keep
them from running.

`npm run test:security-db` runs the proposed SQL on a throwaway local Postgres with a copy of the
live council rules.

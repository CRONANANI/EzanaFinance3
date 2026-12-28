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

Nothing takes over when the table is empty, missing or unreadable: no admin tool opens for anyone.
The old `ADMIN_EMAILS` list and `app_metadata.role` count for nothing and are not read.

Super Admins manage roles at `/admin/access`, one account at a time, with a reason and a fresh
authenticator code. Nobody changes their own role, and the database keeps the last Super Admin.
`/admin/audit` shows the security log.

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

- **Today: no account has one.** An administrator without a second step does not meet the rule, whatever
  the switch below says.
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

Read it at `/admin/audit` (`audit.read`), 100 rows at a time, by date, person, target, council, result
and kind of event. "No result recorded" means an action started and its ending was never written: it
may have worked, so check what it acted on and the server log for that request id.

Council changes to roles and permissions are written there as well (`org_access_changed`), and so
are second steps that passed or failed.

Actions, refusals and locks are kept two years, other events 90 days, rate-limit noise 30 days
(`sql/5_SECURITY_LOG.md`). Copy the table before changing any of this.

## When the database cannot answer

`src/lib/auth/account-lock.js` asks whether an account is locked. Three answers: open, locked, unknown.

| Request                                                             | Unknown means                                    |
| ------------------------------------------------------------------- | ------------------------------------------------ |
| Admin, billing, council, partner, Sonar and every other private API | 503 `ACCOUNT_CHECK_UNAVAILABLE`, nothing runs    |
| A private page                                                      | A short "One moment" page (503) that tries again |
| Public market data and articles                                     | Go on                                            |

Nobody is signed out for it, and no answer is remembered: a lock counts on the next request.

## Councils

- Ranks, titles, reporting lines, terms and permissions: executives only. The last one stays, also
  when an account is closed.
- A pitch moves one stage at a time, through one route. The thesis, the models and the sign-offs are
  fixed from Cross-Desk Review on. Approval needs a closed vote that met quorum and passed.
- A vote belongs to the person who cast it, and counts only when cast in an open session. A recusal
  stands. The terms are fixed once the session opens.
- Research: only the author changes the words. Approved work never goes back to draft and is archived,
  never deleted, and each change keeps the whole earlier version.
- A file is read with its document, and deleted by whoever uploaded it or an executive, never from
  approved research.
- Recruiting: executives, and a portfolio manager an executive gave "Manage recruiting". Everyone else
  sees only the applicants assigned to them. A submitted score is final.
- Every read and write names one council, and the caller is an active member of it.

The app holds these rules, and since `sql/6_COUNCIL_GOVERNANCE.md` ran on December 28, 2026 the database
holds them too, for the app's own server as well.

## Private and shared in Sonar

`src/lib/sonar/data-scope.js` puts every run in one scope: public, personal, council, partner or
attachment. Only a public run, built only on sources in its `PUBLIC_SOURCES` list, enters shared
memory. An unknown source, and anything built on a private run, is private. A stored row is checked
again when it is read.

**Public links.** Only the owner makes one, only for a run recorded as public, and never while they are a
council member or partner. So a council cannot publish research by link at all today: it shares inside,
through its own reports. If someone made a link and then joined a council, the link still shows their
earlier personal research. A link shows the question, headline, summary, takeaways and sources, nothing
else. It ends after 90 days, when the owner turns it off, when the account is locked or closed, or when
the run behind it is gone.

**Files.** A signed link to a private file works for 5 minutes (10 for competition judges) and cannot be
called back in that time. A former member gets no new one.

### Who may share research by link

Where it was made decides, not what else the account may open. `isPublishable()` in
`src/lib/sonar/data-scope.js` and `sonar_run_public()` in the database ask the same: the person's own finished
run, made in Personal, from public sources only, recorded so by the server. A partner, a council member and a
Super Admin are treated like anyone else. The public page is built from the stored run, never the saved copy.

### What needs the second step in the database

`protected-resources.json` is the list, decided by people. For a new table, view, browser-callable function or
bucket: add it there, run `node scripts/protected-resources.mjs --write`, and put its rule and its line for
`protected_resources` in the migration that creates it. `npm run test:protected-resources` fails without the
decision, and `select * from second_step_gaps()` on production shows what does not match. A zero there means the
database matches the list, not that the list is right.

## Secrets

Generate each with `openssl rand -base64 48`, in your own terminal. Set it in Vercel (Project,
Settings, Environment Variables, Production, marked Sensitive), then redeploy. Never paste one into a
chat, a ticket or a file in this repository.

| Setting                       | Do                                                                | What happens                                           | Check                                                  |
| ----------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| `APP_CONTEXT_SECRET`          | Add. Until then the sign-in code key stands in                    | Open sessions return to Personal once, still signed in | `/api/readyz` with the monitor key says `dedicated`    |
| `CRON_SECRET`                 | Make sure it is its own value. Change once a year                 | Vercel sends the new one by itself                     | The next scheduled job answers 200                     |
| `ADMIN_LOCK_SECRET`           | Change, since it once opened admin tools                          | Update the uptime monitor with it                      | The monitor shows details again                        |
| `COMPETITIONS_SERVICE_SECRET` | Leave unset unless a script starts competitions. Set its end date | None when unset                                        | `PATCH /api/admin/competitions` without it answers 401 |
| `ADMIN_EMAILS`                | Delete                                                            | None: it is not read                                   | `/admin/access` still opens for you                    |

To change `APP_CONTEXT_SECRET` later, move the old value to `APP_CONTEXT_SECRET_PREVIOUS` for a day.
A key that may have leaked is changed at once, without that step.

## Changing production safely

Every database change is a file in `sql/` and follows the same order. `CHANGE_REGISTER.md` records it.

1. Test it on the local copy: `npm run test:security-db`. The test shows the gap open before and
   closed after, runs the file twice, and repeats ordinary work as the right people.
2. Run its "Before" part (reads only) and write down the counts. Stop if they differ from the file.
3. Have a backup from today (Supabase, Database, Backups).
4. Get the owner's approval for that one file.
5. Run it when few people are on. Each file sets a short lock timeout: if it cannot get the lock it
   stops with nothing changed. Try again later.
6. Run its "Check" part, then one ordinary action as a member, a manager and an outsider.
7. If something breaks, in this order: correct the one rule with a small new file; pause that one
   feature; or, with the owner's yes, one supervised correction in one transaction. Never leave a rule
   switched off, and never bring back one that let one council see another. Run the "Check" part again.

## Required two-step sign-in for administrators

In this order. Nobody else can do steps 1 to 3 for you, and no code or password goes into a chat.

1. Turn on two-step sign-in on Supabase, Vercel and GitHub. They are the way back in.
2. In Ezana: Settings, Password and security, two-step sign-in. Add an authenticator app, then a second
   one on another device.
3. Sign out and in again. The code is asked for. Open `/admin/access`.
4. Every other administrator does the same, or loses the role.
5. In Vercel set `ADMIN_MFA_ENFORCED=true` for Production and redeploy.
6. Open `/admin/access` once more. If you cannot get in, step 4 of the next section.

## If the owner is locked out

1. Sign in to the Supabase dashboard (separate from Ezana's own sign-in).
2. Open the SQL editor and run step 2 of `sql/1_ADMIN_ROLES.md` with the right user id.
3. If the second step is lost: in Supabase, Authentication, Users, remove that account's factor,
   then set up a new one.
4. If `ADMIN_MFA_ENFORCED` is on and nobody can pass it, set it to `false` in Vercel and redeploy.

The database keeps one Super Admin who can sign in. It cannot stop whoever owns the Supabase project,
and removing someone's second step there is always possible: that is step 3, and it is logged.

There is no back door in the app. Keep two people able to reach the Supabase project, each with
two-step sign-in on Supabase, Vercel and GitHub.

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

`npm run test:security-db` (SQL 1 to 5) and `npm run test:security-db-final` (SQL 6 to 8) run the
files as written on a throwaway local Postgres. The second one is built from the live structure
(`scripts/lib/live-council-schema-full.sql`), acts as fifteen kinds of person, and has real
connections compete: two executives leaving, sixteen voters against a closing vote, two Super Admins.

## The rules that must hold

`npm run test:security-invariants` checks that each rule below still has its test, and runs in CI.

| Rule                                                          | Held by                                               |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| One system decides who administers                            | `admin-security`                                      |
| Nothing a user can edit decides access                        | `admin-security`, `app-context`                       |
| A paid plan alone never opens someone's private data          | `security-invariants`                                 |
| A platform administrator is not a member of any council by it | `admin-security`                                      |
| A partner flag is not partner access                          | `admin-security`                                      |
| Private things need proven ownership or membership            | `admin-security`, `council-governance`, `security-db` |
| Private Sonar work never reaches shared memory                | `sonar-scope`                                         |
| Nothing sensitive goes on when the permission check fails     | `fail-closed`, `admin-security`                       |
| Nothing sensitive an administrator does goes unrecorded       | `admin-security`                                      |
| Nobody changes another member's vote                          | `security-db-final`                                   |
| A rule holds for the app's own server too                     | `security-db-final`                                   |
| A decision needs its vote, and history is kept                | `security-db-final`, `council-governance`             |
| A public link shows public work only                          | `security-db-final`, `sonar-scope`                    |
| No secret in the repository, and none printed                 | `security-invariants`                                 |
| No database change without a check and a way back             | `security-invariants`                                 |

A test finds the mistakes it was written for. It cannot tell whether a filter names the right council
or a new table needs a rule: changes to the areas listed above need a person's security review.

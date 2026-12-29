# Running the site safely: what the owner does

What the owner does, what to watch, and how to recover. No password, code or key ever goes into a chat.

## Before SQL 7: look at the backup (2 minutes, owner)

Supabase, Database, Backups. The newest line should be from today or yesterday and say it completed. That page is the
only place that shows it; it was not visible to the person preparing this.

| Fact                                                                                                          | Source                                                                                               |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| A backup every day, seven days kept on the Pro plan                                                           | Supabase documentation                                                                               |
| Continuous archiving works: the last piece was stored at 15:45 UTC on December 28, seconds before it was read | Read from production                                                                                 |
| Restore to any minute (point-in-time)                                                                         | A paid extra. Not known to be on                                                                     |
| A restore puts the **whole** database back and takes Ezana offline while it runs                              | Supabase documentation                                                                               |
| Files are not in the backup, only their names                                                                 | Supabase documentation                                                                               |
| The app can be put back to any earlier version in Vercel, in about a minute                                   | Vercel                                                                                               |
| Trying a restore                                                                                              | **Not done.** It needs a second, paid project, so it is the owner's decision (`PHASE_IV_ROADMAP.md`) |

**Who may start a recovery:** the owner of the Supabase project, and nobody else. SQL 7 changes rules and one
default, not anyone's records, so putting back a backup is the wrong tool for a problem with it. What to do is in
the file, "If something breaks", and below.

## If something goes wrong after SQL 7

1. Find out which rule refused: Supabase, Logs, Postgres, the words after `ERROR`.
2. **Correct forward**: the smallest change to that one rule, as a file in `sql/`, tried in `npm run test:security-db-final`.
3. If it cannot wait: pause the one feature, or put back the previous app version if the app is at fault. The older app
   works with SQL 7, except that sharing by link stays closed.
4. Never bring back a rule that let one council see another, or a password alone read private rows.

## Watching (15 minutes after each stage, then the next morning)

There is no alarm that watches this for you. These are places to look:

| What                     | Where                                                                        | Normal                              | Look into it when                                     |
| ------------------------ | ---------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------- |
| Refusals by the database | Supabase, Logs, Postgres: `permission denied`, `row-level security`, `42501` | 0 to 2 a day (measured December 28) | More than 10 in an hour, or any on a page people use  |
| Waiting on locks         | The same: `lock timeout`, `deadlock`                                         | 0                                   | Any that repeats                                      |
| Slow questions           | The same: `statement timeout`                                                | 0                                   | More than 5 in an hour                                |
| Errors in the app        | Vercel, Observability; Sentry                                                | 5 known kinds, about one a day each | A new kind naming `sonar`, `org`, `auth` or `storage` |
| Second step              | `/admin/audit`: failed codes, `admin_denied`                                 | None yet, nobody has one            | The same account failing more than 5 times            |
| Sharing                  | The Share button: "is being updated" or "could not be checked"               | Not after SQL 7                     | It still says so                                      |
| What is not as listed    | `select * from second_step_gaps()`                                           | Nothing                             | Any line                                              |

A refusal is **right** when someone asks for what is not theirs: a former member, a password-only session, a visitor.
It is a **fault** when the same person opens the same page of their own and is refused every time.

Uptime is checked by the monitor on `/api/readyz`. Sentry reports errors when its key is set. Nothing measures
sign-in failures or refusals by itself; that is in the roadmap.

## The settings in Vercel

This connection may not list them, so whether each is set is for the owner to see. None is shown anywhere by the app.

| Setting              | What it is for                                                          | Known today                                                   | Signs people out?                         | Redeploy?                                     | How to tell it works                                |
| -------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------- | --------------------------------------------------- |
| `APP_CONTEXT_SECRET` | Signs which version (Personal, Partner, Organization) a session uses    | Reported not set. The sign-in code key stands in, which works | No. Open sessions return to Personal once | Yes                                           | `/api/readyz` with the monitor key says `dedicated` |
| `ADMIN_LOCK_SECRET`  | The uptime monitor's key. It once opened admin tools and no longer does | Should be changed for that reason                             | No                                        | Yes, with the monitor changed the same minute | The monitor shows details again                     |
| `ADMIN_EMAILS`       | Nothing. No code, job, test or build reads it (searched December 28)    | Delete it                                                     | No                                        | No                                            | `/admin/access` still opens                         |
| `ADMIN_MFA_ENFORCED` | Every admin tool asks for a second step                                 | Off                                                           | No                                        | Yes                                           | Part 7 below                                        |

Order: `APP_CONTEXT_SECRET` first, alone. Then `ADMIN_LOCK_SECRET`: open the uptime monitor and Vercel side by side, save the
new value in Vercel, redeploy, and when it is live paste the same value in the monitor. It may report one failed check
in between. Then delete `ADMIN_EMAILS`. `ADMIN_MFA_ENFORCED` comes last, after the steps below.

A value is good when it was made with `openssl rand -base64 48` in your own terminal, is used for one thing only,
and is marked Sensitive.

## Two-step sign-in for administrators, with the owner

Do these in order. Stop if one does not go as written, and leave the last switch off.

1. **The way back in first.** Turn on two-step sign-in on Supabase, Vercel and GitHub, and keep their recovery codes on
   paper. They are what lets you remove a lost second step from Ezana.
2. **First authenticator.** Ezana, Settings, Password and security, two-factor. Scan, type the code.
3. **Backup authenticator**, on another device: "Add a backup authenticator".
4. **Try both.** Sign out. Sign in with a code from the first. Sign out. Sign in with a code from the second.
5. **Open `/admin/access`** and `/admin/organizations`. Both open.
6. **Read "If the owner is locked out"** in `README.md`, and check you can sign in to Supabase.
7. **Say that 1 to 6 worked.** Then `ADMIN_MFA_ENFORCED=true` in Vercel, Production, and redeploy.
8. **Check it.** In a private window sign in and stop at the code: `/admin/access` sends you to the code page. Enter it:
   the page opens. The refusal and the visit are both in `/admin/audit`.

The server's own key cannot be used around this: every admin route asks for the role, the capability and the second
step before it opens the database (`npm run test:admin-security`).

## Trying the live site, with test accounts

About 40 minutes, after SQL 7. Use test accounts and the test council "Ezana Test University" only. Nobody has done
these on the live site yet. Write yes or no beside each.

| #   | Do                                                                             | It should                                          |
| --- | ------------------------------------------------------------------------------ | -------------------------------------------------- |
| 1   | Sign in at the Personal door                                                   | Open Home, nothing says Partner or a council       |
| 2   | Sign in at the Partner door                                                    | Open Partner                                       |
| 3   | Sign in at the Organization door                                               | Open the test council, no other                    |
| 4   | Switch versions, with a second tab open                                        | The other tab says it changed                      |
| 5   | Open your portfolio                                                            | Your own figures                                   |
| 6   | In Personal, ask Sonar "How does Apple compare with its peers?" and save it    | Appears under Saved                                |
| 7   | Press Share                                                                    | Shows the page; nothing is public yet              |
| 8   | Change the question to "Should I sell my 500 shares?"                          | Refuses, and says why                              |
| 9   | Put it back, confirm, open the link in a private window                        | Opens without an account                           |
| 10  | Turn the link off, reload the private window                                   | "No longer available"                              |
| 11  | Ask in Organization, then look in Personal                                     | The council question is not listed                 |
| 12  | As the administrator, archive the test council                                 | Its page stops for a test member on the next click |
| 13  | Open it again                                                                  | The member has back what they had                  |
| 14  | On a test account, turn on two-step sign-in; sign out and in, stop at the code | No page opens, no private data shows               |
| 15  | Enter the code                                                                 | Everything opens                                   |
| 16  | As a test member, open `/admin/access`                                         | Refused                                            |

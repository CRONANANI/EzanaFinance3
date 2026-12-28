# Phase III: where it stands, December 28, 2026

**Not closed.** The code is finished and tested. SQL 7 has not run, required two-step sign-in for administrators is
off, and nobody has tried the live site with a test account. Those three need the owner.

| #   | Item                                | State                         | Detail                                                                    |
| --- | ----------------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| 1   | Application commit                  | Verified in production        | `9aa1874`                                                                 |
| 2   | Deployment                          | Verified in production        | Built by Vercel from `main`                                               |
| 3   | SQL 4, 6, 8, 9 and 10               | Verified in production        | Their functions, triggers and rules were read there on December 28        |
| 4   | SQL 7                               | Pending owner action          | Waits for one look at the backup list (`OPERATIONS.md`)                   |
| 5   | Its batches                         | Not applicable                | 0 of 10 run. Progress is kept in `security_changes` once it starts        |
| 6   | List of protected resources         | Verified locally              | 504 tables, 5 views, 41 functions by full signature, 5 buckets            |
| 7   | Database tests                      | Verified locally              | SQL 6 to 10 on a real local Postgres, all pass                            |
| 8   | App tests                           | Verified locally              | 209 of 209 suites on `9aa1874`                                            |
| 9   | Rules removed on purpose            | Verified locally              | 16 of 16 noticed, and 8 of 8 for the new rules. All put back              |
| 10  | Live site with a signed-in person   | Pending owner action          | 16 steps ready in `OPERATIONS.md`. None done                              |
| 11  | Archived councils                   | Implemented but not activated | The app closes them now. The database does from SQL 7 on                  |
| 12  | Safe publishing                     | Implemented but not activated | Sharing says "being updated" until SQL 7 runs                             |
| 13  | Two-step sign-in for administrators | Pending owner action          | No account has one. The switch is off                                     |
| 14  | Settings in Vercel                  | Pending owner action          | This connection may not read them                                         |
| 15  | Backup                              | Pending owner action          | Daily with seven days kept; archiving works. The list itself was not seen |
| 15b | Trying a restore                    | Blocked                       | Needs a second, paid project                                              |

## What this round changed

- **Archived councils** close at once, in the database and the app: switching, Team Hub, trading desk, fund figures,
  pitches, research, Sonar, meetings, assignments, messages, files and invitations. Memberships stay as they were and
  come back exactly. A new admin page, `/admin/organizations`, does it, with a reason, on record. It shows nothing
  that is inside a council. The policy is in `COUNCIL_RETENTION.md`.
- **Publishing**: the reader sees the page before it exists, private-looking words stop it, and only what was shown is
  published. Another question can be written for the page; Sonar's own words cannot be changed. No outside model
  reads anything. Screening finds common private details, not every one.
- **SQL 7 is safe to run again**: the journal switch is turned off once, ever, by a record and not by an empty table.
  It was stopped half way on purpose and went on; two at the same time do not mix.
- **The list** names functions by full signature, and notices one opened to visitors, one without a fixed search path,
  a table a browser role may empty, and an older file that took a newer rule back.
- **Found on the way, in SQL 7**: posts and comments hidden by moderation could still be read directly (there are none
  today); two public tables showed an administrator's email address to signed-in people.

## Accepted for now

- A copy of a public page cannot be called back.
- Screening is by known shapes and names. The reader's own look is the last check.
- Whoever owns the Supabase project can change any rule in it.
- A file link already made works for up to ten minutes.
- Production is the first place these rules meet real sign-ins: there is no staging copy.
- Next.js 14 no longer gets security fixes (Phase IV, first item).

## Not part of this, worth knowing

- The emailed sign-in code cannot be switched on: production never got its two columns, and the app logs an error
  about it some 580 times a day. Nobody is told it protects them.
- The politician returns job has failed since November 22.

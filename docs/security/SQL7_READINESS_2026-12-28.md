# SQL 7 readiness, December 28, 2026

**Replaced by `PHASE_III_CLOSURE_2026-12-28.md` the same day.** Archiving, publishing and running it twice changed since.

**Ready to run. Not run.** It needs the owner's yes. The app code it goes with is on `main` first; until SQL 7
runs, new share links are paused with a message, and everything else works as before.

## 1. What was corrected

- Sharing no longer asks what else an account may open. It asks where the research was made, whose it is and
  what it was made from. No name, email or role decides.
- The sharing rule is installed by the file itself. Before, the file only replaced the function.
- Research says where it was made: Personal, Partner or Organization. The server records it.
- Research that used a source nobody classified as public counts as private. Before, only a missing source
  did: 3 of the 24 runs marked public had used an attached analysis.
- A question read with the turn before it is as private as that turn.
- A link shows the stored answer, not what the browser saved. The database makes the key and the date.
- A follow-up to someone else's, a missing or another council's research is refused.
- Councils cannot be deleted by accident. Research is no longer deleted along with one.
- The second-step list is decided by people, not by a text pattern, and covers views, functions and files.
- Deleting an account now deletes its Sonar runs. They used to stay behind.
- The key of a share link stays out of error reports, page statistics and our own logs.
- A backup authenticator can be added, and its codes work. The guide promised this; the app did not do it.

## 2. Accounts with several versions

Tried on a local Postgres with every production table and rule: Personal only, Personal and Partner, Personal
and Organization, all three, and all three with Super Admin. Each shares its own public Personal research.
None can share Partner work, council work or their own portfolio this way, and the server cannot do it for them.

## 3. The sharing rule on production

Read from production today: one trigger, `sonar_share_guard`, on `sonar_saved_research`, for new and changed
rows, switched on. Its function is still the old one, which refuses every council member. SQL 7 replaces the
function and installs the trigger again, once; the check at the end reads its state and its events.

## 4. Where research comes from

Written by the server with each run, in columns that already existed plus two values: owner, council, earlier
run, attached file, every source used, the environment, the scope and every reason it is private. A browser has
no write access to runs. Missing, older or unclear records are never public and never teach Sonar anything.

The 24 public runs stored so far do not say where they were made, so they cannot be shared. Asking the question
again in Personal makes one that can.

## 5 and 6. Follow-ups and saved copies

A follow-up keeps every reason its parent was private. A saved copy is the reader's own and may say anything;
a public page never uses it, and neither does a community post about the research.

## 7. When a council leaves

Ezana can switch a council off (`organizations.is_active`), which is the archive. It has no screen for
archiving, deleting or purging. Recommended, and what SQL 7 prepares:

| Step                | What happens                                                                           | Who decides                    |
| ------------------- | -------------------------------------------------------------------------------------- | ------------------------------ |
| Archive             | The council is switched off. Its research stays the council's; former members stay out | The owner                      |
| Keep for a set time | Suggested: 24 months, or what the contract says                                        | The owner, still to be decided |
| Delete for good     | The written steps in SQL 7, one council at a time                                      | A separate written yes         |

The foreign keys therefore refuse a delete instead of passing it on. A privacy request for one person is
separate and still works: deleting an account removes that person's own research, and leaves the council's.

Archiving does not yet close a council to members who are still active in it. End their memberships too.

## 8. The second sign-in step

`docs/security/protected-resources.json` lists 502 tables, 5 views, 40 or so functions and 5 file buckets.

| Kind                              | Tables | With only a password, on an account that has a second step |
| --------------------------------- | ------ | ---------------------------------------------------------- |
| Private                           | 227    | Reads and changes nothing                                  |
| Published and draft rows together | 3      | Reads the published rows only                              |
| Published by design               | 13     | Reads; changes nothing                                     |
| Public information                | 52     | Reads                                                      |
| Server only                       | 207    | Never reachable from a browser                             |

Profiles, partner records and council memberships used to be exceptions because sign-in read them. Sign-in now
asks for the code first, so they are closed too. A new table, view, function or bucket without a decision fails
`npm run test:protected-resources`, and is reported on production by `second_step_gaps()`.

## 9. Administrators

Every administrative route checks, before it uses the server key: an active role, the capability, a valid
session, the second step, and the log. With `ADMIN_MFA_ENFORCED` on, an administrator without a second step is
refused. **It is off, and no account has a second step.** Steps to turn it on are in `README.md`.

## 10 and 11. Tests

| Checked                                                                       | Result                                                 |
| ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| SQL 8, 6 and 7 as written, on a local Postgres with all 501 production tables | 27 of 27 tests; 243 tables get their rule in 10 runs   |
| Each rule removed on purpose, 16 times                                        | A test noticed 14. Two tests were added for the others |
| Every app suite                                                               | 207 of 207, on `53a32e0`                               |
| Where research is made, shared, followed up; sign-in; administrators          | 16, 42 and 32 tests                                    |
| New resources without a decision                                              | 5 tests, on every push                                 |

Rules that changed on purpose, so their tests changed too: a council member may share Personal research; a
follow-up outside the council is refused, not moved into it; one's own profile and council seat need the code.

Every app suite, on `53a32e0`, after merging with the Sonar work of the same day: 207 of 207.

These are local results. Nobody has signed in to the live site as a test person.

## 12. What SQL 7 needs, read from production at 14:40 UTC

|                                               |                                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| SQL 4, 6 and 8                                | All on production, by their functions, triggers and rules                                          |
| Journal entries, trade notes, public links    | 0, 0, 0                                                                                            |
| Accounts with the journal switch on           | 70 of 70, by default                                                                               |
| Runs, council runs, follow-ups, saved answers | 123, 3, 0, 1                                                                                       |
| Accounts with a second step; administrators   | 0; 1                                                                                               |
| Backups                                       | The project is on Supabase Pro, which includes daily backups. The last one was not opened or tried |

## 13. The order

1. The app code is live (checked by its deployment).
2. "Before" in the file: 0, 0, 0 and three times `t`.
3. Part A, in one transaction. It stops by itself if a journal, note or link has appeared.
4. Part B step 1: the list, files and functions. Look at the list: every line says `rule missing`.
5. Part B step 2, ten runs of 25 tables each. Unfinished is written down as unfinished.
6. "Check", then the same attempts as in the tests, as each kind of person, rolled back.

Each step waits at most 3 seconds for a busy table, then stops with nothing half done.

## 14. For the owner

Approve SQL 7. Decide how long an archived council is kept. Then the open lines in `CHANGE_REGISTER.md`: two-step
sign-in with a backup authenticator, `ADMIN_MFA_ENFORCED`, `APP_CONTEXT_SECRET`, `ADMIN_LOCK_SECRET`, `ADMIN_EMAILS`.

## 15. What remains

- A page opened from a link can be copied. Nothing calls a copy back.
- The host's own request log records addresses, share links included. It is private to the owner's account.
- The words of a question are the reader's own. If they put something private in it, sharing shows it.
- Whoever owns the Supabase project can change any rule in it.
- A file link already made keeps working for up to ten minutes.
- There is no staging copy, so production is the first place these run with real sign-ins.

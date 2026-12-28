# Final database review, December 28, 2026

SQL 6, 7 and 8 are rewritten and tested against the live structure. **SQL 8 and SQL 6 ran on production on
December 28, 2026 and were checked there. SQL 7 has not run**; it has been corrected since, see
`SQL7_READINESS_2026-12-28.md`. The
matching app changes work with and without them. This page covers this review only; earlier work is in
`PHASE_III_REPORT_2026-12-27.md`.

## Production before the change (read only, 02:59 UTC)

| Item                                | State                                                            |
| ----------------------------------- | ---------------------------------------------------------------- |
| SQL 1, 2, 3 A, 4, 5                 | Live                                                             |
| SQL 3 B                             | Open, a label only                                               |
| SQL 6, 7, 8                         | Not run                                                          |
| Super Admins                        | 1                                                                |
| Accounts with two-step sign-in      | 0. The administrator does not meet the rule                      |
| Journals, trade notes, public links | 0, 0, 0 (70 profiles, all with the journal switch on by default) |
| Votes open now                      | 0                                                                |
| Councils with members               | 2, each with an active executive (4 and 1)                       |
| Duplicate versions or files         | 0, 0                                                             |
| `APP_CONTEXT_SECRET`, `CRON_SECRET` | Cannot be read from here. Treated as not done                    |
| Admin pages                         | Live at `/admin/access` and `/admin/audit`                       |
| Log clean-up                        | On, first run 03:43 UTC. 176,312 rows before it                  |

## What was wrong in the earlier drafts

| Found                                                                                                                           | Now                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The app's own server, and nested changes, were exempt from almost every rule                                                    | The rules hold for every caller. Only "who is asking" differs                                   |
| A pitch with no meeting could be voted on                                                                                       | Only an open session counts, and a ballot from before one is not counted                        |
| Deleting the last executive, or their account, was possible                                                                     | Refused, also in bulk and two at once                                                           |
| A pitch could start or jump to "approved"                                                                                       | One stage at a time. Approval needs a stored result: quorum met and passed                      |
| Sign-offs, desk reviews and model reviews could be invented                                                                     | The database works out who, which desk and when. No author signs off their own pitch            |
| Research history kept title, text and abstract only, and depended on the app                                                    | The database keeps the whole version itself, with sources and files                             |
| Any member could read a file on a private note, and the file rule in the draft had the wrong live name, so it would have stayed | A file is read with its document. Every older rule on that bucket is removed, whatever its name |
| Applicants' names could be read straight from the database during blind screening                                               | Closed to browsers. Recruiting is a right of its own                                            |
| A missing Sonar run counted as readable; deleting a council made its research personal                                          | A missing run is refused. Council research goes with the council                                |
| A public link did not check that the research was public                                                                        | Checked when made and each time it is opened. Only seven fields are shown                       |
| The second step covered about 45 tables                                                                                         | All 261 with personal or council rows, 25 at a time, and a query that lists any it misses       |
| A banned or closed account still counted as a Super Admin                                                                       | It does not                                                                                     |
| Recovery said to switch a rule off                                                                                              | Correct forward, pause the feature, or one supervised transaction                               |

Two defects were in what is live already. Deleting an account that appears in the security log fails,
because the log refuses the change; SQL 8 allows exactly that one. A council's Sonar run could be stored
again as personal research after a storage error; the app no longer does that.

## Tests

| What                                                       | Result                                                                                  |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `test:security-db-final`                                   | 20 of 20. 29 gaps shown open first, then closed, also for nine kinds of outsider        |
| `test:security-db` (SQL 1 to 5)                            | 6 of 6                                                                                  |
| Two executives leaving at once, 8 rounds                   | Exactly one leaves, every time                                                          |
| 16 voters, a close and an approval at once, 6 rounds       | No late ballot, no lost ballot, no deadlock                                             |
| Two Super Admins removed at once, 6 mixed ways             | One remains, every time                                                                 |
| A busy database                                            | The file waits 3 seconds, then stops with nothing changed                               |
| Time holding locks (local, small tables, 200,000 log rows) | Under 0.1 seconds for each file. Production will differ; the 3 second limit protects it |
| All app suites                                             | 199 of 199                                                                              |

These are local results. On production, SQL 8 (12 steps) and SQL 6 (45 steps) were tried in transactions that
were rolled back, acting as each kind of member inside the database. Nobody has signed in to the live site
as a test person.

## Release

Code: `8a569f6` on `main`, live on December 28, 2026. GitHub: security gates, build, format and lint, Sonar
learning, CodeQL and audit all pass. No new server error since. One old one goes on, unrelated: the
`politician-realized-returns` job has failed on a wrong id type since November 22.

Council pages were opened in a real browser against a stand-in for Supabase, at 1280 and 390 pixels. Fourteen
browser tests need a real test account and were skipped.

## What changes for people now, with the app

- A portfolio manager no longer sees applicants until an executive gives "Manage recruiting". Giving it
  works after SQL 6 has run. Until then executives do the recruiting.
- Voting opens when the committee meeting is in session, not before.
- A new trade note is private unless its owner ticks Public.
- Only Sonar research recorded as made from public data can be shared by link. Older runs do not say, so
  they cannot be.
- The only executive of a council, and the only Super Admin, hand over before closing their account.

## Running it

Order: SQL 8, then 6, then 7. For each: read "Before" again, stop if it differs, run, run "Check", then
the behaviour checks below, then the next. Part B of SQL 7 runs about 11 times.

Behaviour checks use the internal test council and rolled-back transactions, so no real vote, pitch,
note or position changes: last executive, last Super Admin, direct approval, late vote, private file,
applicants, journal from another account, and a password-only session.

## What remains

- Whoever owns the Supabase project can change any of this. The rules bind the app, not the owner.
- No administrator has two-step sign-in yet.
- A signed file link works for up to 5 minutes after someone leaves.
- A pitch's gates other than the vote (sign-offs, desk majority) are checked by the app; the database
  makes sure the records behind them are real.
- An author may publish their own note after the app's checks. That is the council's current policy.
- Staging does not exist, so the first run on real data is production. A backup from today comes first.

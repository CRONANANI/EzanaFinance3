# Phase III: production security remediation, governance and verification

December 27, 2026 (Toronto). Audited commit: `984dcaf` on `main`. What follows it is one corrected test and this report.

**How to read the evidence**

| Label                 | Meaning                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local                 | Automated tests with made-up accounts, on this machine and on GitHub. Database tests use a real, throwaway Postgres with a copy of the live council rules |
| Simulated browser     | The built app in Chrome against a stand-in for Supabase                                                                                                   |
| Production, read only | Looking at the live database, deployment and logs without changing anything                                                                               |
| Production, signed in | **Not done.** It needs you. The list is in `SECURITY_SIGN_OFF_CHECKLIST.md`                                                                               |
| Staging               | There is none yet                                                                                                                                         |

## 1. Executive summary

- **All five SQL files from Phase II are live.** They were already applied when this work started, not by me. I checked them by reading: you are the one active Super Admin, the roles table is closed to browsers, and former council members are shut out in the database.
- **The old admin email list is gone from the code.** The roles table is now the only authority. If it is empty or cannot be read, no admin tool opens for anyone.
- **Two new pages:** `/admin/access` for who administers Ezana, and `/admin/audit` for the security log.
- **Three real gaps found and fixed:** a locked account could still use some APIs with a direct token, a former council member could publish council research by link, and a failed account check let the request through.
- **Three more SQL files are ready and tested, and wait for your approval.** Until they run, some council rules are held by the app but not by the database.
- **The old test and style failures are resolved.** The GitHub job that had been failing for a long time passes again. One test that could fail by chance is corrected too (section 15).
- **Not finished, because they need you:** two-step sign-in (nobody has it), the secrets in Vercel, the signed-in check of the live site, staging, and the framework upgrade.

This lowers known risks. It does not prove the platform is completely secure.

## 2. Phase I and Phase II findings, reconciled

"Verified" means read from production. A signed-in person has not confirmed any of these on the live site yet.

| Finding                                                                                               | State                                                                                                            |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| F1 Wrong version after sign-in                                                                        | Deployed. Simulated browser                                                                                      |
| F2 Council data used in Personal or Partner                                                           | Deployed. Local and simulated browser                                                                            |
| F3, N4 Former members could read or write council data                                                | Database change live. **Production verified** (rules read)                                                       |
| F4 Traces left for the next person on a browser                                                       | Deployed. Local and simulated browser                                                                            |
| F5 Admin actions not logged                                                                           | Deployed. No admin action has been recorded on production yet, so not verified there                             |
| F6 Two definitions of admin                                                                           | Deployed, fallback removed. **Production verified** (one Super Admin)                                            |
| F7, N10 Shared secrets in place of a person                                                           | Deployed. Configuration pending: change `ADMIN_LOCK_SECRET`                                                      |
| F8 Tour chosen by role                                                                                | Deployed                                                                                                         |
| N1 Lock and overall limit did not stop API requests                                                   | Deployed, and extended by P1 and P3 below                                                                        |
| N2 Second sign-in step not asked everywhere                                                           | Deployed. Database part pending (SQL 7). Nobody has a second step                                                |
| N3 Outsiders could write into a council by item id                                                    | Database change live. **Production verified** (rules read)                                                       |
| N5 Changing another member's meeting vote                                                             | Database change live, rules read. SQL 6 adds voting windows                                                      |
| N6 Private text in Sonar's shared memory                                                              | Deployed, and rebuilt in section 12. **Production verified:** 81 rows, all from public runs                      |
| N7 A page showed parts of secrets                                                                     | Deployed                                                                                                         |
| N8, N9 Partner access from a token or flag                                                            | Deployed. Database part live                                                                                     |
| N11 Password change left other devices signed in                                                      | Deployed                                                                                                         |
| N12 to N16 Cross-site call, locking peers, unconfirmed email, email in code, feedback on others' runs | Deployed. N14 no longer applies: there is no email list                                                          |
| N17 Log never trimmed                                                                                 | Database change live, job scheduled. First run tonight (section 13)                                              |
| N18 Trade journals public by default                                                                  | Deployed: the app shows a journal only when it is published. Database default pending (SQL 7). No journal exists |
| N19 Security tests not running on GitHub                                                              | Resolved. They run in their own job and pass                                                                     |
| N20 Library weaknesses                                                                                | Resolved for what can be updated. The rest is section 15                                                         |

## 3. Newly identified findings

| #   | Finding                                                                                                         | Rating       | State                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------- |
| P1  | A locked account with a valid token sent directly, not through the site's cookies, was not stopped on some APIs | High         | Deployed                                                                                 |
| P2  | Someone who had left a council could still turn on a public link for Sonar research they had run inside it      | Medium       | Deployed. SQL 7 also ends their access to it in the database                             |
| P3  | If the lock check could not reach the database, the request went on                                             | Medium       | Deployed. Private areas now answer "one moment" and run nothing                          |
| P4  | A portfolio manager could change reporting lines, titles, teams and terms, and hand out permissions             | Medium       | Deployed in the app. Database pending (SQL 6)                                            |
| P5  | A colleague could rewrite another member's research, or delete council files and approved work                  | Medium       | Deployed in the app. Database pending (SQL 6)                                            |
| P6  | Votes could be cast after voting closed, and closed meetings reopened, by asking the database directly          | Medium       | Database pending (SQL 6)                                                                 |
| P7  | The server could still empty the roles table, which skips the rule that keeps a Super Admin                     | Medium       | Database pending (SQL 8)                                                                 |
| P8  | A locked Super Admin counted as "the last active one"                                                           | Low          | Database pending (SQL 8)                                                                 |
| P9  | Public research links never ended                                                                               | Low          | Deployed: 90 days. Database pending (SQL 7). No link exists                              |
| P10 | One kind of Sonar evidence could contain a reader's saved queries. 19 remembered rows are of that kind          | Low          | Deployed: never used again. The rows stay until you decide. None came from a private run |
| P11 | A table and a view of country scores accept writes on paper                                                     | Low          | Database pending (SQL 8). Not usable today                                               |
| P12 | The reader of company pay filings missed rows when a filing's tags contained line breaks                        | Not security | Deployed. This is what the failing `titans-2` test was saying                            |

No sign was found that any of these was used.

## 4. Production vulnerability status

| Still open on production                        | What it takes to use it                                      | Closes with      |
| ----------------------------------------------- | ------------------------------------------------------------ | ---------------- |
| P4, P5, P6, inside one council                  | An active member who talks to the database directly          | SQL 6            |
| Second sign-in step not checked by the database | Someone's password, once that person has a second step       | SQL 7            |
| P7, P8                                          | The server's own key, or two actions at the same moment      | SQL 8            |
| One password protects the Super Admin           | Your password                                                | Two-step sign-in |
| Next.js 14 no longer gets security fixes        | Mostly slowdowns. The critical ones are covered (section 15) | The upgrade      |

Nothing known today lets one council read another, or an ordinary account use an admin tool.

## 5. Completed migrations

SQL 1, 2, 3 (part A), 4 and 5, applied before 00:50 UTC on December 28. The evidence for each is in `CHANGE_REGISTER.md`. I ran no change on the production database in this phase.

## 6. Pending migrations

| File                           | What it does                                                                                                    | Risk                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| SQL 6, council governance      | Puts the council rules into the database: ranks and permissions, voting, research, files, assigned interviewers | Low. The app already works this way           |
| SQL 7, private by default      | Journals private, links end after 90 days, second step checked by the database on 45 private tables             | Low. It stops by itself if any journal exists |
| SQL 8, administrator hardening | Closes P7, P8 and P11, and adds an index for the log page                                                       | Low                                           |

Each was run twice on a local copy, shows the gap open before and closed after, and repeats ordinary council work as the right people. Each has its own before-check, after-check and way to recover. The order for running them is in `README.md`, "Changing production safely".

## 7. Administrative identity reconciliation

| Account                               | Now                                                               | Next                                     |
| ------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------- |
| axmabeto@gmail.com (you)              | Super Admin, the only one. Executive of the internal test council | Set up two-step sign-in                  |
| noah@raymondleigh.com                 | No admin tools. Executive of the test council as before           | Your decision                            |
| machak.joseph@gmail.com               | No admin tools. Partner as before                                 | Your decision                            |
| Anyone else who was on the email list | No admin tools                                                    | Your decision. I could not read the list |

Nobody was given or refused a role on the strength of old labels. A second Super Admin you trust would also protect you from losing access.

## 8. MFA enforcement status

- **No account has a second step.** Checked in production at 01:53 UTC.
- Changing a role asks for a code from the last hour. **So you cannot give or remove roles in the app until you set yours up.**
- `ADMIN_MFA_ENFORCED` stays off until every administrator has one and the recovery route is written down.
- Passed and failed codes are now written to the security log.

## 9. Secret rotation status

None changed. Vercel refuses to let me list the settings, so I cannot tell which are present. Exact steps are in `README.md`, "Secrets".

| Setting              | Do                                                    |
| -------------------- | ----------------------------------------------------- |
| `APP_CONTEXT_SECRET` | Add. Until then the sign-in code key stands in for it |
| `ADMIN_LOCK_SECRET`  | Change, and update the uptime monitor                 |
| `ADMIN_EMAILS`       | Delete. It is no longer read                          |
| `CRON_SECRET`        | Check that it is not used for anything else           |

A test now fails if anything shaped like a live key is added to the repository.

## 10. Database and RLS verification

| Check                                             | Where                 | Result                                                       |
| ------------------------------------------------- | --------------------- | ------------------------------------------------------------ |
| Roles table                                       | Production, read only | Closed to browsers, both guards on, one row                  |
| Council rules from SQL 4                          | Production, read only | On 25 tables                                                 |
| Security log                                      | Production, read only | Entries cannot be changed or deleted, also not by the server |
| Two councils, same roles, former member, outsider | Local database        | 10 of 10 groups pass, SQL 1 to 8                             |
| Row rules                                         | Local database        | 34 of 34                                                     |

## 11. Organizational governance verification

| Rule                                                                                       | App  | Database                           |
| ------------------------------------------------------------------------------------------ | ---- | ---------------------------------- |
| Ranks, titles, reporting lines and terms: executives only                                  | Live | SQL 6                              |
| The last executive stays                                                                   | Live | SQL 6                              |
| Permissions: given by executives only                                                      | Live | SQL 6                              |
| Research: only the author changes the words, earlier versions kept, approved work archived | Live | SQL 6                              |
| Files: the uploader or an executive, never from approved research                          | Live | SQL 6                              |
| Votes: your own, while voting is open                                                      | Live | Your own: live. Open voting: SQL 6 |
| Interviewers see only assigned applicants, without the email                               | Live | SQL 6                              |

**What members will notice:** portfolio managers can no longer change ranks or permissions. They still bring in new analysts, set coverage and review research. Assigning interviewers says "not switched on yet" until SQL 6 runs.

## 12. Sonar intelligence isolation verification

- Every run now has a scope: public, council, personal or partner. Only a public run, made only from sources on a fixed public list, reaches shared memory. A new source is private until someone adds it on purpose.
- Anything built on a private run is private too. A stored row is checked again before it is used.
- Leaving a council closes its research at once: list, item, changes and link.
- The code decides this, not an instruction to the model.
- Nothing was deleted. No second memory system was added.

Evidence: 9 of 9 scope tests, and all 81 shared rows in production come from runs with no council, no file and no private parent.

## 13. Security audit logging coverage

- 60 administrative operations, one permission each. Every change is recorded, and a sensitive one is recorded before it runs or does not run.
- New entries: council role and permission changes, second step passed or failed, and "no result recorded" for an action that started and never finished.
- `/admin/audit` filters by date, kind, person, target, council, version, severity and result. Opening it is recorded. It never shows keys, addresses or research.
- **Tonight:** the clean-up job from SQL 5 runs for the first time at 03:43 UTC (10:43 PM in Toronto). It deletes up to 50,000 old "too many requests" rows a night, about 176,000 in all. Administrative and security events are not touched. I did not make a copy of the log, and I did not pause the job, because that needs your yes.

## 14. Supabase advisor findings

| Advice                                                  | Decision                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 185 tables with protection on and no rule               | Intended: only the server reads them                                                              |
| 2 views that run with their owner's rights              | Accepted: public profiles, and public country scores. SQL 8 removes the unneeded write permission |
| 20 functions without a fixed search path                | Accepted. None runs with raised rights, and changing them would slow the rules down               |
| Functions anyone may call that run with raised rights   | Accepted for the rule helpers, which must be callable. Each checks the caller                     |
| Two extensions and one stored view in the public schema | Accepted. Moving them would break search                                                          |
| Leaked-password protection is off                       | **Turn it on.** Supabase, Authentication, Password settings                                       |

## 15. CI and regression results

| Check                                                      | Result                                              |
| ---------------------------------------------------------- | --------------------------------------------------- |
| Every suite in the project, this machine                   | 198 of 198 pass; 3,551 individual tests counted     |
| Administrators, roles page, log page, account types, gates | 32 of 32                                            |
| Versions, tabs, cookies, locked accounts                   | 41 of 41                                            |
| Account checks that cannot be answered                     | 8 of 8                                              |
| Council rules through the real routes                      | 7 of 7                                              |
| Permanent rules, each with its test                        | 6 of 6                                              |
| Database: SQL 1 to 8, and row rules                        | 10 of 10, and 34 of 34                              |
| Sonar scope, portfolio, learning                           | 9 of 9, 94 of 94, 28 of 28                          |
| Lint, architecture, branding, type, copy, formatting       | Pass                                                |
| Production build                                           | Succeeds                                            |
| Browser tests                                              | 4 pass; 14 need a real test account and are skipped |

These ran on the code of `984dcaf` before it was joined with `b9cca57`, a change from another session that removes a band from the home page. GitHub then ran the joined commit: security gates, build, Sonar learning, audit and code analysis pass. One of its tests failed by chance: it changed the last letter of a random key to "x", and that key already ended in "x". The test is corrected in `0e0d32f`.

**What the old failures were:**

| Check                    | Cause                                                                | Correction                                                          |
| ------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `titans-2`, pay filings  | Real defect (P12)                                                    | Fixed in the code                                                   |
| `titans-2`, revenue tags | The list grew on purpose in November                                 | The test now names all five, in order                               |
| `council-echo`           | The Login link was removed on purpose in November                    | The test now checks that it stays away                              |
| Browser tests            | No browser to download here                                          | They accept an installed Chrome                                     |
| Formatting, 94 files     | Never formatted                                                      | Formatted in a commit of its own                                    |
| CSS color, type sizes    | Real drift in 41 stylesheets: text under 11 pixels, hand-set spacing | Fixed in a commit of its own. Some small labels are slightly larger |
| Copy wording             | Three false alarms in server files, and one in a cited web address   | The check is more exact                                             |

While making these changes, an existing test caught one mistake of mine: portfolio managers could no longer bring in new analysts. I corrected the code, not the test.

GitHub's "Supabase Preview" check still fails, as before. The database history has changes made by hand that are not in the repository. It does not affect the release.

**Libraries:** published weaknesses went from 32 to 13. The rest needs Next.js 16, or is in build tools. I tried that upgrade on the branch `framework/next-16`: it builds and passes 104 security tests, with one page-loading problem left. It is not deployed.

## 16. Production browser verification

| Check, not signed in                         | Result          |
| -------------------------------------------- | --------------- |
| `/admin/access` and `/admin/audit`           | Go to sign-in   |
| Role, log and council APIs                   | Refused (401)   |
| Health check                                 | OK              |
| Server errors in the hour around the release | None            |
| Roles table                                  | One Super Admin |

**Simulated browser**, at 1280, 820 and 390 pixels: the two admin pages in light and dark, adding an administrator (refused without a second step), and signing in, switching versions, a second tab and signing out. No page errors. The code box itself was tested through the API, not in the browser.

**Signed in on production: not done.** The 15-step list for you is in `SECURITY_SIGN_OFF_CHECKLIST.md`, about 25 minutes.

## 17. Remaining risks

- One password protects the only Super Admin.
- The council rules in section 11 marked SQL 6 can be bypassed by an active member who talks to the database directly.
- If you lose your account, the way back is the Supabase dashboard. Protect that login with two steps as well.
- An account check that cannot reach the database now refuses. During a database outage, signed-in pages show "one moment" instead of loading.
- Next.js 14 can be slowed down by known requests.
- Testing rights can last up to 20 seconds after they are removed.
- Every change still goes from local tests straight to production. Staging would close that.
- A few errors unrelated to security were in the logs before this work: a politician returns job, a state trades timeout and the changelog's GitHub key.

## 18. Owner approvals required

1. Run SQL 6, 7 and 8 on production.
2. Pause the nightly log clean-up until there is a copy, or let it run.
3. Roles for the two earlier administrators, and a second Super Admin.
4. Set up two-step sign-in. After that, turn on `ADMIN_MFA_ENFORCED`.
5. The four settings in section 9.
6. Leaked-password protection.
7. Staging, about $15 to $35 a month.
8. The framework upgrade, after staging.
9. Optional: the partner badge on the company account, and deleting the 19 unused Sonar rows.

## 19. Final commit hash and deployment status

|                       |                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Audited commit        | `984dcaf`, live on ezana.world                                                                                                                                                       |
| After it              | `0e0d32f` (one test) and this report. Neither changes the app                                                                                                                        |
| Commits of this phase | `afd6db6` libraries, `52a1a97` security, `9640fa7` type sizes, `87866b2` formatting, `5b1763f` checklist, `984dcaf` framework plan                                                   |
| Going back            | Promote an earlier deployment in Vercel, but **not one older than `52a1a97`** without thought: the earlier app still works with the roles table, and it loses the fixes in section 3 |
| Upgrade trial         | `6350873` on `framework/next-16`, not deployed                                                                                                                                       |

| Document                                          | Where                                           |
| ------------------------------------------------- | ----------------------------------------------- |
| Rules, secrets, recovery, safe production changes | `docs/security/README.md`                       |
| Change register                                   | `docs/security/CHANGE_REGISTER.md`              |
| Staging plan                                      | `docs/security/STAGING_PLAN.md`                 |
| Framework plan                                    | `docs/security/FRAMEWORK_MODERNIZATION_PLAN.md` |
| Sign-off checklist                                | `docs/security/SECURITY_SIGN_OFF_CHECKLIST.md`  |

# Security hardening and authorization audit, phase II

December 27, 2026. Audited code: commit `e2415eb` on `main`. This report was added in the commit after it and changes no code.

**How to read the evidence.** Each check says where it ran:

| Label                   | Meaning                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| Local tests             | Automated tests on made-up accounts and data                                              |
| Local database          | The proposed SQL on a throwaway Postgres with a copy of the live council rules            |
| Local browser           | A real Chrome against the production build, with a stand-in database and made-up accounts |
| Production, read-only   | Looking at the live database, deployment and logs. Nothing was changed                    |
| Signed in on production | **Not done.** It needs your password. The checklist is in section 19                      |

There is no staging copy of Ezana, so nothing was checked on staging.

## 1. Executive summary

- **One system now decides who is an administrator.** All 60 administrative operations go through one check, with one permission each, and every change is written to the security log. Before, four different rules were in use.
- **Your access has not changed yet.** The email list in Vercel keeps deciding until you approve the new roles table. That order means nobody is locked out by this release.
- **The most serious new finding: a lock on an account did not stop its API requests.** The middleware refused them, but a leftover header told Next.js to carry on. The overall request limit failed the same way. Both now work. No account is locked today, and no one has been over the limit since November 28.
- **Nothing was changed in the production database**, in Vercel's settings, or in anyone's role, council or partner status. Five SQL files are ready for your decision.
- The three visual problems are fixed on computer, tablet and phone, light and dark.
- This work lowers known risks. It does not prove the platform is completely secure. Section 21 lists what is left.

## 2. Previous findings and updated status

| Phase I item                                            | Status now                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Partner shown by default to accounts with several roles | Still fixed. Checked again in the browser at three widths                                                    |
| Context fixes `184556d`, `af23b54`                      | Both on `main` and deployed                                                                                  |
| "20 admin endpoints without an audit entry"             | The real number was **19 files**. The twentieth was an unrelated scheduled job. All changes are now recorded |
| Two competing admin systems                             | Resolved in code. The switch waits for SQL 1                                                                 |
| Competition endpoint open to a shared secret            | Resolved. People and machines now have separate paths                                                        |
| Context signing shares a key with sign-in codes         | Resolved in code. You need to add the new key (section 17)                                                   |
| Old unsigned version cookie                             | Removed. It is not read at all                                                                               |
| Ten partner mismatches                                  | Explained one by one (section 8). None changes anyone's access                                               |

## 3. Newly identified vulnerabilities

| #   | Finding                                                                                                                              | Status                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| N1  | A locked account's API requests, and requests over the overall limit, were answered anyway                                           | Fixed                                         |
| N2  | API routes asked for the second sign-in step only if a setting said so, while pages asked by default. Many routes never asked        | Fixed                                         |
| N3  | A signed-in outsider who knows an item's id could add a comment, reaction or vote to another council by asking the database directly | SQL 4                                         |
| N4  | A former council member could still read tasks addressed to them and write there, by asking the database directly                    | SQL 4                                         |
| N5  | An executive or portfolio manager could change another member's meeting vote in the database                                         | SQL 4                                         |
| N6  | Sonar's shared memory could keep text from a council's research or an attached file as if it were public                             | Fixed                                         |
| N7  | One maintenance page showed the first and last characters and the length of secrets                                                  | Fixed                                         |
| N8  | Partner access could continue on a sign-in token after the partner record was ended                                                  | Fixed                                         |
| N9  | Creator calls and some post types trusted a profile flag instead of the partner record                                               | Fixed in the app. SQL 4 closes the database   |
| N10 | Shared secrets were accepted in place of an administrator on several routes                                                          | Fixed                                         |
| N11 | Changing or resetting a password left other devices signed in                                                                        | Fixed                                         |
| N12 | A rating check that changed data could be started by a link on another site                                                          | Fixed                                         |
| N13 | An administrator could lock themselves, or someone with equal or higher rights                                                       | Fixed                                         |
| N14 | The admin email list accepted an address that had not been confirmed                                                                 | Fixed                                         |
| N15 | A reviewer's email was written into the code to open sample content                                                                  | Fixed                                         |
| N16 | Feedback could be sent on someone else's Sonar run                                                                                   | Fixed                                         |
| N17 | The security log was never trimmed: 176,245 "too many requests" rows, 95 MB                                                          | Slowed in the app. SQL 5 cleans it            |
| N18 | Trade journals can be read without signing in when the author keeps the default setting. There are none yet                          | SQL 4                                         |
| N19 | The security tests were not running on GitHub. They came after a formatting check that had been failing, and the run stops there     | Fixed: they have their own job, and it passes |
| N20 | The library that cleans article and message HTML, and one build tool, had published weaknesses                                       | Updated                                       |

No sign was found that any of these was used. For N3 the live database was checked: no comment, reaction or vote crosses councils. For N6, all 81 stored rows come from public sources.

## 4. Severity ratings and justification

| Rating | Findings                                 | Why                                                                                                                               |
| ------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| High   | N1                                       | The one tool for stopping a bad account did not stop it. Not critical: sign-in was still refused, and ownership checks still held |
| High   | N3, N4                                   | Crosses the line between councils. Needs a signed-in account and, for N3, a random id nobody lists                                |
| High   | N6                                       | Private text could have reached other people. None had                                                                            |
| Medium | N2                                       | Nobody uses the second step yet, so nothing was exposed. It would have mattered on the day someone turned it on                   |
| Medium | N5, N7, N8, N10, N11, N13, N18, N19, N20 | Needs an insider, an administrator, a stale session or another mistake first                                                      |
| Low    | N9, N12, N14, N15, N16, N17              | Small effect, or very hard to use                                                                                                 |

## 5. Centralized authorization architecture

1. A request reaches an admin route. Every such route is wrapped by one function, `withAdmin`, which names its operation.
2. The server verifies the sign-in, then reads that person's role by user id from `admin_users`. It reads it every time, so a removed role stops working on the next request.
3. It compares the role with the one permission the operation needs, the account's lock, the second sign-in step where required, and whether the request came from another site.
4. If the role cannot be read, access is refused.
5. A sensitive action is written to the security log before it runs. If it cannot be written, the action does not run.

**The two systems are never combined.** Until the table holds a Super Admin, the email list decides. From that moment the table decides alone, and the list and the old token role count for nothing.

The old token role still opens exactly the tools it opened before, until the switch. It opens nothing new.

**Versions stay separate.** The admin console opens from Personal, Partner or Organization. Being Super Admin does not make you a partner or a council member, and no permission opens other people's portfolios, conversations, drafts or councils.

**Machines** have named credentials with a fixed list of jobs:

| Credential     | May do                                                        |
| -------------- | ------------------------------------------------------------- |
| Scheduled jobs | The maintenance jobs marked in the route list                 |
| Uptime monitor | Read health details                                           |
| Competitions   | Start and score a competition. It cannot create or cancel one |

Nothing in the code calls the competitions endpoint by machine. The daily scoring uses its own scheduled job and was not touched.

## 6. Administrative capability matrix

| Capability              | What it opens                                                  | Platform staff | Administrator | Super Admin |
| ----------------------- | -------------------------------------------------------------- | -------------- | ------------- | ----------- |
| `console.access`        | Open the admin console and operator health details             | Yes            | Yes           | Yes         |
| `users.read`            | Search accounts                                                | No             | Yes           | Yes         |
| `users.manage`          | Lock, unlock and correct accounts                              | No             | Yes           | Yes         |
| `subscriptions.manage`  | Change plans and billing access                                | No             | No            | Yes         |
| `partners.manage`       | Review, grant and end partner access                           | No             | Yes           | Yes         |
| `organizations.manage`  | Set up councils (never read their research or positions)       | No             | Yes           | Yes         |
| `competitions.manage`   | Create, start, score and cancel platform competitions          | No             | Yes           | Yes         |
| `moderation.manage`     | Act on reported community content                              | Yes            | Yes           | Yes         |
| `waitlist.manage`       | Approve and reject waitlist entries                            | Yes            | Yes           | Yes         |
| `content.manage`        | Publish and archive Echo articles, changelog and Kairos events | No             | Yes           | Yes         |
| `platform.configure`    | API keys, industry data, Sonar benchmarks and personas         | No             | Yes           | Yes         |
| `audit.read`            | Read the security log                                          | No             | Yes           | Yes         |
| `maintenance.run`       | Run maintenance jobs and diagnostics                           | No             | Yes           | Yes         |
| `roles.manage`          | Give and remove administrative roles                           | No             | No            | Yes         |
| `testing.paid_features` | Use paid features without a plan, for testing                  | No             | Yes           | Yes         |
| `testing.sonar_limits`  | Use Sonar past the daily limits, for testing                   | No             | Yes           | Yes         |
| `preview.samples`       | See sample content on empty pages                              | Yes            | Yes           | Yes         |
| `preview.drafts`        | Preview unpublished and archived Echo articles                 | Yes            | Yes           | Yes         |

## 7. Account-level administrative reconciliation

Read from the live database. The email list itself is stored in Vercel, which refused to let me read it (section 17).

| Account                  | Today                                                                            | Proposed          | Added                                    | Removed                                                    |
| ------------------------ | -------------------------------------------------------------------------------- | ----------------- | ---------------------------------------- | ---------------------------------------------------------- |
| axmabeto@gmail.com (you) | On the email list; active partner; no council                                    | Super Admin       | Managing roles; reading the security log | Nothing                                                    |
| noah@raymondleigh.com    | Old token role "admin"; executive of the test council; last signed in December 6 | **Your decision** | Depends on the role                      | The few tools the token role opens, unless you give a role |
| machak.joseph@gmail.com  | Old token role "admin"; active partner; last signed in October 28                | **Your decision** | Depends on the role                      | The same                                                   |
| One other account        | A label its owner can write themselves. Never trusted                            | None              | None                                     | None                                                       |

Nobody was promoted. Anyone else on your email list who has no row in the table loses admin access at the switch, so check the list first.

**Not being locked out.** After SQL 1, the database refuses to remove or lower the last active Super Admin, an administrator cannot remove their own role, and the undo in SQL 1 hands the decision back to the email list.

## 8. Partner record reconciliation

The `partners` table is the only thing that gives partner access. The profile flag is now just a badge.

| Accounts | What they are                                                                     | Recommendation                              |
| -------- | --------------------------------------------------------------------------------- | ------------------------------------------- |
| 8        | Made-up demo profiles, never signed in                                            | Leave them                                  |
| 1        | A real sign-up from June with a leftover `admin_test` label and no partner record | Clear the label (SQL 3, part A)             |
| 1        | Ezana's own company account, an active partner without the badge                  | Show the badge (SQL 3, part B), or leave it |

None of the ten gains or loses access. Tests cover a badge without a record, a record without a badge, and a record that is ended while the person is signed in.

## 9. Administrative route inventory

Before: 41 files with 58 handlers and four rules. After: 60 operations and one rule. The two extra are for reading the security log and managing roles. There is no screen for them yet, only the API.

<details><summary>Show all 60 operations</summary>

| Route                                             | Operation                  | Capability            | Kind      | People | Machine credentials | Audit entry                                                    |
| ------------------------------------------------- | -------------------------- | --------------------- | --------- | ------ | ------------------- | -------------------------------------------------------------- |
| `GET /api/admin/roles`                            | `roles.list`               | `roles.manage`        | read      | Yes    | None                | Yes: shows personal information                                |
| `POST /api/admin/roles`                           | `roles.set`                | `roles.manage`        | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `DELETE /api/admin/roles`                         | `roles.revoke`             | `roles.manage`        | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `GET /api/admin/audit`                            | `audit.list`               | `audit.read`          | read      | Yes    | None                | Yes: shows personal information                                |
| `GET /api/admin/users/list`                       | `users.list`               | `users.read`          | read      | Yes    | None                | Yes: shows personal information                                |
| `OPTIONS /api/admin/users/list`                   | `users.list.probe`         | `users.read`          | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/lock-user`                       | `users.lock`               | `users.manage`        | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `POST /api/admin/snaptrade/reset-user`            | `users.reset-brokerage`    | `users.manage`        | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `POST /api/admin/elo/award`                       | `elo.award`                | `users.manage`        | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/elo/reconcile`                   | `elo.reconcile`            | `users.manage`        | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/elo/self-test`                   | `elo.self-test`            | `maintenance.run`     | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/elo/backfill`                    | `elo.backfill`             | `maintenance.run`     | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/users/partner-flag`              | `partners.set`             | `partners.manage`     | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `GET /api/admin/partner-applications`             | `partners.applications`    | `partners.manage`     | read      | Yes    | None                | Yes: shows personal information                                |
| `POST /api/admin/partner-applications/[id]`       | `partners.review`          | `partners.manage`     | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `GET /api/admin/partner-invites`                  | `partners.invites`         | `partners.manage`     | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/partner-invites`                 | `partners.invite`          | `partners.manage`     | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `DELETE /api/admin/partner-invites`               | `partners.invite-revoke`   | `partners.manage`     | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/competitions`                    | `competitions.create`      | `competitions.manage` | write     | Yes    | None                | Result                                                         |
| `PATCH /api/admin/competitions`                   | `competitions.update`      | `competitions.manage` | write     | Yes    | competitions        | Result                                                         |
| `GET /api/admin/moderation`                       | `moderation.queue`         | `moderation.manage`   | read      | Yes    | None                | Yes: shows personal information                                |
| `POST /api/admin/moderation`                      | `moderation.act`           | `moderation.manage`   | write     | Yes    | None                | Result                                                         |
| `GET /api/admin/waitlist`                         | `waitlist.list`            | `waitlist.manage`     | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/waitlist/[id]/approve`           | `waitlist.approve`         | `waitlist.manage`     | write     | Yes    | None                | Result                                                         |
| `POST /api/admin/waitlist/[id]/reject`            | `waitlist.reject`          | `waitlist.manage`     | write     | Yes    | None                | Result                                                         |
| `OPTIONS /api/admin/changelog`                    | `changelog.probe`          | `content.manage`      | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/changelog`                       | `changelog.create`         | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `PATCH /api/admin/changelog`                      | `changelog.update`         | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `DELETE /api/admin/changelog`                     | `changelog.delete`         | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `OPTIONS /api/admin/kairos/events`                | `kairos.probe`             | `content.manage`      | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/kairos/events`                   | `kairos.create`            | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `PATCH /api/admin/kairos/events`                  | `kairos.update`            | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `DELETE /api/admin/kairos/events`                 | `kairos.delete`            | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `POST /api/echo/admin/archive`                    | `echo.archive`             | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `DELETE /api/echo/admin/archive`                  | `echo.restore`             | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `GET /api/echo/admin/archived-articles`           | `echo.archived`            | `content.manage`      | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/echo/admin/post-to-reddit`             | `echo.reddit`              | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `GET /api/echo/admin/post-to-reddit`              | `echo.reddit.run`          | `content.manage`      | write     | No     | cron                | Result                                                         |
| `POST /api/echo/admin/reseed`                     | `echo.reseed`              | `content.manage`      | write     | Yes    | None                | Result                                                         |
| `GET /api/admin/api-requests`                     | `api-requests.list`        | `platform.configure`  | read      | Yes    | None                | Yes: shows personal information                                |
| `POST /api/admin/api-requests/[id]`               | `api-requests.review`      | `platform.configure`  | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `POST /api/admin/api-keys/[id]/revoke`            | `api-keys.revoke`          | `platform.configure`  | sensitive | Yes    | None                | Start and result; does not run if the start cannot be recorded |
| `GET /api/admin/industries`                       | `industries.read`          | `platform.configure`  | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/industries`                      | `industries.change`        | `platform.configure`  | write     | Yes    | None                | Result                                                         |
| `GET /api/admin/sonar/learning`                   | `sonar.learning`           | `platform.configure`  | read      | Yes    | None                | No: nothing changes                                            |
| `GET /api/admin/sonar/model-bench`                | `sonar.bench.read`         | `platform.configure`  | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/sonar/model-bench`               | `sonar.bench.run`          | `platform.configure`  | write     | Yes    | None                | Result                                                         |
| `GET /api/admin/rag`                              | `rag.read`                 | `platform.configure`  | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/changelog/backfill`              | `changelog.backfill`       | `maintenance.run`     | write     | Yes    | cron                | Result                                                         |
| `POST /api/admin/changelog/backfill-daily`        | `changelog.backfill-daily` | `maintenance.run`     | write     | Yes    | cron                | Result                                                         |
| `GET /api/admin/changelog/diagnose`               | `changelog.diagnose`       | `maintenance.run`     | read      | Yes    | cron                | No: nothing changes                                            |
| `POST /api/admin/portfolio-snapshot/run`          | `portfolio-snapshot.run`   | `maintenance.run`     | write     | Yes    | cron                | Result                                                         |
| `POST /api/admin/ensure-avatars-bucket`           | `avatars-bucket.ensure`    | `maintenance.run`     | write     | Yes    | cron                | Result                                                         |
| `POST /api/admin/institutions/refresh`            | `institutions.refresh`     | `maintenance.run`     | write     | Yes    | None                | Result                                                         |
| `GET /api/admin/snaptrade/brokers`                | `snaptrade.brokers`        | `maintenance.run`     | read      | Yes    | None                | No: nothing changes                                            |
| `GET /api/admin/snaptrade/diag`                   | `snaptrade.diagnose`       | `maintenance.run`     | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/admin/snaptrade/refresh-brokerages`    | `snaptrade.refresh`        | `maintenance.run`     | write     | Yes    | None                | Result                                                         |
| `OPTIONS /api/admin/snaptrade/refresh-brokerages` | `snaptrade.refresh.probe`  | `maintenance.run`     | read      | Yes    | None                | No: nothing changes                                            |
| `POST /api/personas`                              | `personas.create`          | `platform.configure`  | write     | Yes    | None                | Result                                                         |
| `GET /api/sonar/health`                           | `sonar.health`             | `maintenance.run`     | read      | Yes    | None                | No: nothing changes                                            |

</details>

## 10. Audit logging coverage

|                                                      | Before | After |
| ---------------------------------------------------- | ------ | ----- |
| Admin files with no entry at all                     | 19     | 0     |
| Changes recorded with their result                   | Some   | All   |
| Refused attempts by signed-in people                 | No     | Yes   |
| Sensitive actions blocked if they cannot be recorded | No     | Yes   |

- An entry holds who, what, on what, when, from which version, whether it was allowed and whether it worked. "Allowed" and "worked" are separate, so a failed action is never shown as done.
- It never holds passwords, keys, request contents or research.
- Refused attempts by someone signed out are limited but not stored, so nobody can fill the log.
- Reading the log needs its own permission and returns 100 entries at a time.
- Proposed keeping times: two years for admin actions, 90 days for other security events, 30 days for "too many requests" (SQL 5). SQL 5 also stops anyone, the app included, from editing an entry.

## 11. Database and RLS audit results

Production, read-only: 330 rules on 174 tables, every privileged function, the file storage rules and Supabase's own security advisor.

| Area                                          | Result                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Council data in the app                       | Every query is limited to a council the person belongs to                                                                       |
| Council data asked directly from the database | Four gaps: N3, N4, N5 and a member making a saved report public by link. SQL 4                                                  |
| Privileged functions                          | All have a fixed search path. The sensitive ones cannot be run by app users                                                     |
| File storage                                  | Needs active council membership                                                                                                 |
| Supabase advisor                              | No table without protection. Leaked-password checking is off; two views, one summary table and two extensions deserve a tidy-up |

SQL 4 was tested on the local database: the gaps are open before, closed after, ordinary use still works, running it twice is safe, and the undo restores the old rules.

## 12. Application context security results

| Check                                              | Result                                                   |
| -------------------------------------------------- | -------------------------------------------------------- |
| Edited, copied, expired or another person's cookie | No version opens; the person gets Personal               |
| Another site tries to switch the version           | Refused                                                  |
| A second tab after a switch                        | Reloads in the new version                               |
| A tab that missed the message                      | Its next request is refused and it reloads once. No loop |
| Two tabs switch at once                            | The last one wins                                        |
| Signing out or changing account in one tab         | The other tabs reload                                    |
| Partner or council access ended while signed in    | The next request is refused                              |

**Decision: one version per browser session, for all tabs.** Separate versions in separate tabs would need the browser to say which one it is, and that cannot be trusted.

**Changing the signing key** signs nobody out. People who had chosen Partner or Organization choose again once, or not at all if the old key is kept for a day.

## 13. Sonar isolation results

- A person sees only their own runs, saved research, projects and shares. Council research needs an active membership in that council.
- Shared memory now refuses council runs and attached files (N6).
- Portfolio figures come from the server, never from what the browser sends.
- Partners get no council data. Staff testing rights skip a daily limit, never an ownership check.
- Suggested questions and the Walia ibex launcher work as before.

## 14. MFA and privileged session findings

- **No one on the platform has a second sign-in step, including the administrators.** This is now the largest risk to the admin tools.
- Accounts that set one up must use it, on pages and on every API.
- Managing roles always needs one from the last hour.
- Asking for it on **every** admin tool is built and tested, but off. Turning it on today would lock you out. The order is in section 20.
- Changing or resetting a password now signs out every other device.
- Recovery for a lost second step is written down in `docs/security/README.md`. It goes through your Supabase login, not a back door in the app.

## 15. Modified files

<details><summary>Show the 208 files</summary>

- Changed: `.env.example`
- Changed: `.github/workflows/ci.yml`
- Changed: `AGENTS.md`
- Changed: `CLAUDE.md`
- Changed: `docs/AUTH_AND_APPLICATION_CONTEXT.md`
- Changed: `docs/CTO_ONBOARDING.md`
- Changed: `docs/ENGINEERING.md`
- New: `docs/security/ADMIN_ROUTES.md`
- New: `docs/security/README.md`
- New: `docs/security/sql/1_ADMIN_ROLES.md`
- New: `docs/security/sql/2_COUNCIL_MEMBERSHIP.md`
- New: `docs/security/sql/3_PARTNER_FLAGS.md`
- New: `docs/security/sql/4_DATABASE_RULES.md`
- New: `docs/security/sql/5_SECURITY_LOG.md`
- Changed: `package-lock.json`
- Changed: `package.json`
- New: `scripts/admin-routes-report.mjs`
- New: `scripts/app-context/browser.mjs`
- Changed: `scripts/app-context/loader.mjs`
- Changed: `scripts/app-context/supabase-stub.mjs`
- New: `scripts/check-admin-security.mjs`
- Changed: `scripts/check-app-context.mjs`
- Changed: `scripts/check-council-quant-lab.mjs`
- Changed: `scripts/check-council-us-equities.mjs`
- Changed: `scripts/check-learning-hub.mjs`
- Changed: `scripts/check-middleware-timeouts.mjs`
- Changed: `scripts/check-oauth-gate.mjs`
- Changed: `scripts/check-org-dossiers.mjs`
- Changed: `scripts/check-partner-pipeline.mjs`
- Changed: `scripts/check-retail-competitions.mjs`
- Changed: `scripts/check-retail-qa.mjs`
- New: `scripts/check-security-db.mjs`
- Changed: `scripts/check-security-guards.mjs`
- Changed: `scripts/check-sonar-adaptive.mjs`
- Changed: `scripts/check-sonar-portfolio.mjs`
- Changed: `scripts/check-sonar-questions.mjs`
- Changed: `scripts/check-sonar-quota-exempt.mjs`
- Changed: `scripts/check-sonar-remediation.mjs`
- New: `scripts/lib/live-council-schema.sql`
- Removed: `scripts/security-wrap-admin.mjs`
- Changed: `src/app/(dashboard)/council-rankings/[orgId]/page.js`
- Changed: `src/app/(dashboard)/council-rankings/page.js`
- Changed: `src/app/(dashboard)/ezana-echo/[articleId]/page.js`
- Changed: `src/app/(dashboard)/for-the-quants/community-strategies/page.js`
- Changed: `src/app/(dashboard)/org-competitions/[slug]/page.js`
- Changed: `src/app/(dashboard)/org-competitions/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/assignments/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/cohorts/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/compliance/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/fund-analytics/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/grades/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/meetings/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/org-chart/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/permissions/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/pitches/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/recognition/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/reports/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/research-library/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/sonar/[reportId]/page.js`
- Changed: `src/app/(dashboard)/org-team-hub/sonar/page.js`
- Changed: `src/app/api/admin/api-keys/[id]/revoke/route.js`
- Changed: `src/app/api/admin/api-requests/[id]/route.js`
- Changed: `src/app/api/admin/api-requests/route.js`
- New: `src/app/api/admin/audit/route.js`
- Changed: `src/app/api/admin/changelog/backfill-daily/route.js`
- Changed: `src/app/api/admin/changelog/backfill/route.js`
- Changed: `src/app/api/admin/changelog/diagnose/route.js`
- Changed: `src/app/api/admin/changelog/route.js`
- Changed: `src/app/api/admin/competitions/route.js`
- Changed: `src/app/api/admin/elo/award/route.js`
- Changed: `src/app/api/admin/elo/backfill/route.js`
- Changed: `src/app/api/admin/elo/reconcile/route.js`
- Changed: `src/app/api/admin/elo/self-test/route.js`
- Changed: `src/app/api/admin/ensure-avatars-bucket/route.js`
- Changed: `src/app/api/admin/industries/route.js`
- Changed: `src/app/api/admin/institutions/refresh/route.js`
- Changed: `src/app/api/admin/kairos/events/route.js`
- Changed: `src/app/api/admin/lock-user/route.js`
- Changed: `src/app/api/admin/moderation/route.js`
- Changed: `src/app/api/admin/partner-applications/[id]/route.js`
- Changed: `src/app/api/admin/partner-applications/route.js`
- Changed: `src/app/api/admin/partner-invites/route.js`
- Changed: `src/app/api/admin/portfolio-snapshot/run/route.js`
- Changed: `src/app/api/admin/rag/route.js`
- New: `src/app/api/admin/roles/route.js`
- Changed: `src/app/api/admin/snaptrade/brokers/route.js`
- Changed: `src/app/api/admin/snaptrade/diag/route.js`
- Changed: `src/app/api/admin/snaptrade/refresh-brokerages/route.js`
- Changed: `src/app/api/admin/snaptrade/reset-user/route.js`
- Changed: `src/app/api/admin/sonar/learning/route.js`
- Changed: `src/app/api/admin/sonar/model-bench/route.js`
- Changed: `src/app/api/admin/users/list/route.js`
- Changed: `src/app/api/admin/users/partner-flag/route.js`
- Changed: `src/app/api/admin/waitlist/[id]/approve/route.js`
- Changed: `src/app/api/admin/waitlist/[id]/reject/route.js`
- Changed: `src/app/api/admin/waitlist/route.js`
- Changed: `src/app/api/app-context/route.js`
- Changed: `src/app/api/auth/is-admin/route.js`
- Changed: `src/app/api/auth/merge-anon/route.js`
- Changed: `src/app/api/auth/oauth-complete/route.js`
- Changed: `src/app/api/auth/record-attempt/route.js`
- Changed: `src/app/api/auth/send-verification/route.js`
- Changed: `src/app/api/auth/signout/route.js`
- Changed: `src/app/api/auth/verify-code/route.js`
- Changed: `src/app/api/community/creator-calls/route.js`
- Changed: `src/app/api/community/discussions/route.js`
- Changed: `src/app/api/community/feed/route.js`
- Changed: `src/app/api/community/insights/route.js`
- Changed: `src/app/api/community/leaderboard/top/route.js`
- Changed: `src/app/api/community/me/route.js`
- Changed: `src/app/api/community/people/route.js`
- Changed: `src/app/api/community/posts/route.js`
- Changed: `src/app/api/community/stats/route.js`
- Changed: `src/app/api/community/thread/route.js`
- Changed: `src/app/api/datasets/sample-viewer/route.js`
- Changed: `src/app/api/echo/admin/archive/route.js`
- Changed: `src/app/api/echo/admin/archived-articles/route.js`
- Changed: `src/app/api/echo/admin/post-to-reddit/route.js`
- Changed: `src/app/api/echo/admin/reseed/route.js`
- Changed: `src/app/api/health/billing/route.js`
- Changed: `src/app/api/health/earnings/route.js`
- Changed: `src/app/api/health/politicians/route.js`
- Changed: `src/app/api/help/reads/route.js`
- Changed: `src/app/api/learning/sample/route.js`
- Changed: `src/app/api/org-trading/sample/route.js`
- Changed: `src/app/api/org/alternative-markets/sample/route.js`
- Changed: `src/app/api/org/analytics/sample/route.js`
- Changed: `src/app/api/org/assignments/sample/route.js`
- Changed: `src/app/api/org/chart/sample/route.js`
- Changed: `src/app/api/org/cohorts/sample/route.js`
- Changed: `src/app/api/org/community/sample/route.js`
- Changed: `src/app/api/org/company-research/sample/route.js`
- Changed: `src/app/api/org/council-rankings/sample/route.js`
- Changed: `src/app/api/org/dossiers/_ctx.js`
- Changed: `src/app/api/org/ezana-echo/sample/route.js`
- Changed: `src/app/api/org/grades/sample/route.js`
- Changed: `src/app/api/org/ips/sample/route.js`
- Changed: `src/app/api/org/learning/sample/route.js`
- Changed: `src/app/api/org/market-analysis/sample/route.js`
- Changed: `src/app/api/org/meetings/sample/route.js`
- Changed: `src/app/api/org/mock-portfolio/sample/route.js`
- Changed: `src/app/api/org/permissions/sample/route.js`
- Changed: `src/app/api/org/pitch-competitions/sample/route.js`
- Changed: `src/app/api/org/pitches/sample/route.js`
- Changed: `src/app/api/org/quant-lab/risk/route.js`
- Changed: `src/app/api/org/quant-lab/sample/route.js`
- Changed: `src/app/api/org/recognition/sample/route.js`
- Changed: `src/app/api/org/reports/[id]/pdf/route.js`
- Changed: `src/app/api/org/reports/sample/route.js`
- Changed: `src/app/api/org/research-notes/sample/route.js`
- Changed: `src/app/api/org/sonar-reports/sample/route.js`
- Changed: `src/app/api/org/team-hub/sample/route.js`
- Changed: `src/app/api/org/watchlist/sample/route.js`
- Changed: `src/app/api/partner/status/route.js`
- Changed: `src/app/api/personas/route.js`
- Changed: `src/app/api/quants/dossiers/_ctx.js`
- Changed: `src/app/api/readyz/route.js`
- Changed: `src/app/api/retail-competitions/demo/route.js`
- Changed: `src/app/api/sonar/entitlements/route.js`
- Changed: `src/app/api/sonar/health/route.js`
- Changed: `src/app/api/sonar/landing-query/route.js`
- Changed: `src/app/api/sonar/query/route.js`
- Changed: `src/app/api/sonar/research/feedback/route.js`
- Changed: `src/app/api/sonar/research/route.js`
- Changed: `src/app/api/sonar/v2/route.js`
- Changed: `src/app/auth/reset-password/page.js`
- Changed: `src/app/mobile-responsive.css`
- Changed: `src/app/theme-variables.css`
- Changed: `src/components/AuthProvider.js`
- Changed: `src/components/Layout/nav-dial.css`
- Changed: `src/components/Layout/nav-icons.css`
- Changed: `src/components/Layout/nav-sonar-dark.css`
- Changed: `src/components/partner/PartnerNavbar.jsx`
- Changed: `src/components/settings/SettingsPanels.jsx`
- Changed: `src/contexts/AppContext.jsx`
- Removed: `src/lib/admin-auth.js`
- Changed: `src/lib/admin-helpers-client.js`
- Removed: `src/lib/admin-helpers.js`
- New: `src/lib/admin/audit.js`
- New: `src/lib/admin/capabilities.js`
- New: `src/lib/admin/guard.js`
- New: `src/lib/admin/identity.js`
- New: `src/lib/admin/operations.js`
- New: `src/lib/admin/service.js`
- Changed: `src/lib/api-guard.js`
- Changed: `src/lib/app-context/client.js`
- Changed: `src/lib/app-context/core.js`
- New: `src/lib/app-context/page.js`
- Changed: `src/lib/app-context/token.js`
- New: `src/lib/auth/assurance.js`
- Changed: `src/lib/billing/feature-access.js`
- Changed: `src/lib/community/demo-page.js`
- Changed: `src/lib/community/route-session.js`
- Changed: `src/lib/health/readiness.js`
- Changed: `src/lib/org-dossiers-sample.js`
- Changed: `src/lib/partner-access.js`
- Changed: `src/lib/partner-admin.js`
- Changed: `src/lib/persistent-rate-limit.js`
- Changed: `src/lib/security-audit.js`
- New: `src/lib/security/same-origin.js`
- Changed: `src/lib/sonar/adaptive/org-deps.js`
- Changed: `src/lib/sonar/engine/memory.js`
- Changed: `src/lib/sonar/model-routing.js`
- Changed: `src/lib/sonar/quota.js`
- Changed: `src/lib/supabase/index.js`
- Changed: `src/lib/waitlist/admin.js`
- Changed: `src/middleware.js`

</details>

## 16. Proposed database migrations

None has been run. Each file holds the SQL, a check to run afterwards, and an undo.

| File                 | What it does                                                                                     | Risk                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| 1 Admin roles        | Step 1 creates the table and changes nothing. **Step 2 makes you Super Admin and is the switch** | Others on the email list lose access until given a role |
| 2 Council membership | Adds you to the Ezana Test University Investment Council, and no other                           | None                                                    |
| 3 Partner flags      | Tidies two badges                                                                                | None                                                    |
| 4 Database rules     | Closes the council gaps in section 11                                                            | Low; tested, with an undo                               |
| 5 Security log       | Protects the log and **deletes about 176,000 old "too many requests" rows**                      | The deleted rows cannot be brought back                 |

## 17. Required environment-variable configuration

**Limit: Vercel refused to list this project's settings to me ("forbidden"),** so I could not see which exist. To check them yourself: Vercel, project `ezana-finance3`, Settings, Environment Variables. Never paste a value into a chat or a ticket.

| Setting                            | What to do                                                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADMIN_EMAILS`                     | Open it and note who is on it before SQL 1 step 2. Delete it a week after the switch                                                           |
| `APP_CONTEXT_SECRET`               | Add it. Create the value on your computer with `openssl rand -base64 48`. Production only, marked Sensitive, then redeploy                     |
| `CRON_SECRET`, `ADMIN_LOCK_SECRET` | Check that both exist, differ, and are at least 16 characters. One was partly visible on a maintenance page (N7), so changing them is sensible |
| `MFA_ENFORCED`                     | Should be missing or `true`. `false` turns the second step off everywhere                                                                      |
| `ADMIN_MFA_ENFORCED`               | Leave missing for now (section 20)                                                                                                             |
| `COMPETITIONS_SERVICE_SECRET`      | Only if you want a script to start or score competitions                                                                                       |

To confirm the new signing key is in use, open `/api/readyz` as an administrator: `contextKey` should say `dedicated`.

## 18. Complete automated test results

Run on commit `e2415eb`, after which no code changed.

| Check                                                              | Result                                  |
| ------------------------------------------------------------------ | --------------------------------------- |
| Every test suite and gate in the project                           | 260 of 263 pass; 4,069 individual tests |
| Security: admin rights, all 17 account types, audit entries, gates | 31 of 31                                |
| Versions, tabs, cookies, locked accounts                           | 41 of 41                                |
| Database rules and proposed SQL (local database)                   | 6 of 6, and 34 of 34 row-rule tests     |
| Sonar portfolio, including on a local database                     | 111 of 111                              |
| Sonar learning gates                                               | Pass                                    |
| Lint, architecture, branding, accessibility                        | Pass, no errors                         |
| Production build                                                   | Succeeds                                |

**The three that do not pass:**

- `council-echo` (1 test) and `titans-2` (2 tests) failed in the same way before this work. They check page wording and company filings, not security, and I left them alone.
- `e2e` could not start its own browser here. Run with Chrome instead, the 4 signed-out checks pass. The 14 signed-in ones are skipped because they need a real test account.

Four style checks (CSS colors, type sizes, copy wording, formatting) also report old problems in files I did not touch, the same ones as before.

The simulated browser used in these tests had the same blind spot as N1: it believed the status code instead of the header Next.js obeys. That was corrected first, and putting the fault back now fails four tests.

**Permanent gates** in the build checks stop: an admin route outside the guard or missing from the list, a change with no log entry, any other source of admin rights, a partner flag used for access, the old cookie, a permission check that is not awaited, a refusal the middleware would skip, and a new council query with no owner. They cannot judge whether a filter is the right one, so changes in these areas also need a person's review.

## 19. Browser and production verification results

**Local browser**, production build of `3875ece`. The audited commit adds only the GitHub job and two library updates. 1280, 820 and 390 pixels wide, light and dark:

| Check                                                                  | Result                                     |
| ---------------------------------------------------------------------- | ------------------------------------------ |
| Personal, Partner and Organization sign-in, and switching between them | Correct                                    |
| Stale tab, sign-out, links to another version                          | Correct                                    |
| Admin console as Super Admin from Personal and from Partner            | Opens                                      |
| The same pages and APIs as an ordinary account                         | Refused                                    |
| Phone menu in the dark theme                                           | Fixed. It was see-through; it is now solid |
| Partner navigation on Sonar in the dark theme                          | Fixed. It now matches Sonar's white page   |
| Account menu mark for Partner in the dark theme                        | Fixed. It is now gold in both themes       |
| Page and hydration errors                                              | None                                       |

**Production, read-only:** | Check | Result |
| --- | --- |
| Deployed commit is the audited commit | Yes: `e2415eb`, live |
| Server errors in the hour around the release | None |
| Admin APIs asked without signing in | Refused |
| Admin page opened without signing in | Goes to sign-in |
| GitHub: security gates, security audit, build, Sonar learning | Pass |
| GitHub: format check | Fails, as it did on earlier commits, on 92 old files |

**Signed in on production: not done.** Please run this once, about ten minutes:

1. Sign in at the Personal door. You should land on Home with the Personal navigation.
2. Open US Equities, Watchlist and Sonar. The navigation should stay Personal.
3. Switch to Partner from the account menu, then open the same pages. They should stay Partner.
4. Open a second tab, switch back to Personal there, and return to the first. It should follow.
5. Open `/admin/waitlist` from Personal, then from Partner. Both should open.
6. After SQL 1, open `/api/admin/roles`. It should ask for a second sign-in step until you set one up.
7. After SQL 2, choose Organization. Team Hub should open for the test council only.
8. Sign out, then press Back. No private page should show.
9. Sign in with an account that has no admin role and open `/admin/waitlist`. It should say it is not available.

## 20. Deployment and rollback procedures

**Recommended order:**

1. This release (done). Nobody's access changes.
2. Run the production checklist above, steps 1 to 5.
3. Look at `ADMIN_EMAILS` and decide who keeps which role.
4. SQL 1 step 1, then step 2. Then open an admin page straight away.
5. Add `APP_CONTEXT_SECRET` and redeploy.
6. Set up a second sign-in step on your account, then on every other administrator's. Then set `ADMIN_MFA_ENFORCED=true`.
7. SQL 2, 3, 4 and 5 in any order.
8. A week later, delete `ADMIN_EMAILS`.

**Going back:**

| What             | How                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The code         | In Vercel, promote the previous deployment (`3875ece`, or `7e3196f` to undo all of this work). It ignores the new table, so the email list decides again |
| Admin roles      | The undo in SQL 1                                                                                                                                        |
| Database rules   | The undo in SQL 4                                                                                                                                        |
| Signing key      | Remove it and redeploy. Nobody is signed out                                                                                                             |
| Deleted log rows | Cannot be restored. Export them first if you want to keep them                                                                                           |

## 21. Remaining risks and blockers

- **No administrator uses a second sign-in step.** One stolen password is enough today.
- The council gaps N3, N4 and N5 stay open in the database until SQL 4 runs. The app itself refuses them.
- The admin email list could not be read, so there may be administrators I do not know about.
- The database does not check the second step itself. Someone with only the password of an account that has one could ask the database directly for that account's own rows.
- If the account-lock check cannot reach the database in time, the request goes on. This keeps the app up during a slow spell. Signed-in admin tools do refuse.
- Portfolio managers can change reporting lines and titles, and any member can delete council uploads. Both need your decision on what the rule should be.
- Interviewers cannot read the applications they should be able to. This is a wrong rule that blocks too much, not too little. Not changed.
- Someone in two councils at once relies on their tabs talking to each other. Nobody is in two councils today.
- Testing rights can last up to 20 seconds after they are removed.
- **Next.js 14 has published weaknesses**, some rated critical, that the project had already chosen to accept. The fix is a move to version 16, which is a project of its own. Several smaller libraries also need updating.
- GitHub's formatting check still fails on 92 old files. The other tests behind it do not run there; they were run here.
- `council-echo` and `titans-2` were failing before this work and still are.
- Supabase's leaked-password check is off. It is a switch in Authentication settings.

## 22. Explicit owner approvals required

1. **SQL 1:** make axmabeto@gmail.com the Super Admin, which is the switch.
2. **Roles for noah@raymondleigh.com and machak.joseph@gmail.com:** Administrator, Platform staff, or none.
3. **SQL 2:** add you to the Ezana Test University Investment Council.
4. **SQL 3:** clear one leftover test label, and show one partner badge.
5. **SQL 4:** the council database rules.
6. **SQL 5:** protect the security log and delete about 176,000 old rows.
7. **Vercel:** add `APP_CONTEXT_SECRET`; change the two shared secrets.
8. **Second sign-in step** for all administrators, then `ADMIN_MFA_ENFORCED`.
9. **Trade journals:** private by default, or public as today.

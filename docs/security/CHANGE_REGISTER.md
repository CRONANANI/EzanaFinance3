# Production change register

One row for each change to production that is not ordinary code. Times are UTC. "Checked" means read
from production, without changing anything. Nothing here is marked done on the strength of the code.

## Done

| Id     | Change                                                       | Approval and run                           | Evidence                                                                                                                                   | Effect                                                                       | Recovery                                           |
| ------ | ------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | -------------------------------------------------- |
| PC-01  | `sql/1_ADMIN_ROLES.md`: roles in one table                   | Run by the owner, December 28, 2026, 00:44 | Checked 00:50: row security on, no browser access (`42501` through the public API), both triggers, one active Super Admin                  | Anyone who only stood on the old email list has no admin tools               | Step 2 again for the right account                 |
| PC-02  | `sql/2_COUNCIL_MEMBERSHIP.md`: owner in the test council     | Run by the owner, before 00:50             | Checked: active executive in the internal test council, no other                                                                           | Organization opens for the owner                                             | "Undo" in the file                                 |
| PC-03A | `sql/3_PARTNER_FLAGS.md`, part A: clear a leftover test flag | Run by the owner, before 00:50             | Checked: the flag and type are empty                                                                                                       | A label only. Partner access never came from it                              | Not needed                                         |
| PC-04  | `sql/4_DATABASE_RULES.md`: active members only, one council  | Run by the owner, before 00:50             | Checked: restrictive rules on 25 tables, both helper functions, the share guard. The same rules pass the two-council tests on a local copy | Someone who left a council reads and writes nothing there                    | Correct the one rule. Do not restore the old ones  |
| PC-05  | `sql/5_SECURITY_LOG.md`: append only, trimmed nightly        | Run by the owner, before 00:50             | Checked: trigger on, the server role holds no update, delete or truncate, job scheduled at 03:43                                           | Entries cannot be changed. The first run deletes up to 50,000 old noise rows | Unschedule the job. Deleted noise is not recovered |

## Waiting for the owner

| Id     | Change                                                                                                  | Status                                               | Effect                                                                                                | Recovery                          |
| ------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------- |
| PC-06  | `sql/6_COUNCIL_GOVERNANCE.md`: who may change what in a council                                         | Rewritten and tested December 28, 2026. Not approved | The database holds the council rules, for the server too. Applicants can be read only through the app | "If something breaks" in the file |
| PC-07  | `sql/7_PRIVATE_BY_DEFAULT.md`: private journals, links to public work only, second step in the database | Rewritten and tested December 28, 2026. Not approved | No journal, note or link exists, so nothing published changes                                         | "If something breaks" in the file |
| PC-08  | `sql/8_ADMIN_HARDENING.md`: a Super Admin who can always sign in                                        | Rewritten and tested December 28, 2026. Not approved | None visible                                                                                          | "If something breaks" in the file |
| PC-03B | `sql/3_PARTNER_FLAGS.md`, part B: badge on the company account                                          | Optional, not approved                               | A label only                                                                                          | Clear the flag                    |
| PC-09  | Roles for the two earlier administrators                                                                | Decision needed                                      | They have none today. Give one at `/admin/access`, or leave                                           | Remove the role                   |
| PC-10  | `APP_CONTEXT_SECRET` added                                                                              | Not done                                             | Open sessions return to Personal once, still signed in                                                | Remove it                         |
| PC-11  | `ADMIN_LOCK_SECRET` changed, `ADMIN_EMAILS` deleted, `CRON_SECRET` checked                              | Not done                                             | The uptime monitor needs the new value                                                                | Set a new value                   |
| PC-12  | Two-step sign-in for every administrator, then `ADMIN_MFA_ENFORCED=true`                                | No account has set it up                             | Until the owner does, roles cannot be changed in the app. Once on, every admin tool asks for a code   | Set it to `false` and redeploy    |
| PC-13  | Leaked-password protection in Supabase                                                                  | Off                                                  | New passwords known from leaks are refused                                                            | Switch it off                     |
| PC-14  | Staging environment (`STAGING_PLAN.md`)                                                                 | Not started, costs money                             | None on production                                                                                    | Delete the project                |
| PC-15  | Framework upgrade (`FRAMEWORK_MODERNIZATION_PLAN.md`)                                                   | Not started                                          | None until released                                                                                   | Promote the previous deployment   |

PC-08, PC-06 and PC-07 run in that order, each checked before the next. Read from production on December
28, 2026, 02:59 UTC: none of the three has run, no journal, note or public link exists, no vote is open,
and the first log clean-up had not run yet.

## Never done without a separate yes

Promoting or removing an administrator, joining a council, deleting security records, changing a
secret, turning on required two-step sign-in, buying infrastructure, or changing customers' money data.

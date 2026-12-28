# Security sign-off checklist

Four kinds of evidence, never mixed:

- **Local**: automated tests on this machine and on GitHub, with a real Postgres and made-up accounts.
- **Simulated browser**: the built app in a real browser against a stand-in for Supabase.
- **Production, read only**: the live database and deployment, looked at without changing anything.
- **Production, signed in**: a person using the live site. **None of these are done.** They need the
  owner, because no password or code is ever asked for in a chat.

## Verified

| Control                                                          | Evidence                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| One table decides who administers; nothing else is read          | Local; production, read only (one Super Admin)                 |
| The table is closed to browsers                                  | Production, read only (`42501`)                                |
| A missing, empty or unreadable table opens nothing               | Local                                                          |
| Nobody changes their own role; the last Super Admin stays        | Local                                                          |
| Role changes need a code from the last hour                      | Local; simulated browser (refused without one)                 |
| Sensitive actions do not run when they cannot be recorded        | Local                                                          |
| The log cannot be changed, also not by the server                | Local; production, read only (permissions, trigger)            |
| Locked or unknown accounts are stopped, also with a direct token | Local                                                          |
| Former members read and write nothing in the council             | Local; production, read only (rules are in place)              |
| Two councils with the same roles do not see each other           | Local                                                          |
| Ranks, permissions, pitches, votes, research, files, applicants  | Local; production, rolled back (SQL 6)                         |
| The same rules against the server itself, and all at once        | Local; production, rolled back (SQL 6 and 8). SQL 7 local only |
| Private Sonar work stays out of shared memory                    | Local; production, read only (81 rows, all from public runs)   |
| A partner flag or a paid plan opens nothing private              | Local                                                          |
| No secret in the repository                                      | Local (every push)                                             |
| Version switching, tabs and sign-in doors                        | Local; simulated browser                                       |

## Waiting for the owner

| Item                                                                                          | Where                                  |
| --------------------------------------------------------------------------------------------- | -------------------------------------- |
| Approve SQL 7 (8 and 6 have run)                                                              | `SQL7_READINESS_2026-12-28.md`         |
| Decide how long an archived council's research is kept                                        | `SQL7_READINESS_2026-12-28.md`, part 7 |
| Decide on the two earlier administrators                                                      | `/admin/access`                        |
| Set up two-step sign-in with a backup authenticator, and keep the recovery route written down | Settings, Password and security        |
| Then turn on `ADMIN_MFA_ENFORCED`                                                             | Vercel                                 |
| Add `APP_CONTEXT_SECRET`; change `ADMIN_LOCK_SECRET`; delete `ADMIN_EMAILS`                   | Vercel, steps in `README.md`           |
| Turn on leaked-password protection                                                            | Supabase, Authentication               |
| Decide on staging                                                                             | `STAGING_PLAN.md`                      |
| Decide when to do the framework upgrade                                                       | `FRAMEWORK_MODERNIZATION_PLAN.md`      |

## The live check, for the owner

About 25 minutes. Use a private window and test accounts, not customers' accounts. Write the result
beside each line. Stop and report if a line marked "refused" opens.

1. **Personal.** Sign in at the Personal door. You land on Home, and nothing says Partner.
2. **Organization.** Sign out, sign in at the Organization door. The test council opens, and no
   other council is offered.
3. **Partner.** The same at the Partner door with a partner account.
4. **Switching.** Switch versions from the menu. Open a second tab, switch there: the first tab says so.
5. **Administrators.** Open `/admin/access`. You are the only one listed. There is no button on your
   own row.
6. **Security log.** Open `/admin/audit`. Your visit to the page before is there.
7. **Two-step sign-in.** Turn it on in Settings. Sign out and in: the code is asked for. A wrong code
   is refused, and both appear in the log.
8. **Give a role.** Give a test account "Platform staff" with a reason. It asks for a code.
9. **As that account,** in another window: `/admin/access` is refused. Remove the role: its other
   admin page stops on the next click.
10. **Lock.** Lock the test account. Its open page stops at once, and a new sign-in does not help.
    Unlock it.
11. **Password reset.** Reset the test account's password. Its other sessions are signed out.
12. **Partner ended.** End a test partner. Partner pages refuse on the next click.
13. **Left the council.** Remove a test analyst. The council, its files and its Sonar research are gone
    for them, also by direct link.
14. **Private research.** Open a link to a saved council question while signed in as another account:
    refused.
15. **Trade journal.** A new account's profile shows no journal to others until it is published.

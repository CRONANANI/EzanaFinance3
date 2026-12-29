# Phase III: where it stands, December 28, 2026, evening

**Not closed.** Open: the rest of SQL 7, required two-step sign-in for administrators, and the live-site checks.

| Item                              | State                       | Detail                                                                                                                       |
| --------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| SQL 4, 6, 8, 9, 10                | Completed in production     | `CHANGE_REGISTER.md`                                                                                                         |
| SQL 7, Part A and the list        | Completed, first version    | Run by another session. The corrected version has not run                                                                    |
| SQL 7, Part B tables              | Pending deployment          | 125 of 243 done, 5 of 10 runs. The same in both versions                                                                     |
| SQL 7, corrected Part A           | Pending owner action        | Needs the owner's yes. Tested from production's exact state, and with 5 and 10 table runs done                               |
| Order for the rest                |                             | Corrected Part A, the list again, the look, 5 table runs, the check                                                          |
| Sharing Sonar research by link    | Pending deployment          | Says "being updated" until the corrected Part A runs. No link exists                                                         |
| Legal holds, enforced dates       | Completed locally           | On `/admin/organizations`, greyed out until then                                                                             |
| Emailed sign-in code, SQL 13      | Pending owner action        | The repeated error stops with this release: asked once per sign-in instead of on every page. The feature itself needs SQL 13 |
| Required two-step sign-in         | Pending owner action        | No account has a second step. `OPERATIONS.md`                                                                                |
| Live site with a signed-in person | Pending owner action        | 0 of 16 steps. No test account's password is or should be known here                                                         |
| Settings in Vercel                | Pending owner action        | This connection may not read them. `ADMIN_EMAILS` is read by no code, job or build, so deleting it changes nothing           |
| Release gate                      | Completed; not yet enforced | The checks end in one result. Vercel waits for it once the owner adds it (`RELEASES.md`)                                     |
| Trying a restore, staging         | Blocked                     | Needs a second, paid Supabase project                                                                                        |

## Critical and high weaknesses in packages

| Package                         | Was               | Now                         | Reaches Ezana?                                                                                                                      |
| ------------------------------- | ----------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `next` 14.2.35, 3 critical      | Direct            | Same version, no fix exists | No. Two are in the image library, whose fixed version is forced (`sharp` 0.35.5). One is for Windows servers                        |
| `next`, 9 high                  | Direct            | Same                        | Five needed a Server Action. The only one is gone and calls to one are refused. The others need parts Ezana does not have           |
| `postcss` 8.4.31 inside Next.js | High, transitive  | 8.5.28, fixed               | Build time only                                                                                                                     |
| `xlsx` 0.18.5, 2 high           | Direct            | Removed                     | **Yes**: three public spreadsheets were read with it, against what the roadmap said. Now SheetJS 0.20.3, same result on a real file |
| `glob`, `brace-expansion`       | High, development | Fixed                       | No                                                                                                                                  |

Each exception has its reason and ends on February 28, 2027 (`scripts/check-dependencies.mjs`).

## Accepted for now

- **The repository is public.** Anyone can read the code and these notes. The owner decides (`RELEASES.md`).
- Next.js 14 gets no more fixes. The upgrade is the real end of the table above.
- A legal hold stops deletion. It does not freeze an open council.
- A file link already made works for up to ten minutes, also after a council is archived.
- The emailed code guards pages, not the API, and is not two-step sign-in.
- A copy of a public page cannot be called back, and screening does not find every private detail.

## Next assignment

The framework upgrade, on staging. It needs the second Supabase project (about $10 a month, $15 to $35 with usage:
`STAGING_PLAN.md`) and a date before the end of January.

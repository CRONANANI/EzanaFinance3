# How a change reaches ezana.world

## The path

1. A branch from the newest `main` (`feature/`, `fix/`, `security/`, `refactor/`, `infra/`, `hotfix/`).
2. A pull request into `main`. GitHub runs every check on it.
3. **Release gate** is green only when all of these are: formatting and lint, every regression suite, the security and
   database suites, the list of protected resources, the build, Sonar's learning rules, dependency weaknesses, new
   dependencies and their licences, the secret scan, and CodeQL. Skipped or cancelled counts as no.
4. Merge. The same checks run on `main`, for the exact commit that is released.
5. Vercel builds it and gives it the address `ezana.world` once Release gate is green for that commit. Otherwise the live
   version stays.

Expect about 20 minutes from merging to live. When two merges follow each other, the first run is stopped and the
second carries both.

## Settings that hold this (owner)

Everything below is free: the repository is public. Turn them on in this order.

| Where                                                              | Setting                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vercel, project, Settings, Build and Deployment, Deployment Checks | Add Checks, GitHub, **Release gate**. Production waits for it, however a deployment was started from Git                                                                                                                                                                                   |
| Vercel, project, Settings, Git                                     | No Deploy Hook for Production. "Git Fork Protection" stays on                                                                                                                                                                                                                              |
| Vercel, project, Settings, Environment Variables                   | Nothing marked Sensitive is ticked for **Preview**, above all not the Supabase service key                                                                                                                                                                                                 |
| Vercel, team, Members and Settings, Tokens                         | Only people who may release. Delete tokens nobody uses. A deployment from a terminal and "Promote" are up to whoever has access                                                                                                                                                            |
| GitHub, Settings, Rules, Rulesets, New branch ruleset              | Name "main", Active, target the default branch, bypass list empty. Tick: Restrict deletions, Block force pushes, Require a pull request (0 approvals, or nobody can merge while there is one maintainer), Require status checks: **Release gate**, and "Require branches to be up to date" |
| GitHub, Settings, Actions, General                                 | "Require approval for all external contributors". Workflow permissions: **Read repository contents**. Untick "Allow GitHub Actions to create and approve pull requests"                                                                                                                    |
| GitHub, Settings, Environments, `production-jobs`                  | Deployment branches: only `main`. Move the Supabase, NASA, FRED, PatentsView and Sonar validation secrets from the repository to it                                                                                                                                                        |
| GitHub, Settings, Advanced Security                                | Turn on: Private vulnerability reporting, Dependabot alerts, Dependabot security updates, Secret Protection with Push protection                                                                                                                                                           |

Do not switch CodeQL to "default setup": it would turn off the one in `codeql.yml` that the gate waits for.

## In an emergency

When the site is down or data is at risk, and the gate cannot pass in time:

1. **First choice: go back.** Vercel, Deployments, the last good one, Instant Rollback. About a minute, tested code.
2. **Otherwise a `hotfix/` branch** with the smallest change, through the same pull request.
3. **Last: Force Promote** in Vercel, only by the owner, only when 1 and 2 cannot work. The owner writes down the date, the
   deployment and the reason the same day in the private notes. Vercel keeps who and when in its Activity log. The
   change passes the gate within a day or is taken back.

## When the gate closes by itself

- **Dependency weaknesses**: a new critical or high finding. Update the package. If there is no fix and it cannot reach the
  app, add it to `scripts/check-dependencies.mjs` with the reason, the owner and an end date.
- **Code scanning**: read the finding first. Fix it, or add it to `scripts/codeql-accepted.json` the same way.
- **Secret scan**: change the secret at the provider first, then take it out.

CodeQL finds known patterns. It knows nothing about councils, sharing or administrators: those are our own suites.

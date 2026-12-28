# How a change reaches ezana.world

**State on December 28, 2026: the checks run and end in one result, "Release gate". Vercel does not wait for it until
the owner turns that on (below, 5 minutes).** Until then a push to `main` goes live as before.

## The path

1. A push to `main`. Vercel builds it at once, and GitHub runs the checks at the same time.
2. "Release gate" passes only when all of these did: formatting and lint, every regression suite, the security and
   database suites, the build, Sonar's learning rules, dependency weaknesses, and the secret scan. One that was
   skipped or cancelled counts as not passed.
3. Vercel gives `ezana.world` the new version. When the gate fails, the version that is live stays live.

Expect 10 to 15 minutes more for each release. When two pushes follow each other, the first is stopped and the second
carries both.

People may still push to `main`: it is how every session works here. What a push can no longer do is go live
unchecked. A pull request for every change would be stricter and is the owner's choice (last line of the table).

## Turning it on (owner)

Do it after "Release gate" has passed once on `main`: GitHub, Actions, CI.

| Where                                                              | Setting                                                                                                  | Why                                                                                                                         |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Vercel, project, Settings, Build and Deployment, Deployment Checks | Add Checks, GitHub, **Release gate**                                                                     | **The gate itself.** Production waits for it                                                                                |
| Vercel, project, Settings, Environments, Production                | Automatic assignment of the domain stays **on**                                                          | Vercel asks for it, otherwise nothing goes live by itself                                                                   |
| Vercel, project, Settings, Git, Deploy Hooks                       | None for Production                                                                                      | Another way in                                                                                                              |
| Vercel, team, Members and Tokens                                   | Only people who may release. Delete tokens nobody uses                                                   | A deployment from a terminal, and "Promote", are up to whoever has access. GitHub cannot see them                           |
| GitHub, repository, Settings, Rules, Rulesets, new branch ruleset  | Target `main`, Active. Tick **Restrict deletions** and **Block force pushes**. Nobody on the bypass list | History cannot be rewritten or removed                                                                                      |
| GitHub, repository, Settings, Advanced Security                    | **Push protection** on for secrets                                                                       | A key is stopped before it arrives, not after                                                                               |
| GitHub, repository, Settings, General, Danger Zone                 | **Private**, unless it is public on purpose                                                              | Today anyone can read the code and these security notes. On a private repository, rulesets need GitHub Pro and CodeQL stops |
| Optional: the same ruleset                                         | Require a pull request and the status check **Release gate**                                             | Nobody pushes to `main` directly any more, sessions included                                                                |

## In an emergency

When the site is down or data is at risk, and the gate cannot pass in time:

1. **First choice: go back.** Vercel, Deployments, the last good one, Instant Rollback. No gate, about a minute, tested code.
2. **Otherwise: Force Promote** on the deployment's page in Vercel. Only the owner. The security job must have passed, or
   the reason says why it could not.
3. Write it down the same day in the table below. Vercel keeps who and when in its Activity log.
4. Within a day, the change passes the gate or is taken back.

| Date | Deployment | Who | Why the gate was passed by | Passed later |
| ---- | ---------- | --- | -------------------------- | ------------ |
|      |            |     | None so far                |              |

The gate says the tests passed. It does not say a change is a good idea.

## When the gate closes by itself

- **"Dependency weaknesses"**: a new critical or high finding. Update the package. If there is no fix and it cannot reach
  the app, add it to `scripts/check-dependencies.mjs` with the reason. All present exceptions end on February 28, 2027:
  the framework upgrade has to be done by then, or each looked at again.
- **"Secret scan"**: change the secret first, then remove it. Taking it out of the file is not enough.

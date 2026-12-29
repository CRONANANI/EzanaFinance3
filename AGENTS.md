# Agent instructions

Read `CLAUDE.md` first; it is the full set of project rules for any coding agent.

## This repository is public

- Everyone can read the code, the history, commit messages, pull requests, workflow logs and artifacts. That is on
  purpose. Never change the visibility.
- Write commit messages and pull requests for strangers: what changed, never how to abuse what it fixes.
- Never commit a key, a real account, council or customer id, an email address, an export, someone's research, or a
  report on what is still open in production. `docs/security/PUBLIC_AND_PRIVATE.md` says what goes where. Findings go to
  the owner as a file. `docs/private/` is ignored by git.
- A key that was committed is leaked, also after deletion: tell the owner to change it at the provider.
- No control may depend on the code being secret.
- Code from a fork never runs with a secret or a write token: no `pull_request_target`, no `workflow_run` on it,
  actions pinned to a commit, keys only in the step that needs them (`npm run test:security-invariants`).

## Git workflow

- **Work on a branch and open a pull request into `main`** (owner's decision, December 28, 2026; it replaces pushing
  straight to `main`). Names: `feature/`, `fix/`, `security/`, `refactor/`, `infra/`, `hotfix/`. Start from the newest `main`.
- "Push to main" from the owner means: get it into `main` this way, and finish it. Open the pull request, wait for
  **Release gate**, merge when it is green, and check that the new version is live. Do not leave it open and call it done.
- The check has to be green for the very commit that goes in. Never skip, weaken or work around one, and never use
  "Force Promote" in Vercel. An emergency is the owner's word, and is written down (`docs/security/RELEASES.md`).
- **Several sessions work here at the same time.** One branch and one task for each session. Before merging, take in the newest
  `main` and run the tests again. Never force-push `main` or a branch you did not make, never delete or rewrite
  another session's branch, and never take back its change to settle a conflict: keep both, or ask.
- Look for open pull requests on the same files first (`gh api repos/CRONANANI/EzanaFinance3/pulls`). Only one session at a time changes the production
  database: read its state just before, because another may have changed it since.

## Phase V rules: staging, keys, exceptions, incidents (permanent)

- **Staging first** for the framework, sign-in, database rules and infrastructure, once staging exists. Until then such a
  change needs the owner's word that it may go without it. Paid infrastructure needs the owner's yes first.
- A production key never goes into a Preview or Development environment, a log, a test or a workflow that is not in the list
  of `test:security-invariants`. Staging refuses to start with one (`src/lib/env-guard/staging.js`).
- One database workflow: `docs/security/MIGRATIONS.md`. A merged migration file never changes; never edit production's record
  of migrations, and never make the "Supabase Preview" check green by renaming files.
- Email confirms an address, recovers a password and carries invites. It is never a second step: that is the
  authenticator. Do not bring back a sign-in code by email.
- An accepted weakness has a reason, an owner and an end date. Nobody moves the date without the owner. When it passes, the
  gate closes: fix the cause.
- A test, a rule or a check is never weakened to let a release through or to bring a feature back.
- Something that looks like an incident (a leaked key, someone else's data on a screen, a change nobody made): stop, keep
  the evidence, tell the owner at once in the chat, and write nothing about it in this repository.

## Production database

- When the owner approved a change, run it directly on Supabase and check it. Do not hand the file back to run by hand.
- Needs, every time: the owner's yes for that change, a backup from today that the owner has seen, the "Before" part read
  from production just now, its tests green, and the "Check" part afterwards. Stop at anything unexpected.
- Never make something work by turning off row security, a trigger, the second sign-in step or a tenant rule.
- Nothing destructive without its own yes: deleting records, purging a council, removing an administrator, changing keys.

## Sonar learning capture (mandatory)

Any pull request or commit that materially changes Sonar's research behavior, response quality, analytical methodology, dataset selection, evidence retrieval, chart selection or response composition must include a corresponding learning artifact and regression evaluation, or an explicit documented explanation of why no learning event is applicable.

- Artifact: `npm run learning:new -- <id>`, write the generalised lessons and benchmark cases, then `npm run learning:compile` and commit the artifact, benchmark, evaluation and regenerated snapshot together.
- No learning event applies: add the commit trailer `Sonar-Learning: n/a <reason>`.
- CI runs `npm run learning:check` and `npm run learning:policy`.
- Private user, organisation, council or credential data never goes into an artifact. Unreviewed corrections are never promoted. Nothing here retrains a model.

Details: `sonar-learning/README.md`, `docs/sonar/learning/SCLE_ARCHITECTURE.md`.

## Application context and authorization (permanent)

- `docs/AUTH_AND_APPLICATION_CONTEXT.md` is the canonical design; `src/lib/app-context/` is the only
  place the active version (Personal, Partner, Organization) is decided.
- Account roles never decide the active context on their own, and admin status never selects a
  version. The sign-in door or an explicit switch does.
- The context never grants permission. Every page and API checks partner status, membership or
  admin rights on the server, whatever the context says.
- Shared pages read the canonical context: `useAppContext`, `usePartner().isPartner` and
  `useOrg().isOrgUser` ("is using") in the browser, `requestContext` / `contextSeat` on the server.
  `hasPartnerAccess` / `hasOrgAccess` ("may use") are only for offering a switch.
- Every administrative route handler is `withAdmin('operation', …)` (`src/lib/admin/guard.js`), listed
  in `src/lib/admin/operations.js` with one capability. Nothing else decides admin rights: no email
  list, token role, `user_metadata` or shared secret read anywhere else. `docs/security/README.md`.
- Never add a bypass or a capability that opens every council, account, portfolio or conversation.
- A machine credential is named, runs only the operations listed for it, and never stands in for a
  person. Sensitive operations are for people.
- Partner access needs an active `partners` row (`isActivePartner`). `profiles.is_partner` and
  `app_metadata.partner_role` are labels: never decide access from them.
- Changes to admin roles, sign-in, context, billing access, council membership, service-role queries
  on private data or database access rules need a test that shows the wrong person being refused.
  Production roles, memberships, partner status and access rules change only with the owner's
  approval; proposals live in `docs/security/sql/`.
- Council data stays scoped to one council the caller is an active member of.
- Hiding something in the interface is not authorization.
- No email-specific behaviour. No permissions in browser storage.
- Every feature that differs between versions needs a case in `npm run test:app-context`; every admin tool
  passes `npm run test:admin-security`.

## Security invariants (permanent)

- One system decides who administers: `admin_users`, through `src/lib/admin`. No list, claim, secret or
  fallback beside it. Empty, missing or unreadable means nobody.
- Never decide access from anything a user can edit, from a paid plan alone, from administrator status
  (for a council) or from a partner flag. Private data needs proven ownership or active membership.
- A check that cannot be answered refuses. Never treat an error as "allowed" or "not locked".
- Private Sonar work never enters shared memory: classify it in `src/lib/sonar/data-scope.js`. A new
  source is private until it is added to `PUBLIC_SOURCES` on purpose.
- A sensitive operation needs its permission and an audit entry, or it does not run.
- Nobody changes another member's vote, or the words of another member's research.
- No secret in the repository, a log, a report or a chat.
- A governance rule in the database holds for the service role too. No exemption for "the server", for
  `pg_trigger_depth()` or for a setting a caller could send. When a rule and a route disagree, fix the route.
- A pitch changes stage only in `/advance`, `/decision` and `/stage` (exit only). A decision needs its
  closed vote. A missing meeting is not an open vote, a missing run is not public research.
- Applicants, scores and application forms are read with the server's client after `applicantScope` or
  `isRecruiter` (`src/lib/org-interviewers.js`), never with the member's own client.
- Recovery never leaves a rule switched off: correct forward, pause the feature, or one supervised
  transaction with the owner's yes (`docs/security/README.md`).
- A production database change is a file in `docs/security/sql/` with a check and a recovery section, a
  test in `test:security-db` or `test:security-db-final`, and the owner's approval. Correct forward; never reopen one council to
  another.
- `npm run test:security-invariants` keeps a test behind each rule. What a test cannot judge needs a
  person's security review. `docs/security/README.md`.

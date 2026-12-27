# Agent instructions

Read `CLAUDE.md` first; it is the full set of project rules for any coding agent.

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

# Sign-in, application context and authorization

The canonical description of who a person is, what they may do, and which version of Ezana they
are using. Read it before touching sign-in, navigation, Sonar's scope or an admin route.

## Six separate things

| Question                                | Decided by                                                                   | Never decided by                                             |
| --------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Who is this? (identity)                 | The Supabase session, checked with `getUser()`                               | A cookie or header of ours                                   |
| What may they open? (capabilities)      | An active `partners` row; an active `org_members` row                        | A profile flag, a token claim, the context, an email address |
| What are they using? (active context)   | The door used, or an explicit switch                                         | Partner status, membership, admin rights                     |
| What have they paid for? (entitlements) | The subscription, read by `resolvePlanAccess`                                | The label on the page                                        |
| May they run the platform? (admin)      | The `admin_users` table, one capability per tool (`docs/security/README.md`) | `user_metadata`, a token role, the context                   |
| What may they do in a council?          | `org_members.role` and granted permissions, checked on the server            | Platform admin rights                                        |

## The active context

Three values: `member` (Personal), `partner` (Partner), `org` (Organization). The rules live in
`src/lib/app-context/core.js`, and nowhere else.

It is chosen in this order:

1. The door used to sign in.
2. An explicit switch: the account menu, the phone menu, or the confirmation page.
3. The choice already made in this session.
4. With no choice yet, an environment's own page, if the account is allowed there.
5. Otherwise Personal.

A link to another version's page asks before switching (`/auth/switch`); it never switches by
itself. Personal is always available. A context the account can no longer open falls back to
Personal at the next page load.

**Where it is kept.** A signed, httpOnly cookie, `ez_ctx`, bound to the user id and the Supabase
session id. A copy from another person or an earlier sign-in is ignored. The middleware verifies it
and passes the result on as `x-ez-context`; a client's own copy of that header is stripped.
The signing key is `APP_CONTEXT_SECRET` (32 characters or more). Until it is set, the sign-in
code key stands in, and `/api/readyz` shows operators `contextKey: shared`. Once it is set it is the
only key. To change it without interrupting anyone, move the old value to
`APP_CONTEXT_SECRET_PREVIOUS` for a day. A choice whose key is gone is no choice: the next page is
Personal, and nobody is signed out. The unsigned `ez_portal` cookie from before December 27, 2026
is not read at all.

**It never grants anything.** Setting it checks the capability first (`POST /api/app-context`), and
every page and API checks again. The worst a wrong context can do is show less.

## Using it

| Where              | Use                                                                             | Notes                                            |
| ------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------ |
| Server page or API | `requestContext()`, `contextSeat()`, `contextOrgMember()`, `contextIsPartner()` | From `src/lib/app-context/server.js`             |
| Component          | `useAppContext()`, `usePartner().isPartner`, `useOrg().isOrgUser`               | These mean "is using"                            |
| "Could they?"      | `hasPartnerAccess`, `hasOrgAccess`                                              | For offering a switch, never for choosing a look |
| Changing it        | `chooseContext()`, `switchTo()`                                                 | From `src/lib/app-context/client.js`             |

Routes under `/api/org` and `/api/partner` keep checking membership or partner status themselves.
Shared routes (Sonar, copilot, Quant Lab dossiers, plan checks) narrow to the active context.

**One deliberate exception.** The rule that council members may not share Sonar work publicly
follows membership, not context. Otherwise switching to Personal would be a way around it. The
trial screen likewise looks at capability, so partners and council members are not locked out.

## Administrators

Admin rights are separate from all of this: `docs/security/README.md`, with every operation in
`docs/security/ADMIN_ROUTES.md`. The admin console opens in any version. A role opens no version,
no council and nobody's private data.

## Row-level security

RLS stays on and is the last line. Context is not part of any policy: it is a view choice, not a
right. Routes that use the service role check the caller and filter by owner or council first.

## Sessions, tabs and caches

- The context belongs to the session, so all tabs of one browser share it, on purpose: one sign-in,
  one version. A switch in one tab reloads the others; coming back to a tab after a minute
  re-checks it. When two tabs switch at once, the last one wins.
- Every page tells the API which version it was drawn in. If the session has moved on, the API
  answers `409 context_changed` instead of answering with the new version's data, and the page
  reloads. That label is compared, never trusted.
- If another tab signs out or signs in as someone else, the page reloads for whoever is signed in.
- Sign-out clears `ez_ctx`, `ez_org`, the old `ez_portal`, session storage and the recent
  question list, so the next person on that browser starts clean.
- Switching is a full page load. Nothing fetched under one context survives into another.
- Recent Sonar questions are stored per user and context.
- No permission is ever kept in browser storage.

## Tests that must exist

`npm run test:app-context` runs the real middleware and routes against a stand-in Supabase:
every account type through every door, switching, revoked access, tampered cookies and headers,
Sonar's scope, history, plan checks and MFA. It also fails if a shared surface goes back to asking
what a person is instead of what they are using.

Any new feature that behaves differently between versions needs a case there.

## Undo

The change is code only. Reverting the commit restores the earlier behaviour; `ez_ctx` is then
ignored and expires on its own. No data needs restoring.

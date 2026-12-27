# Sign-in, application context and admin access: audit report

December 27, 2026. Design reference: `docs/AUTH_AND_APPLICATION_CONTEXT.md`.

How each result was checked is stated throughout: **code** (read), **test** (automated, made-up
accounts), **browser** (the built app with a stand-in Supabase and made-up accounts), or
**production** (read-only look at the live database). Nothing here was tested by signing in to a real
account.

## 1. Confirmed root cause

The version of Ezana on screen came from `ez_portal`, an unsigned cookie written by page script.
When it was missing, a partner account was treated as using Partner. The sign-in door did not
settle it.

The cookie could be missing or wrong in five ways:

- Sessions from before December 10 never had it, nor did some sign-in routes (email link, two-step
  code, password reset, "Continue as").
- Safari removes script-written cookies after seven days.
- Visiting any `/partner-` page changed it for every tab.
- An open Partner tab could write it again while someone signed in as Personal.
- A Personal sign-in carrying a partner return address landed in Partner.

Separately, any council member who opened `/home` was sent to Team Hub, whatever door they used.

All of these were confirmed in code and covered by tests. Which one caused the sign-in you reported
cannot be proven, because the app kept no record of it.

## 2. Architecture, before and after

|                                       | Before                                  | Now                                                  |
| ------------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Where the choice lived                | Script-readable cookie, unsigned        | Signed, httpOnly cookie tied to the user and session |
| Missing choice                        | Partner, if a partner                   | Personal                                             |
| Who decided                           | Middleware, two providers and each page | One resolver, `src/lib/app-context/`                 |
| "Is a partner" and "is using Partner" | One value                               | Two separate values                                  |
| Shared APIs                           | Used membership or partner status       | Use the checked active version, then check rights    |

## 3. How the version is chosen

1. The sign-in door.
2. An explicit switch.
3. The choice already made in this session.
4. With no choice yet, a version's own page, if allowed.
5. Personal.

A link to another version asks first. If someone loses access, the next page load returns them to
Personal. The choice grants nothing: rights are checked again by every page and API.

## 4. Super Admin permission matrix

| Capability             | Authorization                     | Context      | Ownership or membership | Plan         | Admin exception                               | Audit                                 |
| ---------------------- | --------------------------------- | ------------ | ----------------------- | ------------ | --------------------------------------------- | ------------------------------------- |
| Admin console and APIs | Admin list, checked on the server | Any          | None                    | None         | This is the capability                        | Logged where the shared check is used |
| Maintenance jobs       | Admin or service secret           | Any          | None                    | None         | Service secret                                | Admin sessions only                   |
| Personal data          | Signed in                         | Any          | Own rows only           | By feature   | None                                          | No                                    |
| Paid research features | Signed in                         | Any          | Own account             | Yes          | Admins pass (existing, kept)                  | No                                    |
| Sonar daily limit      | Signed in                         | Any          | Own account             | Yes          | Admins and staff not refused (existing, kept) | Usage recorded                        |
| Partner tools          | Active partner                    | Partner      | Own content             | None         | None                                          | Refused switches logged               |
| Organization data      | Active membership                 | Organization | That council only       | Council plan | None                                          | Refused switches logged               |
| Council management     | Role or grant in that council     | Organization | That council only       | Council plan | None                                          | Existing council rules                |

There is no "admin sees every council" power today, and none was added. If support needs it, the
recommended policy is an explicit, time-limited and logged membership.

## 5. Account capability matrix

| Account                       | Personal door                | Partner door | Organization door              |
| ----------------------------- | ---------------------------- | ------------ | ------------------------------ |
| Personal only                 | Personal                     | Refused      | Refused                        |
| Partner                       | Personal                     | Partner      | Refused                        |
| Council member                | Personal                     | Refused      | Team Hub                       |
| Partner and council member    | Personal                     | Partner      | Team Hub                       |
| Admin only                    | Personal, plus admin console | Refused      | Refused                        |
| Super admin with all three    | Personal                     | Partner      | Team Hub                       |
| Super admin without a council | Personal                     | Partner      | Refused                        |
| Two councils                  | Personal                     | Refused      | Team Hub of the chosen council |
| Former partner or member      | Personal                     | Refused      | Refused                        |
| Suspended                     | Refused                      | Refused      | Refused                        |
| Canceled plan                 | Personal, free features      | Refused      | Refused                        |

Tested with 14 made-up account types through all three doors.

## 6. Super Admin accounts in production (read-only)

|                           | Account A: the owner’s account     | Account B               | Account C                |
| ------------------------- | ---------------------------------- | ----------------------- | ------------------------ |
| Status                    | Active, verified                   | Active                  | Active                   |
| Personal                  | Yes, Advanced annual               | Yes, Free               | Yes, Professional annual |
| Partner                   | Yes                                | No                      | Yes                      |
| Organization              | **No membership**                  | Test council, executive | Test council, executive  |
| Admin role on the account | No; relies on the admin email list | Yes                     | Yes                      |

- Account A cannot open Organization. That is correct behaviour for an account with no council.
- The admin email list is a Vercel setting I cannot read, so who is on it is not confirmed.
- Account C also has old role labels in a field users can edit. Nothing trusts that field.
- Across production: 70 users, 4 active partners, 21 active council members, nobody in two
  councils. Nine profiles carry a partner flag with no active partner record, and one active
  partner has no flag.

No account was changed.

## 7 to 9. Vulnerabilities, severity and corrections

### F1. Wrong version after sign-in (High, functional)

- **Cause:** section 1. **Impact:** Personal opened as Partner. It did not grant new rights.
- **Affected:** middleware, sign-in cards, both navigation bars, every shared page.
- **Fix:** the signed, server-checked choice. **Checked by:** test, browser.
- **Remaining risk:** people already signed in keep their old choice once, if their account allows
  it; after that they use the switcher.

### F2. Council data used while in Personal or Partner (Medium)

- **Cause:** Sonar, copilot, dossiers and plan checks looked at membership only.
- **Impact:** a member's own council data could shape or appear in their personal work. No one saw
  a council they did not belong to.
- **Affected:** Sonar routes, research copilot, Quant Lab dossiers, history, saved items.
- **Fix:** scope follows the active version, then membership. **Checked by:** test, and browser
  (no council data in any API reply on the Personal pages opened).
- **Remaining risk:** old council runs already saved stay in the council's list only.

### F3. Former council members could read positions (Medium)

- **Cause:** the database rule checked for a membership, not an active one.
- **Affected:** `org_positions`, by direct database access.
- **Fix:** you applied the approved rule today. **Checked by:** test on a local database;
  production policy read afterwards. **Remaining risk:** none known.

### F4. Traces left for the next person on the same browser (Low to medium)

- **Cause:** sign-out left the version, the chosen council, recent questions and session storage.
- **Fix:** all cleared; recent questions are stored per user and version.
- **Checked by:** test, browser. **Remaining risk:** a tab closed without signing out stays signed
  in, as before.

### F5. Admin actions mostly not logged (Low)

- **Affected:** waitlist, API keys, invites, partner flag, applications, moderation.
- **Fix:** the shared admin checks now write `admin_action` and `admin_denied`.
- **Checked by:** code, test. **Remaining risk:** about 15 admin routes that call the admin check
  directly are protected but not yet logged.

### F6. Two definitions of admin (Low, open)

- **Cause:** some routes accept the admin email list only, others also accept a role on the account.
- **Impact:** accounts B and C may open some admin tools and not others.
- **Fix:** none applied. Merging them would widen or remove someone's access, so it is your choice.

### F7. One admin route uses only a shared secret (Low, open)

- **Affected:** `/api/admin/competitions`.
- **Impact:** works, but a use cannot be tied to a person. **Fix:** none applied.

### F8. Onboarding tour chosen by role (Low, functional)

- **Impact:** "Welcome, Executive" appeared in Personal. **Fix:** follows the active version.
- **Checked by:** code; the tour was then switched off for the final screenshots.

Also checked: no service-role route without a check of its own beyond scheduled jobs, public data
and signed webhooks. A hand-made version header or cookie is ignored (test).

## 10. Modified files

**New**

- `docs/AUTH_AND_APPLICATION_CONTEXT.md`
- `scripts/app-context/accounts.mjs`
- `scripts/app-context/loader.mjs`
- `scripts/app-context/supabase-stub.mjs`
- `scripts/check-app-context.mjs`
- `src/app/api/app-context/route.js`
- `src/app/auth/switch/SwitchChoices.jsx`
- `src/app/auth/switch/page.js`
- `src/contexts/AppContext.jsx`
- `src/hooks/useEnvironments.js`
- `src/lib/app-context/client.js`
- `src/lib/app-context/core.js`
- `src/lib/app-context/server.js`
- `src/lib/app-context/token.js`
- `src/lib/sonar/recent-questions.js`
- `supabase/migrations/20261227180000_org_positions_active_members.sql`

**Changed**

- `AGENTS.md`
- `CLAUDE.md`
- `docs/sonar/portfolio/PORTFOLIO_INTELLIGENCE_PHASE_2_REPORT_2026-12.md`
- `docs/sonar/portfolio/PROPOSED_SQL_FORMER_MEMBERS.md`
- `package.json`
- `scripts/check-partner-welcome.mjs`
- `scripts/check-sonar-portfolio-db.mjs`
- `scripts/check-sonar-portfolio.mjs`
- `src/app/(dashboard)/error.js`
- `src/app/(dashboard)/for-the-quants/research-dossiers/page.js`
- `src/app/(dashboard)/home/page.js`
- `src/app/(dashboard)/layout.js`
- `src/app/(dashboard)/onboarding/page.js`
- `src/app/api/admin/users/partner-flag/route.js`
- `src/app/api/auth/signout/route.js`
- `src/app/api/quants/dossiers/_ctx.js`
- `src/app/api/research/copilot/route.js`
- `src/app/api/sonar/entitlements/route.js`
- `src/app/api/sonar/history/route.js`
- `src/app/api/sonar/query/route.js`
- `src/app/api/sonar/research/route.js`
- `src/app/api/sonar/saved/[id]/route.js`
- `src/app/api/sonar/saved/route.js`
- `src/app/api/sonar/v2/route.js`
- `src/app/auth/callback/AuthCallbackClient.js`
- `src/app/globals.css`
- `src/app/layout.js`
- `src/app/mobile-responsive.css`
- `src/app/partner/join/PartnerJoinClient.jsx`
- `src/app/settings/page.js`
- `src/components/DashboardTrialShell.js`
- `src/components/Layout/ConditionalNavbar.js`
- `src/components/Layout/MobileAuthNavDrawer.js`
- `src/components/Layout/MobileBottomNav.jsx`
- `src/components/Layout/Navbar.js`
- `src/components/Layout/ProfileMenu.jsx`
- `src/components/Layout/profile-menu.css`
- `src/components/TutorialWalkthrough.js`
- `src/components/auth/MfaChallengeCard.jsx`
- `src/components/auth/MfaSetupGateCard.jsx`
- `src/components/auth/OrgInviteAccept.jsx`
- `src/components/auth/OrgSignInCard.js`
- `src/components/auth/SignInCard.js`
- `src/components/home/HomeTerminalSummary.jsx`
- `src/components/org/OrgHomeCards.jsx`
- `src/components/partner/PartnerChromeEffects.jsx`
- `src/components/partner/PartnerNavbar.jsx`
- `src/components/settings/DataRequestPanel.jsx`
- `src/components/sonar/SonarExperience.jsx`
- `src/components/sonar/companion/SonarCompanionProvider.jsx`
- `src/components/sonar/workspace-pages/HistoryClient.jsx`
- `src/contexts/OrgContext.js`
- `src/contexts/PartnerContext.js`
- `src/lib/admin-auth.js`
- `src/lib/auth/login-otp.js`
- `src/lib/billing/feature-access.js`
- `src/lib/clear-auth.js`
- `src/lib/partner-chrome.js`
- `src/lib/route-shell.js`
- `src/lib/security-audit.js`
- `src/lib/sonar/adaptive/org-deps.js`
- `src/lib/sonar/companion/session.js`
- `src/lib/sonar/engine/access.js`
- `src/lib/sonar/portfolio/previous.js`
- `src/lib/sonar/saved-server.js`
- `src/lib/waitlist/admin.js`
- `src/middleware.js`

**Removed**

- `scripts/check-portal-mode.mjs`
- `src/lib/auth/portal.js`

## 11. Database changes

I ran no write against production. You applied the council positions rule. It is recorded as
`supabase/migrations/20261227180000_org_positions_active_members.sql`. The context work needs no
database change.

## 12. Migration and rollback

- Old `ez_portal` cookies are read once, checked, then removed.
- To undo the context work: revert commits `af23b54` and `184556d`. No data needs restoring.
- To undo the positions rule: restore the policy in `20260628000200_org_positions.sql`.

## 13. Automated test results

| Check                                                                | Result                   |
| -------------------------------------------------------------------- | ------------------------ |
| New context suite                                                    | 38 of 38                 |
| Full suite list plus the lint and learning gates, on the merged code | 193 of 193 commands pass |
| Database row security (local Postgres)                               | 34 of 34                 |
| Portfolio isolation (local Postgres)                                 | 11 of 11                 |
| Production build                                                     | Passes                   |

After that run one small style fix was added to the Partner bar. The build, context, middleware,
page and style checks were repeated on it; the full list was not.

## 14 and 15. Browser check and screenshots

One made-up super admin with all three versions, on the built app. Computer width (1280) and phone
(390) in dark mode, tablet (820) in light mode, and computer width in light mode. Market data was
switched off in this setup, so charts read "not available".

The dark and light phone and tablet combinations were not all repeated for every page. Screenshots
are in the file sent with this report. The screenshot named in your brief was not in the upload.

Seen and left alone, because they are design matters outside this brief:

- In dark mode the phone menu is see-through, so its small grey text is hard to read over Sonar.
- In dark mode Partner's shared pages use green buttons where light mode uses gold.
- In dark mode the bar above Sonar is dark in Partner and white in the other two.

## 16. Sonar

- The same page in all three versions, with the right navigation around it.
- Council data is used only in Organization. Personal history does not list council work.
- Question suggestions and the Walia ibex launcher work as before.
- The rule against members sharing council research publicly still follows membership, so
  switching to Personal is not a way around it.

## 17. Remaining security concerns

F6, F7 and the unlogged admin routes in F5; the partner flag mismatches in section 6. The context
signing key falls back to an existing server secret when `APP_CONTEXT_SECRET` is not set.

**Behaviour change to know about:** partners and council members on a Free plan no longer get their
partner or council features while using Personal. They get them back by switching.

## 18. Production deployment requirements

None are required. Optional: set `APP_CONTEXT_SECRET` in Vercel to a long random value. Changing it
later only makes people choose a version again.

## 19. Commits

- `184556d` Application context
- `af23b54` Partner bar on tablets

## 20. Approvals needed

1. Add account A to the test council, so Organization opens for it. SQL is prepared, not run.
2. Choose one definition of admin: the email list, the account role, or both everywhere.
3. Clean up the ten partner flag mismatches.

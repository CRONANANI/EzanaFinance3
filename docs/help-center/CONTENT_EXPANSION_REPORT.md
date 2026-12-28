# Help Center content expansion report

December 9 2026. First implementation run of the Help Center expansion brief. This report is honest about scope: several batches are complete, several are not started, and nothing here claims the whole project is done.

## Completion matrix

| Batch | Scope                                                                                | Status                                                                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Audit, standards, relationship map, worst accuracy problems                          | **Done.** Inventory, style guide, linking map and coverage docs are generated from the live content. Accuracy fixes listed below.                                                                                           |
| 2     | Core user journeys (Getting Started, account, portfolio, watchlists, billing)        | **Partly done.** Account creation and navigation rewritten against the current code; Settings navigation corrected in 3 user articles and 1 partner article. Portfolio, watchlists and billing not re-verified.             |
| 3     | Research and investing (Sonar, congressional, company research, Quant Lab, datasets) | **Not started**, apart from contextual links added to several of these articles.                                                                                                                                            |
| 4     | Retail competitions (user)                                                           | **Done.** New category, 9 articles.                                                                                                                                                                                         |
| 5     | Partner essentials                                                                   | **Partly done.** Onboarding articles now cover admin-issued invites, competition hosting and the Partner Launch tour; Settings navigation corrected. Dashboard, Content Studio, community and API articles not re-verified. |
| 6     | Partner competition hosting                                                          | **Done.** New category, 15 articles.                                                                                                                                                                                        |
| 7     | Cross-linking and navigation                                                         | **Partly done.** Every article now meets the two-inline-link floor (27 were below it), and no article is orphaned (5 were). Prerequisite/next-step navigation UI not changed.                                               |
| 8     | Final verification                                                                   | **Done for this run's changes** (tests below). Browser QA, and the Ask index refresh, are not done (see below).                                                                                                             |

## Counts

|                                          | Before      | After                                      |
| ---------------------------------------- | ----------- | ------------------------------------------ |
| User articles                            | 106         | 115                                        |
| Partner articles                         | 43          | 58                                         |
| User categories                          | 10          | 11 (new: Stock Market Competitions)        |
| Partner categories                       | 7           | 8 (new: Hosting Stock Market Competitions) |
| User words (average / median)            | 442 / 408.5 | 456 / 421                                  |
| Partner words (average / median)         | 436 / 406   | 415 / 392.5                                |
| User inline links                        | 209         | 282                                        |
| Partner inline links                     | 108         | 164                                        |
| Articles under the two-inline-link floor | 27          | 0                                          |
| Orphan articles (no inbound links)       | 5           | 0                                          |
| Broken links                             | 0           | 0                                          |

The partner average fell because the 15 new hosting articles are focused, single-task guides; no article was padded to raise counts. Exact per-article numbers are in ARTICLE_CONTENT_AUDIT.md.

## New articles

**User, Stock Market Competitions:** competitions-introduction, joining-a-competition, joining-with-an-invite-link, competition-only-accounts, competition-trading-rules, placing-competition-trades, competition-standings, competition-resets-and-practice, competition-troubleshooting.

**Partner, Hosting Stock Market Competitions:** hosting-competitions-introduction, getting-hosting-access, creating-your-first-competition, competition-presets, competition-dates, competition-cash-securities-and-rules, competition-joining-and-privacy, competition-invite-links, managing-competition-participants, using-the-host-console, editing-rules-and-announcements, competition-co-hosts, ending-and-exporting-competitions, competition-integrity-and-standings, hosting-troubleshooting.

Preset values, defaults and the drawdown rule are read from `rules.js` and `leaderboard.js` at build time, so these articles cannot drift from the code.

## Existing articles corrected

| Article                                                                                                   | Problem                                                                                                                                                                                  | Fix                                                                           |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| creating-your-account                                                                                     | Described direct sign-up with an immediate verification code. Sign-up is now a waitlist, then an emailed invite (14 days, single use), then account creation, then a first sign-in code. | Rewritten from `src/app/auth/signup/page.js` and `src/lib/auth/login-otp.js`. |
| understanding-the-navbar                                                                                  | Described a bar of section links with a gear and log-out icon. The bar is now notifications and checklist, the Ezana mark opening a navigation dial, and a profile menu.                 | Rewritten from `Navbar.js`, `NavDial.jsx`, `ProfileMenu.jsx`.                 |
| setting-up-alerts, trade-alerts (alert steps), account-settings, and the partner setting-up-profile steps | "Click the gear" to open Settings; the gear no longer exists.                                                                                                                            | Now "profile icon, then Settings".                                            |
| referral-program (user)                                                                                   | Described account referral codes in Settings, then Referrals. The tables behind it are not in production; the live programme is the waitlist share code.                                 | Rewritten from `src/lib/waitlist/referrals.js`.                               |
| becoming-a-partner, partner-vs-user, partner-onboarding-checklist                                         | Assumed every partner applies. Admin-issued invites, the hosting permission and the Partner Launch tour were missing.                                                                    | Sections added.                                                               |

## Product issues found while writing (fixed in code)

- **Co-hosts could end or cancel a game through the API**, although the console showed those buttons to the owner only. `changeGameStatus` now refuses both for anyone but the owner, and the co-host description in the console now matches.
- **The trade ticket told players "Your host can read it" for thesis notes**, but no host screen or export shows notes. The hint now says the note is saved with the order.

## Accuracy review status

Reviewed against code in this run: the 24 new competition articles, the 5 corrected Getting Started and account articles, the 3 partner onboarding articles, and the user referral article. **Every other article was not re-verified in this run** and should not be read as confirmed accurate; ARTICLE_CONTENT_AUDIT.md lists their structure only. Priority areas for the next run, from the brief: Sonar (research depths, dimensions, quotas), congressional data freshness, Quant Lab, Mock Trading, watchlists, subscription restrictions, organizational access, partner dashboard sample data, Content Studio, and the API reference.

## Features not yet supported (documented as such)

Competition prizes and ratings; mutual funds, OTC, Toronto stocks and CAD accounts in games; sector caps and minimum holdings; email delivery of game announcements and invite links; removing a co-host from the console; referral codes for accounts that already exist; in-app referral progress.

## Search and Help Center Ask

- Lexical search reads the content module directly, so new articles are searchable on deploy. `npm run test:help-search` passes.
- **Help Center Ask is not updated yet.** It answers from the `help_center_articles` table, which `/api/cron/index-help-center` refreshes daily at 05:23 UTC. The new and corrected articles reach Ask after the first run following this deploy (or a manual trigger of that cron). Each article is embedded whole, so very long articles can rank lower for narrow questions; splitting long articles into section chunks is a possible follow-up.
- The 27 short contextual link sentences start with "Related guides:"; this is short enough not to dominate search, but future link work should be woven into the prose instead.

## Tests run

- `npm run test:help-content` (structure, troubleshooting routes, code-backed facts): pass.
- `npm run check:help-links` (no broken or mis-audienced links; inline-link floor): pass, 0 warnings.
- `npm run test:help-search`: pass. `npm run check:help-emdash`: pass. `npm run test:help-follow-ups`: pass.
- `scripts/check-help-article-routes.mjs` against a local production build: all 173 article routes return 200 with a heading and body; both new category pages return 200.
- Competition tests (`test:retail-competitions`), branding guard and em-dash tests: pass. Production build: pass.

## Browser QA

Not performed. Pages were rendered by a local production server and checked by HTTP (status, heading, body, FAQ blocks, Related section), not viewed in a browser at desktop, tablet or mobile widths, or in light and dark modes.

## Maintainability

The content module is about 4,200 lines. Splitting it is not necessary for this work; new categories are added as separate modules (the competitions content shows the pattern) and merged into the existing registries, so URLs and imports are unchanged. A further split by category can follow the same pattern when a category is rewritten.

## Files

- New: `src/lib/help-center/competitions-content.js`, `scripts/help/help-inventory.mjs`, `scripts/help/write-help-docs.mjs`, and the six documents in `docs/help-center/`.
- Changed: `src/lib/help-center-content.js`, `src/lib/help-center/support-model.js` (trophy icon), `src/lib/competitions/retail/service-games.js`, `src/components/competitions/retail/HostConsole.jsx`, `src/components/competitions/retail/Desk.jsx`.

Regenerate the audit documents with:
`node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/help/write-help-docs.mjs`

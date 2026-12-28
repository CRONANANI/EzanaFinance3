# Application design standardization report

December 28, 2026. The rules are in [`EZANA_DESIGN_SYSTEM.md`](EZANA_DESIGN_SYSTEM.md).

## 1. Summary

- Component cards across the signed-in app no longer draw an outline, accent stripe, ring, glow or shadow. This was done at the rule that drew each one, in about 160 stylesheets and components, not with an override sheet.
- The outlines on the Dashboard, Alternative Markets, Watchlist, Community and Learning Center came from the shared dashboard kit. The kit is now borderless.
- Primary buttons are emerald, not black. Selected buttons are a light emerald tint. Secondary buttons have a neutral outline.
- Chart lines no longer glow in dark mode.
- `npm run lint:cards` runs in CI and fails a new outlined card.

## 2. How it was checked

A production build ran locally with a made-up signed-in member and sample or empty data. Each page was opened at 1440px, photographed, and measured for outlined or shadowed boxes and sideways scroll. **100 pages were seen rendered.** 23 more opened behind their Coming Soon panel, so only their measurements and source were checked. 12 did not open in the test session.

- Dark mode: 23 pages. Dataset pages are locked to light by the app.
- Widths: Home, Dashboard, US Equities, Community, Learning Center, Watchlist, Trading Desk, Partner Dashboard, Institutional, Political and Settings at 1920, 1280, 1024, 768 and 390px. No sideways scroll.
- Limit: with little data, many result lists, charts and drawers were empty. Those states are covered by the stylesheet guard, not by a picture. Look at live accounts before calling them seen.

## 3. Borders

Removed: full outlines and outer shadows, 2 to 3px accent stripes on card tops and sides, hover lifts and shadows, dashed outlines round empty states, and frames round tables and charts.

Kept, with the reason for each class name in `scripts/card-border-exceptions.json`: controls and choice tiles, overlays, word-sized labels, selected and error states, map and chart marks, row separators.

Tinted fills that worked as boxes were removed too (partner pages, older `db-card` pages, Institutional Holdings, Campaign Finance empty states).

## 4. Consolidation

| What                                | Where                                                            |
| ----------------------------------- | ---------------------------------------------------------------- |
| Borderless card and metric, spacing | `src/components/dashboard/kit/`                                  |
| One quiet fill for a nested item    | `--surface-nested` in `theme-variables.css`                      |
| Button colours and outline          | `src/styles/affect-buttons.css` tokens                           |
| Sonar card surface                  | `sonar-white.css`, `--sonar-card-shadow`                         |
| Removed                             | `src/styles/charts-glow.css`, the glow filter in the root layout |

Also fixed: the Learning badges page had lost its grid and its names were unreadable in light mode.

## 5. Not changed, on purpose

- Home's layout. Its index chips and calendar keep their dark selected fill. Its chart lost the dark-mode glow, and its small view switches follow the new selected tint.
- The top navigation, account menu, notifications, tier marks and the floating Sonar assistant.
- Data, calculations, sign-in, permissions and plan limits.

## 6. Remaining

- About 135 stylesheets are not loaded by any page. They were left in place and can be deleted separately.
- Older pages keep some inner padding of their own (for example Betting Markets behind its Coming Soon panel).
- Pages that need a real record are listed in section 8.

## 7. Route audit: application pages

"Issues" lists the outlined or shadowed boxes measured before the change.

| Page                                      | Route                                    | Issues                                                                    | Changes                                     | Status                                                                         |
| ----------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| Administrators                            | `/admin/access`                          | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /admin/api-requests                       | `/admin/api-requests`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Security log                              | `/admin/audit`                           | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| This page wandered off the map.           | `/admin/industries`                      | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| /admin/moderation                         | `/admin/moderation`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /admin/partner-invites                    | `/admin/partner-invites`                 | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /admin/sonar-learning                     | `/admin/sonar-learning`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /admin/sonar-model-bench                  | `/admin/sonar-model-bench`               | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /admin/waitlist                           | `/admin/waitlist`                        | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Crypto & Commodities                      | `/alternative-markets`                   | `metric`, `card`, `card`, `card`                                          | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| All Achievements                          | `/badges`                                | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Betting Markets                           | `/betting-markets`                       | `db-card`                                                                 | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Strategies with a record you can check    | `/betting-markets/strategies`            | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Connect your brokerage, your way          | `/brokerages-integrations`               | `mkt-card`, `mkt-step`, `mkt-note`                                        | Kept: `mkt-card`, `mkt-step`, `mkt-note`    | Rendered, light                                                                |
| This page wandered off the map.           | `/centaur-intelligence`                  | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| Platform Changelog                        | `/changelog`                             | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Ezana Community                           | `/community`                             | `community_feedEmpty__M8L2i`, `card`                                      | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Chats                                     | `/community/messages`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| US Equities                               | `/company-research`                      | `beginner-first-analysis`                                                 | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Council Rankings                          | `/council-rankings`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Smarter insights. Better decisions.       | `/datasets`                              | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Government Agency Rulings and Decisions   | `/datasets/agency-rulings`               | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Consumer and alternative signals          | `/datasets/alternative`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Campaign Finance Intelligence             | `/datasets/campaignfinancerecords`       | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Commercial Real Estate Activity           | `/datasets/commercial-real-estate`       | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Committee assignments                     | `/datasets/committees`                   | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Platform community signals                | `/datasets/community-signals`            | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Armed conflict tracker                    | `/datasets/conflict`                     | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Crowd forecasts                           | `/datasets/crowd-forecasts`              | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Regulatory investigations and enforcement | `/datasets/enforcement`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| ETF holdings                              | `/datasets/etf-holdings`                 | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Executive compensation                    | `/datasets/executive-compensation`       | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Geopolitical risk indices                 | `/datasets/geopolitical-risk`            | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Global events and macro                   | `/datasets/global`                       | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Global Empire Lighthouse                  | `/datasets/global-empire-lighthouse`     | `eqb-results`                                                             | Outline or shadow removed at its rule       | Rendered, light                                                                |
| Government activity data                  | `/datasets/government`                   | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Government contracts                      | `/datasets/government/contracts`         | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Lobbying activity                         | `/datasets/government/lobbying`          | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Insider trading                           | `/datasets/insider`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Institutional Holdings                    | `/datasets/institutional`                | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Lawsuits and legal proceedings            | `/datasets/lawsuits`                     | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| New laws and policy legislation           | `/datasets/legislation`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Satellite Imagery: Night Lights           | `/datasets/night-lights`                 | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| OECD macro data                           | `/datasets/oecd-macro`                   | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Patent Activity                           | `/datasets/patents`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Congressional trading data                | `/datasets/political`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Politician tracker                        | `/datasets/politician-tracker`           | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Prediction markets                        | `/datasets/prediction-markets`           | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Retail sentiment                          | `/datasets/retail-sentiment`             | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Sanctions & trade policy                  | `/datasets/sanctions`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Supply Chain Monitoring                   | `/datasets/supply-chain`                 | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Whale Moves                               | `/datasets/whale-moves`                  | `mkt-ds-table-wrap`, `bw-notice`, `bw-empty`, `wm-explainer`, `wm-source` | Outline or shadow removed at its rule       | Rendered, light                                                                |
| World Bank economic indicators            | `/datasets/world-bank`                   | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Financial Analytics                       | `/financial-analytics`                   | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Home                                      | `/home`                                  | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Good morning, Sample                      | `/home-dashboard`                        | `metric`, `card`, `card`, `card`, `card`                                  | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| /inside-the-capitol                       | `/inside-the-capitol`                    | `itc-stat`, `itc-card`, `learning-opportunities`                          | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Kairos Signal                             | `/kairos-signal`                         | `kairos-hero`                                                             | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Leaderboard                               | `/leaderboard`                           | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| ELO Leaderboard                           | `/leaderboard/elo`                       | `elo-daily-quests`, `elo-stats-strip`, `elo-table-card`                   | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Learning Center                           | `/learning-center`                       | `card`, `card`, `lh-hero`, `card`, `card`, `card`, `card`                 | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Learning badges                           | `/learning-center/badges`                | `db-card`, `comm-lc-badge-card`                                           | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| /market-analysis                          | `/market-analysis`                       | `ma-sidebar`                                                              | Kept: `ma-sidebar`                          | Rendered, light                                                                |
| Login                                     | `/onboarding`                            | `as-panel`                                                                | Kept: `as-panel`                            | Page did not open in the test session (redirected to /auth/login)              |
| Competitions                              | `/org-competitions`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Inter-university stock pitch competitions | `/org-competitions/circuit`              | `pcc-stat`, `pcc-card`, `pcc-card`                                        | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Council rating and fund ratios            | `/org-competitions/council`              | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Command Center                            | `/org-team-hub`                          | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Assignments                               | `/org-team-hub/assignments`              | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Cohorts                                   | `/org-team-hub/cohorts`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| This page hit a snag.                     | `/org-team-hub/competitions`             | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| Compliance                                | `/org-team-hub/compliance`               | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Fund Analytics                            | `/org-team-hub/fund-analytics`           | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Grade book                                | `/org-team-hub/grades`                   | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| This page hit a snag.                     | `/org-team-hub/hierarchy`                | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| Meetings                                  | `/org-team-hub/meetings`                 | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Org chart                                 | `/org-team-hub/org-chart`                | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Team permissions                          | `/org-team-hub/permissions`              | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Pitch Archive                             | `/org-team-hub/pitch-archive`            | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Compare Pitches                           | `/org-team-hub/pitch-archive/compare`    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Council Pitch Report                      | `/org-team-hub/pitch-archive/report`     | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Pitch pipeline                            | `/org-team-hub/pitches`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Recognition                               | `/org-team-hub/recognition`              | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Stakeholder reports                       | `/org-team-hub/reports`                  | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Research Library                          | `/org-team-hub/research-library`         | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Sonar Research                            | `/org-team-hub/sonar`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Trading Desk                              | `/org-trading`                           | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Flag inbox                                | `/org-trading/inbox`                     | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Community Hub                             | `/partner-community`                     | `ptr-stat-mini`, `ptr-card`, `ptr-card`, `comm-social-connect__row`       | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Partner Dashboard                         | `/partner-dashboard`                     | `ptr-card`, `ptr-card`                                                    | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Competitions                              | `/partner-dashboard/competitions`        | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Create a competition                      | `/partner-dashboard/competitions/new`    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Bring your investing community together.  | `/partner-dashboard/welcome`             | `pl-frame`                                                                | Outline or shadow removed at its rule       | Rendered, light                                                                |
| Good Morning, Sample Partner              | `/partner-home`                          | `ptr-hero`, `ptr-card`                                                    | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Creator Studio                            | `/partner-learning`                      | `ptr-card`                                                                | Outline or shadow removed at its rule       | Rendered, light                                                                |
| Congressional Stock Trades by Member      | `/politicians`                           | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Real Estate Marketplace                   | `/real-estate`                           | `re-kpi`, `re-partner-cta`                                                | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Sponsor Application                       | `/real-estate/sponsor-application`       | `sa-banner`                                                               | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| Research copilot                          | `/research-copilot`                      | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Choose your plan                          | `/select-plan`                           | `pricing-free-banner`, `pricing-card`                                     | Kept: `pricing-free-banner`, `pricing-card` | Rendered, light                                                                |
| My details                                | `/settings`                              | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| Smarter insights. Better decisions.       | `/sonar`                                 | `src-dock`, `dsi-pingframe`                                               | Kept: `src-dock`, `dsi-pingframe`           | Rendered, light and dark                                                       |
| Ping anything financial                   | `/sonar/briefings`                       | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Research history                          | `/sonar/history`                         | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Research library                          | `/sonar/library`                         | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| This page wandered off the map.           | `/sonar/research`                        | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| Saved research                            | `/sonar/saved`                           | None drawn with the test data                                             | Shared rules                                | Rendered, light and dark                                                       |
| /terminal                                 | `/terminal`                              | `t-panel`, `t-panel`, `t-panel`                                           | Outline or shadow removed at its rule       | Rendered, light and dark                                                       |
| Brokerage account                         | `/trading`                               | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Trading                                   | `/trading/dashboard`                     | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Mock Trading                              | `/trading/mock`                          | None drawn with the test data                                             | Kept: `ds-tooltip`                          | Rendered, light                                                                |
| /trading/open-account                     | `/trading/open-account`                  | `trd-form-card`                                                           | Outline or shadow removed at its rule       | Rendered, light                                                                |
| Simple pricing. Serious investing.        | `/upgrade`                               | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (redirected to /pricing)                 |
| My details                                | `/user-profile-settings`                 | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (redirected to /settings)                |
| My Watchlists                             | `/watchlist`                             | `metric`, `card`                                                          | Outline or shadow removed at its rule       | Rendered, light                                                                |
| Quant Lab                                 | `/for-the-quants`                        | `qlo-card`, `qlo-first`                                                   | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/backtesting               | `/for-the-quants/backtesting`            | `ezana-card`, `ezana-card`                                                | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/community-strategies      | `/for-the-quants/community-strategies`   | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/datasets-research         | `/for-the-quants/datasets-research`      | `ftq-ds-row`                                                              | Outline or shadow removed at its rule       | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/factor-research           | `/for-the-quants/factor-research`        | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/model-library             | `/for-the-quants/model-library`          | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/paper-trading             | `/for-the-quants/paper-trading`          | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/research-dossiers         | `/for-the-quants/research-dossiers`      | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/risk-portfolio            | `/for-the-quants/risk-portfolio`         | `ds-tag-input__box`                                                       | Kept: `ds-tag-input__box`                   | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/statistical-arbitrage     | `/for-the-quants/statistical-arbitrage`  | `ds-tag-input__box`                                                       | Kept: `ds-tag-input__box`                   | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| /for-the-quants/strategy-lab              | `/for-the-quants/strategy-lab`           | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| What Is the Stock Market?                 | `/learning-center/course/stocks-basic-1` | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| Strategy not found                        | `/for-the-quants/strategy/momentum`      | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| This page wandered off the map.           | `/datasets/congress`                     | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| /betting-markets/strategies/value         | `/betting-markets/strategies/value`      | None drawn with the test data                                             | Shared rules                                | Opened. Covered by the Coming Soon panel, so checked by measurement and source |
| This page wandered off the map.           | `/politicians/nancy-pelosi`              | None drawn with the test data                                             | Shared rules                                | Page did not open in the test session (error page)                             |
| /profile/sampleuser                       | `/profile/sampleuser`                    | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /org-competitions/sample                  | `/org-competitions/sample`               | None drawn with the test data                                             | Shared rules                                | Rendered, light                                                                |
| /settings?tab=billing                     | `/settings?tab=billing`                  | -                                                                         | Shared rules                                | Not reached in the test session                                                |
| /settings?tab=organization                | `/settings?tab=organization`             | -                                                                         | Shared rules                                | Not reached in the test session                                                |

## 8. Route audit: everything else

| Route                                           | Status                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `/`                                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/about`                                        | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/about/noah-asheber`                           | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/accessibility`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/account-locked`                               | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/account/reactivate`                           | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/callback`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/continue`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/forgot-password`                         | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/login`                                   | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/mfa`                                     | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/mfa-setup`                               | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/org-login`                               | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner-denied`                          | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner-login`                           | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner/apply`                           | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner/apply/form`                      | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner/apply/submitted`                 | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner/apply/verify`                    | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/partner/signin`                          | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/reset-password`                          | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/sign-in-code`                            | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/signin`                                  | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/signin/backtest`                         | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/signup`                                  | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/start-trial`                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/switch`                                  | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/auth/verify-email`                            | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/betting-markets/strategies/[slug]`            | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/c`                                            | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/c/[slug]`                                     | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/c/full-access`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/community/legendary/[investorId]`             | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/community/profile/[userId]`                   | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/competitions/[slug]`                          | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/copyright`                                    | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/council-rankings/[orgId]`                     | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/datasets/[hub]`                               | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/datasets/government/contracts/dossier/[slug]` | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/dev/affect-ui`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/dev/sonar-dashboards`                         | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/dev/sonar-visual`                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/dev/sonar-widget`                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/ezana-api`                                    | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/ezana-api/claim`                              | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/ezana-echo`                                   | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/ezana-echo/[articleId]`                       | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/ezana-echo/archived`                          | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/ezana-echo/author/[id]`                       | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/for-the-quants/strategy/[strategyId]`         | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/help-center`                                  | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/help-center/partner`                          | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/help-center/partner/article/[slug]`           | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/help-center/partner/category/[slug]`          | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/help-center/user`                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/help-center/user/article/[slug]`              | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/help-center/user/category/[slug]`             | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/inside-the-capitol/[slug]`                    | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/judge/[token]`                                | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/judge/[token]/team/[teamId]`                  | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/learning-center/course/[courseId]`            | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/newsletter/confirmed`                         | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/newsletter/unsubscribed`                      | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/org-competitions/[slug]`                      | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/config`               | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/deliverables`         | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/join`                 | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/live`                 | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/requests`             | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/results`              | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/[slug]/scoreboard`           | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-competitions/circuit/[slug]`              | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-team-hub/pitches/[pitchId]`               | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/org-team-hub/sonar/[reportId]`                | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/organizations`                                | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/partner-dashboard/competitions/[id]`          | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/partner-dashboard/competitions/[id]/edit`     | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/partner/join`                                 | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/payment/success`                              | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/plaid/oauth-return`                           | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/politicians/[slug]`                           | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/portfolio/connect-callback`                   | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/pricing`                                      | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/privacy-policy`                               | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/profile/[username]`                           | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/signin`                                       | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/signup`                                       | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/sonar/history/[id]`                           | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/sonar/saved/[id]`                             | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/sonar/shared/[token]`                         | Needs a real record (dynamic page). Shared rules apply. Read in source only.    |
| `/subscribe`                                    | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/terms-of-service`                             | Outside the system (public, sign-in, editorial or document page). Buttons only. |
| `/web-only`                                     | Outside the system (public, sign-in, editorial or document page). Buttons only. |

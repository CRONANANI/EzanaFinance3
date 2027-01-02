# Organizational dashboard design system and workspace report

January 2, 2027. The standing rules are in `docs/EZANA_DESIGN_SYSTEM.md`, section 18. This is the record of what changed.

## 1. Executive summary

- Key figures on every council page that has them are one row, at every screen size and count, drawn by one shared component.
- The row can be folded away. It leaves no height, padding or margin, the choice is kept for each page, and open breaches stay on screen.
- The Team Hub sidebar has three widths: full (208px), icons (56px) and hidden. Small screens open it as a side panel.
- The space above the analysis on Fund Analytics and Trading Desk is gone at its cause: a rule that pushed the page's actions onto a second row, and a grid that broke eight figures into two.
- No calculation, permission, route, request or table changed.

## 2. KPI architecture

| Piece                     | Where                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------ |
| Toolbar and row of a page | `OrgPageTop` in `src/components/org/shared/OrgPageTop.jsx`                           |
| A second row inside a tab | `OrgKpiStrip`, which follows the page's own toggle                                   |
| The toggle                | `OrgKpiToggle`                                                                       |
| Loading state             | `OrgPageTopSkeleton`, used by every route's `loading.js`                             |
| One figure                | `OrgKpi`, unchanged, over the app's `SummaryMetric`                                  |
| Sizes                     | `src/components/org/shared/org-workspace.css`, the only place they are set           |
| The saved choice          | `src/lib/org-workspace/prefs.js`, `useOrgWorkspace.js`, and `server.js` for the read |

Columns are as wide as their words. Where they do not fit, the row scrolls inside itself, its edge fades, and it can be reached with the keyboard. Folding takes 180ms, or no time under reduced motion, and keeps the figures mounted, so nothing is requested again.

Formats: the gap between two returns reads "+36.65 pp" and is called excess return, on the strips and tables of Fund Analytics and Command Center. It was called alpha and shown in percent. The figure itself is the same.

## 3. Sidebar architecture

`TeamHubSidebar` is still the only sidebar. Full shows names and counts. Icons keep every name for screen readers and show it on hover and on keyboard focus. Hidden leaves no column and no line, only a small button at the start of the page's toolbar, and the keyboard is handed to that button. Under 900px a slim bar names the page and opens the list in the app's own accessible dialog.

Both choices are in one small cookie, like the theme. The server reads it in the four council layouts. It holds display words only and decides nothing about access. Membership is still checked on the server before a Team Hub page is sent.

Pages use container widths, so charts and tables take the room the sidebar gives up.

## 4. Page migration inventory

| Route                                                                  | State                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/org-team-hub` (Command Center)                                       | Done. Figures are a card; folding takes it off the canvas and keeps its place              |
| `/org-team-hub/fund-analytics`                                         | Done. Section 5                                                                            |
| `/org-trading`                                                         | Done. Section 6                                                                            |
| `/org-team-hub/assignments`, `/grades`, `/org-chart`, `/permissions`   | Done: toolbar, row, spacing                                                                |
| `/org-team-hub/pitches`, `/recognition`, `/reports`                    | Done: toolbar, row, spacing                                                                |
| `/org-team-hub/meetings`                                               | Done. The demonstration notice moved from a row of its own into the toolbar                |
| `/org-team-hub/cohorts`                                                | Done. The cohort picker is in the toolbar; onboarding and alumni figures follow the toggle |
| `/org-team-hub/compliance`                                             | Done. Open and hard breaches stay on screen when folded                                    |
| `/org-team-hub/research-library` (and a ticker)                        | Done                                                                                       |
| `/org-team-hub/sonar`                                                  | Done: the workspace only. The engine and the answers were not touched                      |
| `/org-competitions` and an event's page                                | Done                                                                                       |
| `/council-rankings`                                                    | Done                                                                                       |
| `/community` in a council                                              | Done: row and toggle. It has no Team Hub sidebar                                           |
| `/org-trading/inbox`                                                   | Shared sidebar and toolbar spacing. No figures needed                                      |
| `/org-team-hub/pitches/[id]`, `/pitch-archive` and its compare, report | Shared sidebar. No figures needed; body layout unchanged                                   |
| `/org-team-hub/sonar/[reportId]`, `/council-rankings/[orgId]`          | Shared sidebar. Body layout unchanged                                                      |
| `/org-team-hub/hierarchy`, `/org-team-hub/competitions`                | Older addresses; the shared sidebar applies                                                |
| `/org-competitions/[slug]` host tools, circuit, council                | Shared sidebar and column spacing. No new figures                                          |
| Printed reports                                                        | Unchanged. The toolbar and sidebar do not print                                            |

## 5. Fund Analytics

Toolbar, six figures in one row, then one line that says what the figures mean beside the period they cover, then the analysis. Performance and sectors share 60 to 40, the leaderboard and coverage gaps 65 to 35. The leaderboard shows ten analysts and "Show all", so it stands level with the sections beside it, and its eight columns fit beside the full sidebar on a 1440px screen. The sector cap warning stays in words and with an icon, also when the figures are folded.

## 6. Trading Desk

All eight figures in one row. The long notice became a few words in the toolbar, with the full text behind an info mark. The allocation legend is one line for each team, and the value chart takes the rest. Coverage gaps moved under the flag queue, where there was empty space, and discussion now stands beside member accuracy. The time left on a flag is no longer cut off. On a small laptop with the full sidebar the fund book and the queue stack.

## 7. Shared architecture

- Shared row ratios: `tcc-row--50`, `--60`, `--65`. Rows of a page are 40px apart, side by side 24px each side of the line.
- Dead page rules for the old tops were removed from the page stylesheets.
- Names in tables that the app-wide button style had outlined are plain again.
- Retail and partner pages were not changed. `SummaryMetrics` behaves there as before.

## 8. Permanent governance

`CLAUDE.md` (Council workspace), `docs/EZANA_DESIGN_SYSTEM.md` section 18, and the existing `design-review` skill, section 3b. No new skill. `npm run test:org-workspace` refuses a second figure strip, a page key the preference does not know, a row that wraps and a folded row that keeps space.

## 9. Engineering and release

- New: 13 tests in `scripts/check-org-workspace.mjs`, part of `npm test`. One existing test was widened to accept an apostrophe written either way.
- No database change, no new dependency, no new request.
- Released through a pull request and the Release gate.

**Not done, on purpose or for later**

- Single pages with their own long layouts (a pitch, the pitch archive, a saved Sonar report) got the sidebar but not a new body layout.
- The word alpha remains where a pitch's own record, a member's record, cohort dialogs and the ratio a council reports itself use it. Renaming those touches saved reports and imports.
- The design screenshots the brief mentions did not arrive. The pages themselves were the reference.
- Holdings on a small laptop still scrolls sideways inside its own area.

# Sonar answer templates

Every Sonar answer uses the same board layout: a quick ping on `/datasets`, a standard research report, and a deep research report. This folder holds the approved mock-ups the layout is built from, and the rules every new answer type must follow.

The mock-ups come from the founder. Each one shows the ideal answer for one real question. They set the layout, not the copy or the exact numbers: every figure on a real answer comes from Sonar's own data.

| #   | Question                                                                                                       | File                                                                                                                                                                                              | Board                                                   |
| --- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 01  | Is Turkey's lira under pressure?                                                                               | `01-country-fx-turkey-lira.webp`                                                                                                                                                                  | `SonarCountryBoard` (country intelligence)              |
| 02  | Which countries produce the most crude oil?                                                                    | `02-ranking-crude-oil-producers.webp`                                                                                                                                                             | `ResearchBoard` (standard and deep research)            |
| 03  | How will Jensen Huang's resignation affect Nvidia's shares?                                                    | `03-workspace-company-event-nvidia.webp` (image pending: the handoff's `sonar-reference.png` was not in the working folder)                                                                       | the shared research workspace                           |
| 04  | Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth? | `04-screen-semiconductors-margin-13f.webp` (1440 px) and `-390.webp` (phone), Nov 30 2026: the quality standard for every Sonar dashboard; rules in `.claude/skills/sonar-dashboard-composition/` | `ResearchBoard` / `CompositionReport` (computed screen) |

Every other quick ping (a company, a member of Congress, a sector, an industry, flows, sanctions, a commodity, an open question) uses `SonarPingBoard`, which follows the same rows.

**Adding a template:** when a new mock-up is approved, add it here as `NN-<kind>-<subject>.webp` (about 1400 px wide, WebP), add a row to the table, and note under "Per-template notes" anything it adds to the rules.

## The layout, top to bottom

1. **Query bar, then Explore related questions** (the frame's `top`, at the top of the centre column; Nov 13). One bar for every answered state (`SonarAnswerQueryBar`): the band's boards on `/datasets` pass it the band's own field and `runPing`; a research run passes its ping bar (`SonarRunPingBar` variant `query`), and its Back button stays at the top of the sections column (`navTop`). This replaces the Nov 7 rule that put the run's ping bar in the sections column. Related questions (up to four, from the answer's own `related` field) run through the same ping path; none in the payload, no row. The resources belt no longer sits above a board: the Desk Summary's Evidence and sources card replaces it.
2. **Desk Summary, full width** (`SonarDeskSummary`, shared by all three boards; Nov 13). The header has the "Desk summary" eyebrow, the research mode and when the answer was produced (its own `answeredAt`), "Data as of" kept separate, and a slot for Save, Share and More. On the left: the notice, the headline, the summary with citation markers, the board's actions (deep research, the charts link, free pings), then Market Context for one listed company (`SonarMarketContext`: the company against its sector benchmark, daily closes, 5D to 1Y). On the right (about 270 px, stacked under 800 px of card width): Key takeaways (two or more, else no card) and Evidence and sources (the true count, three rows, "View all sources"). A new answer carries `headline`, `summary`, `takeaways` and `related`, written in the same model call and validated in `lib/sonar/answer-extras.js`; an older answer falls back to the board's own reading (`companyBrief`, `answerParagraphs`, `boardHeadline`, `boardSummary`, `boardBullets`).

   The snapshot moves to the row directly under it. It is whatever answers the question at a glance:
   - the country card with flag, KPI tiles and sparklines (01);
   - the top 5 (02);
   - the top matches or the Valuation snapshot (ping board).

3. **KPI strip.** Up to four tiles across the full width, each an icon, a mono value, a label and a source line.
4. **Key findings and evidence | Coverage or team.** On free answers, findings take the full row when the right-hand card is a locked section.
5. **Charts and data.** Every chart in its own card: two across (three for country intelligence charts), and an odd last card takes the whole row. Below the charts go the map, key chart and indicators, and the table.
6. **Methodology and limitations.** This is a locked (deep) section, but data gaps always stay visible in the free Evidence and sources section.
7. **Evidence and sources.** Category pills, web pages, and "Data not available".

## Research workspace (template 03, Nov 13 2026)

Every answer (ping board, country board, research board) sits in one three-column workspace, `SonarAnswerFrame`:

- **Left rail.** The Research menu, this report's sections, and the "Run deeper research" card. It stays sticky on wide screens: the answer below is long and the section highlight depends on it.
- **Centre.** The board.
- **Right rail** (the frame's `rail` prop, `SonarWorkspaceRail.jsx`). Next steps (`nextSteps()` in `lib/sonar/workspace.js`) and Related research (only Ezana Echo articles the answer matched, and later the reader's own saved research). A card with nothing real to show is not rendered.

At mid widths the right rail drops under the board; on phones the sections become a row of chips above it. Once an answer shows on `/datasets` and `/sonar`, the workspace spans the page canvas (logo's left edge to the logout icon's right edge).

Four decisions override the design reference:

1. **Locks stay.** The left rail lists every real section; deep ones stay greyed with a lock until an unlocked deep run.
2. **No outlines** on any card.
3. **The rest of the answer stays.** Snapshot, KPI strip, findings, charts, tables and deep sections keep rendering below the answer card.
4. **Everything shown works.** A feature that needs a backend arrives with it; until then it is not on the page.

Every Next step does something real: `deep` starts deep research, `run` sends a new question through the host's own ping path (a host without one gets no `run` steps), `section` scrolls to a section this answer already has.

### Research controls, follow-ups and attachments (Nov 13 2026)

- **Research Controls** lead the right rail (`SonarResearchControls`): focus, time horizon and data sources, kept in `localStorage` (`sonar_controls`) and sent with every research request. They shape the next run only: the route sanitizes them, adds the fixed option text as reader settings for the writer, and narrows the engine's source keys (`allowedSources`, never wider than the plan allows). With non-default controls a question runs as standard research, and the card says so. The Desk Summary's meta line reads the run's own controls.
- **Ask a follow-up question** sits under every board (`SonarFollowUp`). A follow-up is a standard research run carrying a bounded context from the answer (the stored parent run wins over the client's copy). "In this session" lists the answers asked so far and shows one again from memory.
- **Attach a file** to a follow-up: PDF, text, Markdown or CSV, 2 MB or less, read on the server (`POST /api/sonar/attachment`) for that one run. Only the file's name is kept on the run; its text is never stored, saved or shared, and the answer cites it as "the attached file".

## Side navigation: twelve sections, five free

Source: `lib/sonar/answer-sections.js`, `SonarAnswerFrame`.

The left rail has three groups: **Research** (Current analysis, then history, saved research and the library once those pages exist), **Current report** (this answer's free sections) and **Deep research** (open on an unlocked deep run, otherwise listed with a lock). Under them, the "Run deeper research" card carries the call to action for the reader and, when deep research is available, the same cost and quota line the deep research card shows.

| Free (everyone)      | Deep (deep research on Starter or higher, or an org or partner seat) |
| -------------------- | -------------------------------------------------------------------- |
| Desk summary         | Research team                                                        |
| Key metrics          | Methodology and limitations                                          |
| Key findings         | Scenarios                                                            |
| Charts and data      | What to monitor                                                      |
| Evidence and sources | Risks and counterevidence                                            |
|                      | Relationships                                                        |
|                      | Evidence explorer                                                    |

Rules for the navigation:

- Locked sections are always listed, greyed out with a lock, legible, and not clickable or focusable.
- Locked content is not rendered on the page.
- The call to action under the locked list depends on the reader:
  - a guest gets "Sign up free";
  - a free member gets "Get the Starter plan";
  - a Starter member on a quick or standard answer gets "Run deep research".
- Each section's first card carries the anchor `sa-<key>`.

## Rules that never change

- **Sonar card rule:** no outlines and no borders. Cards are a panel surface with a soft shadow, and tiles inside a card use a row tint.
- Every row is packed edge to edge by the grid all answers share (`AnswerGrid.jsx`). There is never a lone narrow column beside empty space.
- 12 columns wide, 6 at mid width, 1 on a phone, keyed off the board's own width with container queries.
- Tokens only: no hex, radii from the scale, mono for numbers, sans for prose, Bootstrap Icons.
- No em dashes. Findings only, never advice. Every figure comes from the answer's data, and any derived figure says what it is calculated from.
- Flags are SVG files from `public/flags/3x2`, never emoji.

## Per-template notes

- **01 Turkey lira.** The country card leads with the flag, then the name, currency, pressure badge and as-of date, then four KPI tiles with sparklines. "Ezana thresholds" in the breakdown opens the thresholds explainer. Yes/no questions get a one-word lead in the headline ("Yes. Pressure on the lira is elevated.").
- **02 Crude oil.** A ranking question opens with its ranking: the headline names the leader and the next four, and the snapshot shows the top five with bars. The KPI strip counts what was ranked ("215 Countries ranked"), never "companies screened" on a country question. The top 10 table shows value and share of the top ten.

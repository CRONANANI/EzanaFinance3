# Sonar 6.7 stabilization (Nov 30 2026)

Finishes 6.7: correct routing, answer contracts, deterministic composition, real rendering
and one shell. Builds on cc59ed0 (correctness repair) and ddb19bf (universal architecture,
screening dashboard). No 6.8 scope.

## Universal response shell

`SonarAnswerFrame` on every answer: left research navigation and report menu, the search
pill, **Research controls, Evidence and sources, Next steps** (`workspaceTools`, always all
three, honest empty states), "Read as" when the question is a screen, the KPI strip, the Desk
Summary, the dashboard, checks and method, suggested follow-ups, the follow-up input. Hosts:
Quick ping board, country board, research board (standard, deep, saved, history), skeleton,
and now the computed Quick state (`ComputedInShell` in `SonarSection.jsx`).

## Query family routing (`answer-contract.js`)

`queryFamilies(question)` is deterministic and multi-label: screen, valuation, technical,
ownership, comparison, government, lobbying, politician_trading, supply_chain, geopolitical,
macro, leadership, industry, cross_dataset (two or more dataset families). Inputs: the
canonical intent family, a company-screen detector with a numeric or direction condition, and
word-bounded cues. Macro is a family only when the macro router agrees, so a company screen
never becomes a macro question. Computed families (screen, comparison, dependence) go to
research (Composer) or show the computed state on Quick; no synthesis from snippets.

## Answer contracts

`FAMILY_CONTRACTS[family]`: admissible corpora, required cards, recommended cards, disallowed
cards. Echo and the reader's own notes are always admissible. `admitEvidence` rejects any
retrieved item outside the union of the question's families (`outside_contract`) or a macro
series nobody asked for (`macro_not_asked`), with a reason that rides the payload; the landing
pipeline applies the same filter (`inContract`) before top matches and brief evidence.
Outcomes: valid, partial, clarification, insufficient (screen required), mismatched (never
shown as an answer).

## Dashboard composition

Theme `screen` leads the dashboard themes (`dashboard/tasks.js`). A screen's composition is
`ScreenDashboard` from the screen record; every other family keeps the 6.7 composer
(`composeDashboard`) and its approved parts. Rules: structured visuals over prose, the first
chart row directly under the Desk Summary, required charts render when data exists, a missing
input shows a limitation state in its own card, no generic dataset cards in the answer.

## Desk Summary dead space

Content-aware rail (`useRailPlacement`): a takeaways and sources rail taller than the answer
moves under it as a two-column strip; measured on every width change and when content grows.
QA measured the band left under the answer: 0px on every fixture at 1440 and 390 except the
Microsoft DCF at 1440 (11px, under the 40px threshold).

## Compose

Suggested Subject and Instruction (`composeSuggestion`), normalization of loose wording
(`normalizeScreenText`), the editor as an overlay popover (Escape, click outside, submit),
and validation before Enter (`composer/blockers.js`): a value out of range, an analysis Sonar
cannot run, or an "Other" instruction without real words stops submission with the reason; a
conditional analysis (subject still to resolve) does not.

## Screens

"Decreasing institutional ownership" now reads as the same breadth measure below zero (rise
form unchanged). Margins above 100% are kept as filed and flagged.

## QA checklist (fixtures, harness)

Families: screen, valuation, technical, government, lobbying, ownership, comparison, macro,
supply chain, geopolitical. At 1440, 1280, 1024, 768, 390, 320: no page overflow, no console
errors, three controls, left menu, four KPI cards above the Desk Summary, every chart card
visible with data, follow-ups and input present. Not covered by a fixture: industry
landscape (served by the Quick industry layout board) and leadership.

## Tests

`npm run test:sonar-6-7-stabilization` (9), `test:sonar-universal-architecture` (11),
`test:sonar-correctness-repair` (13); 94 Sonar suites in total pass.

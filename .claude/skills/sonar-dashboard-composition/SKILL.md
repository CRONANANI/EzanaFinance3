---
name: sonar-dashboard-composition
description: Use when creating, modifying, evaluating or debugging Ezana Sonar research dashboards, visualization cards, analytical response layouts, financial chart selection, Desk Summary presentation, or query-specific research UI. Covers the universal response shell, the visual contract, chart selection per query family, research correctness and render verification.
---

# Sonar dashboard composition

The approved standard is the semiconductor screen answer
(`docs/sonar/answer-templates/04-screen-semiconductors-margin-13f.webp`, 1440 px; `-390.webp`
for phones). Open it before any Sonar layout work, then read `references/DESIGN_STANDARD.md`.

**The design is consistent. The analysis is adaptive.** Layer 1 (the shell and visual contract) is invariant; Layer 2 (which cards, how many, their spans, heights and lead visual) is decided per question: read `references/ADAPTIVE_LAYOUT.md` and the five visual benchmarks in `docs/sonar/benchmarks/` before composing a new answer type. The shell, card style, type, colour,
spacing and source footers are the same on every answer. Which charts, KPIs and tables appear
depends on the question and on the data that exists. The semiconductor screen is the quality
bar, never a template: a DCF question does not get a funnel and a scatter because the screen
had them.

Pair with these skills, do not duplicate them:

| Skill                          | Owns                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| `sonar-answer-layout`          | The twelve sections, locks, left rail, workspace frame                                |
| `sonar-analysts`               | Who researches the question (routing, methodology skills)                             |
| `design-review`, `a11y-review` | Token, focus, contrast and responsive review before commit                            |
| this skill                     | What the dashboard shows, how it is chosen, how it must look, how to prove it renders |

## 1. The universal response shell (reuse it, never rebuild it)

| #   | Element                                             | Component                                                                | Permanent?                                              |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------- |
| 1   | Search pill (query bar)                             | `SonarAnswerQueryBar.jsx`                                                | Always                                                  |
| 2-4 | Research controls, Evidence and sources, Next steps | `SonarAnswerFrame.jsx` tools row (standard Ezana dropdown)               | Always                                                  |
| 5   | Left research navigation                            | `SonarAnswerFrame.jsx` + `lib/sonar/answer-sections.js`                  | Always (deep sections locked until run)                 |
| -   | "Read as" line (normalized wording)                 | `SonarComposerRows.jsx`, `answer-contract.js` `composeSuggestion`        | When the wording was normalized                         |
| 6   | Desk Summary                                        | `SonarDeskSummary.jsx`                                                   | Always                                                  |
| 7   | Key measures, under the answer                      | `ResearchBoard.jsx` `SummaryMetrics`, `informativeTiles`                 | Only figures about the subject; none is fine            |
| 8   | Adaptive dashboard                                  | `lib/sonar/dashboard/compose.js` → `ResearchBoard` / `CompositionReport` | Contents vary by question                               |
| 9   | Evidence, checks, coverage gaps, methodology        | `MethodologySection.jsx`, Evidence and sources section                   | Gaps always visible; full methodology is a deep section |
| 10  | Suggested follow-ups                                | `lib/sonar/dashboard/followups.js`                                       | Always, specific to the answer                          |
| 11  | Follow-up input                                     | `SonarFollowUp.jsx`                                                      | Always                                                  |

A new answer type plugs into these. It never ships a second shell, a second query bar or a
second Desk Summary.

**Dec 31 2026, owner's decision.** Spacing, order and density of the page and the assistant are in
`docs/EZANA_DESIGN_SYSTEM.md`, section 17. Where an older reference here shows tiles above the summary,
card fills, 10px gaps or icons in headings, section 17 wins.

- The answer leads, then its figure, then the chart that shows it. `lib/sonar/presentation/emphasis.js`
  picks both for page and assistant (`mainFigure`, `orderCharts`, `presentationLevel`).
- A period, company or benchmark named in the question wins over the page's
  (`lib/sonar/portfolio/period.js`, `lib/sonar/engine/asked-return.js`).
- A stored answer is drawn with today's layout and its own figures and period; it is never recalculated.
- A figure is said once. A missing part closes its space. Colour judges returns only.

**Jan 2 2027, owner's directive: one page for every answer.** Margins, grid, summary, figures and evidence are in section 17,
"The page of an answer". It wins over any older row plan here or in `references/`, the DCF's full-width rows included.

- What a research family shows is a mapping and never a template: `dashboard/tasks.js` and `coverage.js` (dimensions a question
  asks for), `OBJECTIVE_VIEWS` in `presentation/panel-components.js` (components per objective), `references/QUERY_FAMILIES.md`.
- How wide and tall a component is belongs to its kind. Fix a wrong estimate there, never with a row written for one answer.
- The same saved result feeds the page and the assistant. Neither recalculates or has a schema of its own.
- **To add or change what an answer shows:** give the view a contract in `presentation/component-contracts.js` (what it answers,
  for which objectives, its measure and shape, the least data, `askedOnly` unless most questions of that kind need it), a
  definition in `finance/figure-contract.js` and a builder in `PANEL_VIEWS`. `presentation/select.js` does the choosing. If the
  wrong chart leads, fix its contract or the reading of the question, never the one answer.
- When something is off, name it with `learning/weaknesses.js`: wrong objective, unread source, incomplete plan, wrong chart
  first, wrong order, repeated, unsupported chart, poor use of space, badly shown. A question that led to a fix is a development
  example from then on, and never an unseen one.
- Run `npm run test:sonar-selection` and `npm run test:sonar-answer-shell`.

**Jan 2 2027, second directive: what an answer says, its maps and its charts.** The rules are in section 17 under that name.
Before shipping a change to any answer, ask of the shared component:

1. Does the query field still show the question as typed? (`spec.question`, with `spec.reading` beside it)
2. Could a reader see an internal id? Text goes through `references.js`, stored answers through `readable`.
3. Is a finding drawn twice, or a chart told again in prose? Give it an identity in `presentation/identity.js`.
4. Is a map there because the question is about places, or because countries were in the data? `geographyRole` decides.
5. Can every line be read at its exact observations by pointer, touch and keyboard? Use `SonarTimeSeries`.
6. Does a question about events and a market lead with the price and its events? If not, first look at whether the source was
   refused (`onPlan`), left out by the reader, or did not answer. These are three different sentences.
7. Is there older or monthly data when today's figure is missing? Show it and say which it is.

Run `npm run test:sonar-refinement`. The oil, gold and valuation questions that led to this are development examples.

## 2. Composition reasoning (do this before choosing any chart)

1. What exactly is asked? Name the result (a set of companies, a value, a direction, a cause).
2. Which analytical dimensions does it need? (`dashboard/tasks.js` classifies them.)
3. Which datasets hold each dimension, at what period and coverage?
4. Which calculations are valid on that data (units, periods, identity)?
5. Which relationships must be seen rather than read?
6. The one most informative primary chart.
7. Supporting charts that each add a distinct insight (no restating the primary).
8. What belongs in a table (exact values, near-misses, identifiers, dates).
9. The Desk Summary: the answer, the two or three facts that carry it, the material limit.
10. What stays in methodology.
11. Which limitations must be shown on the free answer.
12. Follow-ups that extend this specific answer.

The composer (`compose.js`: `classifyTasks`, `grammarRejection`, scoring, budget, redundancy,
`validateDashboardSpec`) encodes most of this. Extend it; do not bypass it in a component.

## 3. Chart selection (full grammar: `docs/SONAR_6_7_VISUALIZATION_GRAMMAR.md`)

| Question shape        | Use                                                            | Never                                                              |
| --------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------ |
| Ranked values         | Sorted horizontal bars, or a ranked table                      | Donut, time axis                                                   |
| Change over time      | Time series on comparable periods                              | Bars per date on a continuous axis, smoothing gaps                 |
| Two numeric measures  | Scatter (5+ pairs), threshold lines when the question has bars | Causal wording                                                     |
| Multi-stage filter    | Screening funnel (counts per stage, why each left)             | A funnel with invented intermediate stages                         |
| Valuation sensitivity | Sensitivity matrix from the one DCF                            | A matrix with any estimated cell                                   |
| EV to equity          | Valuation bridge                                               | A bridge that does not reconcile                                   |
| Ownership breadth     | Holder count change, comparable 13F filers, matched by CUSIP   | Shares held presented as breadth; all-filer counts across quarters |
| Two opposing flows    | Mirrored bars (opened vs closed, purchases vs sales)           | Netting them away when the gross flows are the story               |
| Technical             | Real OHLC candles and validated indicators                     | Candles from closes                                                |
| Geography             | `SonarGeography`, when the question is about places            | A map because a country is named, or a second drawing of it        |
| Composition           | Allocation bar or donut only for exclusive parts of a whole    | Shares of overlapping categories                                   |

Every chart: one primary series in emerald (qualifies), misses slate (never red), held for
review amber dashed with no fill, thresholds slate #475569 dashed with a label (the Dec 1 2026
card colour system, `src/components/sonar/sonar-card-colors.css`; spec in
`docs/sonar/card-colours/spec`), axis ticks 11 px mono, a source footer with period and
basis. A missing value is a gap or a counted note, never a zero.

## 4. Query-family blueprints

`references/QUERY_FAMILIES.md` gives each family's objective, KPIs, charts, tables, critical
evidence, pitfalls and follow-ups: screening, valuation, technical, institutional ownership,
government contracts, lobbying, congressional trading, insider trading, macro, comparisons,
supply chain, geopolitics, industry, leadership, portfolio. Suggested charts are candidates
the composer may select when the data exists, never a required set.

## 5. Correctness outranks completeness

Required on every card: valid source, the question's own subject, compatible periods, stated
units and currency, calculation lineage, disclosed missing data, verified company identity
(ticker by date, CUSIP for 13F), a valid comparison group, no ranking the data cannot
support, no false completeness. When data is insufficient the card is omitted or shows the
honest unavailable state (`answer-contract.js` `answerOutcome`), and unrelated evidence is
rejected with a reason (`admitEvidence`), never shown as if it answered the question.

Protect the existing contracts: one authoritative DCF (`lib/sonar/valuation`, the 6.6
workbench), verified price provenance, WACC completeness, 13F comparable-filer semantics, SEC
filing period identity, government contract coverage and award-scope gates, organization
access rules and RLS. Presentation components compute nothing that a library already owns.

## 6. Prove it renders (a spec is not a screen)

Report each level separately and never claim a later one from an earlier one:

1. Candidate created (planner) → 2. Selected (composer spec) → 3. Spec validated
   (`validateDashboardSpec`) → 4. Component mounted → 5. Visibly rendered (nonzero box, not
   collapsed) → 6. Data visible (marks, rows).

Levels 4 to 6 are measured by `dashboard/visibility.js` (`measureBoard`, development
inspector) and `coverage.js` (`compositionCoverage` says which requested dimension no card
answers). Earlier releases passed unit tests while real answers showed none of the requested
charts: verify in a browser (`/dev/sonar-dashboards?case=<key>` with `SONAR_DEV_FIXTURES=1`)
where tooling allows, and say plainly when it was not possible.

## 7. Workflow

1. **Inspect**: the relevant composer, registry, planner and board code; the data contract.
2. **Understand the query**: the result it asks for (section 2).
3. **Map evidence**: metrics, sources, periods, coverage, limitations.
4. **Select visuals**: a compact, complementary set (section 3, the family blueprint).
5. **Compose**: the canonical shell and `references/DESIGN_STANDARD.md`.
6. **Validate data**: calculations, periods, identity, provenance; reconcile totals.
7. **Verify UI**: the six render levels (section 6).
8. **Responsive**: 1440, 1280, 1024, 768, 390, 320; no page overflow, no overlapping labels.
9. **Regressions**: `npm run test:sonar-6-7`, `test:sonar-universal-dashboard`,
   `test:sonar-correctness-repair`, `test:sonar-response-repair`, `test:sonar-presentation`,
   `test:sonar-answer-sections`, `test:sonar-contents`, `lint:branding`.
10. **Report**: implementation, fixture validation and production verification as three
    separate statements.

## 8. Quality checklist and anti-patterns

`references/DESIGN_STANDARD.md` sections 6 and 7 hold the checklist and the sixteen
unacceptable patterns with their corrections. Run the checklist before every commit that
changes what a Sonar answer shows.

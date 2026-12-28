# Sonar universal response architecture (Nov 30 2026)

## Lifecycle (existing components, no second engine)

| Stage     | Where                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Interpret | `answer-contract.js` `questionContract` (family, computed, conditions, macro admissibility, readings), `canonicalIntent`, `inferComposition` |
| Plan      | landing-query route hands computed questions to standard research; research route attaches the inferred Composer analysis                    |
| Retrieve  | `orchestrate` (Quick), engine readers (research); `admitEvidence` rejects off-topic rows with reasons                                        |
| Compute   | Composer `runScreen` and the other executors; the 6.6 valuation model                                                                        |
| Validate  | `answerOutcome` (valid, partial, clarification, insufficient, mismatched); screen condition matrix; engine audit                             |
| Compose   | `composeDashboard` (theme `screen` added in `dashboard/tasks.js`); `screenBlueprint` for screens                                             |
| Render    | `ResearchBoard` in `SonarAnswerFrame`; `CompositionReport` renders `ScreenDashboard`                                                         |
| Audit     | Composition inspector coverage; visibility audit; checks card                                                                                |

## Shared vs divergent (audit)

Shared: `SonarAnswerFrame` (Quick ping board, country board, research board, skeleton),
`workspaceTools`, `SonarDeskSummary`, follow-up input. Divergent before this change: the
Evidence and Next steps controls disappeared when empty; a screen rendered as one generic
block (title, small bars, table) with a generic KPI quartet; no near misses; no holder counts
behind the breadth change; the computed Quick state (SonarComputedRequired) sits in the band,
outside the frame (still true; listed under remaining gaps).

## Screen record

`runScreen` now returns `screenDetail` (`composer/screen-detail.js`): matches in screen order,
near misses from the condition matrix, per-company margin and prior-year margin, current and
prior comparable 13F managers with opened and closed counts, revenue, fiscal year end, the
funnel, holdings periods, the comparable-filer count, flags and coverage. The composition
event carries it (capped at 30 matches and 15 near misses).

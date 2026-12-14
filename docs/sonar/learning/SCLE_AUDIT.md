# Sonar learning architecture audit (Dec 13 2026)

Audit made before building the Sonar Continuous Learning Engine (SCLE), so it extends what exists instead of duplicating it. Production figures were read from Supabase project `jhdzpadfzrhiekcfgtai` on Dec 13 2026.

## What already existed

| Piece                   | Where                                                                                       | What it does                                                                                                                                  | Gap the SCLE fills                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Run telemetry           | `src/lib/sonar/engine/telemetry.js`, `sonar_research_runs`, `sonar_research_events`         | One row per engine v3 run (plan, evidence decisions, report, validation, timings) and one event per leg (`task:<source>`, `synthesize`, ...). | Nothing recorded which reviewed knowledge a run used. Runs now carry `plan.learning` (snapshot version, lesson ids, reasons). |
| Feedback                | `sonar_research_feedback`                                                                   | User feedback lands as `pending_review`; recalibration reads only `accepted` rows.                                                            | Already treats feedback as a signal. Kept as is: feedback is never a lesson until a person writes an artifact from it.        |
| Retrieval recalibration | `engine/recalibrate.js`, `scripts/sonar-recalibrate.mjs`, `sonar_engine_configs`            | Bounded weight nudges from cited rates, benchmark gate, manual promotion and rollback.                                                        | Counted source outages as irrelevance. Now outage-aware (see below).                                                          |
| Config store            | `engine/config-store.js`                                                                    | Versioned configs, one active, falls back to `DEFAULT_CONFIG`.                                                                                | Pattern reused for the learning snapshot.                                                                                     |
| Research memory         | `engine/memory.js`, `sonar_research_memory`                                                 | Recalled past evidence, scoped public, member or org, flagged historical.                                                                     | Evidence memory, not method. Lessons are a separate, reviewed layer.                                                          |
| Exemplars               | `exemplars.js`, `exemplary/`, `sonar_exemplars` (0 rows), `sonar_exemplary_briefs` (0 rows) | Curated answers per ping.                                                                                                                     | The exemplar layer of the SCLE points here; no new store.                                                                     |
| Evaluation              | `engine/eval/*`, `semantic/benchmark.js`, `sonar_research_evaluations` (4,252 rows)         | Benchmarks, replay, paid model benchmark.                                                                                                     | No deterministic gate for knowledge changes. Added `learning/gate.js`.                                                        |
| Adaptive router         | `adaptive/router.js`, `adaptive/profiles.js`                                                | Scenario routing for the landing query.                                                                                                       | Could not route an industry question without a company.                                                                       |

## Baseline measurements

Engine v3 runs, Nov 5 to Dec 3 2026 (91 runs):

| Measure                                     | Value                                                           |
| ------------------------------------------- | --------------------------------------------------------------- |
| Completed                                   | 64 of 91                                                        |
| Deterministic fallback (no model synthesis) | 27                                                              |
| Partial                                     | 27                                                              |
| Runs with no key findings                   | 9                                                               |
| Average evidence items                      | 15.3                                                            |
| Latency p50 / p90                           | 28.1 s / 79.1 s                                                 |
| Stored reports with a `charts` field        | 0 (charts are built at render time, not stored with the report) |
| Reviewed feedback rows                      | 0 (table empty)                                                 |

Source outages by `task:<source>` events: `lobbying_company` failed 19 of 22 (timeouts), `lobbying_leaders` 3 of 4, `prediction_markets` 3 of 17, `institutional_13f` 1 of 23. The old utility counted each of those as a run where the source was not cited, which would have pushed the weights of slow sources down.

Routing of industry supply-chain questions before this change (planAdaptive, run locally on Dec 13):

| Question                                                                | Scenario | Executable | Reason                  |
| ----------------------------------------------------------------------- | -------- | ---------- | ----------------------- |
| What are the supply chain bottlenecks in the fashion industry?          | B05      | no         | no listed company named |
| Where are the bottlenecks in the semiconductor supply chain?            | B05      | no         | no listed company named |
| What are the biggest supply chain constraints for automakers right now? | B05      | no         | no listed company named |
| Which parts of the aerospace supply chain are most constrained?         | B05      | no         | no listed company named |
| What are the supply chain bottlenecks in pharmaceuticals?               | B05      | no         | no listed company named |

All five were handed back with a request for a company. After the change all five route to C10 and are executable (see `sonar-learning/evaluations/`).

## Findings that shaped the design

1. **The fashion failure was mostly deterministic.** It was a routing rule, not a missing instruction, so it became code (the C10 industry route and `adaptive/industry-supply.js`, commit 9f233ec, which landed in parallel on Dec 13), and the lessons carry only method.
2. **The runtime must not depend on the database for lessons.** Research runs read a compiled, version-controlled snapshot; the database tables are the registry and audit trail.
3. **No model-training pipeline exists.** Nothing in this repository fine-tunes or retrains a model. "Learning" here means reviewed, versioned research method and routing, applied deterministically.
4. **Stored reports carry no chart rows**, so the learning layer cannot check a chart after the fact. Chart hints are recorded on the plan with the data they need and never draw on their own.

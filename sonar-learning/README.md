# Sonar learning artifacts

This folder is the version-controlled source of everything the Sonar Continuous Learning Engine (SCLE) teaches research runs. The runtime never reads the database for lessons. It reads `src/lib/sonar/learning/snapshot.generated.js`, which `npm run learning:compile` builds from the artifacts here.

The architecture, the audit and the status of each part are in `docs/sonar/learning/`.

## Layout

| Path                          | What it holds                                                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `artifacts/<date>-<id>.json`  | One learning event: the case, the failure, the expected behaviour, and the generalised lessons taken from it, each with its lifecycle history.                             |
| `benchmarks/<id>.json`        | Benchmark cases split into `train` (the case learned from), `dev`, `heldout` (never used to write or tune a lesson) and `control` (questions the lessons must not change). |
| `evaluations/<artifact>.json` | The champion-challenger gate result for each artifact with active lessons. Generated; CI fails if it is stale.                                                             |

## Capturing a lesson (required for Sonar behaviour changes)

Any commit or pull request that materially changes Sonar's research behaviour, response quality, analytical method, dataset selection, evidence retrieval, chart selection or response composition must include one of:

1. a new or updated artifact here, with benchmark cases that fail before the change and pass after it; or
2. a commit trailer that explains why no learning event applies:

   ```
   Sonar-Learning: n/a rename only, no behaviour change
   ```

`npm run learning:policy` (CI job "Sonar learning") enforces this for `src/lib/sonar/**`, `src/app/api/sonar/**` and `sonar-skills/**`.

## Steps

1. `npm run learning:new -- <short-id>` creates `artifacts/<today>-<short-id>.json` in the `captured` state.
2. Describe the case without any private detail. User portfolios, personal financial information, organisation research, council pitches, confidential documents, private conversations, credentials, personal data and restricted provider data are never allowed; the validator refuses them.
3. Write the generalised lessons. A lesson is method, not facts: no figures, and no terms from the triggering case in `scenario` or `error_prevention` lessons (list those terms in `trigger.specificTerms`; the validator checks). Industry-specific method goes in an `industry` lesson limited to that industry.
4. Add benchmark cases, including other industries or entities the lesson should generalise to and controls it must not touch.
5. Move each lesson through `extracted`, `pending_validation`, `under_evaluation`, `approved`, `staged`, `active`, recording who and when. `active` needs `promotion.approvedBy` and a passed evaluation.
6. `npm run learning:compile` validates everything, runs the gate (champion: the snapshot without this artifact's lessons; challenger: with them) and writes the snapshot and evaluation. It refuses to write if any gate fails.
7. Commit the artifact, benchmark, evaluation and snapshot together. Optionally run `npm run learning:sql -- /tmp/seed.sql` and run that SQL to update the registry tables.

## Corrections to a portfolio answer

Portfolio questions are answered by their own engine, so they have their own gate, `scripts/sonar-learning/portfolio-gate.mjs`. It asks each question in `benchmarks/portfolio-intelligence.json` of a synthetic portfolio with and without the candidate lessons and scores intent, tool choice, calculation, interpretation, strategies, components, continuity, unsupported questions, freshness and privacy. A lesson may add method text for the interpretation step; one that changes a figure, a strategy or a component is refused.

1. `npm run learning:new -- <short-id> correction portfolio` creates the artifact and a train case.
2. Write the expectation from what the answer should have done, before running the engine on it. Use a synthetic portfolio. Never copy the reader's holdings, trades or thesis.
3. Fix the engine if the engine is wrong. Add a lesson only for method that applies to other portfolios.
4. `npm run learning:compile` evaluates lessons still waiting for approval as if they were active and writes the result to `evaluations/`, marked as a candidate. They stay out of the snapshot until a person approves them.

A held-out expectation is changed only when it was wrong about what the reader should see, with the reason in the commit. It is never changed because the engine says something else.

## Rollback

Set the lesson's status to `rolled_back` (or `superseded` with a newer version in a new artifact), recompile and commit. The previous snapshot is in git history, and `SONAR_LEARNING=off` in the environment turns the whole layer off at once.

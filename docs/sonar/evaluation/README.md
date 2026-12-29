# Written-answer evaluation

Status: **not run, and on hold.** On December 27 a message at 15:49 declined the paid evaluation, and the Phase IV brief at 15:52 approved it with a limit of $8 and 271 requests. Nothing is sent until that is settled. It also needs a model key with credit.

- Cases: `src/lib/sonar/engine/eval/answer-cases.js`. 39 questions over 16 areas and three levels, two of them on data Sonar does not have, others with missing, old or contradicting evidence. Portfolio cases use invented accounts. Research cases read public data.
- Rubric: `answer-rubric.js`, `answer-rubric-v2`. Weights 25 accuracy, 20 evidence, 20 depth, 10 context, 10 experience, 10 transparency, 5 usefulness. They are a first proposal and not calibrated. Nine hard failures fail an answer whatever it scores.
- Verdicts: code finds hard failures, a person reads and signs, a model may only leave notes. Without a person's review nothing passes.
- Budget: `answer-suite.js`. One case at a time, once each, no retry. It stops before a step that could pass either limit.

## Added in Phase IV

- **Final examples are kept apart.** `ANSWER_HELDOUT` has 8 questions on companies and wording no method was built from. They run first, so a run that stops at its limit has covered what matters most. With them the full set is 47 cases, estimated at $6.17 and up to 286 requests, which is **above the 271 approved**: the run stops at the limit and leaves the last development cases undone. The limits are not raised.
- **Ten result categories.** Code checks seven: numbers, evidence, citations and context alone; interpretation, uncertainty and completeness together with a person. Depth, user experience and fit to the reader's level need a person. A model's opinion decides none.
- **A new hard failure**, `misread_measure`: a measure used to say something it does not measure.
- **The first results are preserved.** `baseline-2026-12-27.json` holds the calculated answers before this phase changed any wording. `planning-heldout-2026-12-27.json` holds the first-run results of the planning questions.

## Limits

|                     | Estimate | Proposed limit |
| ------------------- | -------- | -------------- |
| Spend at list price | $5.25    | **$8**         |
| Model requests      | 246      | **271**        |

11 portfolio answers at $0.03, 28 research answers at $0.12, 39 review notes at $0.04. These are ceilings per step from the existing benchmark controls, not measured costs. The November benchmark cost $96.39 and used up the API credit, so credit has to be available first.

## To run it

1. Write `docs/sonar/evaluation/authorization.json` with `by`, `at`, `expiresAt`, `maxUsd` and `maxRequests`.
2. Set `SONAR_BENCH_PAID_CALLS=authorized`, `SONAR_BENCH_GLOBAL_CAP_USD=8`, the model key and the read keys.
3. `npm run eval:sonar-answers -- --run`. Answers land in `scripts/out/` with their evidence.
4. A person reads them, signs each review, and the result is recorded in `src/lib/sonar/capabilities/validation.js`. A capability recorded as failed is withheld from suggested questions.

`npm run eval:sonar-answers` alone prints the plan and scores the calculated portfolio answers. It sends nothing.

## Added in Phase VIII-B

- **Thirteen criteria** (`answer-criteria.js`), beside the rubric and changing none of its verdicts. Code decides three. For nine, code can find a fault and a person has to pass the rest. One needs a person alone. A model's preference decides none.
- **The plan of a run** (`answerManifest()`): the 47 questions, what each has to say and rest on, the models, at most 315 requests and $10. Those are proposed limits. Status: not run.

# Reading the question

| File                                                                           | What it holds                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseline-routing-2026-12-29.json`                                             | Every set before Phase VIII-B changed the reading, with the versions and thresholds. `confidentAndWrong` there counts every wrong objective. From then on it leaves out a reading that says it is unsure, and `wrongObjective` keeps the old meaning |
| `routing-heldout-7-2026-12-29.json`                                            | The first and only unseen run of heldout-7                                                                                                                                                                                                           |
| `routing-2026-12-29.json`                                                      | Every set after the changes. Only heldout-5 is still unread                                                                                                                                                                                          |
| `capability-scores-next-2026-12-29.json`, `descriptions-trial-2026-12-29.json` | The embedder's scores with the 14 prepared descriptions, and what they did                                                                                                                                                                           |
| `external-<id>.json`                                                           | A set by someone else, run once. None exists yet                                                                                                                                                                                                     |

Rules alone and rules with meaning are two results and are never averaged. A set by someone else follows the contract in `src/lib/sonar/engine/eval/routing/external.js`.

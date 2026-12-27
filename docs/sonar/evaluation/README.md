# Written-answer evaluation

Status: **not run.** It needs an approved budget. Everything up to the paid step is built and tested.

- Cases: `src/lib/sonar/engine/eval/answer-cases.js`. 39 questions over 16 areas and three levels, two of them on data Sonar does not have, others with missing, old or contradicting evidence. Portfolio cases use invented accounts. Research cases read public data.
- Rubric: `answer-rubric.js`, `answer-rubric-v1`. Weights 25 accuracy, 20 evidence, 20 depth, 10 context, 10 experience, 10 transparency, 5 usefulness. They are a first proposal and not calibrated. Eight hard failures fail an answer whatever it scores.
- Verdicts: code finds hard failures, a person reads and signs, a model may only leave notes. Without a person's review nothing passes.
- Budget: `answer-suite.js`. One case at a time, once each, no retry. It stops before a step that could pass either limit.

## Proposed limits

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

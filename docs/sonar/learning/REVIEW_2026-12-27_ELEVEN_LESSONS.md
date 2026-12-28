# Review of the eleven pending lessons (December 27, 2026)

> **Later the same day (Phase IV-B):** 5 is rejected, 8 is merged into version 2 of 4, 11 is narrowed in version 2, 10 is held for a person's review, and 4, 6, 7 and 9 are ready for a live evaluation. No further lesson was activated. See `docs/sonar/SONAR_PHASE_4B_REPORT.md`, section 12.

**Three are active:** the portfolio lessons Noah approved. The other eight stay inactive. A lesson adds method text to the prompt of the questions it matches. It changes no figure, source or chart, and no model is retrained.

"Regression test" means the code already enforces the behaviour and a test guards it. "Live answers" means the effect is on written text, so only a live evaluation can show whether the lesson helps.

| #   | Lesson                                    | Decision                       | Waits for                              |
| --- | ----------------------------------------- | ------------------------------ | -------------------------------------- |
| 1   | `portfolio-shares-of-what-was-measured`   | **Approved, active**           | Nothing                                |
| 2   | `portfolio-replay-is-not-history`         | **Approved, active**           | Nothing                                |
| 3   | `portfolio-four-measures-apart`           | **Approved, active**           | Nothing                                |
| 4   | `counts-from-public-records-are-activity` | Approve after live answers     | Evaluation                             |
| 5   | `answer-the-finding-that-was-asked-about` | Reject                         | Covered by 7                           |
| 6   | `below-average-is-not-slowing`            | Approve after live answers     | Evaluation                             |
| 7   | `test-the-premise-of-why`                 | Approve after live answers     | Evaluation                             |
| 8   | `name-who-the-data-covers`                | Revise: merge into 4           | A new version                          |
| 9   | `two-datasets-need-a-match`               | Approve after live answers     | Evaluation                             |
| 10  | `depth-is-method-not-words`               | Hold                           | A person reading answers at each level |
| 11  | `say-what-was-not-run`                    | Revise: narrow what it matches | A new version, then evaluation         |

## 1. `portfolio-shares-of-what-was-measured`

- **Failure:** one of two holdings had no prices, and the answer said the other was all of the account and all of its risk.
- **Change:** name what was left out before giving a share, and never call the measured part the portfolio.
- **Affects:** portfolio risk questions with a missing price.
- **Evidence:** `train-part-could-not-be-measured`, `heldout-stale-risk`; portfolio gate passed.
- **Benefit:** no overstated risk share.
- **Could go wrong:** a longer first sentence when the missing part is tiny.
- **Regression test:** `check-sonar-answers`, "risk that could not be measured is never described as the account's".

## 2. `portfolio-replay-is-not-history`

- **Failure:** the effect of adding a fund was given without saying it was a replay over past prices.
- **Change:** label every figure as recorded or replayed, and never compare one with the other.
- **Affects:** diversification, additions, strategy comparison.
- **Evidence:** `heldout-funds-replay-labelled`; portfolio gate passed.
- **Benefit:** a simulated figure is never read as the account's past.
- **Could go wrong:** repetition when every figure in a paragraph is a replay.
- **Regression test:** `check-sonar-methodologies`, "recorded, replayed and hypothetical figures are told apart". Since this phase the code also refuses a sentence that breaks it.

## 3. `portfolio-four-measures-apart`

- **Failure:** correlation, beta, tracking error and diversification were run together.
- **Change:** give the measure that answers the question and say what the others add.
- **Affects:** benchmark and diversification questions.
- **Evidence:** `dev-four-measures`; portfolio gate passed.
- **Benefit:** the four ideas stay separate.
- **Could go wrong:** a short definition where an expert does not need one.
- **Regression test:** `check-sonar-answers`, "the ideas kept apart"; misreading checks in `check-sonar-methodologies`.

## 4. `counts-from-public-records-are-activity`

- **Failure:** a rise in rules, article views or donations was put as an effect on companies, demand or votes.
- **Change:** say activity rose over a stated window, and who is covered.
- **Affects:** federal rules, Wikipedia attention, campaign finance.
- **Evidence:** the coverage notes of the three datasets. No live answer yet.
- **Benefit:** no implied influence or demand.
- **Could go wrong:** the word `attention` alone is a broad match.
- **Regression test:** question wording (`PHRASING` in `contracts.js`). Written text: none until the evaluation.

## 5. `answer-the-finding-that-was-asked-about`

- **Failure:** a gap was explained before it was confirmed.
- **Change:** confirm the measure, its reference and the period first.
- **Affects:** most company questions that start with "why is".
- **Evidence:** the same as lesson 7.
- **Benefit:** the same as lesson 7.
- **Could go wrong:** two lessons giving nearly the same instruction, and a match far wider than its purpose.
- **Regression test:** none of its own.
- **Reject**, because lesson 7 says it with narrower wording.

## 6. `below-average-is-not-slowing`

- **Failure:** one figure under its own average was called slowing.
- **Change:** say which average, and show several periods before calling anything a trend.
- **Affects:** growth and margin questions, some macro ones.
- **Evidence:** `train-below-average-is-not-slowing`, `heldout-margin-not-expansion`, both on question wording.
- **Benefit:** no invented trend.
- **Could go wrong:** it could stop a true trend from being named when the periods are shown.
- **Regression test:** claim checks in `check-sonar-questions`. Written text: none until the evaluation.

## 7. `test-the-premise-of-why`

- **Failure:** "why did it fall" was answered without checking that it fell.
- **Change:** state the figure that confirms or contradicts the premise, then separate recorded reasons from possible ones.
- **Affects:** every "why" about a company, competitor or economy.
- **Evidence:** the premise test on questions; the method for price moves now asks for the same order.
- **Benefit:** no explanation of something that did not happen.
- **Could go wrong:** a wide match, so any harm would be wide too.
- **Regression test:** the premise test in `check-sonar-questions`. Written text: none until the evaluation.

## 8. `name-who-the-data-covers`

- **Failure:** sitting members of Congress were presented as every candidate.
- **Change:** name who is covered and who is missing beside the result.
- **Affects:** the same three datasets as lesson 4.
- **Evidence:** `dev-campaign-scope`.
- **Benefit:** the population is clear.
- **Could go wrong:** both lessons match one question and say the same thing twice.
- **Regression test:** `PHRASING` in `contracts.js`.
- **Revise:** add its two checks to lesson 4 as version 2 and drop it.

## 9. `two-datasets-need-a-match`

- **Failure:** records from two datasets were set side by side as if linked.
- **Change:** state the shared key, how exact it is, both periods and both delays.
- **Affects:** ownership, contracts and lobbying comparisons.
- **Evidence:** the nine declared pairs and four evaluation cases, none run live.
- **Benefit:** no implied motive or influence.
- **Could go wrong:** the word `both` matches questions that compare nothing.
- **Regression test:** the pair tests. Written text: none until the evaluation.

## 10. `depth-is-method-not-words`

- **Failure:** the same question was offered at every experience level.
- **Change:** a new reader gets the meaning, an experienced one the breakdown and its uncertainty.
- **Affects:** valuation and company questions.
- **Evidence:** the level overlap test covers questions, not answers.
- **Benefit:** answers that fit the reader.
- **Could go wrong:** a short question from an expert could get a beginner's answer.
- **Regression test:** none on answers. The rubric has a category for it that only a person can score.

## 11. `say-what-was-not-run`

- **Failure:** an analysis with no result in the evidence could be described as done.
- **Change:** name each missing dataset or calculation once.
- **Affects:** as written, any company question containing "which" or "show".
- **Evidence:** two unsupported cases and a hard failure in the rubric.
- **Benefit:** no claim of work that did not happen.
- **Could go wrong:** its match is so wide that ordinary answers would start listing what was not done.
- **Regression test:** `capability_not_run` in the rubric.
- **Revise:** match only backtests, simulations, patents and satellite data.

## New in this phase, all inactive

| Lesson                                        | From                                               | Regression test                                         |
| --------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------- |
| `portfolio-explained-variation-is-a-fit`      | A share of variance called "the index's own"       | Misreading checks; portfolio gate passed as a candidate |
| `portfolio-market-sensitivity-is-conditional` | A beta estimate without its assumptions            | Assumption test; portfolio gate passed as a candidate   |
| `method-follows-the-question`                 | Three different questions reading the same sources | Development and held-out planning questions             |
| `a-failed-read-is-not-an-empty-one`           | Failed lobbying reads recorded as finding nothing  | Reader tests                                            |

Eight older portfolio lessons (`portfolio-adaptive-synthesis`, `portfolio-context-and-strategies`) also still wait for approval. They were not part of these eleven.

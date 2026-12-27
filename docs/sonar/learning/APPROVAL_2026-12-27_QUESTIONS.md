# Approval request: lessons from the suggested questions

**Superseded later the same day** by [the review of all eleven lessons](REVIEW_2026-12-27_ELEVEN_LESSONS.md). The three portfolio lessons are approved and active; the rest are still at `pending_validation`. Approval adds method text to the prompt of the questions it matches. It changes no figure, source or chart, and retrains no model.

## The two lessons from Phase II

Artifact: `2026-12-27-suggested-questions-from-findings`.

### 1. `counts-from-public-records-are-activity`

> A rise in published rules, article views or money raised says that activity rose over a stated window. It does not say that a company is affected, that demand changed or that a vote was influenced. Name the window, what it is compared with and who is covered.

- Checklist: State the window and the comparison window. State who or what the dataset leaves out.
- Guards: Do not present one comparison of two windows as a trend. Do not infer motive, influence, sales or sentiment from a count.
- Applies to: regulation, attention and campaign finance questions that mention rules, attention, campaign or raising. The word `attention` alone is broad.
- Evidence: the three datasets' own coverage notes. The selection benchmark passes. That benchmark tests which questions are offered, **not written answers**.
- Risk: low. Answers may repeat a limit that the evidence already states.
- **Recommendation: approve**, after the paid evaluation shows the wording does not get longer without need.

### 2. `answer-the-finding-that-was-asked-about`

> When a question asks why a measure is above or below its usual level or its peers, the answer first confirms the measure, its reference and the period, then separates what the records show from what is only consistent with them.

- Checklist: Confirm the direction and size of the gap before explaining it. Say if the data does not show the gap the question assumes.
- Guards: Do not explain a change that the retrieved figures do not show.
- Applies to: company financials and competition questions that match "why is/are/does/did", "usual level", "slowing, slower, faster", "premium, discount".
- Evidence: same benchmark, same gap.
- Risk: medium. "Why is" matches most company questions, and three of its other words are ones Phase III removed from the questions. The new lessons `test-the-premise-of-why` and `below-average-is-not-slowing` cover it with narrower wording.
- **Recommendation: reject**, in favour of those two.

## New in Phase III

| Lesson                                  | Artifact                | Regression test                                          | Recommendation                                     |
| --------------------------------------- | ----------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `below-average-is-not-slowing`          | claims-match-evidence   | question claims; `train-below-average-is-not-slowing`    | Approve after the paid run                         |
| `test-the-premise-of-why`               | same                    | premise test in `check-sonar-questions`                  | Approve after the paid run                         |
| `name-who-the-data-covers`              | same                    | `dev-campaign-scope`, contract phrasing                  | Hold: overlaps with lesson 1, keep one             |
| `two-datasets-need-a-match`             | same                    | pair tests, four paid cases                              | Approve after the paid run                         |
| `depth-is-method-not-words`             | same                    | level overlap test                                       | Hold until a person has read answers at each level |
| `say-what-was-not-run`                  | same                    | `capability_not_run` hard failure, two unsupported cases | Approve after the paid run                         |
| `portfolio-shares-of-what-was-measured` | portfolio-measured-part | `train-part-could-not-be-measured`, `heldout-stale-risk` | Approve                                            |
| `portfolio-replay-is-not-history`       | same                    | `heldout-funds-replay-labelled`                          | Approve                                            |
| `portfolio-four-measures-apart`         | same                    | `dev-four-measures`                                      | Approve                                            |

The portfolio artifact passed the portfolio gate as a candidate: no calculated answer changed. The first artifact has no answer gate yet, because its effect is on written text. That is what the paid evaluation is for.

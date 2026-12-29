# Sonar Phase VIII-B: semantic calibration, research quality and intelligence activation

December 29, 2026. Four words are used strictly here. **Implemented**: in the code, with tests. **Deployed**: running in production. **Measured**: a figure from a test that can be repeated. **Proposed**: waiting for a decision.

## In short

- Sonar now says how sure it is of what was asked. Both wrong readings that were given as settled are gone from the set where they were found. On the only set nobody has read, the same 4 wrong objectives remain, and one of them now says it is unsure. That set stays hard: 5 of 30 methods right by rules, 14 of 30 with the meaning match.
- Missing data is recognised more often, and the unseen result was poor. A new set of 40 questions gave **3 of 8** on its only unseen run. After one round of changes it is 8 of 8, which proves nothing new, because those changes were made from its misses.
- The 14 prepared descriptions were measured and **none is switched on**. All together they raise right answers from 71.4% to 72.3%, which is within chance, and raise sure-and-wrong ones from 11.9% to 13.0%.
- No independent result exists. The 90% target is not reached and not claimed.
- Reading questions with a model (Stage C) is off. No paid evaluation was run and no model was called for this phase.

## Ingestion jobs changed

- **rebuild-dataset-snapshots:** the lobbying and contracts card adds up the awards first and joins them once. Same rows, much less work.
- **macro-bis:** when the source's service is down, the same series are read from its bulk file.
- **index-polymarket:** retired. Market matching uses the index that is refreshed every three hours.
- **Politician annual performance:** the old weekly job is retired. The figures come from the matched trades that the realized returns job prices. Price requests are paced, and a refused request is not stored as "no price".

**The annual method** (`annual-realized.js`). A disclosed purchase is matched to the member's next disclosed sale. The year is the year of the sale. The gain is the middle of the disclosed range times the price change, shown beside the S&P 500 fund over the same days. Unpriced trades are counted and shown. A member is ranked from five trades with at least 60% priced. It is not a portfolio return: open purchases, sales without a disclosed purchase, options and private assets are missing. The earlier provider's method cannot be reproduced.

## Semantic baseline

`docs/sonar/evaluation/baseline-routing-2026-12-29.json` was written before anything changed. It holds the versions of the reading, the matching and the descriptions, the embedder (gte-small), the thresholds (accept 0.5, 0.6 against a reading by rules) and eleven measures for ten sets. Rules alone and rules with meaning are two results and are never averaged.

After the changes, method right:

| Set                  | Used for                   | Rules, before | Rules, now | With meaning, now | Sure and wrong, with meaning |
| -------------------- | -------------------------- | ------------- | ---------- | ----------------- | ---------------------------- |
| The other seven sets | written or calibrated with | 292 of 296    | 293 of 296 | 291 of 296        | 1                            |
| heldout-4            | calibration                | 25 of 50      | 26 of 50   | 40 of 50          | 2                            |
| **heldout-5**        | **never read**             | 5 of 30       | 5 of 30    | 14 of 30          | 2                            |
| heldout-6            | regression                 | 33 of 42      | 35 of 42   | 35 of 42          | 2                            |
| heldout-7, first run | unseen then                | none          | 30 of 40   | not run           | not run                      |
| heldout-7, now       | regression                 | none          | 32 of 40   | 35 of 40          | 2                            |

"Confident and wrong" used to count every wrong objective. It now leaves out a reading that says it is unsure, because the reader is told. The old count is kept as `wrongObjective`, and by that count heldout-4 went from 5 to 4, heldout-6 from 2 to 0, and heldout-5 stayed at 4.

## The 14 prepared descriptions

Each was tried alone and with the others on 220 questions, every question left out of its own fit, then once on 81 questions that decide nothing.

|                                  | Right | Sure and wrong | On the 81 other questions |
| -------------------------------- | ----- | -------------- | ------------------------- |
| In force                         | 71.4% | 11.9%          | 45                        |
| All 14 added                     | 72.3% | 13.0%          | 47                        |
| Best two (guidance, commodities) | 72.4% | 11.4%          | 44                        |

- Event expectations, refinancing, segments and customer concentration made the reading slightly worse even alone.
- Twelve of the 14 stand for methods that questions reach through their own wording (`universe/ask.js`, `scenario/ask.js`). The match has no objective to return for them, so they could only shift the others.
- Refinancing sits closest to balance sheet, segments to revenue growth, and shared dependency to federal procurement.
- **Decision: none in use.** The registry keeps its key, and a calibration made for other descriptions is ignored, which is also the way back.

## Independent benchmark

**Status: does not exist.** `external.js` is the contract: another author who states that they did not write the reading, at least 100 questions, expected objectives, required and prohibited methods, acceptable alternatives, ambiguous, unsupported, compound and contextual questions, and near copies left out. `scripts/sonar-external-eval.mjs` checks and freezes a file by fingerprint, then runs it once by rules, at no cost. Once a miss influences the reading, the set is regression material. heldout-6 and heldout-7 were reclassified that way.

## Wrong and confident readings

- Six states (`semantic/interpretation.js`): clear, several that go together, competing, partly understood, unsupported, needs clarification. Only the first two are given without comment.
- A reading that rests on one loose word, on the question before, or on a company nobody named is no longer called clear. The assumption is said in one line above the answer.
- A question about how something works in general gets no company method and is not asked which company is meant.
- A supposed change in the economy, asked about a portfolio, asks how the holdings respond. Contract ceiling and obligation have fixed definitions.

## Missing data

Nine states (`reasoning/evidence-state.js`): available, incomplete, nothing on record, no method, no such dataset, not in the plan, source down, nobody identified, period not covered. What can be answered still is, and the rest is named among the limits. Newly recognised: more ways to ask about shorting, visits, receipts and employee views, and any dataset named in the question that Ezana does not hold.

These may not stand in for one another: 13F holdings for short interest, obligations for government revenue, a region for a country, today's figure for the one known then, market odds for a decision. The first, second, third and fifth are also checked in the written text.

## Stage C: a quiet trial, off

Implemented: testers only, a switch without deployment, daily calls, calls for one person, daily cost for this and for everything, an end date, counting before sending, one attempt, no repeat of the same question. SQL 22 refuses a call when any limit or the end is missing, and the personal limit now also holds for testers, who used to pass it.

In shadow the plan the reader gets is identical, which a test checks. The record holds ids only: no question, company, reader or council. It is marked "not judged" unless the question has an answer written beforehand, so disagreement is never counted as an improvement. Tokens and cost are in the central model count.

**Proposed, not set:** testers, shadow, 7 days, 100 calls a day, 30 for one person, $0.50 a day for this and $10 a day for every model call.

**To be used at all**, the weak end of the 95% range has to pass on at least 200 questions by someone else: main objective 85%, sure and wrong at most 5%, and six more. Forty questions with 36 right only show something between 77% and 96%. Data shown to the wrong person, an invented objective, a bypassed check or overspending each stop it. Testers and everyone are two further decisions.

## Written answers

Thirteen criteria (`answer-criteria.js`). Code decides three. For nine it can find a fault, and a person has to pass the rest. One needs a person alone. No model's preference counts. The plan of a run lists 47 questions, at most 315 requests and $10. **Not run.**

The writer is now also told to name how one thing leads to another, to keep evidence that points the other way, and never to call a past relationship a signal or a conditional value a price to expect. What that does to answers has not been measured.

## Learning

- **Candidates.** A reviewer can propose a weakness they found. It has its own origin, a reference and no counts, and the database refuses any. The five observations from three readers still apply to counted ones.
- **Counting and privacy.** Each daily review counts the last 30 days again and replaces the figures, so running it twice changes nothing. The reader key is new for each review. The limits are stated on the candidate: older patterns are forgotten, and a person signed in on one day and not on another counts as two. No lasting identifier was added.
- **Releases.** A permission that was read is relied on for 15 minutes. After that no lesson runs until it can be read, so a suspended lesson cannot come back through an outage. An earlier version returns only if it was approved, passed its gate and names nothing the app has lost.
- **Conflicts.** The compile now fails when two lessons contradict each other or ask for one chart from different data, and when all lessons together do worse on any benchmark than each group alone. The ten active lessons pass. One note: on two routes they hold 14 checklist lines and 10 fit.
- **Feedback.** Eight classes, each with a reviewer and a reason, in the append-only audit. The page shows no question, reader or note. Nothing becomes a lesson by itself.

## Financial methods

- **Funds opened up.** A company held directly, through several funds and in two share classes is one exposure, with each part shown. For each fund: read, cash, and not read. The unread part stays apart and is never scaled up. It says what is held, not what could be lost.
- **Price multiples.** Shares are checked against the company's own profit per share. A count that covers one class of several is refused. A loss reads "Loss" and is not ranked. The days of prices and results are named, and operating margin stands beside the multiples.
- **Quarters.** A fourth quarter is the year less its three filed quarters, marked as worked out. It is left out when a quarter is missing, the fiscal year changed or the result looks like a restated year. The range of quarter ends is always given.
- **Preferences.** Detail, terms, what comes first and method notes now reach portfolio answers. Benchmark and period do not, because they belong to the calculation. A risk that changes the answer stays in it.

## Admin page and Phase IX

`/admin/sonar-learning` now also shows the measured readings per set, the trial of the descriptions, the independent result as not measured, Stage C's proposal and its bar, today's model calls, whether lessons may run, conflicts, feedback to sort and a form to propose a weakness.

`src/lib/sonar/developments/contract.js` is only the shape of a future development record and its check. Nothing runs it, stores it or sends it.

## Remaining limits

- One author wrote every question and the reading, so no figure here shows how Sonar does with strangers' questions.
- On the unread set, the meaning match is right for about half of the methods.
- Company names are found offline in these tests, so an unusual name counts as nobody identified.
- A fourth quarter mixes a year as last filed with quarters as last filed. A small restatement is not visible.
- Cash, debt and free cash flow are not in the price multiples.
- Balance and cash context for a group comes from separate questions.

## Outstanding owner decisions

1. Whether to start the quiet trial of Stage C, and with which limits.
2. Whether to pay for the written-answer evaluation (at most $10).
3. Who writes the independent questions. This costs nothing to run and is the most useful next step.
4. Licences for council datasets, Capitol notifications, and paid data in public links, as before.

## Files modified

**New** (26): `docs/security/sql/22_INTELLIGENCE_REVIEW.md`, `docs/sonar/evaluation/baseline-routing-2026-12-29.json`, `docs/sonar/evaluation/capability-scores-next-2026-12-29.json`, `docs/sonar/evaluation/descriptions-trial-2026-12-29.json`, `docs/sonar/evaluation/routing-2026-12-29.json`, `docs/sonar/evaluation/routing-heldout-7-2026-12-29.json`, `scripts/check-data-jobs.mjs`, `scripts/check-sonar-calibration.mjs`, `scripts/sonar-descriptions-trial.py`, `scripts/sonar-external-eval.mjs`, `scripts/sonar-routing-baseline.mjs`, `src/app/admin/sonar-learning/Review.jsx`, `src/app/admin/sonar-learning/parts.jsx`, `src/lib/politicians/annual-realized.js`, `src/lib/sonar/developments/contract.js`, `src/lib/sonar/engine/eval/answer-criteria.js`, `src/lib/sonar/engine/eval/routing/external.js`, `src/lib/sonar/engine/eval/routing/heldout-7.js`, `src/lib/sonar/engine/eval/routing/measured.generated.js`, `src/lib/sonar/learning/author.js`, `src/lib/sonar/learning/conflicts.js`, `src/lib/sonar/learning/feedback-review.js`, `src/lib/sonar/reasoning/evidence-state.js`, `src/lib/sonar/semantic/interpretation.js`, `src/lib/sonar/semantic/stage-c-shadow.js`, `supabase/migrations/20261229140000_capitol_lobbying_and_annual_returns.sql`

**Changed** (54): `docs/security/CHANGE_REGISTER.md`, `docs/security/protected-resources.json`, `docs/security/sql/7_PRIVATE_BY_DEFAULT.md`, `docs/sonar/evaluation/README.md`, `package.json`, `scripts/check-security-db-final.mjs`, `scripts/check-sonar-capabilities.mjs`, `scripts/check-sonar-insight.mjs`, `scripts/check-sonar-lessons.mjs`, `scripts/sonar-capability-cases.mjs`, `scripts/sonar-learning/compile.mjs`, `scripts/sonar-meaning-eval.mjs`, `src/app/admin/sonar-learning/Governance.jsx`, `src/app/api/admin/sonar/learning/route.js`, `src/app/api/politicians/top-performers/route.js`, `src/app/api/sonar/research/route.js`, `src/app/api/sonar/semantic-calibration/route.js`, `src/components/capitol/TopPerformingPoliticiansCard.jsx`, `src/components/sonar/portfolio/PortfolioAnswer.jsx`, `src/lib/macro-sync/sources/bis.js`, `src/lib/politicians/realized-returns-job.js`, `src/lib/polymarket/match.js`, `src/lib/prices/daily-bars.js`, `src/lib/sonar/engine/engine.js`, `src/lib/sonar/engine/eval/routing/capability-scores.js`, `src/lib/sonar/engine/eval/routing/first-runs.js`, `src/lib/sonar/engine/eval/routing/run.js`, `src/lib/sonar/engine/eval/routing/sets.js`, `src/lib/sonar/engine/findings.js`, `src/lib/sonar/finance/figure-contract.js`, `src/lib/sonar/finance/terms.js`, `src/lib/sonar/learning/governance.js`, `src/lib/sonar/learning/moves.js`, `src/lib/sonar/learning/outcome-record.js`, `src/lib/sonar/learning/propose.js`, `src/lib/sonar/learning/releases.js`, `src/lib/sonar/learning/review.js`, `src/lib/sonar/learning/snapshot.generated.js`, `src/lib/sonar/model-controls.js`, `src/lib/sonar/portfolio/exposures.js`, `src/lib/sonar/portfolio/lookthrough.js`, `src/lib/sonar/portfolio/run-core.js`, `src/lib/sonar/portfolio/synthesis.js`, `src/lib/sonar/readiness/contracts.js`, `src/lib/sonar/research-preferences.js`, `src/lib/sonar/semantic/descriptions-next.js`, `src/lib/sonar/semantic/research-intent.js`, `src/lib/sonar/semantic/resolve-intent.js`, `src/lib/sonar/semantic/stage-c-readiness.js`, `src/lib/sonar/share-class.js`, `src/lib/sonar/universe/quarters.js`, `src/lib/sonar/universe/read.js`, `supabase/migrations.lock`, `vercel.json`

**Removed** (5): `src/app/api/cron/index-polymarket/route.js`, `src/app/api/cron/politician-performance/route.js`, `src/lib/embeddings.js`, `src/lib/politicians/compute-performance.js`, `src/lib/politicians/fmp-client.js`

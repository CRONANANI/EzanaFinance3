# Sonar Phase VIII: controlled adaptive learning

December 29, 2026. Sonar can now turn a weakness that keeps coming back into a candidate that a person works on, takes through fixed
checks and approves. A reviewed lesson can be held for testers, stopped, or replaced by its earlier version without a deployment.
Nothing in this phase shows that Sonar's answers have improved, and no model was trained.

## 1. Where things stand

| Kind                       | State                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| Implemented infrastructure | Sections 2 to 13                                                                           |
| Collected observations     | Outcome records, version 2, from the first run after release. Counts are in the admin page |
| Candidate lessons          | Written by a daily review. How many exist is in the admin page                             |
| Evaluated in this phase    | **None**                                                                                   |
| Approved in this phase     | **None**                                                                                   |
| Active lessons             | The same ten as before, from reviewed files. None was added, changed or removed            |

## 2. Learning architecture

One system, extended. What each part does:

| Part                                                      | What it does                                     | Changes production         |
| --------------------------------------------------------- | ------------------------------------------------ | -------------------------- |
| Outcome record (`learning/outcome-record.js`)             | Telemetry                                        | No                         |
| Daily review (`review.js`, `candidates.js`, `propose.js`) | Generates candidates                             | No                         |
| Compile and gate (`scripts/sonar-learning/`)              | Evaluates a written lesson against its benchmark | No, it blocks              |
| Snapshot (`snapshot.generated.js`)                        | Holds every reviewed lesson                      | Yes, on deployment         |
| Release (`releases.js`)                                   | Narrows the snapshot: hold, stop, put back       | Yes, within about a minute |

A lesson's content lives only in a reviewed file. The database can hold one back and can never add one. If the releases cannot be read, the
last known ones stay. If none was ever read, no lesson runs. `SONAR_LEARNING=off` still stops everything.

## 3. Learning domains

Thirteen (`domains.js`), each with the only evidence that counts for it and what is often mistaken for it: understanding the question,
finding who it is about, choosing what to establish, choosing methods, planning, getting evidence, dataset readiness, financial method,
relating two figures, writing the conclusion, showing it, following a conversation, and one reader's preferences.

## 4. Outcome contract

`research-outcome-v2` adds the reading stage, each objective's state, depth, readings weighed by state, corrections, what the plan left out,
whether the reader was asked back, component types, completion and time. It says `quality: not_judged`, because a finished run may be
wrong. It holds ids, states and counts, and never a question, answer, figure, company, person or list. Portfolio runs keep none.

## 5. Weaknesses

Twenty-two classes (`weaknesses.js`). Each signal says how sure it is:

- **Confirmed**: code proved it, or a person reviewed it.
- **Suspected**: it may also be right.
- **Limit of the source**: the data is missing or did not answer. Reasoning did not fail, and nothing is proposed.
- **Not in the reader's plan**: nothing failed.

## 6. Candidates

A row has an id made from the weakness and its subject, so the same one next week adds to it. It holds the domain, the change to try, what
was seen, objectives, capabilities, versions in force, limits, risks, required checks, scope, day and state.

Protection against manipulation: only personal runs on public data count. One reader counts once a day for a pattern. Five counted runs
from three readers make a candidate, and fewer stay observed. The key for a reader is made for one run of the review and kept nowhere.
A count decides what to look at first and says nothing about whether the change is right.

## 7. Lifecycle, impact and evaluation

Fourteen states. A candidate runs from observed to approved, and a release between staged, active, suspended, superseded and retired. The
steps are checked in the route and again in the database (`docs/security/sql/21_LEARNING_LIFECYCLE.md`), where only three functions can
write and every step leaves an audit row with its reviewer and reason.

| Impact                                          | Level         | Has to pass                                                                         |
| ----------------------------------------------- | ------------- | ----------------------------------------------------------------------------------- |
| Personal preference, presentation               | Low           | No fact changed, data contracts                                                     |
| Reading, methods, evidence                      | Medium        | Held-out and control questions, limits, plan and licence access                     |
| Synthesis                                       | Medium        | The same, and written answers read by a person, which need an approved paid run     |
| Financial method and calculation                | High          | Figures by hand, provenance, periods, denominators, known dates. No check is waived |
| Sign-in, permissions, plans, licences, spending | Never learned | Refused                                                                             |

A material financial error, evidence that does not exist or data shown to the wrong person fails a change whatever else it does. An open
check is never a pass, and a model's preference is not a check.

## 8. Publication, rollback and monitoring

A lesson needs its reviewed file, its passed gate and an approval before it is in the snapshot. From there it can be staged for
administrators, activated, suspended or retired, and an earlier version put back.

Effect is reported in two kinds that are not mixed. A benchmark compares the same questions with and without a lesson. A trend in use
compares different questions, needs 30 runs on each side with the same objective, and is never called an improvement. Lessons that say nearly the same thing
or lift the same source are listed.

## 9. Understanding the question

- **Prepared descriptions.** Fourteen (`semantic/descriptions-next.js`), for public attention, prediction markets, comparison, screening,
  materiality, divergence, shared dependence, guidance, refinancing, segments, customer concentration, commodities, capital spending and
  past knowledge. They are off. Turning them on means measuring the calibration again and running every locked set before and after.
- **A new locked set.** 42 questions of 14 kinds, written with their expectations and run once by the rules alone. One is in another set
  and is left out: **33 of 41** had the right main objective and 32 of 41 the right method. Two were wrong and confident. Seven of 40 were asked
  back without need, and one of three missing datasets was recognised.
- **What that is worth.** The same author wrote the reading and the questions, and several accept more than one objective. It is not an
  independent result. 90% on a set by someone else is still the aim and has not been measured.
- **Near-duplicates** across all ten sets are found and listed.

## 10. Stage C

Off. The testers-only rollout, the count before each call, the allowlists and the switch were already in place. `stage-c-readiness.js` now
lists the decisions that are open: the switch, daily calls, calls for one person, two cost limits and the mode.

## 11. Financial method

- **Procurement.** Commitments against revenue is a relative procurement scale. It is no longer called a share of sales, no what-if is worked out
  from it, and only a company's own filing confirms that it depends on the government. 5% stays as a screening rule and says so. The 10%
  line now applies to one customer's share and to nothing else.
- **Quarters.** Each company's newest quarter against the same one a year before, the change in that growth, and twelve months from the last
  fiscal year plus the quarters since, less the same quarters a year before. One quarter is never multiplied by four. A missing quarter
  leaves the figure empty.
- **Prices.** Price to sales and to earnings for up to 30 companies, from stored closing prices only. A company is left out, with the reason,
  when its price is old, its share count is old or missing, or the price moved by a split's size.
- **Portfolio.** Funds are opened to their 60 largest companies from their newest public filing, and a company held both ways is counted once.
  Commitments for data centers are listed from the companies' own sentences and never from their industry.
- **Economic history.** Six US series can be read as they were public on a past day, with the release day. When the archive has no dated
  release, the answer says so and today's figure does not take its place.

## 12. Feedback and preferences

Four kinds of feedback were added: misread my question, too much detail, unhelpful chart, other. Feedback is optional, waits for review and
confirms nothing.

Six writing preferences are in the Companion's settings: detail, terms, what comes first, comparison, horizon and method notes. They stay on
the reader's device, can be cleared, and change no figure, source or limit. They do not apply to portfolio answers yet.

## 13. Administration

`/admin/sonar-learning` shows outcomes, weaknesses, the candidate queue with filters and detail, lessons and their versions, steps taken,
domains, question sets, Stage C, feedback and dataset states. What was not measured says so.

## 14. Security

Two new tables that only the server can read and only the three functions can change. Changing a lesson's release is a sensitive
operation with its permission and an audit entry. Reviewers' ids are not sent to the page. Text from questions, filings and models never enters a
candidate: every sentence in one comes from code.

## 15. Tests

`npm run test:sonar-lessons`, 18 tests, among them SQL 21 on a local Postgres with every pair of states compared with the code. Quarters,
twelve months, fund weights and past figures are worked out by hand.

## 16. Limits

- Synthesis, planning and presentation have signals and candidates. No lesson has come out of them yet.
- Written answers have not been evaluated. That needs an approved paid run.
- Feedback cannot be accepted or rejected from the page yet.
- Management guidance is not compared across companies. Refinancing exposure, commodity exposure by filing and supplier links are not in the portfolio view.
- Fourth quarters are seldom filed on their own, and companies with several share classes are often missing from price comparisons.

## 17. Next

1. Work the first candidates through the queue once several readers have used Sonar.
2. A question set written by someone else, then the prepared descriptions measured against it.
3. A paid evaluation of written answers and Stage C in shadow, if the owner approves both with limits.

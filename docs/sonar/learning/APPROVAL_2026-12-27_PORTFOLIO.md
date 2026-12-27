# Approval request: eight portfolio lessons for Sonar

**Status: not active.** Both artifacts are at `pending_validation`. Nothing here reaches a reader until a person approves it and the activation steps below are done and checked.

## What approval would change

One thing: when a portfolio question goes to the interpretation step, the text sent to the model would also carry the method notes that apply to that question (at most 6 lessons and 2,400 characters). The notes cannot change a figure, a strategy, a fund or a panel. The gate runs every case with and without them and refuses a lesson if any calculated answer differs. If the model step is off, approval changes nothing a reader sees.

Scope: questions about the reader's own portfolio (`domain: portfolio`). Company, industry, macro and concept questions never receive them.

## Evaluation

Gate `scle-portfolio-gate-v1`, benchmark `portfolio-intelligence@v2`, 28 cases on synthetic portfolios. "Before" is the engine without that artifact's lessons.

| Artifact                                      | Result | Train before / after | Dev before / after | Held-out before / after | Controls before / after |
| --------------------------------------------- | ------ | -------------------- | ------------------ | ----------------------- | ----------------------- |
| `2026-12-27-portfolio-context-and-strategies` | passed | 0.953 / 1 (4)        | 1 / 1 (7)          | 1 / 1 (12)              | 1 / 1 (5)               |
| `2026-12-27-portfolio-adaptive-synthesis`     | passed | 0.951 / 1 (4)        | 0.963 / 1 (7)      | 1 / 1 (12)              | 1 / 1 (5)               |

Checks by dimension (second artifact's run):

| Dimension   | Checks | Passed |
| ----------- | ------ | ------ |
| calculation | 27     | 27     |
| components  | 4      | 4      |
| continuity  | 6      | 6      |
| freshness   | 2      | 2      |
| intent      | 36     | 36     |
| lessons     | 12     | 12     |
| privacy     | 156    | 156    |
| strategies  | 16     | 16     |
| synthesis   | 18     | 18     |
| tools       | 6      | 6      |
| unsupported | 6      | 6      |

**First run, before any fix:** the gate failed on three cases. `train-these-strategies` was a fault in the checker (it compared stored rules by key order). `dev-single-cut` named a panel that does not exist (`builder`; the panel is `rebalance`). `heldout-holdings-moved` was a real defect: "How would those strategies have done historically?" was not recognised as being about the strategies just shown. The engine was fixed; no held-out expectation was changed.

**What this does not measure:** the wording a live model writes with and without the lessons. That needs a paid run. The gate tests the model step with one reply that follows the rules and one that breaks them.

## The lessons, exactly

### From `2026-12-27-portfolio-context-and-strategies`

**`portfolio-claims-are-tested`** (v1, error_prevention, confidence 0.7)

Test the reader's claim about a portfolio before building on it. A question that says a portfolio mirrors, trails or beats an index is a hypothesis. Measure it with aligned daily returns, say whether it holds, and keep co-movement, size of swings and return apart.

- Applies when the question matches: `diversif\w+`, `mirrors?`, `under-?perform\w*`, `correlat\w+`
- Checklist: State correlation, beta and return difference as three separate findings. Say plainly when the measured result contradicts the question.
- Guards: Do not infer similarity from two lines that look alike on a chart.

**`portfolio-strategies-follow-diagnosis`** (v1, scenario, confidence 0.7)

Strategies follow from the portfolio's own diagnosis. Diagnose concentration by company, sector and share of risk first, then offer only the strategies that address it, each with its mechanism, cost and what would make it wrong. Broad funds are not single-company risk.

- Applies when the question matches: `diversif\w+`, `strateg(y\|ies)`, `rebalanc\w+`, `concentrat\w+`
- Checklist: Tie every strategy to a measured feature of the portfolio. Name what each strategy gives up.
- Guards: Do not promise a higher return from diversifying. Do not present screened candidates as recommendations.

**`portfolio-one-valuation-date`** (v1, error_prevention, confidence 0.7)

One valuation date for one portfolio answer. Holdings, weights, performance and risk must be stated at one shared close, or the gap must be explained. A stored position price is the price at the last save, not today's.

- Applies when the question matches: `portfolio`, `holdings?`, `performance`
- Checklist: State the close every weight is valued at. Replay a trade history only from the point where it reproduces the current holdings and cash.
- Guards: If a price is missing or behind, withhold totals that need it.

### From `2026-12-27-portfolio-adaptive-synthesis`

**`portfolio-gap-is-stated-not-replaced`** (v1, error_prevention, confidence 0.7)

A question the data cannot answer gets a plain gap, not a substitute. When the series, filing or record a portfolio question needs is missing, the answer is that it cannot be calculated and why. A neighbouring analysis is offered as a separate question, never presented as the answer.

- Applies when the question matches: `sensitiv\w+`, `rates?\b`, `dividend\|yield\|income`, `currenc(y\|ies)\|international\|countr(y\|ies)`, `sell\|liquid\w*`, `factor`
- Checklist: Name the missing data and what it would have shown. Offer one related question that can be answered.
- Guards: Do not present an equity market fall as a rate, inflation or currency result. Do not fill the space with strategies nobody asked for.

**`portfolio-additions-judged-by-effect`** (v1, scenario, confidence 0.7)

Judge an addition by what it does to the whole portfolio. Low correlation alone does not make an investment diversifying: a volatile one can still raise total risk. Compare the portfolio before and after at the same weight and over the same days, then rank by the reader's own goal.

- Applies when the question matches: `add(ing)?\b`, `diversif\w+`, `which\|what (investments?\|funds?\|etfs?)`, `volatil\w+`, `lower\|reduce`
- Checklist: Say what changed in volatility, deepest fall and benchmark correlation. Say what the addition does not improve.
- Guards: Do not call an addition a hedge because it rose in one period.

**`portfolio-stated-limits-are-binding`** (v1, scenario, confidence 0.7)

A stated goal or limit binds every option. What the reader wants to keep, avoid or cap applies to each option offered and to follow-up questions until they change it. If a limit rules out the strongest option, say what it cost.

- Applies when the question matches: `without\b`, `keep(ing)?\b`, `still\b`, `maintain\w*`, `avoid\w*`, `not (sell\|hold)\w*`
- Checklist: Repeat the limits the options were built under. Name an option the limit removed when it matters.
- Guards: Do not infer an objective the reader did not state.

**`portfolio-weights-name-their-base`** (v1, error_prevention, confidence 0.7)

A weight always says what it is a share of. A position can be a share of the whole account, of what is invested, or of what stays invested after a change. These differ whenever there is cash, so one base is used throughout and any other is named.

- Applies when the question matches: `reduce\|cut\|trim`, `weights?\b`, `rebalanc\w+`, `\bcash\b`, `allocat\w+`
- Checklist: State where the money from a sale goes. Give the new weight on the same base as the old one.
- Guards: Do not mix two bases in one comparison.

**`portfolio-follow-up-keeps-the-options`** (v1, error_prevention, confidence 0.7)

A follow-up is about the options that were shown. "These strategies" means the ones in the last answer, with the same limits and funds. If the holdings changed since, say so and keep the set.

- Applies when the question matches: `th(ese\|ose) (strateg\w+\|options?\|ideas?)`, `which (one\|of them)`, `compare (them\|these\|those)`
- Checklist: Use the names the reader has already seen. Say when holdings changed between the two answers.
- Guards: Do not swap in a different set without saying so.

## To approve

Reply with the lessons you approve (all, or by name). Then, in one commit:

1. Each approved lesson moves through `under_evaluation`, `approved`, `staged` and `active` with your name and the date, and `promotion.approvedBy` and the gate result are recorded.
2. `npm run learning:compile` rebuilds the runtime snapshot. It refuses if the gate fails.
3. After deployment, activation is checked by reading the snapshot version and the lessons listed on a real portfolio run. Only then is it reported as active.

To undo it: set the lesson to `rolled_back` and recompile, or set `SONAR_LEARNING=off`, which turns the whole layer off.

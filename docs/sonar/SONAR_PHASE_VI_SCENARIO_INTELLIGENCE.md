# Sonar Phase VI: scenarios, stated assumptions and forward-looking analysis

December 28, 2026. This is what was built, what ran on production, what did not, and what it cannot do.

## In short

- Sonar now answers "what would have to be true" and "what follows if" questions with calculations made by code. Every
  such figure is marked hypothetical and lists its assumptions and where each came from.
- No scenario has a probability. A question that asks for a forecast is told that Sonar does not make one.
- No model is called for a figure. No paid evaluation was run, no spending limit was set, reading questions with a
  model stays off, and no commercial licence was granted.
- SQL 7 is half finished on production, and SQL 11 and SQL 12 have not run. See "Production migrations".

## Architectural changes

| Step    | Where                                | What it does                                                                                                       |
| ------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Ask     | `src/lib/sonar/scenario/ask.js`      | Tells eight kinds of question apart and names the methods needed, up to three. Rules only                          |
| Plan    | `capabilities/research-capabilities` | Seven new capabilities. They add their sources to the plan and nothing is read only because a question looks ahead |
| Base    | `scenario/base.js`                   | The reported year every method starts from. All flows come from one period; a missing figure stays missing         |
| Study   | `scenario/*.js`                      | One method applied once: inputs, assumptions, results, equation, limits, version                                   |
| Check   | `scenario/figures.js`                | A study with an unlabelled, unsourced or non-numeric figure is left out, and the answer says so                    |
| Carry   | `scenario/run.js`                    | The `forward` panel, evidence for the writer, and the instructions the writer is held to                           |
| Present | `presentation/forward-components.js` | The same components in the widget, the sidebar, the full page and stored answers                                   |

The existing cash flow model, the editable workbench, the portfolio analysis and the reasoning step are reused, not
replaced. A replay, an investment memo, a composed screen and a quick run keep the plan they had.

## Production migrations executed

| File                 | State on production                                                                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SQL 6, SQL 8         | Already there and checked. Not run again                                                                                                                                                                       |
| SQL 7 Part A         | **First version run** December 28, 23:18 UTC. A corrected version was published later that evening and has not run. All 23 functions match the file. 70 journal switches off; no journal, note or link existed |
| SQL 7 Part B, step 1 | **Run.** 243 tables listed, all lacking only the new rule                                                                                                                                                      |
| SQL 7 Part B, step 2 | **Half run.** 125 of 243 tables have the rule, 118 are left. An approval in the database tool timed out. Every finished table keeps its rule. No account has a second step set up, so no one is affected       |
| SQL 9, SQL 10        | Already there. Not run again                                                                                                                                                                                   |
| SQL 11 (new)         | **Not run.** Model accounting: limits read again when a call is sent, a cost that is not known is never zero, a cut-off run can be sent again                                                                  |
| SQL 12 (new)         | **Not run.** A council licence can be renewed beside the one it follows, and two can never overlap                                                                                                             |

The code works with and without SQL 11 and SQL 12. Both change nothing that exists and carry a check and a recovery part.

## Production configuration changes

- `SONAR_MODEL_LEDGER=required` could not be set: Vercel answered 403, "Additional permissions are required to create
  production environment variables". Production now requires the count **in code** instead, and no setting turns that off
  there. A call that cannot be counted is not sent. Setting the variable as well is harmless and not needed.
- An abandoned run is ended and its reservation settled by the daily housekeeping job once SQL 11 is in.
- Two one-off backfill jobs were added to the schedule. They stop when finished.

### When a model would be asked to read a question

Still off. The conditions now also cover sure but incomplete readings: a supposition no method covers, a part of the
question no objective covers, and a broad reading of a narrow question. On the fixed question sets, which the rules were
partly built on, 33 of 376 readings are wrong. 22 of the 33 would now be caught, against 18 before. 21 of the 343 right
ones would be asked about without need. Eleven wrong readings would still pass unnoticed, so a question that stays away from the model has not been shown to be read correctly.

## Historical backfills

**Started, not finished.** None of these should be described as complete yet.

| Data                                                                         | State                                                                                                      |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Acquisitions, capitalized software, financing cash flow, dividends, buybacks | Two jobs run hourly once this is live, resume where they stopped, and end by themselves                    |
| 13F for the quarters ended September 30 and December 31, 2025                | 1,662 filers queued to be read again by the job that runs every three hours. Expect several days           |
| Government share of revenue                                                  | Read from the company's own sentence in its filings by the disclosure job. Never worked out from contracts |

## Licences

Active, future, expired, suspended, ended, legacy and unreadable are told apart. A future or legacy council uses the reader's own plan. An
expired, suspended, ended or unreadable one gives public datasets and the council's own records only.

## Financial methodologies added

| Method                      | What it gives                                                                                                 | Runs in         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------- |
| Reverse cash flow valuation | The growth, free cash flow growth, margin or discount rate at which the model equals the price                | Deep            |
| Growth the price needs      | The same question from earnings a share, a return and a multiple at the end                                   | Standard, deep  |
| Two-assumption matrix       | Discount rate and end growth, or growth and margin (deep); earnings or free cash flow growth and the multiple | Standard, deep  |
| Earnings scenarios          | Bear, base and bull, or the reader's own case beside "as now", for one to five years                          | Standard, deep  |
| Break-even points           | Margin, dividend, interest, multiple and revenue thresholds                                                   | Standard, deep  |
| Uses of cash                | Buyback, dividend, repayment, acquisition, investment, working capital or keeping it, on one amount           | Standard, deep  |
| Conditions behind a view    | The reader's thresholds against the record: supported, close, passed, against, not settled, not enough        | Standard, deep  |
| Sensitivity of a share      | Daily changes against rates, expected inflation, the dollar and oil, beside the market                        | Standard, deep  |
| Portfolio stress            | Several shocks at once: a holding, a sector, the market, rates, the dollar, oil                               | Plans with risk |

Two rules matter most. A solved figure is described as what the price needs, never as what investors expect. A buyback's
effect on earnings a share is described as fewer shares, never as value created.

In a stress test each holding moves once, by the most specific shock, so a named holding is not also moved with its
sector and the market. A holding with no measured beta or no clear link is named as not modelled and given no average.

## Scenario and assumption architecture

Each assumption has a value, a unit, a source, a basis and a date. The sources are: the reader, an analysts' estimate,
carried forward from results, a convention of the method, an illustration, or worked out. A reader's value always
wins. A value outside the range a method can use is refused and named, not adjusted.

Each figure is observed, calculated, estimated or hypothetical. A hypothetical one must name its assumptions and its
time, or its study is dropped. Stored answers keep the assumptions and the method version.

## Plans and stored copies

Each study names the sources it rests on. Opened again from history, saved, in a council report or through a public link,
a study resting on a dataset the reader does not have is removed whole, with its table and evidence. A study whose sources are not
known is refused.

## Statistical research foundations

`src/lib/sonar/signals/` holds the tests a predictive signal must pass: events dated by when they became public, names
that stopped trading, returns beside the market, trading costs, correction for the number of tests tried, and testing on
days the rule was not chosen on. Five possible signals are listed. **All are exploratory, no study has been run on real
data, and none is used in an answer.** Only a reviewed change to the code can change a status.

## Adaptive presentation components

- One new shared component, a table of cases or a two-way matrix, drawn only when there is such a result.
- Solved values, conditions and assumptions use the existing list. Sensitivities use the existing bars.
- Each study has "How this is calculated, and its limits". The assumptions follow the first study.
- A study that could not be calculated is one line that says why.

## Files

New: `src/lib/sonar/scenario/` (14 files), `src/lib/sonar/signals/` (2), `src/lib/sonar/engine/sensitivity-panel.js`,
`src/lib/sonar/presentation/forward-components.js`, `src/lib/sonar/portfolio/macro-cache.js`,
`src/lib/disclosures/government-revenue.js`, `docs/security/sql/11_…` and `12_…`, `scripts/check-sonar-scenario.mjs`.

Changed: the engine, the question reader (`semantic/resolve-intent.js`), the model count (`model-ledger.js`), licences
(`entitlement-scope.js`, `licence-server.js`), the portfolio stress test, stored access, the answer components, and the
ingestion jobs for fundamentals and disclosures.

## Remaining data dependencies

- Company guidance is not stored in a form that can be calculated with, so no method claims to use it.
- Debt by maturity and each company's own interest rate are not read. Interest figures use a stated round rate.
- Past analyst estimates and prices of companies that stopped trading are not kept. Both block signal studies.
- Older contract records lack a publication date.

## Remaining capability limitations

- A question is read by rules. Unusual wording can miss the right method.
- One company at a time. A comparison of two reverse valuations is not built.
- Sales by product, tax changes and acquisitions with their own earnings are not modelled in the scenarios.
- Refinancing needs both the old and the new rate, and comparing the two is not built. The answer says so.
- The price at the end of a scenario is not brought back to today's money and leaves out dividends.
- Sensitivities describe one past window of two years and show no cause.

## Found on the way, not changed

- The 13F job never reaches its completeness check for the 2026 quarters, because a filing with no holdings keeps one
  item open. It affects the Titans snapshot.
- The politician returns job has failed since November 22.

## Outstanding decisions for the owner

1. Finish SQL 7 (corrected Part A, the list again, then the tables left), then run SQL 11 and SQL 12.
2. Spending limits for model calls. None is set.
3. Whether testers may use a model to read questions. It costs money and stays off.
4. Which datasets council licences include. None is entered.
5. Whether a public link may show paid data. Today it may not.

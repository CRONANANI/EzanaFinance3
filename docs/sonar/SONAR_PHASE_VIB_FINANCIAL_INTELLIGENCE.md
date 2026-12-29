# Sonar Phase VI-B: production completion, financial modelling and data reliability

December 28, 2026. Code is on `main`. **The rest of SQL 7 and five more database changes have not run on production** (section 1), and
what depends on them says so in the product until they do.

## 1. SQL on production

| File                        | State                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| SQL 7, Part A (corrected)   | **Run** December 29, about 01:55 UTC. Checked: all 29 functions match the file. Public research links work again   |
| SQL 7, Part B, step 2       | **5 of 10 runs done.** 125 of 243 tables ask for the second sign-in step, 118 do not. The sixth approval timed out |
| SQL 11, model request count | Strengthened and tested locally (33 checks). **Not run**                                                           |
| SQL 12, licence renewal     | Tested locally. **Not run.** Grants nothing                                                                        |
| SQL 14, politician returns  | New. Tested locally. **Not run**                                                                                   |
| SQL 15, 13F filing states   | New. Tested locally. **Not run**                                                                                   |
| SQL 16, company outlook     | New. Tested locally. **Not run**                                                                                   |

Every statement goes through an approval in the Supabase tool. Three approvals timed out, and the tool then asks to wait for the
owner. Nothing was sent another way.

SQL 11 now also refuses an older attempt of a run that a newer one took over, gives earlier submissions a state from what is
stored about them (never a guess), checks the limits again at the moment of sending, records an unpriced model as unknown and not
as an assumed cost, starts the lease when the request leaves, and closes an interrupted run whose answer was stored without
running it again.

## 2. What was broken, and why

**13F completeness.** Filings with no holdings were never marked read. They were read again on every run, took places in the queue,
and kept the unread count above zero, so the completeness check never started. Each filing now has a state (`pending`, `holdings`,
`empty`, `notice`, `retry`, `failed`) and a reason. Only waiting ones are read again, later each time, at most six times. A quarter
counts eligible, processed, valid empty, pending, failed and excluded filings, and is complete only when pending and failed are at
most 2%. The institutional page shows how many filings were read. Sonar holds back a change between two quarters when either is
incomplete.

**Politician returns.** The column for the trade id was a number and the ids are not, so every write has failed since the table was
made. SQL 14 changes the type. The job now uses only split-adjusted closes, invents no price, keeps transaction and disclosure
dates apart, compares each trade with the market over the same days, writes in batches of 200 and removes old figures only after the
new ones are saved. The page states the method: estimates from disclosed ranges, first bought first sold, not what a member earned.

**Politician performance.** The supplier stopped serving its trade list without a ticker, so the weekly job got nothing. It reads
Ezana's own disclosed trades now.

**Uses of cash.** The two loads for acquisitions, capitalized software, financing cash flow, dividends and buybacks **had never
run**: they were set to minutes 20 and 50, and the dispatcher looks only at minute 0 every three hours. Phase VI reported them as
scheduled, which was wrong. Fixed, and a test now refuses any job that is never due.

**Capitol notifications, not changed.** `notifications/generate-capitol` reads the same withdrawn list, so it sends nothing. Fixing
it would start sending notifications to people again, so it waits for a decision.

## 3. Backfill progress

Not read: it needs the database. What is known from the code and logs: the cash loads start from zero; the 2026 and 2025 13F quarters
continue once this release is live and are counted correctly once SQL 15 runs. No load is reported complete.

## 4. Dataset readiness

`src/lib/sonar/readiness/`: 13 datasets, one contract each, using the job records Ezana already keeps. Nine states: available and
current, available and late, partly loaded, earlier periods loading, not everyone has reported, source not answering, not available
for that period, not in the plan, not collected. A check that could not be made is "not checked" and is never taken for current.

- A job that ran is recorded apart from the state. A dataset whose job succeeds and whose newest record is old is late.
- The engine reads the state of each dataset a question uses, adds what is not current to the answer's limits, shows it as a
  component and stores ids and states with the run.
- Changes over time wait for both periods. What one period supports is still said.

## 5. Point in time

Whether a past day could be rebuilt from what was public then. This is about the data, not about whether a study would find anything.
Nothing was promoted.

| Dataset              | Today  | Main gap                                                     |
| -------------------- | ------ | ------------------------------------------------------------ |
| Congressional trades | Yes    | Which record an amendment replaces is not marked             |
| Company events (8-K) | Yes    | The hour a filing was accepted                               |
| Export control rules | Yes    | Which companies a rule reaches                               |
| Management guidance  | Yes    | Nothing before collection began                              |
| 13F                  | Partly | Complete quarters before 2026, splits by date, CUSIP history |
| Contracts            | Partly | The day each older award became public, dated ownership      |
| Lobbying             | Partly | A dated link from client to listed parent                    |
| Search interest      | Partly | The company list was chosen from companies known today       |
| Prices               | Partly | Delisted companies                                           |
| Segments and debt    | Partly | Reports before collection began                              |
| Financial statements | No     | Filing date and first reported value are not stored          |
| Uses of cash         | No     | The same                                                     |
| Economic series      | No     | Release dates and first published values                     |

## 6. New research methods

All are chosen by rule from the question, for any listed company, and use the shared study, evidence and component formats.

| Method                | What it does                                                                                                                                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Management guidance   | Reads ranges, points, growth and margins from results releases, with the sentence, period, basis and date. Raised, lowered, narrowed and reaffirmed come from the company's own earlier figure. Adjusted figures are never set beside reported ones. Feeds the earnings scenarios ahead of analysts' estimates |
| Debt and refinancing  | The filed repayment schedule. Refinancing reprices only what falls due, year by year. The new rate is the reader's or an illustration, never taken from Treasuries. An untagged year is missing, not zero                                                                                                      |
| Segments              | Revenue, growth, income and margin from one report, with a corporate line that reconciles to the total. One segment can change while the rest is held                                                                                                                                                          |
| Several companies     | One set of assumptions, company-specific ones labelled, three companies in a standard run and five in a deep one. Gaps are named. No ranking                                                                                                                                                                   |
| Price then and return | Future price, its value today, price return, yearly return and total return are separate figures. Total return only with a dividend assumption                                                                                                                                                                 |
| Factor stress         | Adds joint links to the market, rates, the dollar, oil and expected inflation, measured in one regression so nothing is counted twice. Shown beside the existing method, where the most specific shock wins                                                                                                    |
| Sensitivity windows   | Six months and one, two, three and five years, each with standard error, 95% interval, R² and days, and a verdict: steady, shifting, reversed or unclear                                                                                                                                                       |

**Coverage.** The filing ingest covers the companies whose disclosures are read already (the industry registry, their customers and
large federal contractors). Any other company is read when asked, from its last four results releases and two reports. The readers
were tested on texts in the shape filings use. **They have not been run on live filings**: this workspace cannot reach sec.gov, so
real coverage is not known.

## 7. Limits on access

Guidance, segments and debt carry the SEC filings dataset, also inside a scenario that used them. A plan without it gets none of
them, in a new answer or a stored one. Private and council scopes are unchanged.

## 8. Planning

Rules choose the new methods. Model-assisted reading (Stage C) stays off. The questions in the tests were written with the rules, so
passing them does not show how well unfamiliar wording is understood.

## 9. What is still limited

- Guidance given only on a call or in slides is not read. Tables where the figure and its label are in separate cells can be missed.
- Many companies tag no average borrowing rate or fixed and floating split. Then the rate is last year's interest over debt, and says so.
- Segment history is one report long. A mapping between old and new segments is not attempted.
- The factor stress uses past links. They are not causes.
- In a question about why a price moved, a raised or lowered outlook inside the move is one tested explanation. It is timing, and not proof.

## 10. Decisions for the owner

1. Approve the remaining database work: five runs of SQL 7, then SQL 11, 12, 14, 15 and 16.
2. Spending limits, and whether testers may use Stage C.
3. Which datasets a council licence includes. No licence was granted.
4. Whether figures from paid sources may appear in public links.
5. Whether to repair the Capitol notifications.

## 11. Files

- **Readers and storage:** `src/lib/filings/`, `api/cron/ingest-company-outlook`, `docs/security/sql/14` to `16`
- **Methods:** `src/lib/sonar/scenario/{guided,debt,segments,compare,returns,factor-stress}.js`; changed: `sensitivity`, `ask`, `run`, `earnings`, `assumptions`
- **Readiness:** `src/lib/sonar/readiness/`
- **Engine:** `engine/{filing-panels,compare-panels,sensitivity-panel,engine}.js`, `reasoning/assess.js`
- **Jobs:** `sec/13f-backfill.js`, `ingest-sec-holdings`, `sec-13f-backfill`, `politicians/realized-returns*.js`, `compute-performance.js`, `cron/dispatch-registry.js`
- **Tests:** `check-filing-facts`, `check-filing-states`, `check-sonar-scenario`, `check-sonar-model-usage`, `check-sonar-engine`, `check-cron-dispatch`

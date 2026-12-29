# Sonar Phase VII: links between datasets

December 29, 2026. Sonar can now take a question that joins datasets, state how one could affect the other, place each record by
what it says about that, and stop at the conclusion the records allow.

## 1. Where things stand

| Kind                               | State                                                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Implemented code                   | Everything in sections 4 to 9                                                                              |
| Deployed production infrastructure | SQL 7, 11, 12, 14, 15, 16, 17 and 18                                                                       |
| Populated datasets                 | Politician returns, acquisitions and software costs. The rest is still loading (section 3)                 |
| Descriptive research               | Seven links between datasets                                                                               |
| Historical research                | Sensitivity to rates, the dollar, oil and inflation. Returns after disclosed trades, one company at a time |
| Exploratory relationships          | Three registered studies that cannot run yet, each with what stops it                                      |
| Validated predictive capabilities  | **None**                                                                                                   |

## 2. Database

Read from production on December 29, about 04:15 UTC.

| File                          | State                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| SQL 7, Part B, step 2         | Finished in 10 runs. No table is left, and every value of its check is as expected                            |
| SQL 11, 12, 14, 15, 16        | In place. The owner ran them in the Supabase editor, and the columns, functions and tables were checked after |
| SQL 13, emailed sign-in codes | Belongs to the sign-in work, not to Sonar. Not run, and waiting for the owner there                           |
| SQL 17, first reported values | In place. The owner ran it, and its check passed                                                              |
| SQL 18, 13F significance      | In place. The owner ran it, and its check passed                                                              |

## 3. Ingestion

Read on December 29, about 04:15 UTC.

| Data                            | What had stopped it                  | Progress                                                                   |
| ------------------------------- | ------------------------------------ | -------------------------------------------------------------------------- |
| Politician returns              | An id that did not fit its column    | **Loaded.** 219 members and 16,195 closed trades                           |
| Acquisitions and software costs | Scheduled at minutes that never came | **Loaded.** 38 of 38 parts, 12,844 figures                                 |
| Financing, dividends, buybacks  | The same                             | Not started on record. Every 6 hours                                       |
| Politician performance          | A list the supplier withdrew         | Empty. Weekly, Mondays                                                     |
| 13F quarters of 2026 and 2025   | Empty filings that blocked the check | Finding filings: 1,190 of 1,662 managers looked up. No quarter is complete |
| Guidance, debt and segments     | No tables                            | Empty. The last run came before SQL 16. Next at 09:00 UTC                  |
| Results as first reported       | Did not exist                        | Empty. First run at 06:00 UTC                                              |

**Scheduling.** A test plays every dispatched job through a year of the dispatcher's own runs and fails for one that can never be
due. It also checks that every scheduled path has a route and a date that exists. No other broken job was found.

**13F.** A quarter now also says how many of last quarter's managers were read, what share of its reported value they held, and
which of the largest are missing (SQL 18). A quarter missing managers with more than 3% of that value is not called whole, however
many filings were read. The share is an estimate: a manager may have closed. It is ignored while the quarter before is itself less than
half loaded, as it is for June 2026, where only 76 managers are on file for March.

**Capitol notifications.** Rebuilt on Ezana's own records. Only trades disclosed in the last five days and stored in the last three
count, so a backfill sends nothing. They go only to people who follow the ticker and kept the notification on. **Delivery is off**
until `CAPITOL_NOTIFICATIONS=on` is set. While off, a run counts what it would send and claims nothing.

## 4. Dataset readiness

19 datasets. New: results as first reported, insider trades, federal rules, sanctions, prediction markets, and names over time. Each
now answers three questions apart: can it describe today, can it show how things moved together, and can a past day be rebuilt as it
was known. `GET /api/admin/sonar/readiness` gives the whole list with the studies each blocks. Administrators only.

## 5. Companies over time

`src/lib/sonar/entities/timeline.js` ties a record to a company only on dates its link covers. A subsidiary bought in 2024 does not
bring its 2020 contracts. A similar name never joins a record, and an unmatched one stays unmatched. Former names and their dates come
from the SEC register, and changes of registrant from reviewed filings. For awards, an answer says how many were made to the company
under a name it used that day.

**Not known:** when most subsidiaries were bought or sold. The table for it has no reviewed rows.

## 6. The links

`src/lib/sonar/cross/themes.js`. Each has its mechanism, primary, supporting and contrary evidence, dates, matching, other
explanations, confounders, datasets and limits. It uses the existing capabilities, calculations, planner, checks and storage.

| Link                                  | What it can say                                                                                                | What it will not say                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Government spending and results       | Share of revenue the company states, commitments by year beside later growth, a cut worked on the stated share | That a commitment is revenue, or a ceiling a commitment               |
| Rules, lobbying and exposure          | Proposed and final rules with both dates, in areas the company lobbies on, and what its own filing says        | That it influenced a rule, or that a rule applies to it               |
| Disclosed trades and company events   | Returns against the market from the first session after a disclosure, for 5 and 21 sessions                    | That anyone knew anything, or what a member earned                    |
| Institutional positions and results   | The same managers in two quarters beside growth and price                                                      | That quarter-end positions are trades                                 |
| Countries, trade rules and exposure   | Revenue by region as filed, rules, and company revenue if one region fell                                      | That selling in a country is being sanctioned, or where factories are |
| Public attention and sales            | Page views and sales by quarter, each against a year before                                                    | That attention is purchases                                           |
| Company events and prediction markets | What a filing confirms, what is announced, and what is only priced by a market                                 | That a price is an established probability                            |

**Evidence.** Each record is one of: directly supports, indirectly supports, points the other way, shows exposure, came first, moved
together, another explanation, background, too little to tell, not available. Fixed rules give the conclusion. Exposure alone is never
called an effect. Two records from one filing are one. There is no score, and the number of records is never a reason.

**Planning.** A link is chosen from the capabilities a question was read to need, with a second side or words that ask how things
relate. Two of the seven (attention, prediction markets) are still recognised by their names, because no capability describes them
yet. Stage C is off. No paid model evaluation was run.

## 7. Point in time

- `company_fact_versions` keeps each figure as first reported and each later change, as amended or restated, with its filing date. It
  loads from the SEC's free company files once SQL 17 runs. A study can then ask what was known on a day.
- The time the SEC accepted a filing is now read with company events. No study uses it yet.
- **Not improved:** amendments to congressional disclosures, publication dates of older awards, and first published economic figures.
  None of them is stored by a source in use today.

## 8. Studies and statistics

`src/lib/sonar/signals/studies.js` holds seven studies with hypothesis, mechanism, universe, lag, method, coverage and limits. Four
describe and run in answers. Three are exploratory and are held back:

| Study                                 | What stops it                                |
| ------------------------------------- | -------------------------------------------- |
| Returns after all disclosed purchases | No prices for companies that stopped trading |
| Returns after large awards            | No publication dates for older awards        |
| Positions before results              | Too few complete quarters                    |

New methods: returns after an event, moving correlation, lagged relationships with every lag counted, rank correlation across
companies, and a test between two stretches of time that share no day. The lagged and cross-company methods are tested and not used in
an answer yet, because no dataset supports them.

**Existing methods.** Guidance in another unit or currency is no longer read as a revision. A disclosed borrowing rate is labelled
apart from one estimated from interest. The factor stress leaves out a link whose sign differs between halves of its window, and no
longer claims that one regression ends double counting. A sensitivity is called changed only where the last year differs from the
years before it by more than their errors allow.

## 9. On the page

A link shows its steps, each record with what it says, other explanations and what would settle it. Where three or more records have
dates, a list shows when each could be known. Sensitivity answers can draw the moving correlation. All are shared by the widget, the
sidebar, the full page and saved research. Scatter plots were not added: no pair of datasets has enough matching points yet.

A plan without a dataset gets no link that rests on it, in a new answer or a saved one.

## 10. Remaining limits

- One company at a time. Industries and portfolios are not joined across datasets yet.
- Consumer credit and employment are background only. They are not tied to a company's own customers.
- Customers and suppliers are not dated.
- How many trades it takes to say anything is 30 separate days, which few companies have.
- The filing readers from Phase VI-B have not been checked against live filings.

## 11. Decisions for the owner

1. Whether SQL 13, emailed sign-in codes, should run. It belongs to the sign-in work.
2. Whether Capitol notifications may be sent.
3. Spending limits, and whether testers may use Stage C.
4. Which datasets a council licence includes.
5. Whether figures from paid sources may appear in public links.

## 12. Files

- **Links:** `src/lib/sonar/cross/`, `engine/cross-panels.js`, `entities/timeline.js`
- **Studies:** `signals/studies.js`, `cross/stats.js`, `cross/disclosures.js`, `cross/attention.js`
- **Readiness:** `readiness/{contracts,state,server}.js`, `api/admin/sonar/readiness`
- **Data:** `lib/sec/fact-versions.js`, `api/cron/ingest-fact-versions`, `api/cron/sec-13f-backfill`, `docs/security/sql/17` and `18`
- **Notifications:** `lib/notifications/capitol-trades.js`, `api/notifications/generate-capitol`
- **Scheduling:** `lib/cron/dispatch.js`, `dispatch-registry.js`
- **Changed:** `scenario/{ask,run,sensitivity,factor-stress,debt,guided}.js`, `capabilities/research-capabilities.js`, `presentation/`, `AnswerParts.jsx`
- **Tests:** `check-sonar-cross`, `check-cron-dispatch`, `check-sonar-engine`

# Sonar research integration and data reliability

Dec 31 2026. One report for one piece of work. It says what is in the code. How each job and dataset stands in production is kept out of this public repository and is reported to the owner. "Tested" means covered by automated tests on synthetic data. No written answer was evaluated and no accuracy figure is claimed.

## A. Summary

- Six ingestion jobs were repaired, and jobs that lack a key now say so.
- Every dataset has a health state for the people who run it, beside the readiness a reader sees.
- Two new research sources: consumer spending, and bills with committee meetings.
- Four new executable links between datasets, and one extended: insiders, executive pay, large holders, funds, and store sales. A crowd forecast and a market on one event are set side by side.
- A portfolio can be asked whether insiders of its companies bought.
- Periods that sound alike are told apart.
- Main limits: several links have little history to work on, and six proposed links are deferred (section G).

## B. Ingestion repairs

| Job                                    | Cause                                                                                                       | Now                                                                                                                                                                                           |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company outlook                        | One figure given for "GAAP and non-GAAP" produced a third basis, which the table rightly refuses            | Such a row is kept with its sentence, has no basis and is not used. A refused row is reported and the rest of the filing is saved. If every row is refused, the filing is read again next run |
| Echo search index                      | A column of an earlier migration was missing                                                                | Column added. An article is indexed again only when its text changes. Unpublished articles lose their index                                                                                   |
| OFAC notices                           | The listing page is now filled in by the browser                                                            | Notices are read from their own dated pages, back from the newest stored, with a check that a known notice still reads                                                                        |
| Semiconductor awards                   | Tables were never created, and loans were asked for with an award's field names                             | Tables added. Loans have their own fields, and one kind of award that fails does not lose the other                                                                                           |
| Fund holdings                          | A failed request was taken for "no filing", and such a fund was never tried again                           | It is an error and is retried. Stored holdings stay in use with their date                                                                                                                    |
| Bills and meetings                     | The lists of Congress.gov name records without saying what they are about                                   | The page of each bill and meeting is read, within the same request limit                                                                                                                      |
| Economic series, snapshots, one market | One source that refused marked a whole run failed, a failed page was not named, and rate limits ended a run | Partial runs are partial, name what failed, and wait as asked                                                                                                                                 |
| Patents, House mirror                  | A key is missing                                                                                            | Reported as waiting for a key, not as a failure                                                                                                                                               |
| `index-polymarket`                     | Replaced by `index-prediction-markets`                                                                      | Listed as retired. Not restored                                                                                                                                                               |

## C. SQL

- `20261231150000_echo_index_columns.sql`: two nullable columns.
- `20261231150100_chips_awards.sql`: five tables, private (row security on, no grants to a browser), and nullable columns on three.

Both are additive and can run twice. No constraint was removed or loosened. `20261024140000_industry_data_ingest.sql` should not be run: it defines the run log in another shape than the one in use.

## D. Dataset readiness

- `readiness/contracts.js`: 32 contracts, five of them new. Each has its table, newest day, allowed delay, jobs, gate and whether a past day can be rebuilt.
- `readiness/state.js`: what a reader can rely on. Unchanged.
- `readiness/health.js` (new): healthy, late by design, partly read, stale, failing, waiting for a key, nothing stored, preview, retired. With the last attempt, success and failure, and three separate days: observed, stored, published.
- Shown in the "Research data" table of the existing learning page for administrators. No new page.

Live figures by dataset are in the owner's copy.

## E. Fund holdings

Earlier reports of missing funds were a status error, not missing filings. Weights come from each fund's last public report, up to two months old when published. Constituents are tied to tickers through a security table; one that is not in it stays in the total as unmapped. Only the funds tracked are covered, so indirect exposure through other funds is not known and answers say so.

## F. What research can read

- New: `consumer_spending` (Census retail sales by kind of store; household credit, saving and income from the Federal Reserve once first loaded) and `legislation` (recently updated bills, not every bill; meetings with a title).
- Improved: insider trades state how far back the forms go; officers and directors "selling their shares" is understood without the word insider.
- Whale Moves stays a separate reading and is not evidence beside insider or holdings records, because it is made from the same filings.
- Not connected: semiconductor awards and patents until they hold rows, night lights (empty), and preview pages.

## G. Links between datasets

All follow the same path: question, plan, read behind the plan's gate, company match, dates, calculation, findings with their relation, then table and finding list on page and assistant.

| Link                                        | Records                                              | Match and dates                                                                | Calculation                                                                                         | Least evidence                                                                                     | Never says                            |
| ------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Insiders, events, results (`cross_insider`) | Form 4, 8-K, results, guidance, congressional trades | Issuer ticker. From the first session after a form was filed                   | Bought and sold, people, return less the market at 5 and 21 sessions, days near a member's purchase | A test needs 30 separate days. Three buyers within 30 days are an indirect sign. A sale is context | What an insider knew or meant         |
| Pay and results (`cross_pay`)               | Pay-versus-performance tables, results               | Ticker and fiscal year                                                         | Pay by year beside net income, return and peers; years that moved the same way                      | Four yearly changes                                                                                | Why a board set an amount             |
| Large holders (`cross_activist`)            | Schedule 13D and 13G, 8-K, prices                    | Ticker on the filing. What followed counts from the filing day, for a year     | Share held, filings after it, return less the market since                                          | A filing                                                                                           | That a holder brought something about |
| Funds (`cross_funds`)                       | N-PORT                                               | Security identifier                                                            | Weight times an assumed move                                                                        | A weight; at 1% or more it is exposure                                                             | That a fund judged the company        |
| Consumers (`cross_consumer`, extended)      | Page views, Census sales by kind of store, results   | SEC industry code to kind of store. Three months nearest the company's quarter | Growth on a year before, both sides; correlation with its range                                     | Eight quarters for a correlation                                                                   | That it took customers from others    |
| Crowd and market                            | Play-money forecasts, prediction markets             | Words of both questions, the same numbers, closing days within 45 days         | Points apart                                                                                        | A close match, or nothing is shown                                                                 | Which one is right                    |

Gates: `insider-buys`, `sec-filings`, `congress`, `prediction-markets`; retail sales are public statistics. A result keeps the gate of every record in it. The links for contracts, rules, congressional trades, institutions, countries and events were kept as they were.

Deferred, with what is missing:

- **Shipping to a company:** no record of which company depends on which route.
- **Property loans to a bank:** a bank's own commercial property loans are not stored.
- **Conflict to a company:** revenue by region is for wide regions, and sites and suppliers by country are not stored.
- **Semiconductor awards to a company:** no awards stored yet, and a recipient has to be confirmed as a company first.
- **A bill or a rule to a company:** only a company's own filing says that one applies. Rules stay context.
- **Pay and dilution, or pay and goals:** share awards by year and the board's goals are not stored.

## H. Methods

- Reused: event returns from the first session after publication, correlation with its range, look-through weights, figure contracts, fixed rules for conclusions.
- New: agreement among insiders, yearly return out of a cumulative table, pay direction, store sales aligned to a company's quarter.
- One trade on two forms is one trade. One filing is one observation. Two chief executives in a year: the larger pay is shown and said to be so.
- Prices are adjusted for splits and leave out dividends. Store sales and revenue are before inflation.

## I. Questions and periods

- New concepts are recognised by meaning: insiders (also "directors selling shares", never "insider trading" as an offence and never a buyback), pay, large holders, funds, consumers, bills.
- Periods: trading sessions and calendar days, this week and the week that ended, this month, quarter and year so far, the previous full month and quarter, a date, a trailing length. The question wins over the conversation, that over the page, and that over the default.
- The price source for companies has only trailing lengths. "Last week" there is answered with the past week, and is called that.
- How well questions are read was not measured again.

## J. Portfolio

- "Have insiders at companies I own bought?" reads the holdings, counts each trade once, shows purchases first with the weight of each holding, and says since when the forms were read.
- Periods that have ended are measured to their own last day, for the account and its benchmark.
- History is still rebuilt from recorded trades where they explain today's holdings. Where an account gives no trades, no past return is shown for it.

## K. Presentation

No new design. The links use the existing finding list and tables in page and assistant. Share-of-total charts, bars and donuts, stay supported. Saved answers are not changed.

## L. Learning

Seven kinds of weakness were added: dataset not here, evidence too old, one record counted twice, exposure without support, size not said, a right figure that misleads, and context carried over by mistake. None publishes anything. Reading by a model (Stage C) and paid evaluation are off, and were not run.

## M. Access

New sources carry a gate or are public statistics. Evidence from earlier research follows the same plan rules as a source read now. Panels name their source, which decides what a plan and a public link may show. Nothing private enters shared memory. No permission was widened.

## N. Cost

No paid service, model call or schedule was added. Six free series join an existing daily job.

## O. Rules for later work

`CLAUDE.md`, "Datasets and research relationships", and `.claude/skills/sonar-analysts/SKILL.md`, "Adding a dataset or a link between datasets". No new skill file.

## P. Files and checks

`cross/{themes,observations,study,people,retail}.js`, `engine/{cross-panels,live-datasets,sources-live}.js`, `readiness/health.js`, `portfolio/{period,shared}.js`. Tests: `scripts/check-sonar-research-integration.mjs` with the existing suites. Release: the checks of `main`.

## Q. Open to the owner

Keys for the patents and House mirror jobs, and the decisions listed in the owner's copy.

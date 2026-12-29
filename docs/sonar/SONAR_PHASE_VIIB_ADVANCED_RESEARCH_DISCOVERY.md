# Sonar Phase VII-B: groups of companies, shared exposures and what to look into next

December 29, 2026. Sonar can now answer about a group of companies: compare them, describe an industry, find what several of them
depend on, show where figures moved apart, and name what is worth looking into next. A portfolio question can do the same for the
reader's holdings.

## 1. Where things stand

| Kind                    | State                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------- |
| Implemented code        | Sections 4 to 12                                                                                         |
| Deployed infrastructure | Kept in the private notes                                                                                |
| Populated datasets      | Kept in the private notes                                                                                |
| Supported research      | Comparison, industry and sector figures, divergence, shared dependencies, discovery, portfolio exposures |
| Exploratory only        | One rank correlation across companies, for one year                                                      |
| Validated predictive    | **None**                                                                                                 |

## 2. Database

`docs/security/sql/19_RESEARCH_UNIVERSES.md`, after SQL 17. Which files have run is kept in the private notes.

## 3. Ingestion

Progress is read from `GET /api/admin/sonar/readiness` and kept in the private notes. Two jobs changed: a filing listed twice on one
page is written once, and one 13F filing that cannot be fetched no longer marks a whole run as failed.

## 4. Research universes

`src/lib/sonar/universe/contract.js`, `ask.js`, `read.js`. A universe states its rule, source, day, owner and what was cut.

| Universe                           | Who is in it                                                     |
| ---------------------------------- | ---------------------------------------------------------------- |
| Named companies                    | The ones in the question. 6 in a standard run, 10 in a deep one  |
| Watchlist                          | The signed-in reader's own lists                                 |
| Council holdings, council coverage | The council the request was verified for                         |
| Federal contractors                | Companies with money committed in the last complete federal year |
| Industry                           | 27 industries, by the SEC code a company files under             |
| Sector                             | Ezana's sector table                                             |

- A group is read up to 120 companies, or 240 in a deep run, the largest first. The answer says how many there are and how many were
  read.
- Membership is today's. It is never used for a claim about the past market.
- Private lists are never put in a shared cache. An answer about one is private.
- One query reads many companies. An industry costs a handful of reads, no market data request and no model call.

## 5. Comparing companies

Eleven measures, each one equation on the newest fiscal year beside the year before: growth, margins, capital spending, free cash flow,
federal commitments, shares held by the same managers, and congressional trades. A figure a company did not file is empty, never
zero. A split is not read as buying.

| Theme from Phase VII                | For several companies                                                   |
| ----------------------------------- | ----------------------------------------------------------------------- |
| Procurement and results             | Yes                                                                     |
| Institutional positions and results | Yes, for up to 40 companies at once                                     |
| Congressional disclosures           | Counts only                                                             |
| Rules and exposure                  | Yes, where a company's own filing says so                               |
| Countries                           | Yes, where the annual report tags a country with 10% of revenue or more |
| Attention and sales                 | One company at a time                                                   |
| Events and prediction markets       | One company at a time                                                   |

## 6. Industries and sectors

Two answers, because they differ: the middle company, where each counts once, and all of them added together, where large ones lead.
Ratios are never averaged. Each line says how many companies it rests on. With fewer than five there is no group figure. With under half of
the group, the answer speaks of those companies and not of the industry. Nothing is weighted by market value, because none is stored
for a group.

An order is given only for one stated figure. Companies with under $50 million of revenue are left out of a growth order and counted.

## 7. Portfolio exposures

`portfolio/exposures.js`. Four figures that never stand for one another: what is held in companies tied to an exposure, the reported part
of their revenue by weight, the past link with a rate or a price if the question asks for one, and a what-if on sales. A company in several exposures is counted once in
the total. Funds, shorts and holdings with nothing on file are named. It is never called an expected loss. Existing stress tests still give the
effect on prices.

**Not covered:** commodity inputs, refinancing, AI spending and suppliers. No record ties them to each holding.

## 8. Shared dependencies

`universe/dependencies.js`. A dependency needs a record for every company in it: money from one agency worth at least 5% of revenue, or
the same customer, market or export rule in its own filing. An industry label is never one. "Distributors" and "Customer A" name nobody, so
companies that use those words share nothing. Groups overlap and are not added up.

## 9. Divergence and materiality

Five pairs, each with its own stated line: sales and margin, profit and cash, capital spending and cash, federal commitments and sales, and
manager positions and sales. Gross margin narrows the first one down. The rest stay unexplained, with what could explain them.
**Not covered for groups:** share price and valuation (no stored prices for most companies) and guidance.

`universe/materiality.js` sets an amount against a named measure and says what is missing without one. Only one basis has a line: 10% of
revenue, the level at which US accounting rules make a company disclose a customer.

## 10. Research discovery

`universe/discovery.js`. A finding is a comparison that crossed a line set beforehand, never a record that is only recent. Each has the
company, evidence, mechanism, period, basis, what speaks against it, what is missing and the next question. There is no score. The next
question is only offered: nothing more is read until the reader asks it.

## 11. Studies, dates and learning

- **Studies.** `signals/execution.js` runs eight kinds of study from a plan that is fixed first. Every planned test is reported and counted.
  Today's list of companies cannot be used to test the past. One study runs in answers: whether two figures go together across companies.
- **Changed figures.** A later value is `amended`, `split` or `revised`. `restated` is left for a person who has read why. A rounded
  repeat is not a change. The time of acceptance is kept for recent filings.
- **Economic figures.** ALFRED is the archive of FRED and uses the same key, so `fredVintages` can read each value with the days it was
  current. No answer uses it yet, and it has not been run against the live archive.
- **Companies over time.** Named customers are tied from the day a filing said so. A closed purchase or sale is kept as unresolved, because
  the SEC list does not say of what.
- **Filings.** The report reader now also takes customers with a share of revenue, revenue by country, and prices paid for businesses.
- **Outcome records.** Each run leaves ids, states and counts. No question, answer, company or list. It stays telemetry unless the run was
  personal and public, and even then a person has to approve a lesson.

| Gap in past data                         | What was found                                              |
| ---------------------------------------- | ----------------------------------------------------------- |
| Prices of companies that stopped trading | No source in use has them                                   |
| Old security identifiers                 | Not stored                                                  |
| Amended congressional disclosures        | Stored as new records. Which one they replace is not stated |
| Publication dates of older awards        | Not stored                                                  |
| Dates subsidiaries were bought           | No reviewed rows                                            |
| First published economic figures         | Can be read from ALFRED                                     |

Studies that need the first five stay blocked.

## 12. On the page and in the plan

Group answers use the table, record and coverage components that exist, in the widget, sidebar, full page and saved research. The
portfolio answer has one new table. Consumer attention and prediction markets are now capabilities recognised by meaning. They have no
description for the embedding match, because that changes how every question is compared and needs a new calibration.

A plan without a dataset gets no study that rests on it, in a new answer or a saved one. Stage C is off. No paid evaluation was run, and
Capitol notifications stay off.

## 13. Remaining limits

- Yearly figures only. Quarters are not compared across a group.
- A company is in one industry, by the code it files under.
- Portfolio exposures do not look through funds.
- No relationship map is drawn. Records are listed instead.

## 14. Files

- **Groups:** `src/lib/sonar/universe/`, `engine/universe-panels.js`
- **Portfolio:** `portfolio/exposures.js`, and `answer`, `words`, `plan`, `scenarios`, `components`, `run-core`, `PortfolioAnswer.jsx`
- **Studies and learning:** `signals/execution.js`, `learning/outcome-record.js`, `learning/candidates.js`
- **Data:** `lib/sec/fact-versions.js`, `lib/filings/ixbrl-facts.js`, `lib/macro/vintages.js`, `lib/eyes/fred.js`, `docs/security/sql/19`
- **Jobs:** `ingest-fact-versions`, `ingest-sec-holdings`, `lib/lobbying/ingest-rows.js`
- **Connected in:** `scenario/{ask,run}.js`, `engine/engine.js`, `capabilities/research-capabilities.js`, `cross/themes.js`, `entities/timeline.js`
- **Tests:** `check-sonar-universe`, and new cases in `check-sonar-engine` and `check-sonar-portfolio`

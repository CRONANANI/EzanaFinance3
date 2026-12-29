# Sonar Phase V-B: production infrastructure, model-assisted reading and financial methods

December 28, 2026. No paid model request was made for this work. The widget's look was not changed.

## State of each part

| Part                                       | State                                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Count of model requests (SQL 9)            | Built and tested. **Running on production** since December 28, 2026, 16:14 UTC                       |
| Money and request limits                   | **Not set.** The amounts are the owner's                                                             |
| Reading questions with a model (Stage C)   | Built. **Off** by default in the code, and refused by the database                                   |
| Financial methods, dated leadership record | **On**                                                                                               |
| Council licences (SQL 10)                  | Resolver on. The table is on production, empty. No council has a licence, so nobody's access changed |
| Public links                               | Stricter check **on**. Links themselves do not open until SQL 7 has run (another workstream)         |
| Learning signals                           | **On**, as counts for a person to look at. No lesson was activated                                   |

## Decisions the owner has to make

1. **Spending limits.** Proposed values, with the measured cost behind them, are in
   `docs/security/sql/9_SONAR_MODEL_USAGE.md`. A standard answer cost $0.022 on average over 30 days.
2. **Stage C.** It stays off until limits exist and the owner turns it on. See "Stage C" for the steps.
3. **What a council licence includes.** The strategy is that a university pays and its students use Ezana
   for free, but there is no record of any licence. Until one is entered (SQL 10), a council member on the
   free plan sees less of a council report than the colleague who wrote it. The decision is which datasets a
   site licence and a pilot include. 13F and lobbying are the two that cost the reader most.
4. **Whether answers built on paid datasets may be published by link.** Today they may not.
5. **`SONAR_MODEL_LEDGER=required`** in Vercel, then redeploy. SQL 9 has run. From then on a missing count stops model
   requests.

## 1. Model accounting

Every request to a model provider goes through one function, `sendModelRequest` in
`src/lib/sonar/model-ledger.js`. That includes retries, second providers, attachment reading, query
rewriting, reranking and the health check, which were outside the count before.

- **Before sending** the database takes a lock, checks the off switch and every limit, and reserves the
  highest cost the request could have. Two copies of the app cannot both take the last place.
- **Each attempt counts.** An answer with a retry and a fallback is three attempts.
- **A model with no known price** has no cost recorded, which is not zero. Under a money limit it is refused.
- **A request that was sent and lost** keeps its reserved cost.
- **The same submission** runs once, even across copies of the app and across midnight.
- **Recovery** is to stop requests, never to drop the functions. If the tables are there and the functions
  are not, the app sends nothing.

This limits what Sonar sends. It is an estimate and not a guarantee of the provider's bill, so the
provider's own spending limit should be set too.

## 2. Stage C: reading a question with a model

Three settings have to agree before a request is sent: the database row for `intent`, its limits and the
limit for everything, and `SONAR_MODEL_INTENT` in Vercel (`off`, `shadow` or `active`).
`SONAR_MODEL_INTENT_ROLLOUT` keeps it to testers unless it says `everyone`. **Shadow is paid**: it sends the
request and only withholds the effect.

It is asked only when rules and meaning have not settled the question: they disagree, several readings are
close, Sonar would have asked the reader, nothing matched, the question depends on what was said before, or
its parts were not separated. On 275 questions written for earlier phases that is 6 questions. On a set
written to be hard it is 16 of 30. The reason is recorded in every mode, so its use can be estimated before
any money is spent.

## 3. Financial methods

| Topic                   | What changed                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Institutional ownership | Holdings are compared through managers present in both quarters. Microsoft from June to September 2026: reported shares rose 5.3% while the same managers held 4.5% fewer. Reported total, matched change, coverage and price effect are separate. A split or a changed security identifier stops the comparison |
| Government              | Contract obligations beside revenue are called scale. Dependence is stated only from revenue the company itself reports from government customers                                                                                                                                                                |
| Cash                    | Capital spending is compared with later revenue at one and two years. Free cash flow is also shown after stock pay, and beside buybacks, dividends, acquisitions and debt                                                                                                                                        |
| Valuation               | Price to earnings against its own history, free cash flow yield, and earnings growth needed at a stated multiple, always with the assumption written beside it                                                                                                                                                   |
| Price move              | Split into the change in earnings a share and the change in the multiple, using only results that were public on each date                                                                                                                                                                                       |
| Explanations            | Each says what is direct and what is indirect evidence, what it assumes, what is too small to count and what else would fit. "Supported" takes two different records, at least one direct, with nothing against it and nothing missing                                                                           |

**A mistake from Phase V, now fixed.** The one-year share return was read as a fraction where the data holds a
percentage, so a 12.5% rise could be written as 1,250% in the comparison of growth and price.

## 4. Who runs the company

An appointment filing shows that an appointment took effect. It does not show that the person is still
there. Sonar now says who was last confirmed and on what date, never that somebody "is" the chief executive.

- The post is followed through its filings: interim or permanent, start, end, successor.
- A later filing about the same appointment replaces the earlier one, which stays visible as replaced.
- The same person's later signature on an insider filing confirms the post on that day.
- Someone else signing with the title, a later filing or a news report is shown as a change to check.
- If the last person confirmed has left and no successor is on file, it says so.
- It says how far the company's officer filings were checked and how many could not be read.

## 5. Who may read council research

`src/lib/sonar/entitlement-scope.js` is the one place that answers this.

| Research                                       | Governed by                                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Personal, personal portfolio                   | The person's subscription                                                                                                 |
| Council, council portfolio, library, committee | The council's licence. With none on record, each member's own subscription, as before                                     |
| Imported from personal                         | Both: a dataset has to be in each. Sonar has no such import yet                                                           |
| Public link                                    | Prices, company financials, news and the free plan's datasets. Not 13F, lobbying, SEC event filings or prediction markets |

Membership and role are still checked first, on the server and by the database. A licence that is missing,
suspended, not started, expired or unreadable counts as none. One member's subscription never opens a
dataset for another. A licence covers the council's deep research as well, and no more than it includes.

## 6. Public links

A link is made only when all of these hold: the person is using Personal, the run is theirs, the database
confirms that it was made from public data, and **nothing in it rests on a dataset that a visitor could not
read**. A calculated finding counts as every dataset it was calculated from. Before this, the check used the
owner's own plan, so a subscriber could publish findings from a paid dataset. The refusal names the dataset.

Links end after 90 days and can be turned off at any time; both rules live in SQL 7. The page carries no name,
account or council.

## 7. Learning signals

Added to the counts at `/api/admin/sonar/learning`: questions with competing meanings, Sonar asking the reader
back, a capability that closed none of its parts, datasets it does not have, periods that did not match,
managers that could not be matched, a share of the wrong whole, second requests that found nothing, and filings
that were listed and not opened.

Only ids are counted, from personal runs on public data. No question, answer, company, person or council is
read. Fewer than five runs is not shown. A lesson still needs a person's review and approval.

## Outstanding

| Item                                                                                               | Why it matters                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company cash figures added in this phase (buybacks, dividends, acquisitions, capitalized software) | The nightly job collects them from now on. For earlier years the job has to be run twice with `?backfill=1`: once with `&metrics=acquisitions,capitalized_software` and once with `&metrics=financing_cash_flow,dividends_paid,buybacks` |
| Government revenue reported by companies                                                           | No stored disclosure names the government yet, so this comparison has nothing to show                                                                                                                                                    |
| 13F history                                                                                        | Three quarters are stored. A trend needs more                                                                                                                                                                                            |
| SQL 6, 7 and 8                                                                                     | Owned by another workstream. Not run here                                                                                                                                                                                                |
| The thirty definitions in `finance/terms.js`                                                       | Still need a person's review                                                                                                                                                                                                             |
| Officer names in Form 8-K                                                                          | Read by pattern. A name written unusually is listed as "not read" and never guessed                                                                                                                                                      |

## Tests

New: `test:sonar-model-usage`, `test:sonar-methods`, `test:sonar-entitlement-scope`. SQL 9 and SQL 10 are run
exactly as written on a local database, with the wrong people refused. The full suite (every script in `npm test`), lint, the branding checks and a production build pass.
After joining another change to the interface, the related tests, lint and the build were run again. After SQL 9 ran, the app's own role reserved a request, was refused the same one twice and was refused `intent`,
in a rehearsal that was undone. No provider was called.

## Files

- **Accounting:** `model-ledger.js`, `model-controls.js`, `llm-providers.js`, `model-routing.js`,
  `rag/query-rewrite.js`, `rag/rerank.js`, the attachment, health, research and admin model routes
- **Stage C:** `semantic/resolve-intent.js`, `semantic/model-intent.js`
- **Methods:** `finance/ownership-cohort.js`, `finance/earnings-base.js`, `finance/figure-contract.js`,
  `reasoning/*`, `engine/sources-memo.js`, `engine/sources-positioning.js`, `sec/concept-map.js`
- **Leadership:** `corporate/leadership.js`, `engine/sources-corporate.js`
- **Access:** `entitlement-scope.js`, `licence-server.js`, `saved-server.js`, `engine/access.js`,
  `presentation/stored-access.js`, the saved and council report routes
- **Learning:** `learning/candidates.js`, `engine/engine.js`
- **Database:** `docs/security/sql/9_SONAR_MODEL_USAGE.md`, `docs/security/sql/10_ORGANIZATION_LICENCES.md`

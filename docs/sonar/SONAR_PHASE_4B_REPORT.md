# Sonar Phase IV-B: question routing and research validation

December 27, 2026. Nothing about how Sonar looks changed in this phase. No model was called while building or testing it.

## In short

1. **The 90% target was not met.** On questions written after the code was frozen, Sonar chose the right method for **49 of 65** (75%) and then **36 of 50** (72%). Phase IV scored 34 of 52 (65%) on its own first attempts. The sets differ, so read this as a modest gain, not a trend.
2. **What works:** plain wording, two-part questions (9 of 10 on the two held-out sets), follow-ups (10 of 10), questions that name a dataset (6 of 6) and questions asked from a page (7 of 7).
3. **What does not:** indirect wording. "What set off the rally in Oracle?" and "Would a value investor touch Walmart today?" are not recognised. In 18 of the 30 misses Sonar fell back to its general research plan. That answer reads broad sources instead of the right ones first; it does not use a wrong method.
4. **Word rules have reached their limit.** After the first held-out set I widened the vocabulary, and the second set did not improve. A second stage that compares meaning is built and switched to record only. It needs real questions before it is allowed to decide.
5. **A follow-up now keeps its company.** Before this phase "Who would replace him?" reached the research engine with no company in it.
6. **A plan gate was missing.** Investment memos could show contract, lobbying and 13F records to a plan that does not include them. They no longer can.
7. **SQL 3 and SQL 4 are already live in production.** Nothing is waiting in the database.

## 1. Why the first attempts failed

The 18 Phase IV misses, read from the corrections made after each round:

| Cause                                                  | Misses | Example                                                                   |
| ------------------------------------------------------ | ------ | ------------------------------------------------------------------------- |
| Phrase patterns that needed the words in one order     | 7      | "How big a part of Booz Allen revenue is federal?"                        |
| A paraphrase with none of the listed words             | 4      | "Who takes over if the Berkshire Hathaway chief executive retires?"       |
| Wrong depth: a comparison or a cause not worded as one | 5      | a question about Pfizer trading "below fair value", read as a description |
| A second meaning won                                   | 2      | "lower the volatility of my holdings" read as rebalancing                 |

None failed on the company, an unsupported capability or a missing calculation. Two further faults were found by reading the code, not by a miss: the second half of a two-part question was dropped, and a follow-up lost its company.

## 2. Architecture

| Step               | Before                                   | Now                                                                                                             |
| ------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Read the question  | One pattern per method, first match wins | Words become ideas, and combinations of ideas about a subject become objectives (`semantic/research-intent.js`) |
| Several parts      | One method                               | One objective per clause, in the order asked                                                                    |
| Follow-up          | The words alone                          | The company and the question before (`semantic/conversation.js`)                                                |
| Nothing recognised | Silent general plan                      | The same plan, recorded as unread; a second stage records its suggestion                                        |
| Before running     | Sources chosen                           | The plan is compared with the question part by part (`engine/plan-check.js`)                                    |
| Not covered        | Often unsaid                             | A notice to the reader and an instruction to the writer                                                         |

The planners, retrieval, portfolio engine and answer format are the ones already in place.

## 3. The intent record

`semantic/intent-frame.js`, stored with each run: primary and secondary objectives, entities and their types, measures, time horizon, benchmark, comparison group, supposed events, depth, reader level, what was carried from the conversation, datasets asked for by name, ambiguity, and anything unsupported. An empty field means the question does not say. There is no confidence number, because none has been calibrated. The reader level field is empty: the server does not receive it with a question yet.

## 4. Two-part questions

Each part brings its own sources. A source needed twice is read once. The first part's evidence is protected when the limit on sources is reached. Portfolio answers add one line per further part, worded by the same code that would answer it alone. A part without evidence is named. Plan limits apply to every part.

## 5. The second stage

It runs only when the rules recognise nothing and the run is not quick. It uses the small embedding model Sonar already has, with cached results. There is no extra generative call and no per-call charge, and it can return only a known objective.

- **Today:** records only (`SONAR_SEMANTIC_ROUTING=shadow`, the default).
- **To judge it:** `npm run eval:sonar-routing -- --semantic` in an environment with the Supabase service key. I could not run this here, so its accuracy is unknown.
- **To use it:** `SONAR_SEMANTIC_ROUTING=on`, after that check.

## 6. Speed and model use

Reading and planning a question takes a median of 2 ms (95th percentile 20 to 36 ms). A follow-up adds one database read, capped at 0.8 s, and at most one name lookup, capped at 0.4 s. Model calls added: none.

## 7. The benchmark

221 questions in twelve kinds of difficulty, with expectations written first and more than one acceptable method where that is fair. No question is scored by a model.

| Set         | Questions | Use                                                       | First run: method |
| ----------- | --------- | --------------------------------------------------------- | ----------------- |
| Development | 61        | Used while building                                       | Not a measure     |
| Validation  | 45        | Run while building                                        | 40 of 45          |
| Held-out 1  | 65        | Run once after a freeze, then used to widen vocabulary    | **49 of 65**      |
| Held-out 2  | 50        | Run once after the second freeze. Locked, never tuned for | **36 of 50**      |

**Limits.** I wrote both the code and the questions, so this tests new wording, not new readers. One question in held-out 2 ("my biggest risk") was also in development; without it the result is 35 of 49. After the second freeze one fault found by a separate test was fixed ("Am I paying up for Costco?" was read as a portfolio question). It changes no held-out result.

## 8. First-attempt results

| Measure                               | Held-out 1 | Held-out 2 |
| ------------------------------------- | ---------- | ---------- |
| Primary objective                     | 49/65      | 36/50      |
| Secondary objectives                  | 5/6        | 4/4        |
| Company or portfolio                  | 62/65      | 46/50      |
| Sources that had to be read           | 11/11      | 8/9        |
| Depth                                 | 62/65      | 47/50      |
| Missing data recognised               | 2/3        | 1/2        |
| Wrongly called unsupported            | 0/62       | 0/48       |
| Asked who was meant when it was clear | 2/63       | 4/49       |
| Fell back to the general plan         | 10/63      | 8/48       |

## 9. By kind of question (method, first attempts)

| Kind            | Held-out 1 | Held-out 2 |
| --------------- | ---------- | ---------- |
| Paraphrase      | 10/18      | 11/20      |
| Short           | 5/5        | 4/4        |
| Informal        | 2/5        | 3/4        |
| Advanced        | 4/6        | 3/4        |
| Two parts       | 5/6        | 4/4        |
| Follow-up       | 6/6        | 4/4        |
| Unclear name    | 2/2        | 1/1        |
| Dataset by name | 4/4        | 2/2        |
| Unsupported     | 3/4        | 1/2        |
| False premise   | 3/3        | 0/1        |
| From a page     | 4/4        | 3/3        |
| Method changes  | 1/2        | 0/1        |

## 10. What it still gets wrong

Every miss is in `docs/sonar/evaluation/routing-2026-12-27.json`. The locked ones, by kind:

- **Figures of speech:** "touch Walmart", "finding a floor", "keeps me up at night", "life after Buffett".
- **Ordinary words not in the list:** "turnover in the corner office", "sold outside America", "what set off the rally", "who even owns".
- **Two ideas in one word:** "cut its dividend" read as a price fall; "an index fund" read as an owner.
- **Names:** Abbott and Target at the start of a phrase are not found without the production name table.

## 11. What each method can do today

The state is computed from recorded production runs and independent checks. 0 is declared, 1 has data, 2 has checked figures, 3 has run in production.

| Methodology                       | State     | Evidence and level                                     | Limit                                                                                                                      |
| --------------------------------- | --------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Fundamental company analysis      | available | company_financials 3, peer_financials 3                |                                                                                                                            |
| Valuation                         | available | company_financials 3, market_snapshot 3                |                                                                                                                            |
| Technical analysis                | available | price_performance 3                                    |                                                                                                                            |
| Portfolio performance             | available | portfolio:benchmark 2                                  |                                                                                                                            |
| Portfolio diversification         | available | portfolio:correlation 2, portfolio:risk_contribution 2 |                                                                                                                            |
| Portfolio risk attribution        | available | portfolio:risk_contribution 2, portfolio:drawdown 2    |                                                                                                                            |
| Factor analysis                   | partial   | portfolio:factor 1, portfolio:macro 2                  |                                                                                                                            |
| Government contract dependency    | available | contracts_history 3                                    |                                                                                                                            |
| Institutional ownership           | partial   | institutional_13f 3                                    | 13F filings list long positions up to 45 days after the quarter ends.                                                      |
| Political and regulatory analysis | partial   | congress_company 3, lobbying_company 1                 | Records show trades, spending and rules. They do not show influence.                                                       |
| Macroeconomic analysis            | available | macro_series 3, macro_country 3                        |                                                                                                                            |
| Geopolitical exposure             | partial   | revenue_geo 3, export_controls 1                       | Revenue by region follows each company’s own reporting regions, which are often broad.                                     |
| Leadership and succession         | partial   | news 3, sec_filings 3                                  | There is no record of internal succession candidates beyond what the company has published.                                |
| Quantitative strategy evaluation  | partial   | composer:backtesting 1                                 | Sonar can test following a member of Congress’s disclosed purchases. It does not test price rules or simulate a portfolio. |
| Cross-dataset investigation       | partial   | contracts_history 3, lobbying_company 1                | Only pairs of datasets that share a company and a period can be compared, and moving together is not a cause.              |
| Scenario analysis                 | partial   | portfolio:stress_test 2                                | Scenarios apply past sensitivity to a stated move. They are not forecasts.                                                 |

"Available" means the evidence and calculations are proven. No written answer has passed a live evaluation, so none is above level 3.

## 12. Lessons

Three stay active. **No lesson was activated.**

| Lesson                                      | Decision                                                    | State now                                    |
| ------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------- |
| 5 `answer-the-finding-that-was-asked-about` | Rejected                                                    | Closed                                       |
| 8 `name-who-the-data-covers`                | Merged into 4                                               | Closed                                       |
| 4 `counts-from-public-records-are-activity` | Revised, version 2                                          | Ready for live evaluation                    |
| 11 `say-what-was-not-run`                   | Narrowed, version 2: only an analysis the question asks for | Ready for live evaluation                    |
| 6 `below-average-is-not-slowing`            | Prepared                                                    | Ready for live evaluation                    |
| 7 `test-the-premise-of-why`                 | Prepared                                                    | Ready for live evaluation                    |
| 9 `two-datasets-need-a-match`               | Prepared                                                    | Ready for live evaluation                    |
| 10 `depth-is-method-not-words`              | Held                                                        | Needs a person to read answers at each level |
| Four from Phase IV                          | Unchanged                                                   | Inactive                                     |
| Eight older portfolio lessons               | Unchanged                                                   | Inactive, separate review                    |
| `read-every-part-of-the-question`           | New                                                         | Inactive                                     |

Every lesson now carries one of four classes: financial correctness, methodology, analytical reasoning, personalization. Reviewed ones also record scope, tests, what they wait for and how to roll back. Correctness rules stay enforced in code first.

## 13. Database

Read-only checks on production, December 27, 2026:

| Script                  | State       | Checked                                                                                                    |
| ----------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| SQL 3, topic type       | **Applied** | Column and rule present; 26 topics, all `company`; row security on with no public policy                   |
| SQL 4, lobbying leaders | **Applied** | Returns the top five in the energy group; runs with the caller's rights; only the service role may call it |

Undo steps are at the end of each script in `docs/sonar/sql/`. This phase needs no new SQL.

## 14. Paid evaluation

**Not run, and not authorised.** It needs three things: your explicit yes, a funded model key, and a deadline. The hard limits stay at $8 and 271 requests, retries and judging included.

1. Save `docs/sonar/evaluation/authorization.json` with `{ "by", "at", "expiresAt", "maxUsd": 8, "maxRequests": 271 }`.
2. Run `npm run eval:sonar-answers -- --run`.

Without `--run` the command prints the plan and spends nothing.

## 15. Files

- **New:** `src/lib/sonar/semantic/` (research-intent, intent-words, intent-frame, conversation, companies-named, previous-turn, nearest-objective), `engine/plan-check.js`, `capabilities/methodology-support.js`, `portfolio/reading.js`, `engine/eval/routing/`, `scripts/check-sonar-routing.mjs`, `scripts/sonar-routing-eval.mjs`.
- **Changed:** the research route, `engine/{engine,planner,methodologies}.js`, `portfolio/{intent,answer,scenarios}.js`, `capabilities/levels.js`, `company-mentions.js` (48 more company names), the widget's provider (it sends the id of the last answer), and the lesson files.

## 16. Tests and build

All 193 test groups in `npm test` pass, including the new `npm run test:sonar-routing` (19 checks). The learning check and lint pass. The production build passes.

## 17. Blocked or unproven

- The writer's instructions changed again (parts, missing data). **No live model has been tested with them.** `SONAR_METHOD_BLOCK=off` removes them without a release.
- The second stage has not been measured.
- Whether better routing gives better answers is unknown until the live evaluation.
- Signed-in follow-ups on the live site were not tried; the path is covered by tests.

## Representative questions

What was read and planned. These are plans, not answers.

| Question                                                                                | Read as                                                                   | About     | Planned (first six)                                                                              | Calculations                                                                               | Told to the reader                                                                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Is Visa expensive, and is its revenue still growing?                                    | Valuation + Company fundamentals; descriptive                             | V         | market_snapshot, company_financials, peer_financials, estimates, sec_filings, revenue_geo        | multiples on reported results; multiples on estimates; peer comparison                     | None                                                                                                                       |
| How much of Lockheed Martin comes from the Pentagon and which funds own the most of it? | Dependence on government customers + Institutional ownership; descriptive | LMT       | contracts_history, company_financials, disclosures, institutional_13f, market_snapshot, analysts | awards by fiscal year; awards beside revenue in the same year; share of the largest agency | None                                                                                                                       |
| Could Beijing make life difficult for Apple?                                            | Geopolitical exposure; descriptive                                        | AAPL      | sec_filings, revenue_geo, disclosures, export_controls, market_snapshot, news                    | share of revenue by region; change in that share                                           | None                                                                                                                       |
| Is there a bearish divergence between price and MACD in Eli Lilly?                      | Technical analysis; descriptive                                           | LLY       | market_snapshot, price_performance, news                                                         | moving averages; momentum; realized volatility                                             | None                                                                                                                       |
| What set off the rally in Oracle?                                                       | Not read; descriptive                                                     | ORCL      | market_snapshot, price_performance, analysts, news, company_financials, institutional_13f        |                                                                                            | None                                                                                                                       |
| Why is Tesla down this month?                                                           | Why a price moved; diagnostic                                             | TSLA      | sec_filings, market_snapshot, price_performance, news, analysts, company_financials              | move over the window; move beside the market; reaction on event dates                      | None                                                                                                                       |
| Am I beating the S&P 500, and which holding adds the most risk?                         | Portfolio performance + Where portfolio risk comes from; descriptive      | portfolio | benchmark, risk                                                                                  | the same analyses, calculated from the holdings                                            | None                                                                                                                       |
| What happens to my portfolio if the market falls 20%?                                   | What-if analysis; scenario                                                | portfolio | risk                                                                                             | the same analyses, calculated from the holdings                                            | None                                                                                                                       |
| How heavily shorted is Tesla?                                                           | Institutional ownership; descriptive                                      | TSLA      | institutional_13f, market_snapshot, analysts, news, company_financials, sec_filings              | change in reported shares by quarter; share held by the largest holders                    | Ezana has no short interest data. This answer uses the nearest evidence: 13F holdings, which list long positions only.     |
| Backtest buying Tesla whenever it drops 5%                                              | Testing a strategy; descriptive                                           | TSLA      | market_snapshot, analysts, news, company_financials, institutional_13f, sec_filings              |                                                                                            | Sonar can test following a member of Congress’s disclosed purchases. It does not test price rules or simulate a portfolio. |
| Pull congressional trades in Lockheed Martin                                            | Politics and regulation; descriptive                                      | LMT       | congress_company, lobbying_company, sec_filings, news, market_snapshot, congress_sector          | reported trades by month; lobbying spend by year                                           | None                                                                                                                       |
| Who would replace him?                                                                  | Leadership and succession; descriptive                                    | NVDA      | sec_filings, news, disclosures, market_snapshot, estimates                                       |                                                                                            | None                                                                                                                       |

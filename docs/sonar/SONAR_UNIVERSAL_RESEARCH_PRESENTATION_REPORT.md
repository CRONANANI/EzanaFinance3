# Sonar universal research and presentation

Dec 31 2026. One report for three requests handled as one piece of work: the universal research dashboard, the compact assistant design, and their consolidation. Rules that stay are in `docs/EZANA_DESIGN_SYSTEM.md`, section 17. This file says what changed and what did not. "Implemented" means in the code and covered by tests. No written answer was evaluated and no accuracy figure is claimed.

## 1. Shared architecture

One of each, all of which existed and were extended:

| Part                          | Where                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Understanding a question      | `semantic/`, `understand/`, `engine/research-spec.js`                                                   |
| Planning                      | `engine/planner.js`, `engine/domains.js`                                                                |
| Result of a run               | the stored run; page and assistant read the same one                                                    |
| What leads and how much shows | `presentation/emphasis.js` (new), used by `dashboard/compose.js` and `presentation/answer-dashboard.js` |
| Components                    | `presentation/registry.js`, `dashboard/cards.js`                                                        |
| Stored answers                | `presentation/stored-dashboard.js`, versioned as before                                                 |

Layout is decided by fixed rules. No model call was added, for layout or anything else. Opening the full page from the assistant reads the same result and does not run the research again.

## 2. Research page

- Sections stand on the page as on Home and the Dashboard: no outline, fill, padding, round icon or spaced capitals. One quiet ground lies behind the board.
- 40px between rows, 24px side by side, 32px on phones, from tokens. Before: 10px everywhere.
- Order: the answer, its figures, charts, findings, method, next questions.
- The row of figures is the app's `SummaryMetrics`. "Confidence", "Checks", "1 company screened" and "Not run" are no longer figures; confidence and checks are stated once in the method section. With no figure there is no row.
- The tall blank in the summary is gone: nothing is reserved for a price comparison that may not load.
- Findings are a headline and its explanation in two columns. Reporting a problem is folded.
- Method, sources, period, confidence and checks are one section; they were in two places.
- Bars have no track and one colour. Chart and table switches are words. Next questions are rows.
- The ownership and congressional reports and the ping, country, congress and industry boards took the same figures, section titles and evidence rows. Their inner compositions (gauges, supply chain steps, margin model) were kept.

## 3. Assistant

- The conclusion is the title. The main figure is large, the chart that shows it comes next, then supporting figures in a two-column grid without boxes.
- The chart is chosen by what was asked, not by the order data arrived in.
- Allocation is a bar with a legend, not a donut. Contributions share one zero line and have no tracks.
- A sentence whose every figure is already on screen is dropped. Findings have a headline and one or two sentences. Explanations of a figure sit behind an info button.
- Missing data is one compact notice. Method is folded. While loading, the outline of an answer is shown.
- Follows the account's light or dark theme and its own width.

## 4. Tokens, figures and charts

`--sonar-row-gap`, `--sonar-col-gap`, `--sonar-head-gap` for the page; `--sda-gap-section`, `--sda-gap`, `--sda-gap-tight`, `--sda-chart` for the assistant. Corrections made on the way:

- A rate moves by points. A yield from 4.12% to 3.66% was labelled "-11.2%"; it is now "-0.46 points".
- Only a price or a return is red when it falls. A yield, an index or a share count is not.
- Axis labels no longer repeat ("4, 4, 4, 4") when the range is narrow.
- "Source: ." and "percent," no longer appear when a source or period is missing.
- `presentationLevel` reads how much a question asks for. One figure asked for gets at most two charts.

## 5. The period a question asks about

"Why is my portfolio up so strong in the past week?" was answered with six months, because only the page's own choices were understood. Now:

- `portfolio/period.js` reads days, weeks, months, years, "today", "this month", "since March 1" and more. "The next five years", "one-day loss" and "10-year Treasury" are not periods.
- The question wins over the page. A follow-up keeps the period of the question before it.
- If the history is shorter, the answer names the days it covers. A period without a date ("since earnings") is named and not guessed.
- If the question's premise is wrong ("up", when the portfolio fell), the first sentence says so.
- Security returns, contributions, weights and benchmark-relative return stay separate. News is not given as the cause of a move.
- Company questions had the same fault: "how have chip stocks done this week" returned year-to-date changes. `engine/asked-return.js` corrects it, and says so when the price source has no figure for the period.

## 6. Datasets

Every dataset with a page, and how research reaches it. Freshness is recorded per dataset in `readiness/contracts.js` and checked when an answer is made.

| Dataset                                           | Research source                                                      | Change             |
| ------------------------------------------------- | -------------------------------------------------------------------- | ------------------ |
| Congressional trades, committees                  | `congress_*`, `politician_dossier`                                   |                    |
| Campaign finance                                  | `campaign_finance`                                                   |                    |
| Lobbying                                          | `lobbying_*`                                                         |                    |
| Government contracts                              | `contracts_*`, `contractor_exposure`                                 |                    |
| Institutional holdings (13F)                      | `institutional_13f`, `holder_positioning`                            |                    |
| Company filings, results, events, leadership      | `sec_filings`, `company_financials`, `corporate_events` and others   |                    |
| Insider trades (Form 4)                           | `insider_trades`                                                     | connected          |
| Executive pay                                     | `executive_pay`                                                      | connected          |
| Fund holdings (N-PORT)                            | `fund_holdings`                                                      | connected          |
| Large and activist stakes (13D, 13G)              | `activist_stakes`                                                    | connected          |
| Ship traffic at chokepoints and ports, freight    | `shipping_activity`                                                  | connected          |
| Commercial property, United States                | `property_market`                                                    | connected          |
| Armed conflict events                             | `armed_conflict` across countries; `macro_country` for one           | connected          |
| Global Empire Rankings                            | `country_rankings` by dimension; `macro_country` for one             | connected          |
| Crowd forecasts                                   | `crowd_forecasts`                                                    | connected          |
| Prediction markets                                | `prediction_markets`                                                 |                    |
| Agency rulings                                    | `federal_rules`                                                      | registry corrected |
| Wikipedia attention                               | `public_attention`                                                   | registry corrected |
| Sanctions, export controls                        | `sanctions`, `export_controls`                                       |                    |
| Macro series, World Bank, OECD, geopolitical risk | `macro_series`, `macro_country`                                      |                    |
| Commodities, prices, estimates, news, Echo        | `commodity_series`, `price_performance`, `estimates`, `news`, `echo` |                    |
| Whale moves                                       | the filings behind it; the score itself in quick pings only          | not connected      |
| Consumer spending                                 | none: the macro catalogue has no retail sales family                 | not connected      |
| Bills, hearings                                   | none: the stored records are not a usable legislative record         | not connected      |
| Patents, night lights                             | none until their tables hold records                                 | not connected      |
| Lawsuits, enforcement, retail sentiment           | none: preview pages                                                  | not connected      |

How a connected dataset works (`engine/live-datasets.js`, `engine/sources-live.js`):

- It reads the loader its page uses, only when a question needs it, so the page and the answer agree.
- A question reaches it by meaning ("are fewer ships passing through Suez?"), without naming the dataset. Questions that only sound alike do not: insider trading in Congress is still about Congress.
- It has a contract, a freshness record, a plan gate, a scope and wording limits, and its ranking is drawn by the shared charts.
- Limits travel with the figures: conflict deaths have a range and preliminary months, fund reports are up to two months old, a 13D is not a campaign, crowd forecasts are play money.
- A named company with no record gets no answer from that source; another company never stands in.

A question that needs several datasets plans each of them, as before; the pairs that may be compared are still only those declared in `capabilities/pairs.js`. No new pair was declared.

## 7. Understanding questions

Improved: the period, for portfolios and companies; nine new kinds of question; datasets asked for by name in the intent record. These are deterministic readings in the existing planner. The model-assisted reading (Stage C) stays off, and no held-out question set was read, changed or reported on.

## 8. Next steps offered

They keep the subject and the period: "What happened to ORCL over the past week". An action that changes nothing says so: "Simulate reducing ORCL to 10%". No transaction can start from an answer.

## 9. Stored answers

Older answers are drawn with today's layout from the figures they were saved with. They are not recalculated, and one that covered another period than its question asked is labelled with the period it covers.

## 10. Learning

Two presentation weaknesses can now be recorded and reviewed: led with the wrong chart, and said the same thing twice. A reader's "unhelpful chart" counts towards the first. Nothing is learned from one person's click and no lesson was published.

## 11. Security, access and cost

- The nine sources are public records and were added to `PUBLIC_SOURCES` on purpose. Insider trades need the insider dataset, filings-based ones the SEC filings dataset, crowd forecasts the prediction markets dataset.
- Portfolio and council research stays private. Row security, roles and tenant rules were not touched.
- No SQL migration was needed. No paid provider, paid evaluation or licence was added.
- Loaders are cached and imported only when planned; the page no longer reserves space for parts that may stay empty, so a price comparison that loads late moves what is below it.

## 12. Governance

Updated: `CLAUDE.md` ("Sonar answers are interfaces"), `docs/EZANA_DESIGN_SYSTEM.md` section 17, `docs/sonar/design/SONAR_WHITE_THEME.md`, and the skills `sonar-dashboard-composition` and `sonar-answer-layout`. No new skill file.

## 13. Tests

New: `test:sonar-portfolio-period`, `test:sonar-emphasis`, `test:sonar-live-datasets`, in the main test chain. Five older tests that fixed the previous look (tiles above the summary, 10px gaps, the tile style, the "not available" chart panel) now fix the new decision, each with the reason beside it.

## 14. Limits

- The new sources were tested with rows in the shape of the pages' loaders, not by asking Sonar in production.
- A "past week" for companies uses the price source's five sessions.
- Accounts without a recorded daily value cannot answer a question about a past week. The answer says so.
- The model still words the answer; checks can remove a sentence but do not judge its style.
- The compositions inside the industry and congress reports are mostly as they were.
- 28-day port averages and yearly pay tables are what their sources publish; neither is live.

## 15. Main files

`src/lib/sonar/presentation/emphasis.js`, `src/lib/sonar/portfolio/period.js`, `src/lib/sonar/engine/{live-datasets,sources-live,asked-return}.js`, `src/components/sonar/research/ResearchBoard.jsx`, `src/components/sonar/answer/`, `src/components/sonar/portfolio/PortfolioAnswer.jsx`, `src/components/sonar/sonar-white.css`.

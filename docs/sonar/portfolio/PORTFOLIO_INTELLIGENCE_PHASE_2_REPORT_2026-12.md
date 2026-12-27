# Sonar portfolio intelligence, phase II: implementation report (December 27, 2026)

Scope: the brief "Adaptive Synthesis, Expanded Analytics and Continuous Learning Integration". Numbering follows its section 30.

**How to read the examples.** The portfolios are synthetic. TKA, HLA and the others are invented tickers, and in these runs even SPY and the real fund names use generated prices, so no figure here is market data. The engine wrote every answer; none was edited.

## Read first

1. **The model-written interpretation is live but untested with a real model.** This workspace has no model key. The checks around it were tested with stand-in replies, and the outage path with a rejected key. When production's key works, questions that need judgement now make one extra model call. `SONAR_PORTFOLIO_SYNTHESIS=off` turns it off; readers then get the calculated words shown in this report.
2. **The learning lessons are not active.** All eight passed their evaluation and wait for your approval.
3. **One database change is approved but not applied.** The database asked for its own confirmation and timed out. The rule is unchanged (section 13).

## 1. Review of the previous implementation

- **Kept:** the page context rules, ownership checks, one shared valuation date, the reset-aware account history, the component registry, plans and quotas.
- **The strategy mismatch in the last report had two causes.** The report script passed no previous answer, which was a fixture mistake. The app also had a real fault: only strategy names were carried, so limits and funds were chosen again. Now the exact limits, funds and goals are stored and restored.
- **The benchmark expectations changed in phase I** were reviewed. They named strategies or panels that did not exist, or expected a figure from too little history. The expectations were wrong, not the engine. Held-out cases from phase I are unchanged and pass.

## 2. Defects found

| Defect                                                               | Effect                                                          | Status                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------- |
| Follow-ups rebuilt strategies from their names                       | A different set could be compared                               | Fixed                           |
| "How would those strategies have done?" not recognised               | A new set was shown; found by a held-out case                   | Fixed                           |
| Weights stated on one base while cash changed                        | "15%" was 13.8% of the account and 17.3% of what stays invested | Fixed; both are stated          |
| Price sources mixed returns with and without dividends               | Holdings were not comparable                                    | Fixed; all exclude dividends    |
| One delisted holding set the valuation date for all                  | Every weight was dated to its last trade                        | Fixed; it is isolated and named |
| Position limits cut broad bond funds                                 | An option raised the volatility it meant to lower               | Fixed                           |
| Options were offered that did the opposite of their aim              | Misleading strategies                                           | Fixed; they are dropped         |
| A broad fund portfolio got no useful answer                          | Generic text                                                    | Fixed                           |
| "it" was read as the IT sector                                       | Wrong sector limits                                             | Fixed                           |
| Past performance depended on the server clock                        | The same data could shift by a day                              | Fixed                           |
| Former council members can still read positions through the database | Access after leaving                                            | Approved, not applied           |

## 3. Adaptive research integration

Each analysis is a registered tool with its data needs (`plan.js`). A plan records which tools ran, why, and which path was taken:

- **Fast:** a figure or an exact instruction. No model call.
- **Analyst:** several goals, a limit, a "why" or a judgement. Same calculations, then the interpretation step.

Goals and limits are read from the question: swing less, fall less, follow the index less, add income, reach other economies, keep a sector, a holding, growth or income, avoid cash. A question that asks for a figure sets no goal.

## 4. Evidence-grounded synthesis

- The model receives numbered facts: shares and ratios. It never receives dollar amounts, quantities or identity.
- Each sentence with a number must cite a fact, show the figure unaltered, use it for the right measure and state the right direction. Unknown tickers, forecasts, instructions to trade and links are refused.
- Sentences that fail are removed. If too little remains, or the model is slow (20 seconds), down or returns bad output, the calculated words stay.
- Figures, strategies, funds and panels cannot be changed by the model.

## 5. Candidate universe

- 16 funds became 36, across US and foreign shares, styles, sectors, real estate, bonds, cash-like funds, commodities and income. Leveraged, inverse and single-stock funds are excluded.
- Large US companies are read from public index fund filings when the question asks for companies.
- The screen has six stages: eligible, enough history, known asset class, traded enough, not mostly owned already, and helps the goal. At most 24 funds are priced per question.
- Ranking is by what 10% of the account did to the whole portfolio. In a test, an unrelated but very volatile fund is turned away.

**Which investments would introduce genuinely different economic exposures to my portfolio?**

> **TLT would have changed this portfolio the most**
>
> At 10% of the account, TLT (iShares 20+ Year Treasury ETF) would have moved volatility from 19.9% to 17.7% and left correlation with SPY at 0.80. Almost none of its own movement was shared with your portfolio or SPY.
>
> Next was IEF, to 17.7% volatility and 0.80 correlation.
>
> 22 instruments were screened for history, trading volume, overlap with what you own and their effect at that size. This is one window, not a forecast.

## 6. Diversification and reallocation

Your reference question:

**Comparing my mock portfolio to the S&P 500, here it almost mirrors it. Can you help me come up with some strategies to diversify?**

> **It leans with SPY, but concentration in Information Technology is the bigger risk**
>
> It leans the same way as SPY without mirroring it: correlation 0.78 ties about 61% of its daily variance to the index, and a beta of 1.33 makes its moves larger. The returns look alike (-1.7% against -2.4%), which can make two different portfolios look the same on a chart.
>
> Information Technology is 73.3% of invested value. Its 5 holdings average 0.64 correlation with each other, so they behave like about 1.4 separate bets, not 5. TKA is 26.3% of the account but 35.5% of its measured risk.
>
> Replayed on the same days, none of these moved correlation with SPY much; the best, multi-asset, left it at 0.80. What they did change is size: multi-asset cut volatility from 19.9% to 14.3%, so the account would have moved the same way as SPY but by less.
>
> Options, volatility and SPY correlation before > after: Multi-asset [TLT, GLD] vol 19.9 > 14.3 corr 0.80 > 0.80 ; International equity [VEA, VXUS] vol 19.9 > 16.2 corr 0.80 > 0.83 ; Sector-balanced equity [XLV, XLP] vol 19.9 > 14.6 corr 0.80 > 0.84

The same question for materially different portfolios:

_Four broad funds_

**How could I diversify my portfolio?**

> **Already built from broad funds; the asset mix is what is left to decide**
>
> These funds already hold many companies. Opened up, shares are 53% of invested value, the largest company is UTA at 24.0% and 51% is based in the United States.
>
> Of 4 further funds screened at 10% of the account, DBC helped most, taking volatility from 7.5% to 7.1%. That is large enough to be worth a look.
>
> Options, volatility and SPY correlation before > after: Something it does not hold [DBC] vol 7.5 > 7.1 corr 0.87 > 0.86

_One stock_

**How could I diversify my portfolio?**

> **ONE is what drives this portfolio**
>
> It does not mirror SPY: correlation 0.51 ties only about 26% of its daily variance to the index, and a beta of 1.44 makes its moves larger. It returned +37.8% against -2.4%.
>
> ONE alone is 100.0% of invested value, and your only Industrials holding.
>
> Replayed on the same days, multi-asset did the most for volatility: 32.7% to 17.1%. Core and satellite raised correlation with SPY, 0.46 to 0.68, which makes the account more like the index, not less.
>
> Options, volatility and SPY correlation before > after: Core and satellite [VTI, RSP] vol 32.7 > 19.9 corr 0.46 > 0.68 ; Sector-balanced equity [XLE, XLP] vol 32.7 > 18.3 corr 0.46 > 0.57 ; Multi-asset [TLT, IEF] vol 32.7 > 17.1 corr 0.46 > 0.42

_Shares and bonds_

**How could I diversify my portfolio?**

> **It leans with SPY, but concentration in TKA is the bigger risk**
>
> It leans the same way as SPY without mirroring it: correlation 0.66 ties about 44% of its daily variance to the index, and a beta of 0.50 makes its moves smaller. It returned -3.1% against -2.4%.
>
> TKA is 20.0% of the account but 50.0% of its measured risk.
>
> Replayed on the same days, core and satellite did the most for volatility: 9.1% to 7.5%. It also raised correlation with SPY, 0.69 to 0.82, which makes the account more like the index, not less.
>
> Options, volatility and SPY correlation before > after: Risk-budgeted weights vol 9.1 > 7.7 corr 0.69 > 0.67 ; Core and satellite [VTI, RSP] vol 9.1 > 7.5 corr 0.69 > 0.82 ; International equity [VXUS, VEA] vol 9.1 > 8.5 corr 0.69 > 0.72

_Three quarters cash_

**How could I diversify my portfolio?**

> **It leans with SPY, but concentration in TKA is the bigger risk**
>
> It leans the same way as SPY without mirroring it: correlation 0.70 ties about 48% of its daily variance to the index, and a beta of 0.29 makes its moves smaller. It returned -0.7% against -2.4%.
>
> TKA is 12.5% of the account but 61.1% of its measured risk. Cash is 75.0% of the account, which already limits its swings.
>
> Replayed on the same days, multi-asset did the most for volatility: 5.0% to 2.8%. Sector-balanced equity raised correlation with SPY, 0.70 to 0.76, which makes the account more like the index, not less.
>
> Options, volatility and SPY correlation before > after: Sector-balanced equity [XLE, XLP] vol 5.0 > 3.2 corr 0.70 > 0.76 ; Multi-asset [TLT, IEF] vol 5.0 > 2.8 corr 0.70 > 0.59 ; International equity [VXUS, VEA] vol 5.0 > 3.7 corr 0.70 > 0.74

A limit changes the answer:

**How can I diversify my portfolio while maintaining dividend income?**

> **It leans with SPY, but concentration in Information Technology is the bigger risk**
>
> It leans the same way as SPY without mirroring it: correlation 0.78 ties about 61% of its daily variance to the index, and a beta of 1.33 makes its moves larger. It returned -1.7% against -2.4%.
>
> Information Technology is 73.3% of invested value. Its 5 holdings average 0.64 correlation with each other, so they behave like about 1.4 separate bets, not 5. TKA is 26.3% of the account but 35.5% of its measured risk.
>
> Replayed on the same days, sector-balanced equity did the most for volatility: 19.9% to 13.9%. Income-oriented equity raised correlation with SPY, 0.80 to 0.86, which makes the account more like the index, not less.
>
> Your holdings yield about 0.7% on the last twelve months’ dividends, and HLA supplies 61% of that, so cutting it costs the most income.
>
> Options, volatility and SPY correlation before > after: Income-oriented equity [SCHD, VIG] vol 19.9 > 16.1 corr 0.80 > 0.86 ; Sector-balanced equity [XLE, XLP] vol 19.9 > 13.9 corr 0.80 > 0.85 ; Core and satellite [VTI, RSP] vol 19.9 > 17.8 corr 0.80 > 0.84

Money from a sale can go to cash, the other holdings, other sectors, the same sector, the calmest holdings or named funds. The builder shows account shares that add to 100%.

**Reduce TKA to 15% in my portfolio**

> **That change sells 14% of invested value**
>
> TKA goes from 28.5% to 15.0%. The money goes to cash until you choose otherwise.
>
> Those are shares of today’s invested value. Counting cash, TKA ends at 13.8% of the account; of what stays invested it is 17.3%. Cash goes from 7.8% to 20.2% of the account.
>
> Information Technology moves from 73% to 60% in total.

### Follow-ups that remember

One conversation. Only the first question came from a page with a selection (QQQ, 3 months).

**How can I diversify my portfolio without giving up my technology exposure?**

Portfolio mock, benchmark QQQ, period 3M. Keeps: Information Technology.

> **It leans with QQQ, but concentration in Information Technology is the bigger risk**
>
> It does track QQQ: correlation 0.94, so about 87% of its daily variance is the index’s own, and a beta of 1.30 makes its moves larger. It returned +5.2% against +6.2%.
>
> Information Technology is 73.3% of invested value. Its 5 holdings average 0.64 correlation with each other, so they behave like about 1.4 separate bets, not 5. TKA is 26.3% of the account but 35.5% of its measured risk.
>
> Replayed on the same days, multi-asset did the most for volatility: 19.9% to 19.4%.
>
> Keeping Information Technology means its sector risk stays: these options change which companies carry it and what sits beside it.

Strategies: Same sector, more companies; Multi-asset (TLT, IEF); Risk-budgeted weights

**How would those strategies have done historically?**

Portfolio mock, benchmark QQQ, period 3M. Keeps: Information Technology.

> **Multi-asset did the most for volatility**
>
> Replayed on the same days, multi-asset did the most for volatility: 19.9% to 19.4%.
>
> Risk-budgeted weights returned the most, -0.7% against -2.6% for today’s weights; QQQ returned +5.6%. One window does not rank strategies by return.
>
> These are the same strategies, limits and funds as in the last answer, replayed at fixed weights. Today’s holdings were picked with hindsight, which flatters every row.

Strategies: Same sector, more companies; Multi-asset (TLT, IEF); Risk-budgeted weights

**And how could I reduce the volatility of it further?**

Portfolio mock, benchmark QQQ, period 3M. Keeps: Information Technology.

> **It leans with QQQ, but concentration in Information Technology is the bigger risk**
>
> It does track QQQ: correlation 0.94, so about 87% of its daily variance is the index’s own, and a beta of 1.30 makes its moves larger. It returned +5.2% against +6.2%.
>
> Information Technology is 73.3% of invested value. Its 5 holdings average 0.64 correlation with each other, so they behave like about 1.4 separate bets, not 5. TKA is 26.3% of the account but 35.5% of its measured risk.
>
> Replayed on the same days, multi-asset did the most for volatility: 19.9% to 19.4%.
>
> Keeping Information Technology means its sector risk stays: these options change which companies carry it and what sits beside it.

Strategies: Multi-asset (IEF, TLT); Short Treasury buffer (SGOV, BIL); Risk-budgeted weights

**Reduce this position to 10%**

Portfolio mock, benchmark QQQ, period 3M. Keeps: Information Technology.

> **That change sells 19% of invested value**
>
> TKA goes from 28.5% to 10.0%. The money goes to cash until you choose otherwise.
>
> Those are shares of today’s invested value. Counting cash, TKA ends at 9.2% of the account; of what stays invested it is 12.3%. Cash goes from 7.8% to 24.8% of the account.
>
> Information Technology moves from 73% to 55% in total.
>
> If the money went elsewhere instead: replayed on the same days, multi-asset did the most for volatility: 19.9% to 19.4%.

Strategies: Multi-asset (IEF, TLT); Short Treasury buffer (SGOV, BIL); Risk-budgeted weights

## 7. Newly supported analytics

| Question                       | What is calculated                                                                |
| ------------------------------ | --------------------------------------------------------------------------------- |
| Income                         | Twelve-month yield, yearly income, who pays, growth, special dividends apart      |
| Countries                      | Company home and fund filings; states that foreign sales are not included         |
| Fund look-through              | Companies, sectors, countries and overlap inside funds                            |
| Liquidity                      | Days to sell at 10% of average volume; withheld without full-market volume        |
| Risk-adjusted return           | Sharpe, excess return and alpha, each with its error                              |
| Factors                        | Market, size, value, momentum, quality and low volatility, from fund returns      |
| Economy                        | Rates, expected inflation, dollar and oil, beside the market's own move           |
| Thesis                         | Your recorded thesis or a council's mandate, checked only against what is written |
| Optimization                   | Four methods with limits, judged on days they were not fitted to                  |
| Government contracts, Congress | Shared agencies, dependence on federal revenue, disclosed trades                  |

**What is the Sharpe ratio of my portfolio?**

> **Sharpe ratio -0.25, against -0.65 for SPY**
>
> Over 131 trading days the account earned -4.9% a year more than Treasury bills, which averaged 3.5%. With an error of about 1.39 on a window this short, the two ratios cannot be told apart.
>
> After allowing for its beta, alpha is +5.0% a year with an error of 17.1%: no evidence of skill or of its absence.

**How sensitive is my portfolio to interest rates?**

> **It has tended to rise when the 10-year Treasury yield rises**
>
> Beside the market’s own move, a 0.10 point rise in the 10-year Treasury yield went with +0.30% on the portfolio that day, with an error of 0.09%, over 269 days. That is more than two standard errors from zero.
>
> Rates also act through the market itself, which is held constant here, so the full effect can be larger.

**When data is missing,** the answer says what cannot be calculated and why, shows no strategies or figures in its place, and offers one related question. Example: "Geographic exposure cannot be shown. No country is on record for these holdings."

## 8. Existing datasets and providers reused

FMP and Alpaca (prices, dividends), FRED (bill rate, yields, inflation expectations, dollar, oil), SEC fund filings, SEC company data, the sector table, federal contract awards, congressional trades, mock theses and council mandates.

## 9. New dependencies

None: no package, paid provider, credential or production table was added. The database tests need the `pgvector` extension on the machine that runs them.

## 10. Methodology validation

A separate Python program that shares no code with the engine generates its own prices and computes the expected values. The engine matched all 11 groups on the first comparison: replay statistics, risk shares, account against benchmark, rebalancing, shocks, additions, fund overlap, economic sensitivity, optimizer weights, income and liquidity.

- Returns are daily, price only and split-adjusted. Volatility uses 252 days.
- Bill yields are converted to a daily rate before being subtracted.
- Economic series use daily changes, never levels.
- Factors use fund returns as stand-ins, not the academic factor series.
- Optimization uses a shrunk covariance matrix (Ledoit and Wolf) and no return forecast.

## 11. Learning evaluation and approval status

Portfolio questions now have their own gate. It asks 28 cases with and without the candidate lessons and scores eleven areas. It refuses any lesson that changes a calculated answer.

| Lessons from | Lessons | Gate   | Held-out | Active |
| ------------ | ------- | ------ | -------- | ------ |
| Phase I      | 3       | Passed | 12 of 12 | No     |
| Phase II     | 5       | Passed | 12 of 12 | No     |

The first run failed on three cases: one real defect (fixed) and two mistakes in my checks. No held-out expectation was changed. The exact lessons, scope and activation steps are in `docs/sonar/learning/APPROVAL_2026-12-27_PORTFOLIO.md`. Future corrections start with `npm run learning:new -- <id> correction portfolio`.

## 12. Regression results

| Kind                 | Suite               | Result                                      |
| -------------------- | ------------------- | ------------------------------------------- |
| Independent figures  | Portfolio numbers   | 11 of 11                                    |
| Synthetic portfolios | Portfolio behaviour | 85 of 85                                    |
| Learning             | Gates and lifecycle | 28 of 28                                    |
| Existing             | 31 other suites     | All pass except one test in the Quant suite |

The Quant failure looks for an old page title in the source. It failed before this work too. Lint, branding, accessibility and architecture checks pass, and so does the production build.

## 13. Database-backed security results

Run on a throwaway local Postgres with the real migrations and the live access rules. **This is not a production test.**

- 11 of 11 portfolio tests: own portfolio, trades, connected holdings, thesis and research history only; no writing into another account; council positions and mandate stay with members; another reader's run id returns nothing.
- The loader's own queries ran as the service role, where only its filters separate readers.
- The access-rule suite now passes 34 of 34 and the reliability suite 85 of 85. They could not run fully before because `pgvector` and some base tables were missing.

**Found:** the live rule on council positions checks that a membership exists, not that it is active. The app's pages and Sonar already require an active one, so this affects direct database access only. The fix is written and tested in `PROPOSED_SQL_FORMER_MEMBERS.md`; the owner applied it later on December 27, 2026.

## 14. Performance

Local production build, synthetic data, no network. **Not production latency.** Twelve runs each.

| Question                     | Median                         | Slowest        |
| ---------------------------- | ------------------------------ | -------------- |
| How could I diversify?       | 75 ms                          | 997 ms (first) |
| What is my largest position? | 45 ms                          | 63 ms          |
| Optimize my portfolio        | 2,386 ms, before the fix below | 3,334 ms       |

The optimizer was then rewritten to stop when settled. Its calculation now takes about 170 ms with the same results; the full request was not timed again. In production, first-time price reads dominate (up to 14 seconds are allowed) and are then cached for three hours. Interpretation can add up to 20 seconds, but the calculated answer is shown first.

## 15. Screenshots

Checked at 340, 358, 400, 480, 900 and 1,100 pixels, and in light and dark accounts. Nothing overflows.

![Widget, reference question](images/p2-widget-reference.png)

![Widget, broad funds](images/p2-widget-broad-funds.png)

![Widget, what an addition would change](images/p2-widget-addition.png)

![Widget, rebalancing](images/p2-widget-rebalance.png)

![Widget, income](images/p2-widget-income.png)

![Widget, risk-adjusted return](images/p2-widget-sharpe.png)

![Full workspace](images/p2-workspace.png)

## 16. Files and commits

- `dcdc608` Portfolio intelligence, phase II (61 files with the commit below)
- `e0ee2d7` Database tests supply the base tables they need

Main code: `src/lib/sonar/portfolio/`, `src/components/sonar/portfolio/`, `src/lib/prices/dividends.js`, `scripts/sonar-learning/portfolio-gate.mjs`, `scripts/check-sonar-portfolio*.mjs`.

## 17. Remaining limitations

- No live model reply and no signed-in production answer has been checked.
- Revenue by country is not stored, so geography is by company home. Currency exposure is not broken out.
- Six funds have no holdings on file: IJH, IWF, IWM, QUAL, XLE and XLV.
- Market volatility (VIX) and economic growth are not in the sensitivity analysis.
- Lobbying is not connected to portfolio answers.
- Resets made before this update have no recorded date. Their start is inferred and the answer says so.
- Every historical comparison uses today's holdings, which were chosen with hindsight.

## 18. Decisions requiring approval

1. **Lessons:** activate all eight, some, or none.
2. **Council rule:** already approved; it needs to be run (section 13).
3. **Interpretation step:** keep it on after reading a few live answers. `scripts/sonar-portfolio/live.mjs` prints five with a key.
4. **Factor data:** whether to add the Fama-French series. Its terms for commercial display need checking first.

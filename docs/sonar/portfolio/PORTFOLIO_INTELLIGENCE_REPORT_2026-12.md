# Sonar portfolio intelligence: implementation report (December 27, 2026)

Scope: the brief "Context-Aware Portfolio Intelligence, Diversification Research and Embedded Widget Enhancement". Numbering follows its section 34.

**How to read the examples.** Every answer and screenshot here was produced by the shipped engine. The portfolios are synthetic: TKA, HLA and the rest are invented tickers with generated prices, and even SPY and the other funds use generated prices in these runs. None of it is market data or any user's portfolio, and nothing was written by hand.

## Read first

1. **Mock portfolio history was wrong on accounts that had been reset.** A reset kept the old trades, and the shared history replayed all of them from an assumed $10,000. For the account that matches your screenshot, the log explained 4 of 9 holdings. Starting from the trade where the current run begins, all 9 holdings and cash match to the dollar. The old 6-month return was therefore not that portfolio's. The fix is in the shared route, so mock history can change on Home, Mock Trading and US Equities Portfolio too.
2. **The date mismatch** (prices from October 30, performance to December 24) came from positions keeping the price of their last save. Sonar now values every holding at one shared close and says so.
3. **Four areas are not calculated**, because the data is not stored: geographic exposure, dividends and income, liquidity, and sensitivity to interest rates or inflation. Thesis alignment is not read either. Sonar says this instead of estimating.

## 1. Existing architecture

- The widget already ran on the same research stream as the full Sonar page (`POST /api/sonar/research`), but it passed only a page type and a ticker.
- Portfolio maths already existed in the Quant Lab (`src/lib/quants/risk.js`) and the portfolio research page. Both are reused.
- Plans, quotas, run storage and history restore were already in place and are unchanged.

## 2. Widget limitations found

- No knowledge of the selected portfolio, benchmark or period.
- Portfolio questions went to general web research, so the advice fitted any portfolio.
- A leftover `?ticker=` in the address was added to unrelated portfolio questions.
- The portfolio page treated "plan too low" (402) as a failure. It now shows the plan notice.

## 3. Page context

`src/lib/sonar/portfolio/context.js`. A page reports only a source (mock, connected or fund), a benchmark (SPY, QQQ, IWM or DIA) and a period. Anything else is dropped, including holdings, weights and user ids. The widget shows what it will use, and warns if the page selection changes after an answer. Another page can join by reporting the same three values.

## 4. Authorization and retrieval

`src/lib/sonar/portfolio/run-core.js` reads holdings on the server, filtered by the signed-in user's id. A council fund is read only for the verified membership's organization. No portfolio id is accepted from the browser. Each user has one mock portfolio, so there is no choice between several.

## 5. Analytics

- **Reused:** Quant Lab risk (volatility, beta, risk contribution, value at risk), the shared date alignment, fund holdings from public N-PORT filings, and the sector table.
- **Added:** benchmark study (correlation, beta, tracking error, drawdown, rolling values), benchmark fit, attribution, allocation replay, rebalancing with limits, market and sector shocks, and fund overlap.
- No model call is made for a portfolio answer. The numbers and sentences are calculated.

## 6. Scenarios

| Scenario                           | Support | Limit                                                                                                                                             |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| ETF holdings overlap               | full    | -                                                                                                                                                 |
| Stress test                        | full    | -                                                                                                                                                 |
| Rebalancing scenario               | full    | -                                                                                                                                                 |
| Historical comparison of scenarios | full    | -                                                                                                                                                 |
| Benchmark suitability              | full    | -                                                                                                                                                 |
| Performance attribution            | full    | -                                                                                                                                                 |
| Risk contribution                  | full    | -                                                                                                                                                 |
| Correlation                        | full    | -                                                                                                                                                 |
| Drawdown                           | full    | -                                                                                                                                                 |
| Factor exposure                    | partial | Only market beta is measured. Value, size, momentum and quality loadings need factor return series that are not loaded.                           |
| Geographic exposure                | none    | Country of domicile and revenue by country are not stored for holdings, so geographic exposure is not calculated.                                 |
| Asset-class allocation             | partial | Funds are shown as funds. What a fund holds is read only for funds with a public N-PORT filing.                                                   |
| Dividend and income                | none    | Dividend history per holding is not loaded here, so portfolio yield and income are not calculated.                                                |
| Liquidity                          | none    | Trading volume per holding is not loaded here, so days to exit are not calculated.                                                                |
| Macroeconomic sensitivity          | none    | Sensitivity of each holding to interest rates, inflation or currencies has not been estimated. A market or sector shock can be run instead.       |
| Investment thesis alignment        | none    | Your saved theses are not read here. Open Mock Trading to review them against each position.                                                      |
| Portfolio optimization             | partial | No optimizer is run: past returns are a poor guide to future ones and the weights they give are unstable. Rule-based scenarios are shown instead. |
| Position concentration             | full    | -                                                                                                                                                 |
| Sector concentration               | full    | -                                                                                                                                                 |
| Diversification                    | full    | -                                                                                                                                                 |
| Portfolio construction             | full    | -                                                                                                                                                 |
| Benchmark comparison               | full    | -                                                                                                                                                 |
| Portfolio overview                 | full    | -                                                                                                                                                 |

## 7. Strategies

The engine diagnoses concentration by company, sector and share of risk, then picks up to four strategies that address it. Each says why it applies, what it changes, what it may reduce, what it costs and what is still needed from the reader. Funds are screened from a fixed list of 16 and measured against the portfolio; one with no price history is not shown. A broad fund is never treated as single-company risk. A follow-up about "these strategies" compares the ones on screen.

## 8. Components

16 components with validated data contracts in `components.js`: concentration, holdings, sectors, asset classes, performance, risk, correlation matrix, strategies, rebalance, compare, stress, attribution, benchmark fit, overlap, candidates and freshness. A component without its data is not drawn.

## 9. Widget

Context line, answer, four metrics, one main chart, strategy rows that open in place, limits and sources, follow-ups, and a link to the full analysis. A scenario builder recalculates as limits change. It places no trade and changes no portfolio. Colours come from the existing tokens, and Sonar stays white in dark accounts.

## 10. Full workspace

"Open the full analysis" opens the stored run, so nothing is calculated again. It adds more metrics, the benchmark chart, rolling correlation and beta, and the fund table.

## 11. Freshness

- One shared closing date for every weight.
- Dollar totals are withheld if a close is missing or behind.
- History starts where the trade log reproduces the current holdings and cash. If it never does, the page says the history is not reconciled.
- Accounts with a short history get no correlation or beta.

## 12. Learning

`sonar-learning/artifacts/2026-12-27-portfolio-context-and-strategies.json` holds three lessons at **pending_validation**. They are **not** in the runtime snapshot and the learning engine has not ingested them. The existing gate scores the research planner, which portfolio questions do not use. The behaviour is enforced in code and by the benchmark. Making the lessons active needs your approval. No model was retrained.

## 13. Regression

- `npm run test:sonar-portfolio`: 45 of 45. This includes 11 benchmark cases (1 train, 3 dev, 4 held-out, 3 control).
- Four benchmark expectations were wrong when first written (scenario ids, one strategy id, and one case that expected no study when a short one is shown). The expectations were corrected; the engine was not changed to pass them.
- Three older assertions in the companion and portfolio page tests matched exact source lines that this work changed. They now check the new lines.
- 27 other related suites, lint, branding, accessibility, architecture and the learning check pass.
- **Failing before this work and still failing:** `test:quant` (1, old "Ezana Quant Lab" wording). `test:rls` could not run here because the sandbox database lacks the `vector` extension, so database access rules were not re-tested. No policy or table was changed.

## 14. Security and privacy

Checked through the real HTTP route on a local server with a fake database:

- A signed-out request with a forged council fund and fake holdings: asked to sign in, and no portfolio was read.
- A signed-in request naming another user's id and fake holdings: both ignored; only the caller's rows were read.
- A second user's holding never appeared in any response.
- Only tickers and dates go to price providers. Weights, quantities and values do not.
- Portfolio runs are private: they are not added to shared research memory, and a personal portfolio is never filed under a council.

## 15. Performance

Local server, fake database, stored prices: 11.3 seconds for the first request, which includes compiling the route in development, then about 75 to 245 ms. A response is about 25 to 43 KB. Production timing has not been measured; the first question of the day for a ticker also waits for the price provider. Closes are then shared for three hours.

## 16. Files

New: `src/lib/sonar/portfolio/`, `src/components/sonar/portfolio/`, `src/lib/trading/mock-account-history.js`, `src/lib/sonar/dev/portfolio-fixtures.js`, `scripts/check-sonar-portfolio.mjs`, and the learning artifact and benchmark. Changed: the research and landing-query routes, the mock value history route, the companion, the report view and the portfolio workspace. The commit is "Sonar portfolio intelligence" on `main`.

## 17. Screenshots

Taken from the development test page with synthetic data. There is no matching "before" image: the old widget had no portfolio answer to photograph. The signed-in production page was not checked, because that needs your account.

![Widget](images/widget-reference.png)
![Rebalancing](images/widget-rebalance.png)
![Correlation](images/widget-correlation.png)
![Full workspace](images/workspace-reference.png)
![Dark account](images/widget-dark-account.png)

## 18. Outstanding

- Data for geography, dividends, trading volume and macro sensitivity.
- Factor loadings beyond market beta.
- No risk-free rate is loaded here, so no Sharpe ratio or alpha is shown.
- Several sector funds have no holdings filing loaded, so overlap reads "No filing".
- No connected brokerage account exists in production yet, so that path is tested only with synthetic rows.
- No SQL is needed. Nothing was written to the production database.

## Engine output: the reference question

```text
## Comparing my mock portfolio to the S&P 500, here it almost mirrors it. Can you help me come up with some strategies to diversify?
[diversification] It moves with SPY, but the bigger issue is concentration
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  Information Technology is 73.3%, TKA is 28.5% and the top five holdings are 75.9% of invested value. By weight, 9 holdings are worth about 6.4 equal ones.
  Owning several companies that depend on the same conditions adds names, not independent risks.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.78 (with SPY, 131 days) | Beta 1.33 (to SPY) | Top sector 73.3% (Information Technology) | Largest company 28.5% (TKA)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Multi-asset [IEF -0.058, AGG -0.003] ; International equity [VEA 0.414, VWO 0.434]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology
  LIMITS [
  'Strategies are illustrative. Sonar does not know your goals, time horizon or tax position.',
  'This is a mock portfolio: simulated money, not an invested account.',
  'Past correlations, betas and volatility change. Research only, not financial advice.'
]
```

## Engine output: other synthetic portfolios and questions

```text
=== diversified_etf

## How could I diversify my portfolio?
[diversification] Built from broad funds, so the asset mix matters more than any one holding
  Your portfolio closely follows SPY day to day (correlation 0.86), with smaller swings (beta 0.53). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  4 funds are all of it. Each fund holds many companies, so a large fund weight is not single-company risk.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.86 (with SPY, 131 days) | Beta 0.53 (to SPY) | Largest fund 40.0% (VTI) | 6M return -1.7% (SPY -2.4%)
  strategies:
  shown: concentration,performance,freshness
  actions: Show correlations between my holdings | Which holdings carry the most risk?

=== tech_heavy

## How could I diversify my portfolio?
[diversification] It moves with SPY, but the bigger issue is concentration
  Your portfolio often moves the same way as SPY (correlation 0.76), but its swings are larger (beta 1.41). Over 131 trading days it returned -4.0% against -2.4%, 1.6 percentage points behind.
  Information Technology is 80.0% and TKD is 20.0% of invested value.
  Owning several companies that depend on the same conditions adds names, not independent risks.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.76 (with SPY, 131 days) | Beta 1.41 (to SPY) | Top sector 80.0% (Information Technology) | Largest company 20.0% (TKD)
  strategies: Sector-balanced equity [XLE 0.267, XLU 0.282] ; Lower-beta equity [XLE 0.267, XLP 0.455] ; Core and satellite [RSP 0.715, VTI 0.771]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKD to 10% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

=== dividend

## How could I diversify my portfolio?
[diversification] Already spread fairly widely across holdings and sectors
  Your portfolio often moves the same way as SPY (correlation 0.68), with smaller swings (beta 0.63). Over 131 trading days it returned -7.8% against -2.4%, 5.4 percentage points behind.
  Utilities is 25.0%, DVA is 12.5% and the top five holdings are 62.5% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.68 (with SPY, 131 days) | Beta 0.63 (to SPY) | Top sector 25.0% (Utilities) | Largest company 12.5% (DVA)
  strategies: Multi-asset [IEF -0.071, AGG -0.012] ; International equity [VWO 0.406, VEA 0.424]
  shown: concentration,strategies,performance,candidates,freshness
  actions: Compare these strategies over past prices | Show correlations between my holdings | Why did I trail SPY? | Which holdings carry the most risk?

=== single_stock

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in Industrials
  Your portfolio follows SPY only loosely (correlation 0.51), but its swings are larger (beta 1.44). Over 131 trading days it returned +37.8% against -2.4%, 40.3 percentage points ahead.
  Industrials is 100.0% and ONE is 100.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.51 (with SPY, 131 days) | Beta 1.44 (to SPY) | Top sector 100.0% (Industrials) | Largest company 100.0% (ONE)
  strategies: Core and satellite [RSP 0.407, VTI 0.461] ; Sector-balanced equity [XLU 0.149, XLE 0.15] ; Lower-beta equity [XLE 0.15, XLP 0.253]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting ONE to 50% | Compare these strategies over past prices | Test a 20% fall in Industrials | Which holdings carry the most risk?

=== international

## How could I diversify my portfolio?
[diversification] Built from broad funds, so the asset mix matters more than any one holding
  Your portfolio follows SPY only loosely (correlation 0.58), with smaller swings (beta 0.69). Over 131 trading days it returned -6.2% against -2.4%, 3.7 percentage points behind.
  2 funds are all of it. Each fund holds many companies, so a large fund weight is not single-company risk.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.58 (with SPY, 131 days) | Beta 0.69 (to SPY) | Largest fund 50.0% (VWO) | 6M return -6.2% (SPY -2.4%)
  strategies: Multi-asset [IEF -0.03, AGG 0.011]
  shown: concentration,strategies,performance,candidates,freshness
  actions: Compare these strategies over past prices | Why did I trail SPY? | Which holdings carry the most risk?

=== with_bonds

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in TKA
  Your portfolio often moves the same way as SPY (correlation 0.66), with smaller swings (beta 0.50). Over 131 trading days it returned -3.1% against -2.4%, 0.7 percentage points behind.
  Information Technology is 20.0% and TKA is 20.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.66 (with SPY, 131 days) | Beta 0.50 (to SPY) | Top sector 20.0% (Information Technology) | Largest company 20.0% (TKA)
  strategies: Risk-budgeted weights [] ; Core and satellite [RSP 0.632, VTI 0.687] ; International equity [VWO 0.351, VEA 0.363]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKA to 10% | Compare these strategies over past prices | Show correlations between my holdings | Which holdings carry the most risk?

=== short_history

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in Information Technology
  Information Technology is 60.0% and NEW is 60.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Top sector 60.0% (Information Technology) | Largest company 60.0% (NEW) | 6M return +2.0% (SPY -0.3%) | Effective holdings 1.9 (of 2 held)
  strategies: Core and satellite [] ; Sector-balanced equity [] ; Multi-asset []
  shown: concentration,strategies,performance,freshness
  actions: See the effect of cutting NEW to 30% | Test a 20% fall in Information Technology

=== stale_prices

## How could I diversify my portfolio?
[diversification] It moves with SPY, but the bigger issue is concentration
  Your portfolio often moves the same way as SPY (correlation 0.71), but its swings are larger (beta 1.20). Over 131 trading days it returned +4.2% against -2.4%, 6.6 percentage points ahead.
  Information Technology is 56.0% and TKA is 56.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.71 (with SPY, 131 days) | Beta 1.20 (to SPY) | Top sector 56.0% (Information Technology) | Largest company 56.0% (TKA)
  strategies: Core and satellite [RSP 0.538, VTI 0.591] ; Sector-balanced equity [XLE 0.193, XLU 0.217] ; Lower-beta equity [XLE 0.193, XLP 0.371]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKA to 30% | Compare these strategies over past prices | Test a 20% fall in Information Technology | Which holdings carry the most risk?

=== delisted

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in Industrials
  Your portfolio often moves the same way as SPY (correlation 0.68), with swings of about the same size (beta 1.09). Over 131 trading days it returned +2.8% against -2.4%, 5.2 percentage points ahead.
  Industrials is 51.9% and GONE is 51.9% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.68 (with SPY, 131 days) | Beta 1.09 (to SPY) | Top sector 51.9% (Industrials) | Largest company 51.9% (GONE)
  strategies: Core and satellite [RSP 0.648, VTI 0.692] ; Sector-balanced equity [XLE 0.242, XLU 0.313] ; Risk-budgeted weights []
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting GONE to 25% | Compare these strategies over past prices | Test a 20% fall in Industrials | Which holdings carry the most risk?

=== cash_heavy

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in Information Technology
  Your portfolio often moves the same way as SPY (correlation 0.70), with smaller swings (beta 0.29). Over 131 trading days it returned -0.7% against -2.4%, 1.7 percentage points ahead.
  Information Technology is 50.0% and TKA is 50.0% of invested value. Cash is 75.0% of the account, which already limits its swings.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.70 (with SPY, 131 days) | Beta 0.29 (to SPY) | Top sector 50.0% (Information Technology) | Largest company 50.0% (TKA)
  strategies: Risk-budgeted weights [] ; Sector-balanced equity [XLU 0.213, XLE 0.231] ; Multi-asset [IEF -0.03, AGG 0.019]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKA to 25% | Compare these strategies over past prices | Test a 20% fall in Information Technology | Which holdings carry the most risk?

=== overlapping_etfs

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in TKA
  Your portfolio closely follows SPY day to day (correlation 0.91), with swings of about the same size (beta 1.09). Over 131 trading days it returned +0.8% against -2.4%, 3.2 percentage points ahead.
  Information Technology is 20.0% and TKA is 20.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.91 (with SPY, 131 days) | Beta 1.09 (to SPY) | Top sector 20.0% (Information Technology) | Largest company 20.0% (TKA)
  strategies: Risk-budgeted weights [] ; Multi-asset [IEF -0.046, AGG 0.01] ; International equity [VEA 0.458, VWO 0.496]
  shown: concentration,strategies,performance,candidates,freshness
  actions: See the effect of cutting TKA to 10% | Compare these strategies over past prices | Show correlations between my holdings | Which holdings carry the most risk?

=== org_fund

## How could I diversify my portfolio?
[diversification] The main risk here is concentration in Information Technology
  Information Technology is 40.0% and TKA is 40.0% of invested value.
  Moving less like the index, swinging less, falling less and earning more are different goals. Diversifying can help with the first three; it does not promise the last.
  metrics: Correlation 0.75 (today’s weights, 269 days) | Beta 1.11 (today’s weights) | Top sector 40.0% (Information Technology) | Largest company 40.0% (TKA)
  strategies: Core and satellite [RSP 0.671, VTI 0.75] ; Sector-balanced equity [XLU 0.226, XLE 0.27] ; Risk-budgeted weights []
  shown: concentration,strategies,candidates,freshness
  actions: See the effect of cutting TKA to 20% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

=== scenarios on reference

## Reduce TKA to 15% in my portfolio
[rebalancing] That change sells 14% of invested value
  TKA goes from 28.5% to 15.0%. The money goes to cash until you choose otherwise.
  Information Technology moves from 73% to 60% in total.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792] ; Lower-beta equity [XLE 0.28, XLP 0.455]
  shown: rebalance,holdings,sectors,strategies,candidates,freshness
  actions: Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology | Which holdings carry the most risk?

## Stress test my portfolio: what if technology falls 20%?
[stress_test] A 20% fall in Information Technology would cost about 13.5% of the account
  TKA is the largest part, at 5.3%. Direct exposure only: Information Technology holdings fall 20% and nothing else moves. In a real sell-off other holdings usually move too.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies:
  shown: stress,sectors,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | How could I diversify? | Which holdings carry the most risk?

## What happens to my portfolio in a market crash?
[stress_test] A 20% market fall would cost about 26.5% of the account
  TKA is the largest part, at 8.5%. Each holding moves by its past beta times 20%. Betas change, most of all in a sell-off.
  You did not give a size, so 20% is used as an illustration. It is not a forecast and has no probability attached.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies:
  shown: stress,sectors,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | How could I diversify? | Which holdings carry the most risk?

## Compare the diversification strategies for my portfolio historically.
[strategy_history] 3 scenarios replayed over 269 trading days
  Sector-balanced equity had the lowest volatility, 13.7% against 19.9% for today’s weights, and returned -0.3% against -2.6%.
  These are hypothetical replays of fixed weights, not your account’s history. Today’s holdings were picked with hindsight, which flatters all of them.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792] ; Lower-beta equity [XLE 0.28, XLP 0.455]
  shown: compare,strategies,concentration,performance,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | Which holdings carry the most risk?

## Why did my mock portfolio underperform SPY over 6M?
[attribution] TKA mattered most over six months
  It did not trail SPY over six months.
  The portfolio returned -1.7% against -2.4% for SPY, 0.7 percentage points ahead.
  Largest detractors: TKA (-1.8%), HLA (-1.0%) and FNA (-0.5%).
  Largest helpers: TKB (+1.0%) and TKE (+0.9%).
  A beta of 1.33 alone would put the portfolio near -3.2% for this SPY move; the rest came from which companies you hold.
  This shows where the gap came from, not why each share moved.
  metrics: 6M return -1.7% (SPY -2.4%) | Beta 1.33 (to SPY) | Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology)
  strategies:
  shown: attribution,performance,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## Which of my holdings contribute the most risk?
[risk_contribution] TKA carries 36% of measured risk
  TKA is 26% of the account but 36% of its variance. The top three holdings carry 69%.
  metrics: Volatility 19.7% (SPY 11.6%) | Beta 1.33 (to SPY) | One-day 95% VaR 2.1% (history only) | Effective holdings 6.4 (of 9 held)
  strategies:
  shown: risk,holdings,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## How correlated are my holdings?
[correlation] Your holdings average 0.42 correlation with each other
  Closest pair: TKD and TKE (0.70). Least related: HLA and FNA (0.17).
  Pairs near 1 behave like one larger position. Correlations tend to rise in sell-offs.
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  metrics: Correlation 0.78 (with SPY, 131 days) | Beta 1.33 (to SPY) | Volatility 19.7% (SPY 11.6%) | Effective holdings 6.4 (of 9 held)
  strategies:
  shown: matrix,performance,freshness
  actions: See the effect of cutting TKA to 15% | Test a 20% fall in Information Technology | How could I diversify? | Which holdings carry the most risk?

## Is the S&P 500 the right benchmark for my portfolio?
[benchmark_suitability] Nasdaq-100 (QQQ) fits this portfolio best
  It explains 84% of daily variation, against 61% for SPY.
  The best statistical fit is not always the right yardstick. If your goal is to beat the broad market, compare with the broad market.
  metrics: Correlation 0.78 (with SPY, 131 days) | Beta 1.33 (to SPY) | Tracking error 12.9% (annualized) | 6M return -1.7% (SPY -2.4%)
  strategies:
  shown: fits,performance,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## How international are my holdings?
[geography] Geographic exposure is not calculated yet
  Information Technology is 73.3%, TKA is 28.5% and the top five holdings are 75.9% of invested value. By weight, 9 holdings are worth about 6.4 equal ones.
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: International equity [VEA 0.414, VWO 0.434] ; Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792]
  shown: holdings,strategies,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

## What dividend yield does my portfolio have?
[income] Dividend and income is not calculated yet
  Information Technology is 73.3%, TKA is 28.5% and the top five holdings are 75.9% of invested value. By weight, 9 holdings are worth about 6.4 equal ones.
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Income-oriented equity [SCHD 0.509, VYM 0.556] ; Core and satellite [RSP 0.738, VTI 0.792]
  shown: holdings,strategies,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

## Tell me about my portfolio
[overview] 9 holdings, Information Technology is 73.3%
  Information Technology is 73.3%, TKA is 28.5% and the top five holdings are 75.9% of invested value. By weight, 9 holdings are worth about 6.4 equal ones.
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies:
  shown: concentration,performance,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## Is my largest position too big in my portfolio?
[position_concentration] TKA is 28.5% of invested value
  Information Technology is 73.3%, TKA is 28.5% and the top five holdings are 75.9% of invested value. By weight, 9 holdings are worth about 6.4 equal ones.
  It carries 36% of the account’s measured variance.
  By arithmetic, a 10% fall in TKA alone costs 2.6% of the account.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792] ; Lower-beta equity [XLE 0.28, XLP 0.455]
  shown: holdings,risk,strategies,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

## How sensitive is my portfolio to interest rates?
[macro] Macroeconomic sensitivity is not calculated yet
  What can be calculated is a plain shock: if the market fell 20%, the account would lose about 26.5%. Each holding moves by its past beta times 20%. Betas change, most of all in a sell-off.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies:
  shown: stress,sectors,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## What is my asset class allocation?
[asset_class] Stocks are 92% of the account
  Stocks 92% and Cash 8%.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792] ; Lower-beta equity [XLE 0.28, XLP 0.455]
  shown: classes,holdings,strategies,candidates,freshness
  actions: See the effect of cutting TKA to 15% | Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology

## How closely does my portfolio track the S&P 500?
[benchmark] Similar direction to SPY, not a mirror
  Your portfolio often moves the same way as SPY (correlation 0.78), but its swings are larger (beta 1.33). Over 131 trading days it returned -1.7% against -2.4%, 0.7 percentage points ahead.
  Correlation says how often they move together, beta how far. A straight line on SPY explains 61% of the daily variation; tracking error is 12.9% a year.
  metrics: 6M return -1.7% (SPY -2.4%) | Correlation 0.78 (with SPY, 131 days) | Beta 1.33 (to SPY) | Tracking error 12.9% (annualized)
  strategies:
  shown: performance,freshness
  actions: See the effect of cutting TKA to 15% | Show correlations between my holdings | Test a 20% fall in Information Technology | How could I diversify?

## Help me rebalance my portfolio
[rebalancing] A starting scenario sells 33% of invested value
  TKA goes from 28.5% to 10.2%, TKB goes from 16.0% to 10.2%, TKC goes from 14.0% to 9.5%, TKD goes from 7.4% to 5.0% and 1 more are cut. The money goes to cash until you choose otherwise.
  Information Technology moves from 73% to 40% in total.
  The limits are illustrations, set from your own weights. Change them below.
  metrics: Largest company 28.5% (TKA) | Top sector 73.3% (Information Technology) | Effective holdings 6.4 (of 9 held) | Beta 1.33 (to SPY)
  strategies: Sector-balanced equity [XLE 0.28, XLU 0.294] ; Core and satellite [RSP 0.738, VTI 0.792] ; Lower-beta equity [XLE 0.28, XLP 0.455]
  shown: rebalance,holdings,sectors,strategies,candidates,freshness
  actions: Compare these strategies over past prices | Show correlations between my holdings | Test a 20% fall in Information Technology | Which holdings carry the most risk?
```

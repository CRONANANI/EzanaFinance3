# Sonar side widget: catalyst analysis (Nov 30 2026)

`src/lib/sonar/catalysts/analysis.js` (pure) behind `src/lib/sonar/engine/catalyst-panel.js`
(bounded fetch). No model call, no invented events.

## Trigger

`wantsCatalysts(question)` (`catalysts/intent.js`): catalyst, driver, "why ... rise / fall /
rally / jump / drop ...", "what moved / drove / is behind". Technical questions (RSI,
overbought, support) stay technical. `requestedCount` reads "three catalysts" (default 3,
max 5). `statedReturn` reads the quoted move (page hint first). `parseWindow` reads the page
hint, then "past N days / weeks / months / years", 1W/1M/3M/6M/1Y, this week / month / quarter,
YTD, else three months. Standard and deep runs about one resolved company only.

## Evidence (catalyst-panel.js)

| Source       | Call                                                                                                | Timeout |
| ------------ | --------------------------------------------------------------------------------------------------- | ------- |
| Stock closes | `getDailyOhlcv(ticker, from - 7d, to)` (FMP split-adjusted, then Alpaca, then cache)                | 6s      |
| SPY closes   | `getDailyOhlcv('SPY', ...)`                                                                         | 6s      |
| Earnings     | `fetchEarningsHistory(ticker, 8)` (FMP earnings surprises)                                          | 6s      |
| 8-K filings  | `sec_filings` where ticker, form `8-K%`, filed in window                                            | 6s      |
| Company news | `news_articles_cache` where tickers overlap, published in window; earliest stored date for coverage | 6s      |

The engine waits at most 2s more after retrieval, like the technical and correlation panels.

## Method

1. **Verify the move.** Start = last close on or before the window start, end = last close on
   or before today. Return = end / start - 1. A quoted return within 0.75 pts agrees; otherwise
   the answer says the page figure likely uses a live price and a different start.
2. **Benchmark.** SPY over the same two closes. If SPY moved the same way by at least 60% of the
   stock's move, the answer calls it a market-wide rally.
3. **Events.** Earnings in the window, 8-Ks, and headlines that name the company (brand word
   from the company name, or the ticker as a word). A headline that does not name the company
   is dropped (the DIS cache holds Chipotle, Royal Caribbean and 3M items tagged DIS).
4. **Reaction window.** Close of the last session before the event day to close of the first
   session after it, so releases before the open or after the bell are both covered. Windows
   that overlap are merged into one candidate.
5. **Excess reaction.** Window return minus SPY's return over the same closes.
6. **Ranking.** Candidates must move in the direction of the overall move by at least 0.8 pts
   of excess. Score = materiality weight (earnings 3, 8-K 2, news 1) x (0.004 + |excess|).
   Top N, distinct windows.
7. **Strength.** Strong: earnings or 8-K with |excess| >= 3 pts. Moderate: earnings or 8-K with
   > = 1.2 pts, or news with >= 2.5 pts. Tentative otherwise.
8. **Labels.** Each card carries Observed (the event record), Market reaction (closes, SPY,
   excess), Interpretation (a template that never claims causation) and its source ids.
9. **Not catalysts.** Opposite-direction events are listed as offsetting. Sessions with an
   excess move of 2 pts or more and no dated event are reported as unexplained, never promoted.
10. **Fewer than asked.** If fewer candidates pass, the answer says "Only N of the 3 catalysts
    asked for are supported" and a limitation records why. Zero passes says no catalyst is named.

## Output (panel section)

`{ version, status, ticker, company, requested, window { from, to, label, startClose, endClose,
sessions }, return, stated, benchmark { symbol, return, relative }, marketWide, answer,
catalysts[] { rank, title, kind, date, window, reaction, benchmarkReaction, abnormal, strength,
observed[], marketReaction, interpretation, sourceIds[], share }, offsetting[], unexplained[],
series[], markers[], limitations[], doesNotProve[], sources[] { id, kind, label, provider, date,
url, supports }, followUps[], windowSource }`

Unavailable (no closes): `{ status: 'unavailable', reason }`, rendered as a one-line note above
the generic answer.

## Tests

`scripts/check-sonar-catalysts.mjs` (`npm run test:sonar-catalysts`, chained into `npm test`),
11 tests, all on labelled synthetic data:

- intent: triggers, counts, stated returns, windows, page hint precedence;
- window closes and reaction windows (weekend start, after-hours coverage);
- ranking: earnings beats 8-K beats news, strength labels, sources resolve, offsetting and
  unexplained sessions kept out of the catalysts;
- no events -> no catalysts; market-wide rally; stated-return reconciliation; unavailable;
- headline matching for "The Walt Disney Company";
- **Disney regression**: the founder's question and page hint through the real panel with test
  doubles shaped like the account's coverage (no earnings key, no 8-Ks, news from Oct 2): the
  window comes from the page, no catalyst is invented, and the three gaps are stated;
- widget relevance: capex tiles and the congress chart are hidden for the DIS question and kept
  for a congress question; catalyst answers replace generic cards;
- page context: DIS window travels with DIS only, not to AAPL, not after the chip is removed.

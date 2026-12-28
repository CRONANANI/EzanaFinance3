# Sonar side widget: research audit (Nov 30 2026)

Trigger: on the US Equities page for The Walt Disney Company (DIS, 3M chart showing +19.96%),
the Sonar side widget was asked "give me three catalysts as to why disney shares have risen
19.96% in the past 3 months". The answer was a long Desk Summary paragraph, DIS capex, free
cash flow and revenue tiles, a "Congressional purchases and sales by month" chart and a flat
list of 13 sources. It named no dated catalyst and did not verify the move.

## Root causes

1. **No catalyst capability.** The widget ran generic standard research
   (`SonarCompanionProvider.ask` -> `composeQuestion` -> `run(q, { mode: 'standard' })` ->
   `/api/sonar/research`). Nothing in the engine verified a window return, put events on a
   trading calendar or measured a market reaction, so the writer summarized whatever retrieval
   returned.
2. **No relevance filter in the widget.** `viewFromResearch` (`src/lib/sonar/companion/view.js`)
   mapped every `analysis.metrics`, every `analysis.visualizations` and every evidence item,
   and `SonarCompanionRenderer` drew all of them up to the mode limits. The full page rejects
   cards unrelated to the question (`dashboard/compose.js`); the widget did not.
3. **No page context beyond the ticker.** The company research page never called
   `useSonarPageContext`, so the Companion knew only `?ticker=DIS` from the route. The chart's
   range, its first close and the displayed return never reached the question.
4. **Undifferentiated sources.** Citations were a flat inline list, with no provider, date or
   the claim each one supports.

## Code paths (after the fix)

| Step                               | File                                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Page window registered             | `src/components/research/StockPriceChart.jsx` (`onWindowChange`), `CompanyHero.jsx`, `src/app/(dashboard)/company-research/page.js` (`useSonarPageContext`)                    |
| Context merge and question         | `src/lib/sonar/companion/page-context.js` (`mergeContext` carries `view` for its own entity only; `composeQuestion` appends the plain-words page hint to price-move questions) |
| Intent and window                  | `src/lib/sonar/catalysts/intent.js`                                                                                                                                            |
| Evidence fetch (bounded, no model) | `src/lib/sonar/engine/catalyst-panel.js`                                                                                                                                       |
| Analysis (pure)                    | `src/lib/sonar/catalysts/analysis.js`                                                                                                                                          |
| Engine wiring                      | `src/lib/sonar/engine/engine.js` (`catalystP` beside retrieval, `emit('panel', { source: 'catalysts' })`)                                                                      |
| Client state                       | `src/lib/sonar/research-state.js` (`panels.catalysts`, unchanged reducer)                                                                                                      |
| Widget view and relevance          | `src/lib/sonar/companion/view.js`, `src/lib/sonar/companion/relevance.js`                                                                                                      |
| Widget UI                          | `src/components/sonar/companion/CompanionCatalystAnswer.jsx`, `SonarCompanionRenderer.jsx`, `sonar-companion.css`                                                              |

## Context passing and leakage

- The chart reports `{ symbol, timeframe, from, displayedReturn }` whenever its candles or range
  change. The page registers it only when `chartWindow.symbol` equals the selected ticker, and
  `mergeContext` drops a `view` whose symbol differs from the entity. Navigating DIS -> AAPL
  therefore sends no DIS window (tested).
- The hint is plain words, visible in the question as sent:
  `DIS: <question> [Page: DIS 3M window from 2026-08-27, displayed +19.96%]`. It is added only
  to price-move questions and not when the reader removed the company chip.
- No organization or user data is added; the panel reads public prices, provider earnings,
  `sec_filings` and `news_articles_cache` only. RLS, entitlements, saved history and the
  widget conversation state are unchanged.

## Other question families in the widget

Only catalyst questions get catalyst cards. Every other answer now passes through
`relevantView`: metrics and visuals are classified with the full page's domain classifier
(`measureDomain`, `visualDomain`) as primary (the domain asked about), supporting (market and
fundamentals for a company question with no named domain) or irrelevant (congress, lobbying,
contracts, ownership, geography the question never named). Irrelevant cards are hidden with a
one-line note that Full Sonar shows the whole run. Sources collapse to "View N sources".

## Data found for the DIS case (read-only checks, Nov 30 2026)

- `price_data_cache`: DIS daily closes through 2026-11-27 (83 rows since Aug 3). SPY is not in
  the cache; the panel gets it from FMP or Alpaca.
- `news_articles_cache`: 32 DIS-tagged articles, all from 2026-10-02 to 2026-11-30, many not
  about Disney (the headline filter removes those). Nothing for late August and September.
- `sec_filings`: no DIS 8-K, 10-Q or 10-K rows in the window (six Form 4 rows only).
- Earnings: from FMP earnings surprises when `FMP_API_KEY` is configured (not available in the
  sandbox, so not exercised here).

So on production today the DIS answer will verify the move and the SPY comparison, list what
it could not check (news before Oct 2, no stored 8-Ks), and name a catalyst only where an FMP
earnings date or a Disney headline lines up with an outsized excess move. It will not fill the
three slots from general knowledge.

## Limitations and what needs live verification

- No signed-in production run was made from this sandbox. The panel's provider calls (FMP
  closes, SPY, earnings) were exercised with test doubles only.
- History entries keep the written answer only (`stateFromRunRow` has no panels), so a widget
  answer reopened from Research history shows the generic answer, not the catalyst cards.
- The full-page Sonar board ignores the new `catalysts` panel for now; the widget is the only
  surface that renders it.
- Analyst rating changes and options flow are not in the stored record; the answer says so.

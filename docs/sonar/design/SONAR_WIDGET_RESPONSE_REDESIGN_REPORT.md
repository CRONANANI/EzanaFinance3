# Sonar widget: answers as mini-dashboards

December 27, 2026.

## In short

1. **Every answer in the widget now has the dashboard layout** from the reference picture: category, title, conclusion, main chart, figures, bars, insight, follow-up rows and a methodology section, in dark and light.
2. **The layout follows the answer.** A portfolio question gets the concentration view. A technical question gets a price chart. A simple explanation stays text.
3. **No figure is calculated for the design.** Charts read the numbers Sonar already sent. Old conversations open in the new layout.
4. **The widget was hiding findings.** Company answers stored each finding under a name the widget did not read, so its findings list was empty. They now show.
5. **The HTML reference did not arrive,** only the picture. If you send it I will compare spacing and details.
6. **The screenshots use made-up data.** They have not been taken from a signed-in run on the live site.

## Screenshots

All fixture data: a synthetic portfolio and an invented company, "Testco". None is live research.

|                         | Dark                                        | Light                                       |
| ----------------------- | ------------------------------------------- | ------------------------------------------- |
| Portfolio concentration | ![](widget-answers/concentration-dark.png)  | ![](widget-answers/concentration-light.png) |
| Company fundamentals    | ![](widget-answers/fundamentals-dark.png)   | ![](widget-answers/fundamentals-light.png)  |
| Technical analysis      | ![](widget-answers/technical-dark.png)      | ![](widget-answers/technical-light.png)     |
| Simple explanation      | ![](widget-answers/education-dark.png)      | ![](widget-answers/education-light.png)     |
| Phone and sidebar       | ![](widget-answers/concentration-phone.png) | ![](widget-answers/contracts-sidebar.png)   |

## 1. Before and after

|                            | Before                                                   | Now                                                                                        |
| -------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Portfolio answers          | Own bars, lines and metric styles                        | The shared pieces, plus what only a portfolio has (strategies, the limits builder, tables) |
| Company and policy answers | Text, two figures, no charts in the compact widget       | The same pieces: figures, up to two charts, findings, follow-ups                           |
| Price-move answers         | Own header and follow-up chips                           | Shared heading and follow-up rows; its catalyst list and chart stay                        |
| Follow-ups                 | Text links on portfolio answers, none on company answers | Rows with an icon and description, on every kind                                           |
| Sources and limits         | Separate folds                                           | One section. A limit that changes how a figure reads also stays beside it                  |

Two layers do this, and both extend what was there:

- **What to show:** `src/lib/sonar/presentation/answer-dashboard.js` turns a finished answer into a list of components. It accepts only eight known types. An unknown type is skipped and the text still shows.
- **How it looks:** `src/components/sonar/answer/`.

The research engine is unchanged, with one addition to portfolio answers: "Top five holdings" joined the figures. The value was already in the payload.

## 2. Components

**New:** heading, share-of-total card with donut, figure grid with plain meanings, bar list, capital-beside-risk bars (with a middle line when a share is negative), monthly columns, line chart, price-and-averages chart, insight, findings, follow-up rows, methodology section, missing-data note.

**Reused:** the research library's cards (heatmaps, tables, candles), loaded only when an answer has one; the catalyst list and chart; strategies and the limits builder; the message bar; the loader. No chart library was added.

## 3. Layouts

| Question                                                          | Shown when the data is there                                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Concentration, diversification                                    | Donut, figures, holdings, capital beside risk, insight, strategies                                    |
| Performance                                                       | Figures, portfolio against the benchmark, contributions                                               |
| Stress, rebalancing, strategy comparison                          | Marked "Hypothetical" or "Replayed over past prices"; losses by holding, comparison table             |
| Correlation, factors, income, liquidity, geography, funds, thesis | Figures and the existing tables or bars                                                               |
| Fundamentals, valuation                                           | Reported figures, retrieved series, findings                                                          |
| Technical                                                         | Close, 50 and 200-day averages, RSI, MACD, volatility. Only those calculated                          |
| Contracts, lobbying, Congress                                     | Rankings, monthly counts, and the caveat that awards are not revenue or that trades are not influence |
| Institutional ownership                                           | Largest holders, with the 45-day filing delay beside them                                             |
| Economy, geopolitics                                              | Retrieved series and revenue shares by region                                                         |
| Simple explanation                                                | Text and a follow-up                                                                                  |

**Not built, because no answer carries the data yet:** valuation sensitivity grid, historical valuation range, volume and MACD charts, business segment breakdown, ownership change between quarters, evidence timeline, and paired evidence for cross-dataset questions.

## 4. Styling

- The widget is 450 px wide and up to 680 px tall (it was 400 by 580). Header, context strip and message box stay put; only the answer scrolls.
- The context strip shows what the open answer is about, such as "Mock portfolio, SPY · 6M" or "NVDA, Company research". Page context can still be removed.
- Emerald is the first series and amber the second. The largest bar is a deeper emerald. Blue bars are gone. All colours are theme tokens.
- Figures and follow-ups sit in outlined cells, as in the picture. The branding guide keeps page cards flat, so this is recorded there as an exception for the widget only.
- On phones the sidebar button is hidden, because the sheet has one size.
- Loading labels follow the engine's real stages. Late stages used to send the label back to the first one; that is fixed.

## 5. Data, compatibility and limits

- **Payload:** nothing removed or renamed. The widget's view now also reads each finding's title, reason and caveat, each figure's period and method, the technical panel, limitations and suggested follow-ups, all already sent.
- **Relevance filter:** it now also uses how the question was read, so contract figures are no longer hidden when the question never says "contract".
- **Experience:** the existing Elo level decides how much opens at first. The figures, limits and risks are the same at every level. No new threshold.
- **Plans:** the layout draws only what the server sent, and the server applies the plan. An answer without holding-level risk gets no risk chart.
- **Follow-ups:** a click uses the same submission as the message box, with its limits. The rows close after one click, so a question cannot be sent twice.

## 6. Checked in a browser

| Check                                                                                     | Result                                                                                                |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Compact 450 px, phone 390 and 360 px, tablet 700 and 820 px, sidebar 480 px, full 1180 px | No sideways overflow                                                                                  |
| Opening a list or section                                                                 | The page position does not move                                                                       |
| Header and message box while scrolled                                                     | Stay in place                                                                                         |
| Follow-up by keyboard, pressed twice, then another clicked                                | One question sent                                                                                     |
| Requests made by the layout after loading                                                 | None                                                                                                  |
| Suggested question against page cards, at 1440 and 390 px                                 | 0 overlapping frames on 5 page views; one page (sanctions at 1440 px) did not load in the test server |

Also in place: visible focus, labels on every control, chart descriptions with their figures as text, keyboard reading of line charts, and reduced motion.

## 7. Tests and build

All 198 test groups in `npm test` pass, including the new `npm run test:sonar-answer-dashboard` (17 checks). Lint, the branding check and the production build pass.

## 8. Files

- **New:** `src/lib/sonar/presentation/answer-dashboard.js`, `src/components/sonar/answer/`, `src/lib/sonar/dev/answer-fixtures.js`, `scripts/check-sonar-answer-dashboard.mjs`.
- **Changed:** `PortfolioAnswer.jsx` and its CSS, `SonarCompanionRenderer.jsx`, `SonarCompanionWindow.jsx`, `CompanionCatalystAnswer.jsx`, `sonar-companion.css`, `companion/view.js`, `companion/relevance.js`, `companion/page-context.js`, `portfolio/words.js`, the development page, `COMPANION.md`, the branding guide.

## 9. Known limitations

- Not yet seen with a real signed-in run on the live site.
- The page's own full-screen Sonar report keeps its white design. Only its portfolio answer uses the new pieces.
- The insight on portfolio answers is a fixed sentence chosen by a comparison in the data. It appears only for concentration and diversification.
- Follow-ups on company answers are the ones the writer suggested, so an answer without a written step has none.

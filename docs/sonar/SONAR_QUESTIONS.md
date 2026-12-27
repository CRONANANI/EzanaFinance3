# Suggested Sonar questions and the ibex launcher

Dec 27, 2026. The Sonar button is now the Walia ibex face, and a question bubble comes out of it: up to five questions per page visit, matched to the page, the reader's plan and their investment experience. Tests: `npm run test:sonar-questions`.

## Rules

- **The question never covers a component card, text, a figure or a control.** Every question is measured against the live page (`page-obstacles.js`) and shown only where it is fully clear (`question-placement.js`): above the ibex, else beside it, narrowing to fit the page margin. It leaves the moment the page scrolls, and with no clear room it waits.
- Three seconds per question, one blank second, five at most, no loop (`question-rotation.js`). The clock starts when the question can be seen. Hover, keyboard focus and a hidden tab pause it. Opening Sonar ends the sequence for that page.
- Nothing is shown that Sonar cannot research. Each template names the evidence that answers it, and the test runs the real research planner, portfolio scenarios and composer on every question.
- No request is made for a question until it is clicked. No model writes the questions.

## How it fits together

| Part                                                          | File                                                                    |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Question templates and page families                          | `src/lib/sonar/companion/question-registry.js`                          |
| Page family, level, eligibility, ranking, variety, repetition | `question-engine.js`                                                    |
| Timing                                                        | `question-rotation.js`                                                  |
| Free space                                                    | `question-placement.js`, `components/sonar/companion/page-obstacles.js` |
| Bubble                                                        | `components/sonar/companion/SonarQuestions.jsx` (lazy)                  |
| Experience                                                    | `useSonarExperience.js`                                                 |
| Mark                                                          | `SonarMark.jsx`, `public/icons/sonar-ibex.webp` (15 KB, 192px tall)     |

A click calls the provider's `askQuestion`, which opens the Companion and calls the same `ask()` as the composer. Plan, quota, ownership and organization checks stay on the server.

**Page context.** `useSonarPageContext` registers the subject (a company, a country, a portfolio). `useSonarPageFacts` registers what the page already loaded (number of holdings, largest weight rounded to 5%, funds). Facts stay in the browser.

**Experience.** The stored Elo tier name decides the level: Novice and Apprentice are foundational, Strategist and Tactician intermediate, Master and Grandmaster advanced. The thresholds stay in `lib/elo.js`. An unrated account uses its onboarding answer, else the foundational set.

**Turning it off.** Sonar preferences, "Suggest questions for the page I am on". Escape on a focused question ends the sequence.

**Analytics.** `/api/notifications/track`: `sonar_launcher_click`, `sonar_questions_shown` (one event per visit, with how it ended), `sonar_question_click`, `sonar_question_started`, `sonar_question_failed`. Template ids, page category, level and position only.

## Coverage

All families have questions for all three levels.

| Pages                                                             | Family                          | Subject                         | Needs in the plan                    |
| ----------------------------------------------------------------- | ------------------------------- | ------------------------------- | ------------------------------------ |
| /home, /home-dashboard, /trading, US Equities portfolio view      | Portfolio                       | Holdings, benchmark             | Quant Lab for holding-level risk     |
| /trading/mock                                                     | Mock trading                    | Mock holdings                   | Same                                 |
| US Equities, Watchlist, Terminal, Echo articles with a ticker     | Company                         | Company                         | Some need 13F, lobbying, SEC filings |
| Global Market Analysis, partner home, Echo home                   | Global markets                  | Country picked on the power map | None                                 |
| OECD, World Bank, Global Empire Lighthouse                        | Macro data                      | None                            | None                                 |
| Politician Tracker, Committees, Capitol Watch, Inside the Capitol | Congressional trading           | None                            | None                                 |
| Government Contracts                                              | Government contracts            | None                            | Some need SEC filings, lobbying      |
| Lobbying                                                          | Lobbying                        | None                            | Lobbying data                        |
| Campaign Finance                                                  | Lobbying and Congress questions | None                            | Lobbying data                        |
| Agency Rulings, Regulatory Winds                                  | Regulation                      | None                            | Mostly lobbying data                 |
| Sanctions, Geopolitical Risk, Conflict                            | Sanctions, geopolitical risk    | Country panel (risk, conflict)  | None                                 |
| Consumer Spending, Consumer Whispers                              | Consumer                        | None                            | None                                 |
| Institutional, Whale Moves, ETF Holdings, legendary investors     | Institutional ownership         | None                            | 13F data                             |
| Prediction markets, Crowd Forecasts, The Hive                     | Prediction markets              | None                            | Prediction market data               |
| Alternative markets, Real estate, Supply chain                    | Own families                    | None                            | None                                 |
| Quant Lab, Learning Center                                        | Portfolio and macro             | None                            | Quant Lab for risk                   |
| Council home, fund, research, meetings, compliance                | Council capabilities            | Council, resolved on the server | Active membership                    |

## Limits

- On screens narrower than about 1,850px, a page whose cards fill the bottom right corner has no clear room on arrival. The question appears when the reader reaches a gap or the foot of the page.
- Icon only: Patents, Satellite Imagery, Search Interest (Wikipedia attention), the preview datasets, account and messaging pages. Sonar has no dataset for them.
- Campaign contributions and agency rulings are not Sonar datasets, so those pages ask about the lobbying and trading data Sonar does have.
- Valuation sensitivity and factor-attribution questions are left out: the Companion runs standard research, which does not build the valuation model, and only market beta is measured.
- An empty portfolio gets market questions. Sonar has no evidence source for "how should I start investing".
- `lib/elo-tier-colors.js` shows different tier ranges from `lib/elo.js` (for example Strategist from 1,200 rather than 2,500). The stored tier is used here; the display file was not changed.

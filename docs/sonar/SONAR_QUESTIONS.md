# Suggested Sonar questions and the ibex launcher

Dec 27, 2026. The Sonar button is the Walia ibex face, and a question comes out of it: up to five per page visit, about what the page shows, matched to the reader's plan and investment experience. Tests: `npm run test:sonar-questions`. What the engine selects: [SONAR_QUESTIONS_ENGINE_OUTPUT.md](./SONAR_QUESTIONS_ENGINE_OUTPUT.md) (generated). Findings and capabilities: [SONAR_CAPABILITIES.md](./SONAR_CAPABILITIES.md) (generated). Reports: [Phase II](./SONAR_QUESTIONS_PHASE_2_REPORT.md), [Phase III](./SONAR_QUESTIONS_PHASE_3_REPORT.md), [Phase IV](./SONAR_PHASE_4_REPORT.md).

## Rules

- **The question never covers a component card, text, a figure or a control.** Every question is measured against the live page (`page-obstacles.js`) and shown only where it is fully clear (`question-placement.js`): above the ibex, beside it, in a clear space close by, else as one compact line in the empty part of the top bar or the strip under it. With no clear room it waits, and Sonar's window lists the same questions.
- Three seconds per question, one blank second, five at most, no loop (`question-rotation.js`). The clock starts when the question can be seen. Hover, keyboard focus and a hidden tab pause it. Opening Sonar ends the sequence for that page.
- A visit is one page. Another company, country, portfolio or benchmark replaces the questions still to come and never adds to the five. A period, a filter or a refreshed figure changes nothing.
- Nothing is shown that Sonar cannot research. Each template names the evidence that answers it, and the test runs the real planner, portfolio engine and composer on every question.
- A question says no more than its finding shows. A figure below its own average is not "slowing", and a sector tag does not "affect" a company (`question-claims.js`). The engine refuses such a question and the test refuses the template.
- A comparison of two datasets needs a declared pair (`src/lib/sonar/capabilities/pairs.js`): how they are matched, which periods overlap, and what the comparison never shows.
- A question is held back while its source has returned nothing in every production run, or after its written answers failed an evaluation (`validation.js`).
- No request is made for a question until it is clicked. No model writes the questions.
- The same question is offered at most three times in one browser session.

## How it fits together

| Part                                                                       | File (`src/lib/sonar/companion/` unless named)              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Question templates and page families                                       | `question-registry.js`                                      |
| Figures a page has loaded                                                  | `page-findings.js`, registered with `useSonarPageFacts`     |
| Which figures are findings, by a written rule                              | `research-signals.js`                                       |
| What each finding shows and does not                                       | `signal-semantics.js` (admin page, report, tests)           |
| What a question may claim                                                  | `question-claims.js`                                        |
| What Sonar can do, derived from its own registries                         | `src/lib/sonar/capabilities/contracts.js`                   |
| What evaluation runs have proven                                           | `src/lib/sonar/capabilities/validation.js`                  |
| How far each capability is proven, and which kinds of question it supports | `src/lib/sonar/capabilities/maturity.js`, `levels.js`       |
| Page family, level, eligibility, variety, visit identity                   | `question-engine.js`                                        |
| Ranking weights, versioned                                                 | `question-ranking.js`                                       |
| Timing                                                                     | `question-rotation.js`                                      |
| Free space                                                                 | `question-placement.js`, `components/.../page-obstacles.js` |
| Question by the ibex, and the list in Sonar's window                       | `SonarQuestions.jsx`, `SuggestedQuestions.jsx`              |
| From the click to the answer, checked on the server                        | `suggested-context.js`                                      |
| What happened after, and which questions are withdrawn                     | `question-usefulness.js`, `GET /api/sonar/questions/health` |
| Tier ids, names, thresholds and experience                                 | `src/lib/elo-tiers.js`                                      |

**Adding a finding.** Register the figure in the page with a builder in `page-findings.js`, add its range to `METRICS` and a rule with its comparison to `SIGNALS`, its kind to `KIND` and its account to `signal-semantics.js`, then add questions with `signal: '<id>'`. The test fails if a finding has no question, or a question no evidence.

**Correcting a question.** Raise its `rev`. Its counts start again, and a withdrawn question comes back.

**Changing the order.** Add a version to `RANKING_CONFIGS` and point `RANKING_VERSION` at it.

**Turning it off.** Sonar preferences, "Suggest questions for the page I am on". Escape on a focused question ends the sequence.

**Analytics.** `/api/notifications/track`, kept 30 days. Template ids, finding ids, page category, level, position and how a run ended. The server drops every other field.

**How a run ended.** `answered` means complete, not right or useful. `no_data`, `degraded` and `failed` never count against a question. It is withdrawn after ten finished runs from five readers with half unanswered, and only when chance is an unlikely reason.

## Coverage

All families have questions for all three levels.

| Pages                                                             | Family                       | Subject                         | Needs in the plan                    |
| ----------------------------------------------------------------- | ---------------------------- | ------------------------------- | ------------------------------------ |
| /home, /home-dashboard, /trading, US Equities portfolio view      | Portfolio                    | Holdings, benchmark             | Quant Lab for holding-level risk     |
| /trading/mock                                                     | Mock trading                 | Mock holdings                   | Same                                 |
| US Equities, Watchlist, Terminal, Echo articles with a ticker     | Company                      | Company                         | Some need 13F, lobbying, SEC filings |
| Global Market Analysis, partner home, Echo home                   | Global markets               | Country picked on the power map | None                                 |
| OECD, World Bank, Global Empire Lighthouse                        | Macro data                   | None                            | None                                 |
| Politician Tracker, Committees, Capitol Watch, Inside the Capitol | Congressional trading        | None                            | None                                 |
| Government Contracts                                              | Government contracts         | None                            | Some need SEC filings, lobbying      |
| Lobbying                                                          | Lobbying                     | None                            | Lobbying data                        |
| Campaign Finance                                                  | Campaign finance             | None                            | None; lobbying data for one          |
| Agency Rulings, Regulatory Winds                                  | Regulation                   | Sector whose rules grew         | None; lobbying data for some         |
| Sanctions, Geopolitical Risk, Conflict                            | Sanctions, geopolitical risk | Country panel (risk, conflict)  | None                                 |
| Search Interest and Attention                                     | Public attention             | Company or brand that moved     | None                                 |
| Consumer Spending, Consumer Whispers                              | Consumer                     | None                            | None                                 |
| Institutional, Whale Moves, ETF Holdings, legendary investors     | Institutional ownership      | None                            | 13F data                             |
| Prediction markets, Crowd Forecasts, The Hive                     | Prediction markets           | None                            | Prediction market data               |
| Alternative markets, Real estate, Supply chain                    | Own families                 | None                            | None                                 |
| Quant Lab, Learning Center                                        | Portfolio and macro          | None                            | Quant Lab for risk                   |
| Council home, fund, research, meetings, compliance                | Council capabilities         | Council, resolved on the server | Active membership                    |

## Limits

- On a phone page whose content fills the line under the bar there is no question by the ibex; Sonar's window lists them. The Global Market Analysis map on a phone is one full-screen prompt.
- Icon only: Patents, Satellite Imagery, the preview datasets, account and messaging pages. Their tables are empty or Sonar has no dataset for them.
- A change in a portfolio's allocation over time is not a finding yet: no page loads past weights.
- An empty portfolio gets market questions. Sonar has no evidence source for "how should I start investing".

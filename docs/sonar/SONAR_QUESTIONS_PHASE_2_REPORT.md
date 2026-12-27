# Suggested Sonar questions, phase II: report

Dec 27, 2026. Browser runs used a synthetic account on a local production build; production was only read (aggregate counts). No live Sonar model run was made, so written answers were not judged. Reference: [SONAR_QUESTIONS.md](./SONAR_QUESTIONS.md).

## 1. Review of the previous implementation

Kept as it was: the ibex, the timing engine, page collision detection, plan checks before selection, and server checks at the research route. Confirmed and fixed: questions invisible on ordinary screens, two different Elo ladders, and three datasets Sonar could not read. Also found and fixed:

- A question asked from the Dashboard did not say which portfolio was on screen, so a reader with two was asked "which one?".
- Choosing another company started the sequence over, so one page could show more than five.
- The question sent had the ticker added in front of it, not the words the reader clicked.
- Two templates assumed a trend ("Why is geopolitical risk increasing?"). Both are reworded.

## 2. Visibility and placement defects

At 1440px the Dashboard, Home, Mock Trading and US Equities showed nothing until the reader scrolled: cards fill the corner, and only two places were tried.

## 3. Responsive placement

In order: above the ibex, beside it, a clear space within 460px of it, then one compact line in the empty part of the top bar or the strip under it. All pass the same collision test. The question in the bar carries a small ibex. On phones the page starts about 38px lower (48px on dataset pages) from first paint to leave that strip; larger screens are unchanged. Sonar's window lists the same questions.

Measured without scrolling, 13 pages at each size:

| Width            | Pages with a question | First seen, seconds | Frames over content | Sideways scroll |
| ---------------- | --------------------- | ------------------- | ------------------- | --------------- |
| 1920, 1600, 1440 | 10 of 13              | 0.9 to 3.0          | 0                   | 0               |
| 1366, 1280       | 11 of 13              | 0.9 to 1.9          | 0                   | 0               |
| 1024, 768        | 10 of 13              | 1.0 to 1.9          | 0                   | 0               |
| 390, 360         | 10 of 13              | 0.9 to 1.9          | 0                   | 0               |

The three without one are correct: Quant Lab shows its beta lock, Global Market Analysis its first-visit tour (a question can appear briefly before it opens) or, on phones, the rotate prompt, and the Watchlist has nothing selected.

| 1920                                                         | 1440                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| ![Dashboard at 1920](./questions-phase-2/dashboard-1920.png) | ![Mock Trading at 1440](./questions-phase-2/mock-trading-1440.png) |

| 1280                                                         | Phone                                                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![Dashboard at 1280](./questions-phase-2/dashboard-1280.png) | ![Mock Trading at 390](./questions-phase-2/mock-trading-390.png) |

## 4. Elo

`src/lib/elo-tiers.js` is the one definition of ids, names, thresholds, order and experience. The rating code, colours, season card, home widget, profile card, landing page and Sonar read it, and a test compares it with the database function. The thresholds are the ones ratings already use (1,000, 2,500, 5,000, 7,000, 8,500). The profile and leaderboard had shown progress against 600, 1,200, 1,800, 2,400 and 3,000; they now agree. No rating or rule changed. Production holds 70 ratings, all Novice, with none out of step, so nothing needs correcting.

## 5. Research signals

Pages register figures they have already loaded. `research-signals.js` holds 28 findings, each with its rule, comparison, freshness, coverage and levels. A missing, old or partial figure is never a finding. There is no request and no model call.

## 6. Signals by page

| Page                | Findings                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Portfolio           | Large holding, large sector, beta, benchmark correlation, behind, ahead, volatility, drawdown, risk share, several funds, cash, one asset class |
| Company             | Revenue growth and margin against five-year averages, earnings, P/E against peers, debt, a move twice the usual day                             |
| Agency Rulings      | Rules for a sector in 28 days against the 28 before                                                                                             |
| Search Interest     | Article views in 28 complete days against the 28 before                                                                                         |
| Consumer Spending   | Annual growth against the month before                                                                                                          |
| Risk and conflict   | Largest monthly rise in the index; deaths over 12 months                                                                                        |
| Campaign Finance    | Outside money against members above money for them                                                                                              |
| Other dataset pages | None yet: they show levels, not a comparison the page has loaded. They keep their page questions                                                |

No page loads portfolio volatility against the benchmark or drawdown today, so those two rules wait for a page to register the figures. The company page does not load ownership, trades, contracts or lobbying at the start, so those stay page questions. Past portfolio weights are not stored for a change in allocation.

## 7. Ranking and diversity

Plan, level, data and entity checks remove a question outright. The rest are scored on ten weights in `question-ranking.js` (`question-ranking-v1`); a finding and its size count most, measured usefulness 8 of 104. Repeating an objective, a finding or a kind of finding costs points, so a concentrated portfolio is also asked about its benchmark, risk and scenarios. The score is an order, not a probability. Actual selections for nine page contexts at three levels: [engine output](./SONAR_QUESTIONS_ENGINE_OUTPUT.md).

## 8. New dataset research

| Dataset          | State in production                             | Now                                                       |
| ---------------- | ----------------------------------------------- | --------------------------------------------------------- |
| Campaign Finance | 538 sitting members, 2026 cycle, updated hourly | Sonar source. Challengers are not covered, and it says so |
| Agency Rulings   | Federal Register, last 60 days                  | Sonar source. A sector tag is not an effect on a company  |
| Search Interest  | 26 topics, daily from Aug 6 to Dec 26           | Sonar source. Attention, not demand                       |
| Patents          | Empty table                                     | Icon only                                                 |
| Satellite        | Empty table                                     | Icon only                                                 |

They read the loaders the pages use; nothing new is collected. Tests used synthetic rows.

## 9. Continuous learning

One artifact and a nine-case benchmark (`suggested-questions`) ship with this change. Its two lessons are **pending** and inactive. A question whose finished runs go unanswered half the time (at least 8 runs, 3 readers) is withdrawn until its revision is raised. Nothing is promoted automatically and no model is retrained.

## 10. Usefulness

Events now cover visits with and without room, questions seen, clicks, runs started, answered, limited, unanswered and failed, follow-ups, ratings, dismissals and opt-outs. Usefulness needs 30 showings, 10 finished runs and 5 readers. It is 60% answers, 25% follow-ups and ratings, 15% clicks, and clicks count for nothing when answers were poor. No such events exist in production yet, so nothing is measured. The admin page at `/admin/sonar-learning` shows coverage, visibility and results.

## 11. Privacy and authorization

- Figures stay in the browser. The server keeps only known template and finding ids, page category, level, position and outcome, and drops the rest.
- The server compares a question's words with the selected company or country and refuses a mismatch before anything is charged.
- A portfolio source is one of the caller's own; no id can be named. Plan, council membership and quota checks are unchanged.
- Every plan tier and version was tested on every page family.

## 12. Performance

1440px, three pages, 12 seconds, questions on against off: about 0.05 to 0.07s more script time, 0 long tasks after load, up to 4 more requests, memory within 2 MB. Reading the page takes about 1 to 3 ms, 4 ms at most with questions on. The question never moves the page.

## 13. Tests

- New or extended: questions 46, native datasets 6, Elo 4, all pass. One runs each selected portfolio question through the portfolio engine on four synthetic accounts and requires an answer.
- Full suite: 175 pass and 9 fail. The same 9 fail with the same counts on `main` without this change (missing pgvector here, and older page checks).
- Browser: 3.0s on and 1.0s off, 19.0s in all; fast page changes leave one sequence; a company change keeps the total at five; hover and focus hold; Escape ends; opt-out shows none; a double click sends one request; a drawer moves the question away; a dialog hides it; a dense card grid is never covered. Phone sizes were emulated, not real devices.

## 14. Files

`src/lib/sonar/companion/`, `src/components/sonar/companion/`, `src/lib/elo-tiers.js` and its users, `src/lib/sonar/engine/native-datasets.js` and `sources-native.js`, `src/app/api/sonar/questions/health/`, the admin learning page, and the pages that register figures. The commit is the one that adds this file.

## 15. Remaining limitations

- No written Sonar answer was judged. The example in the engine output is the calculated portfolio answer.
- On phones the ibex itself still floats over the page's lower right corner, as it did before.
- A question already shown three times in a session is not shown again; after that the page shows only the ibex.
- The company findings depend on the provider returning five-year averages; without them there is no finding.

## 16. Decisions needed

1. **Two lessons** in `2026-12-27-suggested-questions-from-findings`: approve or reject.
2. **Search Interest migration.** Production lacks the `attention_type` column, so brand articles cannot be told apart from company ones. Sonar names the article instead. Applying it changes the production database.
3. **A paid check** of written answers for the three new datasets.

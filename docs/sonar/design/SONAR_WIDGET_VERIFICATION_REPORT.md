# Sonar widget: fidelity check and investor language

December 27, 2026.

## In short

1. **The widget was ignoring most of what a run brought back.** The engine sends about twenty kinds of records. The widget drew three. It now draws the ones that belong to the question, and names the rest in the methodology section.
2. **The seven investor questions are read correctly,** each with the right company, method and sources.
3. **New figurative wording is still hard.** On two unseen sets, written after the code was frozen, the first runs scored 27 of 54 and 25 of 50. Most misses got the general company answer.
4. **No calculation changed.** The widget prints values the engine already sent.
5. **The HTML reference has not arrived,** so the design was measured against the picture.

## Live checks

Asked on ezana.world in a signed-in account on December 27, after the release. These are real runs. The answer in every row stayed inside the 450 px window.

| Question                                                                                      | Result                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| How concentrated is my portfolio by sector?                                                   | Matches the reference figures: 62.6%, 17.2%, 69.8%, 8.1 of 9, beta 1.54                                                                                                                     |
| How has my portfolio performed against the market?                                            | -12.3% against -0.1% for SPY over six months, with correlation, beta and tracking error                                                                                                     |
| Is Microsoft financially healthy?                                                             | Revenue by year, latest results, segments. It had no chart before                                                                                                                           |
| Am I paying up for Costco?                                                                    | Multiples first, then growth and margins beside peers                                                                                                                                       |
| Is Tesla finding a floor?                                                                     | Price chart and indicators; says no confirmed floor                                                                                                                                         |
| How dependent is Lockheed Martin on government contracts, and which funds own the most of it? | Both parts drawn. It was answered about the portfolio before                                                                                                                                |
| What does free cash flow mean?                                                                | The definition, how it is worked out, what it leaves out                                                                                                                                    |
| How heavily shorted is Tesla right now?                                                       | Says the data is not available and shows the nearest record                                                                                                                                 |
| What set off the rally in Oracle?                                                             | Corrects the premise: the shares fell 9.47% over three months                                                                                                                               |
| What does life after Buffett look like?                                                       | Failed at first: Berkshire's ticker (BRK.B) was cut at the dot, so no Berkshire question found its company. Fixed. It now finds Berkshire and says that no record here settles who leads it |
| Would a value investor touch Walmart today?                                                   | Multiples, peers and results. Read as value investing, not ownership                                                                                                                        |
| What should keep an NVIDIA shareholder up at night?                                           | Leads with documented exposures: an export review, supply commitments, customer reliance                                                                                                    |
| How much of Apple's business comes from overseas?                                             | Regions from Apple's filing. The text called revenue outside the Americas "overseas"; the wording rule and the chart note were corrected after this run                                     |

Not checked live: dark mode and the sidebar, which were checked with made-up data. The full-screen page was not checked in this pass. The corrected Apple wording has not been asked again.

**Known gap:** the data behind Sonar has no dated record of Berkshire's current leadership, so that question gets an honest "not established" and not an answer.

| Before, live                                      | After, live                                     |
| ------------------------------------------------- | ----------------------------------------------- |
| ![](widget-answers/v2/live-before-definition.png) | ![](widget-answers/v2/live-after-microsoft.png) |

## 1. What was being dropped

| Lost before                                                                                                           | Now                                                                    |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Results, cash flow, segments, regions, peers, multiples, contracts, holders, Congress, lobbying, returns, correlation | Charts and figures, chosen by the kind of question                     |
| Records that arrived but do not suit the question                                                                     | Named under "Also read, not charted here"                              |
| A finding's comparison, and every implication after the first                                                         | Shown with the finding                                                 |
| The writer's longer notes and takeaways                                                                               | A closed "More detail" section                                         |
| Follow-up questions, when one of two lists was empty                                                                  | Shown                                                                  |
| Sources, company, headline and kind of a reopened answer                                                              | Shown. Charts are not stored with past answers, and the answer says so |
| The second half of a question about a price move                                                                      | Drawn under the price-move card                                        |

The component list is still the same eight types. Panels are turned into those types by `src/lib/sonar/presentation/panel-components.js`. A test reads the engine's own source files and fails if a new kind of record has neither a chart nor a name.

## 2. Against the picture

| Item                     | State                                                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Window                   | 450 by 680 px, resizable, nothing overflows sideways. Header and composer stay fixed while the answer scrolls                                 |
| Donut                    | Larger, thicker, percentage inside                                                                                                            |
| Capital and risk         | Capital now uses invested value, the same basis as the figure above it (it showed 15.6% beside 17.2% for one holding). The scale is 0 to 100% |
| Bars with one small loss | The zero line moves instead of halving every other bar                                                                                        |
| Single-row charts        | Shown as a figure                                                                                                                             |
| Performance answers      | Open with the return gap and the chart                                                                                                        |
| Header strip             | Two chips no longer crowd each other                                                                                                          |

**Remaining differences:**

- The sector name is beside the ring and not inside it. It would be under the 11 px minimum in the branding guide.
- The picture has a bookmark icon. There is no save feature behind it, so it was left out.
- The largest-holdings list shows five or six by reader level. The picture shows six.
- Exact spacing is unconfirmed without the HTML.

## 3. The seven questions

| Question                                            | Read as                        | What the method now requires                                                                                         |
| --------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| What set off the rally in Oracle?                   | Why a price moved              | Check that the rally happened first; separate dated events from plausible ones                                       |
| Would a value investor touch Walmart today?         | Valuation, then fundamentals   | Go through the usual value tests; say value investors differ; no recommendation; no margin of safety without a model |
| Is Tesla finding a floor?                           | Technical                      | Stabilization is not a confirmed reversal                                                                            |
| What should keep an NVIDIA shareholder up at night? | Company risk (new method)      | Order by exposure on record, never by an invented probability                                                        |
| What does life after Buffett look like?             | Leadership, Berkshire Hathaway | Establish who holds the post now from a dated record; do not assume the change is still to come                      |
| How much of Apple's business comes from overseas?   | Geographic exposure            | Use Apple's own regions; Americas is not the United States                                                           |
| Am I paying up for Costco?                          | Valuation of Costco            | Unchanged; also correct with a portfolio open                                                                        |

These are ideas and not seven handlers: a style of investing, a worry, a price finding a low, a person who stands for a company. The seven are kept as regression questions.

**Two faults found on the live site and fixed:**

- "How dependent is Lockheed Martin on government contracts, and which funds own the most of it?" was answered about the reader's portfolio, because "it" was taken to mean the open portfolio.
- "What does free cash flow mean?" was run as a company study and said the evidence did not cover it. Thirty terms now have fixed definitions, with no model call. They were written for this change and still need a person's review (`src/lib/sonar/finance/terms.js`).

## 4. Routing results

| Set                          | Questions | Right method | What it shows                                                     |
| ---------------------------- | --------- | ------------ | ----------------------------------------------------------------- |
| The seven and their variants | 15        | 15           | Regression only                                                   |
| Unseen set 1, first run      | 54        | 27           | Real first result. Then used to widen the ideas, so it passes now |
| Unseen set 2, first run      | 50        | 25           | Real first result. Locked, not tuned to                           |
| Earlier sets                 | 221       | 219          | Regression only                                                   |

Two rounds of wider word lists did not raise the first-run result. The next step is the meaning-based second stage. It is built and records its choices without using them. It should be compared with real questions before it is switched on.

The earlier locked set is retired, because the brief quoted questions from it. Its first-run record is unchanged. One expectation in an older set was widened: a question about Merck's risk factors now also accepts the new risk method.

## 5. The same components on the full Sonar page

Feasible, and portfolio answers already do it. A full redesign is not needed.

| Change                                                                                                                | Size                  |
| --------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Map the widget's colour tokens to the page's permanent white palette, so a dark-mode reader does not get dark cards   | Small                 |
| Register the panel charts as cards in `dashboard/cards.js`, and let `compose.js` choose them                          | Medium                |
| Stop duplicates: the board already draws rankings, contract years, ownership and technical cards. One owner per chart | Medium, the main risk |
| Add citation markers and the table view the page expects                                                              | Medium                |
| Wider layouts for bars and columns at 6 and 12 columns                                                                | Small                 |

Suggested order: definitions, fundamentals and geography first, since the board has the least for them. Keep the ranking, correlation, technical and memo cards as they are.

## 6. Tests

- All 199 test suites in `npm test` pass, as do lint, the branding guard, the type-size guard and the production build. The full suite was run again on the final code.
- The suggested question overlapped no card on the three pages checked, at desktop and phone width.
- New tests cover panels, dropped fields, partial or broken data, two-part questions, reopened answers, definitions and the unseen sets.

## 7. Screenshots with made-up data

|                                                |                                               |
| ---------------------------------------------- | --------------------------------------------- |
| ![](widget-answers/v2/concentration-light.png) | ![](widget-answers/v2/concentration-dark.png) |
| ![](widget-answers/v2/valuation-light.png)     | ![](widget-answers/v2/compound-dark.png)      |
| ![](widget-answers/v2/risk-light.png)          | ![](widget-answers/v2/geography-dark.png)     |
| ![](widget-answers/v2/definition-light.png)    | ![](widget-answers/v2/results-sidebar.png)    |

"Testco" and the TK holdings are invented. The earlier look is in `widget-answers/`.

## 8. Files

- **New:** `presentation/panel-components.js`, `presentation/answer-primitives.js`, `finance/terms.js`, `semantic/company-people.js`, three question sets and two result records.
- **Changed, display:** `answer-dashboard.js`, `companion/view.js`, `companion/relevance.js`, `saved.js`, `AnswerParts.jsx`, `ResearchAnswer.jsx`, `sonar-answer.css`, the companion window and renderer, `PortfolioAnswer.jsx`, `portfolio/words.js`.
- **Changed, research:** `research-intent.js`, `conversation.js`, `methodologies.js`, `portfolio/intent.js`, `catalyst-panel.js`, `engine.js`, `company-mentions.js`, `telemetry.js` (keeps takeaways and follow-ups with a stored answer).

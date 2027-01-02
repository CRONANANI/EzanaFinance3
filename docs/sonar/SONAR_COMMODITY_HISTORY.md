# Sonar: what past events did to commodity prices (Jan 2 2027)

## What it answers

General questions about wars, sanctions, trade bans, lost supply and recessions and what they do to commodity markets, and questions about which markets move together. No event has to be named or confirmed. A question about one recent event, a price this week, a stated percentage, a company or what to buy is not read this way (`src/lib/sonar/commodity/ask.js`).

## What was wrong

A question with a word for conflict and a word for prices was read as a check on one event in the news. That check is a single search. When it found nothing that could be dated, the whole answer was dropped, including oil prices that had already been read.

## How it works

| Part                            | What it does                                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `commodity/episodes.js`         | Dated events: month, region, markets touched, mechanism and a public source. No price outcome is written there                            |
| `commodity/universe.js`         | 21 benchmarks, each with its unit, the first month used and its caveat                                                                    |
| `commodity/read.js`             | Stored monthly prices and oil output by country. Each read has its own outcome, and a failed one is tried once more                       |
| `finmodel/event-study.js`       | Changes from the month before, the same by trading day, highest and lowest months, correlation of monthly log changes and rolling windows |
| `commodity/studies.js`          | The studies, in the shape every calculated part of an answer has                                                                          |
| `adaptive/commodity-history.js` | The same studies for the adaptive page, and a partial answer when a search about one event finds nothing                                  |

The page and the assistant draw one stored result. The order on the page is: answer, figures, the price with the events marked on it, the chart of events, each case, other markets in the same months, correlations, shorter periods, trading days, oil output, how it spreads. What was behind each case opens from its mark on the price. Where the price cannot be drawn, it is a list.

## The price with its events

`shock_price` is the stored monthly price, whole. Each event of `episodes.js` that touches the market is a mark in its month, with the price the month before, in that month and later, its source and its limit. Only an event the price covers is marked.

## What else moves gold

For gold, `read.js` also reads the dollar's broad index, the US policy rate and US consumer prices, all from public sources already stored. `shock_drivers` shows how often gold moved with the dollar and with the policy rate after inflation, month by month. It is a correlation and not a cause. Central bank buying is not measured. Without these series gold still has its history.

## Three reasons a history is missing

The reader left the source out, the plan leaves it out, or it did not answer. Each has its own sentence. Public prices are on every plan (`onPlan` in `engine/planner.js`).

The adaptive commodity answer (`runCommodity`) reads daily prices. With none, it shows the monthly averages on record and says that today's price was not read.

## Method

- The baseline is the average of the month before the event. Columns are the event month and 1, 3, 6 and 12 months on.
- A missing month stays missing. Two prices for one month stop the calculation.
- Correlations are of monthly log changes between months that follow each other, from 2000 on. Under 12 changes there is none, and under 36 it is called a small sample.
- Before 1987 Brent was not the benchmark. The embargo of 1973 and the war of 1980 are measured on Saudi Arabian Light, in a table of their own.
- Daily prices are futures, reach back five years and have their own table.

## Limits

- It describes. It does not separate an event from everything else that month.
- Prices are in dollars of the day.
- Oil output by country starts in 2010. Inventories, spare capacity and freight rates are not measured here.
- How a shock reaches airlines, importers or consumer prices is explained without amounts.

## Learning

Nine reviewed questions were added to the development set of the offline reading of questions, which stays off. Four weaknesses can now be named in review: an event that was not needed, a plan that left a part out, a source that was not read, and good evidence dropped because another part failed. No lesson was activated, and no price outcome is a label.

Tests: `npm run test:sonar-commodity-shocks` and `npm run test:sonar-refinement`.

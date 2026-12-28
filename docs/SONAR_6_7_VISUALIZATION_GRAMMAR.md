# Sonar 6.7 visualization grammar

Nov 29 2026. The prose version of `src/lib/sonar/dashboard/grammar.js` (version
`sonar-viz-grammar-6.7`). Sonar shows a piece of evidence in a chart form only when the
evidence's actual shape supports it. The question's wording decides which tasks matter
(`tasks.js`); the data decides which forms are valid. A form the data cannot support is
rejected with a stable code and never drawn with invented values.

## Analytical question to chart form

| Question asks for                                                                                      | Data shape needed                                                                  | Valid forms                                                | Invalid choices (and why)                                                                                                      |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Change over time (prices, revenue, spending, macro indicators, holdings over time)                     | 2+ dated observations, one unit, sorted unique dates                               | Line or area (`time_series`)                               | Donut (a trend is not a part of a whole); bars per date when the axis is continuous                                            |
| Price action with candles                                                                              | Real open, high, low and close for every bar                                       | Candlestick, with volume when stored                       | Candlestick from closes only (`candlestick_without_ohlc`); intraday bars from daily data                                       |
| Ranking or cross-sectional comparison (agencies, peers, sectors, countries, lobbying spend, positions) | 2+ entities with finite values                                                     | Horizontal bars (long labels), vertical bars, table        | Donut when categories overlap; a time axis                                                                                     |
| Composition of a whole                                                                                 | Mutually exclusive parts, non-negative, summing to the stated total (1% tolerance) | Stacked bar, treemap, allocation                           | Donut over overlapping categories (`composition_not_mutually_exclusive`); parts that do not add up (`composition_not_a_whole`) |
| Distribution (returns, multiples, volatility)                                                          | 20+ observations                                                                   | Histogram, box plot                                        | A distribution made from one aggregate or a handful of points (`distribution_too_few_observations`)                            |
| Relationship between two measures                                                                      | 5+ paired finite observations                                                      | Scatter                                                    | Causal language; a scatter of three companies (`too_few_observations`)                                                         |
| Events (Congress trades, filings, awards, executive changes, corporate actions)                        | Dated events, with announcement, transaction and filing dates kept apart           | Annotated timeline, activity over time                     | A timeline that merges filing and transaction dates                                                                            |
| Sensitivity (WACC vs terminal growth, growth vs margin, capex vs FCF)                                  | Every cell from the deterministic model                                            | Sensitivity matrix, heatmap                                | A matrix with an empty or estimated cell (`matrix_has_non_finite_cells`)                                                       |
| Decomposition (EV to equity, revenue bridge, attribution)                                              | Signed contributions plus any residual                                             | Waterfall or bridge                                        | A bridge whose steps do not reconcile                                                                                          |
| Geography                                                                                              | Geographically attributed observations                                             | Map (the dot map for country rankings)                     | A map because the question names a country                                                                                     |
| Verified relationships                                                                                 | Verified links only                                                                | Entity diagram                                             | Speculative links drawn as fact                                                                                                |
| Exact values, filings, sources                                                                         | Any                                                                                | Table                                                      | (a table is often the most professional choice)                                                                                |
| Qualitative evidence                                                                                   | None numeric                                                                       | No chart: evidence list, compact explanation, source table | Any numeric chart                                                                                                              |

## Rejection codes

| Code                                                        | Meaning                                                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `candlestick_without_ohlc`                                  | No open, high, low and close observations                                                               |
| `composition_not_mutually_exclusive`                        | The categories overlap, so they are not parts of one whole                                              |
| `composition_not_a_whole`                                   | The parts do not add up to the stated total                                                             |
| `matrix_has_non_finite_cells`                               | A matrix cell has no calculated value                                                                   |
| `incompatible_units`                                        | Two units (including two currencies) on one axis without a labelled transformation (`unitsTransformed`) |
| `mixed_cumulative_and_flow`                                 | A cumulative measure and a period flow on one series                                                    |
| `misaligned_time_axis`                                      | Duplicate or out-of-order dates                                                                         |
| `too_few_observations`, `distribution_too_few_observations` | Below the minimum for the form                                                                          |
| `non_finite_values`                                         | A value that is not a finite number                                                                     |
| `no_observed_values`                                        | Every point in the period is missing                                                                    |
| `unrelated_to_question`                                     | Serves none of the question's tasks (or a share-price series on a theme that does not need one)         |
| `redundant`                                                 | The same relationship as a card already selected                                                        |
| `below_budget_cutoff`                                       | Ranked below the visual budget for the research depth                                                   |
| `duplicate_valuation_summary`                               | The valuation section already shows this valuation                                                      |
| `valuation_not_requested`                                   | Valuation is not part of the question                                                                   |

## Missing data

An absent value stays missing, never a zero: the shape inspector counts missing and non-finite
values separately, and a chart with missing points shows them as gaps with a partial-data note.
When the remaining observations cannot support an honest chart, the composer chooses another
form or omits the card, and the limitation stays visible in the answer.

## Minimum observations

| Form                                                     | Minimum |
| -------------------------------------------------------- | ------- |
| Time series, candlestick, ranking, composition, activity | 2       |
| Scatter                                                  | 5       |
| Distribution                                             | 20      |
| Events                                                   | 1       |

## Dashboard card additions (Nov 29 2026)

| Representation               | Valid when                                                                  | Rejection codes                                                       |
| ---------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `candlestick`                | every bar has finite open, high, low, close (read from `bars` or `series`)  | `candlestick_without_ohlc`, `too_few_observations`                    |
| `relative`                   | two or more series, one marked `role: 'subject'`, at least two shared dates | `too_few_series`, `no_subject_series`, `misaligned_time_axis`         |
| `spark_table`                | two or more rows sharing at least two dates; rows keep their own scale      | `too_few_series`, `misaligned_time_axis`                              |
| `mirrored`                   | both flows non-negative and in one unit                                     | `mirrored_negative_values`, `incompatible_units`, `non_finite_values` |
| `composition` (`allocation`) | same rules as every composition: exclusive parts of a whole                 | `composition_not_mutually_exclusive`, `composition_not_a_whole`       |
| `calendar`                   | at least 14 dated days, counts non-negative                                 | `too_few_observations`, `non_finite_values`                           |
| `gauge`                      | value inside stated min and max                                             | `scale_not_stated`, `value_outside_scale`                             |
| `range`                      | low below high (value may sit outside, labelled)                            | `scale_not_stated`                                                    |
| `yield`                      | rate between 0 and 100%                                                     | (registry: rate or amount invalid)                                    |
| `stream`                     | at least 3 dated records                                                    | `too_few_observations`, `non_finite_values`                           |
| `feed`                       | at least 3 dated records with titles                                        | `too_few_observations`                                                |

A candlestick and a closing-price time series of the same security count as one price history
for redundancy.

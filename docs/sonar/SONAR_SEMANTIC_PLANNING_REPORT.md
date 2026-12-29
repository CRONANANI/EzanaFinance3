# Sonar: semantic understanding and dynamic research planning

December 28, 2026

## What a reader notices

- A question in unfamiliar words is compared by meaning with what each kind of research establishes, not only by the words it uses.
- A question that spans several subjects gets one plan that combines them, and one conclusion.
- "Why did it move?" with no period is measured over the move the prices show, and the answer names that period.
- Leadership questions show dated records: who signed as chief executive, what a Form 8-K announced, and what is only reported.
- When the data does not exist here, Sonar says so and draws nothing in its place.
- A past answer reopens with its charts. Nothing is run again and no usage is counted.
- The full Sonar page draws the widget's components for results, balance sheet, segments, regions, leadership and company events.

## Architecture

```
question
  -> A  rules            semantic/research-intent.js        certain and free
  -> B  meaning          semantic/capability-match.js       when A is unsure
  -> C  a model          semantic/model-intent.js           off
  -> capabilities        capabilities/research-capabilities.js
  -> one source plan     engine/compose-plan.js, engine/planner.js
  -> evidence, calculations, panels
  -> written answer      told which record is direct, context or a leading indicator
  -> checks in code      finance/figure-contract.js
  -> dashboard           presentation/answer-dashboard.js, stored-dashboard.js
```

## Routing

**Stage B.** Each capability has one to three sentences on what it establishes. The question, with its company masked, and those sentences go through the embedder already in use (gte-small, cached). The embedder scores every finance sentence high, so the scores are read against each other with weights fitted on 220 routing questions. An objective is accepted at a share that was right 83% of the time on questions left out of each fit, and at a higher one (87%) before it replaces a reading the rules already had.

| Test set                                                      | Rules alone | With meaning |
| ------------------------------------------------------------- | ----------- | ------------ |
| Held-out 4, company questions, before it joined the final fit | 19 of 41    | 30 of 41     |
| Held-out 5, written first and run once after freezing         | 5 of 30     | 11 of 30     |

Held-out 5 was written to be hard: every question is indirect. Meaning gave a wrong objective on 2 of its 30. The rest it left open, and those questions now read the evidence of the two nearest capabilities instead of a general list. That last step and the part-by-part reading of compound questions were added after the run and are not measured.

On the older sets, four of the 288 questions the rules read correctly now change, such as "Okay, but is it a good company?".

| Setting                    | Default | Effect                                                                                  |
| -------------------------- | ------- | --------------------------------------------------------------------------------------- |
| `SONAR_SEMANTIC_ROUTING`   | `on`    | `shadow` records only, `off` skips it                                                   |
| `SONAR_MODEL_INTENT`       | `off`   | `shadow` or `on` calls a model for questions A and B both leave open. This spends money |
| `SONAR_MODEL_INTENT_DAILY` | 200     | Most calls a day for each server instance                                               |

If the embedder is slow (over 0.7 seconds) or down, the rules decide as before. Changing a capability description switches stage B to recording only until it is measured again.

**Stage C** is written and tested with a stub. It has never called a model. It can return only known objectives, capabilities, datasets and limits, and only entities that are in the question.

## Capabilities

There are 26. Each declares its entities, required and context evidence, calculations, output, views and limit. Plan restrictions and proof are read from the registries that own them. `strategy_test` stays unavailable. Historical valuation runs in deep research only.

A plan reads each source once, gives each part a turn before any gets a second, and allows ten sources instead of eight when three or more parts are combined. There is no handler for any single question.

Scored with the live embedder, the brief's questions combine these parts:

| Question                                                                 | Capabilities                                                          |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Is the market underestimating the risks of Microsoft's AI spending?      | Risk, competitive position, capital investment, expectations          |
| Is Amazon spending too much to stay ahead?                               | Competitive position, capital investment, expectations, profitability |
| How much of Broadcom's success is already priced in?                     | Expectations, multiples, competitive position, profitability          |
| Which companies would struggle if Washington stopped spending so freely? | Federal procurement across listed companies                           |
| Why has Oracle's rally weakened?                                         | Price catalysts, over the move found                                  |

These were used in development, so they show that the parts combine and are not a measure of accuracy.

## Company events and leadership

| Source                | Reads                                                               | Cost                 |
| --------------------- | ------------------------------------------------------------------- | -------------------- |
| `corporate_events`    | Form 8-K filings by item number, from the SEC's free filing list    | None, cached 6 hours |
| `leadership_records`  | Insider filing titles, 8-K item 5.02, headlines, prediction markets | None                 |
| `balance_sheet`       | Cash, debt, liabilities, equity from stored SEC facts               | None                 |
| `contractor_exposure` | The 15 largest listed contractors, beside revenue                   | None                 |

A leadership record holds the company, person, post, announcement, effective and departure dates, status, source and evidence type. An appointment is in effect only once its date has passed. A headline or a market price never names the current chief executive. 8-K events also feed the price-move analysis.

## Time windows

A stated period is always kept, including "today", "the past month" and "since October". Otherwise a year of closes is cut into rises and falls that stand out for that stock, and the leg the wording points to becomes the window. The result says whether it is, for example, a fall inside a longer advance, gives the volume against the 60 sessions before, and offers another reading when a larger move of the same kind exists.

## Figures and missing data

- Every drawn figure carries its definition, numerator, denominator, unit, method, source and limit.
- Three checks run on the finished text: a complement of "Americas" is written as outside the Americas, federal obligations are not written as a share of revenue, and a statement resting only on a market price is marked as an opinion.
- Each missing dataset lists what may not replace it. A question that asks only for missing data reads no source and calls no model.

## Saved dashboards

The run's existing `report` column now holds a versioned record of the drawn components, at most 60 KB. **No migration is needed.** Runs from before today open as they did.

On every retrieval the server removes what the reader's plan no longer includes: charts, figures, evidence and any finding that cites them. A figure whose source is not known is removed too. If the plan cannot be read, the free plan applies. Deep runs follow the live rule: every dataset, while the plan still includes deep runs. Owner and council checks are unchanged.

## Files

| Area          | New                                                                                         | Changed                                                                   |
| ------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Understanding | `semantic/capability-match`, `calibration`, `resolve-intent`, `model-intent`, `unsupported` | `semantic/research-intent`                                                |
| Planning      | `capabilities/research-capabilities`, `engine/compose-plan`                                 | `engine/planner`, `methodologies`, `plan-check`                           |
| Evidence      | `engine/sources-corporate`, `engine/panel-evidence`, `corporate/*`, `catalysts/windows`     | `engine/engine`, `catalyst-panel`, `catalysts/*`                          |
| Figures       | `finance/figure-contract`                                                                   |                                                                           |
| Presentation  | `presentation/stored-dashboard`, `stored-record`, `board-panels`                            | `panel-components`, `answer-dashboard`, `ResearchAnswer`, `ResearchBoard` |
| Routes        |                                                                                             | `sonar/research`, `sonar/history`, `sonar/semantic-calibration`           |

`semantic/nearest-objective.js` is removed; stage B replaces it.

## Dependencies on infrastructure

- The Supabase `embed` function, already deployed.
- The SEC's filing service from the Vercel servers, with the user agent already in use.
- No new package, table or paid provider.

## What still limits it

1. No live model has written an answer with the new instructions. No paid evaluation was run.
2. The four new sources had not run in production when this was written. They are recorded as unproven.
3. Officer titles exist only for officers who filed since October 2026. Berkshire's filings say "See Remarks", so its chief executive depends on an 8-K or a headline.
4. 8-K wording varies. A name that cannot be read is shown as an unread change with its date.
5. Prices are daily closes. Moves inside a session are not seen.
6. Copies a reader saved before today keep their panels as they were saved. The plan limit covers research history, not those copies.
7. All held-out questions have the same author as the routing.

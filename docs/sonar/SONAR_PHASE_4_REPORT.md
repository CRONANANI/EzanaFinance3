# Sonar Phase IV: research intelligence (December 27, 2026)

## Read first

1. **The paid evaluation has not run.** A message at 15:49 said not to run it, and the brief at 15:52 approved it. Nothing was sent to a model. No capability is marked as having validated written answers.
2. **The writer's instructions changed and no live model has been tested with them.** The writer now gets the method for the question and the meaning of the measures. `SONAR_METHOD_BLOCK=off` removes the company part without a release.
3. **Two SQL files wait for you.** The Search Interest column meets your conditions, but Claude's safety check blocked the change to production. The lobbying function makes "who lobbies most" questions fast.
4. **The brief was cut off in section 8**, at "Portfolio performance". Everything up to that point is built. The distinction it starts to describe is built as recorded, mock, replayed and hypothetical results. Anything after it was not seen.

## What changed for a reader

| Question                                                                  | Before                                        | Now                                                                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| How does my technology exposure compare with the S&P 500?                 | Not treated as a portfolio question           | Sector weights beside the index, from the newest public filing of a fund that tracks it, dated and with coverage                     |
| Why has my portfolio behaved similarly to the S&P 500?                    | Said that it had                              | Measures the similarity, then shared companies, shared sectors and common movement, as features and not causes, and how to test them |
| If the market dropped 30%, what would my portfolio lose?                  | Answered for 20%                              | Answers for 30%                                                                                                                      |
| What diversification strategies could reduce my dependence on technology? | Not treated as a portfolio question           | Compares strategies with the trade-off of each                                                                                       |
| How dependent is a company on government contracts? (in the widget)       | Contract records could be left out            | Contract records are read first                                                                                                      |
| What does the technical picture look like? Who could succeed the CEO?     | The same eight sources for both               | Prices for the first; filings and news for the second, with a plain statement that no dataset records succession plans               |
| Company lobbying                                                          | Timed out in 19 of 22 runs and was empty in 3 | Reads an indexed summary                                                                                                             |

Correlation 0.78 now reads: "a straight-line model on SPY explains about 61% of its past daily return variation". A market fall reads as a "conditional market sensitivity estimate" and states the window, benchmark, weights, that beta is assumed to hold, and that alpha and company-specific losses are left out.

## What was built

- **Baseline** ([SONAR_BASELINE_2026-12-27.md](SONAR_BASELINE_2026-12-27.md)): production counts for every source, and nine places where documents and production disagreed.
- **Interpretation layer** (`src/lib/sonar/finance/interpretation.js`): ten measures with unit, window, assumptions and what each does not say. Eight kinds of misreading are refused in portfolio answers and fail an evaluation.
- **Research methods** (`engine/methodologies.js`): six methods. Each run records its intent, entities, horizon, benchmark, required and extra datasets, calculations, comparison group, limits, structure and charts. A dataset the reader names is never left out.
- **Research levels** (`capabilities/levels.js`): descriptive, comparative, diagnostic, scenario and strategic, each with the evidence it needs. Without evidence for a "why", explanations are given as hypotheses with what would test them.
- **Proof levels** (`capabilities/maturity.js`): 24 capabilities at level 3, 12 at level 2, 38 at level 1, 5 at level 0, none at 4 or 5. The level is separate from plans and switches nothing off. Two suggested questions wait, because their source returned nothing in 24 runs. The admin page shows the level and the next proof needed.
- **Evaluation**: ten result categories, 8 final questions kept apart from the 39 used in development, and the original answers preserved.
- **Lessons** ([review](learning/REVIEW_2026-12-27_ELEVEN_LESSONS.md)): each of the eleven reviewed alone. The three portfolio lessons are active. Of the other eight: four to approve after live answers, two to revise, one to hold, one to reject. Four new ones are inactive.

## How well it reads questions it has not seen

Three sets of questions were written with their expected result fixed first, and run once.

| Set | Right first time | Then                         |
| --- | ---------------- | ---------------------------- |
| 1   | 12 of 20         | Misses corrected, set reused |
| 2   | 12 of 18         | Misses corrected, set reused |
| 3   | 10 of 14         | Left as it is                |

So expect roughly seven in ten new wordings to get the intended method and level. A question that misses still gets the general research, as before. The score on questions used in development is 50 of 50 and says little.

## Checks

- All test suites pass, with a new one for this phase (`npm run test:sonar-methodologies`, 18 tests). The production build passes.
- The lobbying function was run on a throwaway PostgreSQL, and its query was timed against production with reads only.
- Browser, local build with test data: three pages at desktop, tablet and phone width, scrolled as a reader would. **No frame with the question over page content.** Three single frames out of about 9,900 were found first, where the question changed shape before it moved. That is fixed.
- Production was only read. No model was called.

## Not proven

- Any written answer by a live model, with or without the new method text.
- The lobbying and segment readers against production, until they run there.
- Portfolio answers on a real account: no portfolio run is stored in production.
- The product segment fallback assumes the yearly rows arrive, because the yearly regional rows from the same provider do.
- Product, brand and general topics are not told apart in Search Interest: the column holds company or brand.

## Decisions for you

1. Run the paid evaluation, or not. If yes, it needs a model key with credit and an end date. The limit stays at $8 and 271 requests, which covers the 8 final questions and most of the 39 others.
2. Run [SQL 3](sql/SQL_03_search_interest_attention_type.md) and [SQL 4](sql/SQL_04_lobbying_leaders_fast.md) in Supabase.
3. Send the rest of the brief from "Portfolio performance" in section 8.
4. Say whether investment memos should show contract and lobbying profiles on every plan ([baseline](SONAR_BASELINE_2026-12-27.md)).

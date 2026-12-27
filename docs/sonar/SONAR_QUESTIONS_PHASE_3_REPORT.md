# Suggested questions, Phase III: what questions may claim, and whether Sonar can answer them

Dec 27, 2026. Follows [Phase II](./SONAR_QUESTIONS_PHASE_2_REPORT.md). How it works now: [SONAR_QUESTIONS.md](./SONAR_QUESTIONS.md).

## Status

| Part                                                                   | State                                                        |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| Question wording, finding rules, capability contracts, ranking, levels | Done and tested                                              |
| Diversification answer, portfolio risk facts                           | Done; calculated answer tested, model wording not            |
| Written answers by the live model                                      | **Not run.** Suite ready, budget needs approval              |
| `attention_type` in production                                         | **Not applied.** Assessed and tested locally, needs approval |
| Lessons                                                                | **None activated.** Eleven wait for approval                 |
| Signed-in check on the live site                                       | **Not done.** No test account                                |

No capability is marked validated end to end. That needs a paid run and a person's review.

## What was wrong, and what changed

1. **Questions stated things nobody had checked.** Each finding now has a kind (one value, against its own average, against peers, between two periods, or an estimate). The engine refuses a question that says more. No finding today shows a trend or a cause. 52 templates were reworded.
2. **Sonar's abilities were described in several places.** One contract per capability is now derived from the registries that run the research. It states data, calculation, limits, plan and what has been proven. A question without a sound contract fails the tests. The browser engine reads only the short list of withheld capabilities.
3. **Three levels often got one question.** On six tested page types no question is shared between foundational and advanced, and at most two between neighbouring levels.
4. **Pages padded the list.** `question-ranking-v2` allows two questions per finding, and lets borrowed questions fill only the first three places. Some pages now show three or four questions. v1 is kept.
5. **An answer that came back counted as useful.** It now counts as complete only. Missing data and outages have their own outcomes and never count against a question. Withdrawal needs ten finished runs from five readers.

## Errors the new evaluation found in existing answers

The rubric was run on the 11 calculated portfolio answers. These are fixed and have tests:

- With one holding unpriced, Sonar said the other was "100% of the account" and carried 100% of its risk. It now names what could not be measured.
- A screened fund's effect was not described as a replay of past prices.
- Movement that factor funds do not explain was credited to "the particular companies you hold". It is now called unexplained.
- Some stated figures were missing from the evidence list the writer is allowed to use.

## The diversification question

_"Comparing my mock portfolio to the S&P 500, here it almost mirrors it. Can you help me come up with some strategies to diversify?"_

This is engine output for an **invented** account, without the model step (the first two paragraphs vary with the page's period):

> It leans the same way as SPY without mirroring it: correlation 0.78 ties about 61% of its daily variance to the index, and a beta of 1.33 makes its moves larger. [...] Correlation says whether the two move together, beta by how much, and tracking error how far apart their daily returns run, 12.9% a year here. Diversification is a separate question: how many different risks you hold.
>
> A hypothetical 20% fall in SPY implies about -26.5% for today's weights and -18.9% with multi-asset, if past betas held. They often do not in a sell-off.

It offers three approaches (multi-asset, international equity, sector-balanced equity), each with what it reduces and adds. Screenshots: [widget](./questions-phase-3/widget-diversify.png), [sidebar](./questions-phase-3/sidebar-diversify.png), [phone](./questions-phase-3/phone-diversify.png).

## Portfolio figures

| Figure                                                                        | State                                                                                                                                                                                          |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correlation, beta, volatility, benchmark volatility, tracking error, drawdown | Now registered by Mock Trading (the account's recorded values) and the portfolio page (today's holdings replayed). Each says which, and the risk figures on one page all come from one of them |
| Largest holding, sector, top five, cash, asset class                          | Registered                                                                                                                                                                                     |
| Risk by holding, covariance, risk-adjusted return, ETF overlap, scenarios     | Calculated in answers already; reused                                                                                                                                                          |
| Geography                                                                     | Partial: where companies are based, not where they earn. Not suggested                                                                                                                         |
| Currency                                                                      | Sensitivity to the US dollar only. Holdings all trade in dollars                                                                                                                               |
| Past weights                                                                  | Not stored, so no question about how an allocation changed                                                                                                                                     |

## Comparing two datasets

Nine pairs are declared, each with how records are matched, which periods overlap and what the comparison never shows ([list](./SONAR_CAPABILITIES.md)). Both sources must be planned and in the reader's plan. The question about article views and revenue appears only for a listed company's own article. Portfolio exposure to geopolitical risk is limited to oil price sensitivity, because revenue by country is not stored.

## Dataset pages

Added: more managers holding a stock (Institutional Ownership). Not added, because the comparison would be weak or Sonar cannot read the data behind it:

| Page                                                                          | Reason                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Supply chain                                                                  | The page compares transits with normal; Sonar has no source for them     |
| ETF holdings                                                                  | No comparison on the page, and no general research source                |
| Lobbying                                                                      | The page has a year-on-year total; Sonar's source ranks companies only   |
| Contracts                                                                     | Agency shares have no reference to compare with                          |
| Congress, sanctions, prediction markets, consumer credit, alternative markets | No comparison is loaded that a stated rule could use                     |
| Global indicators, Global Empire Lighthouse                                   | No finding added. A test still refuses questions about military strength |

## The nine failing suites

| Suite                                | Cause                                                 | Fix                                                   |
| ------------------------------------ | ----------------------------------------------------- | ----------------------------------------------------- |
| rls, reliability, sonar-portfolio-db | Missing database extension                            | `npm run setup:test-db` installs pgvector as CI does  |
| support, org-sonar, quant            | Outdated expectation                                  | Updated; each still guards its rule                   |
| retail-b                             | Test compared two timestamps taken milliseconds apart | Compares everything else, and that the time is recent |
| vendor-copy                          | Named a third-party tool the API page explains        | One exception, one file                               |
| chart-axes                           | Checked spacing on a hidden axis                      | Ignores hidden axes                                   |

None was a defect in the application.

## Tests

- `npm test`: all 186 suites pass.
- Production build passes. ESLint, branding, layer boundaries and learning checks pass.
- Browser, local build with test data: 32 page and size combinations, a question seen on 28, **no overlap** with page content. The other four are the Institutional page on a plan without that data.
- `format:check`, `lint:css`, `lint:type`, `lint:dead` and `check:copy` report problems in files this phase did not touch.
- One held-out benchmark expectation was corrected: it refused any "rules affect", including the hypothetical "How could new EPA rules affect energy companies?".

## Awaiting approval

1. [Written-answer evaluation](./evaluation/README.md): limit $8 and 271 requests.
2. [Search Interest migration](./evaluation/SEARCH_INTEREST_MIGRATION.md): low risk, and nothing needs it until brands are tracked.
3. [Lessons](./learning/APPROVAL_2026-12-27_QUESTIONS.md): of the two from Phase II, approve one after the evaluation and reject the other.

## Every changed question

Letters are the levels: foundational, intermediate, advanced. What the engine selects per level: [engine output](./SONAR_QUESTIONS_ENGINE_OUTPUT.md).

| Template               | Before                                                                | After                                                                          |
| ---------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `pf-sector-tilt`       | Is my {pf} too concentrated in one sector? (I)                        | How much of my {pf} sits in its largest sector? (I)                            |
| `pf-factors`           | Which factors explain my {pf}'s returns? (A)                          | Which factor funds has my {pf} moved with? (A)                                 |
| `pf-name-size`         | Is my largest position, {holding}, too big? (F)                       | How much does my largest position, {holding}, matter? (F)                      |
| `pf-name-cut`          | How could I reduce my {holding} position? (I)                         | How would trimming {holding} change my {pf}? (I)                               |
| `pf-sector-share`      | Does my {pf} lean too heavily on the {sector} sector? (F)             | How concentrated is my {pf} in the {sector} sector? (F)                        |
| `pf-like-index`        | Why does my {pf} move like {benchmarkName}? (F)                       | How closely does my {pf} track {benchmarkName}? (F)                            |
| `pf-too-close`         | Does my {pf} follow {benchmarkName} too closely? (I)                  | How much of my {pf}'s movement is {benchmarkName}'s? (I)                       |
| `pf-funds-own`         | What do the ETFs in my {pf} really own? (F)                           | What companies do the ETFs in my {pf} hold? (F)                                |
| `pf-cash-share`        | How is my {pf} allocation split between cash and investments? (FIA)   | How much of my {pf} is in cash? (FI)                                           |
| `pf-add-bonds`         | Would adding bonds lower my {pf}'s risk? (IA)                         | Would adding bonds have lowered my {pf}'s volatility? (IA)                     |
| `co-why`               | Why is {company} stock moving? (FI)                                   | What is behind {company}'s recent stock moves? (FI)                            |
| `co-risks`             | What risks threaten {company}'s earnings growth? (I)                  | What are the main risks to {company}'s earnings? (I)                           |
| `co-13f-fundamentals`  | Is institutional buying of {company} supported by fundamentals? (A)   | How do {company}'s institutional holdings compare with its fundamentals? (A)   |
| `co-growth-up-why`     | Why is {company}'s revenue growing faster? (FI)                       | Why is {company}'s revenue growth above its historical average? (F)            |
| `co-growth-hold`       | Can {company} sustain its revenue growth? (A)                         | What would keep {company}'s revenue growth above average? (A)                  |
| `co-growth-down-why`   | Why is {company}'s revenue growth slowing? (FIA)                      | Why is {company}'s revenue growth below its historical average? (F)            |
| `co-margin-down-why`   | Why are {company}'s margins below their usual level? (FI)             | What explains {company}'s below-average operating margins? (F)                 |
| `co-margin-down-peers` | How do {company}'s operating margins compare with its peers? (A)      | How do {company}'s below-average margins compare with its peers? (I)           |
| `co-margin-up-why`     | What is behind {company}'s margin expansion? (FIA)                    | What explains {company}'s above-average operating margins? (F)                 |
| `co-earnings-down-why` | Why did {company}'s earnings fall? (FIA)                              | Why are {company}'s earnings lower than a year ago? (F)                        |
| `co-premium-why`       | Why does {company} trade at a premium to its peers? (FI)              | Why does {company} trade at a higher P/E than its peers? (I)                   |
| `co-discount-why`      | Why does {company} trade at a discount to its peers? (FIA)            | Why does {company} trade at a lower P/E than its peers? (I)                    |
| `co-debt-service`      | Can {company} comfortably service its debt? (IA)                      | How does {company}'s debt compare with its cash flow? (IA)                     |
| `co-move-why`          | What moved {company} stock today? (FIA)                               | What moved {company} stock in the latest session? (FI)                         |
| `ct-drivers`           | What is driving {country}'s economic growth? (I)                      | What explains {country}'s latest economic growth rate? (I)                     |
| `ct-geo`               | How has geopolitical risk changed in {country}? (FI)                  | How has the geopolitical risk index moved for {country}? (FI)                  |
| `cg-buying`            | Which stocks are politicians buying? (F)                              | Which stocks have politicians reported buying? (F)                             |
| `cg-sectors`           | Which sectors is Congress buying most? (I)                            | Which sectors has Congress reported buying most? (I)                           |
| `cg-contractors`       | Which defense contractors is Congress buying? (A)                     | Which defense contractors has Congress reported buying? (A)                    |
| `gc-congress`          | Which defense contractors is Congress buying? (A)                     | Which defense contractors has Congress reported buying? (A)                    |
| `cf-raised`            | Which members of Congress raised the most campaign money? (FI)        | Which sitting members of Congress raised the most campaign money? (FI)         |
| `cf-party`             | Which party has raised more campaign money? (FI)                      | Which party's sitting members have raised more campaign money? (FI)            |
| `cf-pac-share`         | How much campaign money comes from political action committees? (IA)  | How much of sitting members' campaign money comes from PACs? (IA)              |
| `cf-groups`            | Which outside groups spend the most campaign money? (IA)              | Which outside groups spend the most campaign money on sitting members? (IA)    |
| `cf-lobby`             | How does campaign money compare with lobbying spending? (A)           | How does members' campaign money compare with corporate lobbying spending? (A) |
| `fr-sectors`           | Which sectors are getting the most new federal rules? (FI)            | Which sectors do most recent federal rules relate to? (FI)                     |
| `fr-sector`            | Which new federal rules affect {sector} companies? (FIA)              | Which recent federal rules are relevant to the {sector} sector? (FI)           |
| `fr-health`            | Which new federal rules affect healthcare companies? (I)              | Which recent federal rules are relevant to the healthcare sector? (I)          |
| `fr-energy-cost`       | How could recent federal rules change costs for energy companies? (A) | What compliance costs could recent federal energy rules involve? (A)           |
| `fr-finance`           | Which final rules take effect soon for financial companies? (A)       | Which recent final rules for financial companies take effect soon? (A)         |
| `at-what`              | What does public attention tell investors? (F)                        | What can Wikipedia article views tell investors? (F)                           |
| `at-most`              | Which companies are getting the most public attention? (FI)           | Which tracked companies have the most Wikipedia article views? (FI)            |
| `at-topic`             | How has public attention on {topic} changed? (FI)                     | How have Wikipedia views of {topic} changed? (FI)                              |
| `at-losing`            | Which companies are losing public attention? (IA)                     | Which tracked companies' Wikipedia views fell the most? (IA)                   |
| `at-revenue`           | Does public attention on {topic} match its revenue growth? (IA)       | How do Wikipedia views of {topic} compare with its revenue growth? (IA)        |
| `cs-slower-why`        | Why is US retail spending growing more slowly? (FI)                   | Why was US retail sales growth lower than the month before? (FI)               |
| `cs-slower-exposed`    | Which consumer companies are most exposed to slower US spending? (IA) | Which consumer companies are most exposed to US consumer spending? (IA)        |
| `gr-why`               | What is driving geopolitical risk now? (F)                            | What explains the current level of geopolitical risk? (F)                      |
| `gr-highest`           | Which countries have the highest geopolitical risk? (FI)              | Which countries have the highest geopolitical risk readings? (FI)              |
| `gr-china-chips`       | Are semiconductor stocks too dependent on China? (A)                  | How dependent are semiconductor companies on revenue from China? (A)           |
| `gr-country`           | How has geopolitical risk changed in {country}? (FI)                  | How has the geopolitical risk index moved for {country}? (FI)                  |
| `gr-country-assets`    | Which assets react when geopolitical risk rises in {country}? (IA)    | How could higher geopolitical risk in {country} reach commodity markets? (A)   |

### New questions

| Template                  | Levels | Question                                                                   |
| ------------------------- | ------ | -------------------------------------------------------------------------- |
| `pf-market-sens`          | IA     | How sensitive is my {pf} to the overall market?                            |
| `pf-distinct`             | A      | Which investments have moved least with my {pf}?                           |
| `pf-oil`                  | A      | How sensitive is my {pf} to oil prices?                                    |
| `pf-strays-size`          | I      | How far has my {pf} strayed from {benchmarkName}?                          |
| `co-awards-revenue`       | A      | How do {company}'s federal contract awards compare with its revenue?       |
| `co-congress-13f`         | A      | How do Congress trades and institutional holdings in {company} compare?    |
| `co-growth-up-segments`   | I      | Which segments explain {company}'s above-average revenue growth?           |
| `co-growth-down-segments` | I      | Which segments explain {company}'s below-average revenue growth?           |
| `co-growth-back`          | A      | What would return {company}'s revenue growth to its average?               |
| `co-margin-up-peers`      | I      | How do {company}'s above-average margins compare with its peers?           |
| `co-earnings-down-source` | I      | Are {company}'s lower earnings from sales or margins?                      |
| `co-earnings-down-pe`     | A      | What do {company}'s lower earnings mean for its P/E ratio?                 |
| `co-premium-mean`         | F      | What does a higher P/E than peers mean for {company}?                      |
| `co-discount-mean`        | F      | What does a lower P/E than peers mean for {company}?                       |
| `co-discount-test`        | A      | Do growth and margins explain {company}'s lower P/E than peers?            |
| `co-move-size`            | A      | How unusual was {company}'s latest stock move?                             |
| `fr-sector-lobby`         | A      | How does lobbying by {sector} companies line up with recent federal rules? |
| `in-holders-change`       | FI     | How have institutional holdings in {security} changed?                     |
| `in-holders-congress`     | A      | How do Congress trades and institutional holdings in {security} compare?   |

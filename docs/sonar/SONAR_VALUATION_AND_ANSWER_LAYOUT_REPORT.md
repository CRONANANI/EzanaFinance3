# Sonar: one answer layout, and valuations that are worked out

January 1, 2027. What changed, why, and what it does not do. It continues `SONAR_RESEARCH_INTEGRATION_AND_DATA_RELIABILITY_REPORT.md`.

## Why a valuation question could come back with no figures

Three faults stood behind one refusal.

1. **The company was never found.** Companies were recognised from lists kept in the code, and after them by sending the whole question to a name search. A company that had just listed was on no list, and a whole question is no name. Without a company the question went to a path that reads articles and no market data.
2. **The model belonged to deep research.** A standard answer had one multiple. The question "is it overvalued?" was sent on with nothing to answer it.
3. **The model refused the companies people ask about.** It needs positive operating income, a beta and past market values. A new company that makes a loss has none of them, and everything else that had been read was dropped with the model.

A fourth hid the other three: every failed read looked the same. A plan limit, a slow answer and a company with no record all came back as nothing.

## What changed

| Part               | Now                                                                                                                                                                                                          | Where                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| Which company      | The name or ticker is taken out of the question and looked up in the SEC's register. Everyday words need a capital or a word like "stock". A name with no listing is said to have none. No ticker is guessed | `entities/issuer.js`            |
| Where it is sent   | Any wording that asks whether a company is worth its price goes to standard research, which saves one result for the page and the assistant                                                                  | `landing-query/route.js`        |
| What is read       | Each read has an outcome. Only a passing failure is tried again, once. A miss is kept for minutes and not for hours                                                                                          | `engine/provider.js`            |
| How it is valued   | See the next table                                                                                                                                                                                           | `scenario/valuation-case.js`    |
| How it is laid out | Seven parts in one order on research, quick and country answers. An empty part has no heading and no link. The assistant draws the same components and folds the models away                                 | `dashboard/skeleton.js`         |
| What watches it    | A daily check of what the market-data provider returns for an old listing, a new one and names with none                                                                                                     | `api/cron/sonar-provider-check` |

## Methods

| Method                                   | Supported | Notes                                                                                                     |
| ---------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------- |
| Multiples of the past year               | Yes       | None on a loss or a negative figure. Market value when cash or debt is missing, and it says so            |
| Multiple of next year's expected revenue | Yes       | Only where analysts' estimates were read                                                                  |
| Peers                                    | Yes       | The industry list, plus the companies the question names. The middle leaves out the company asked about   |
| Cash flow model, operating drivers       | Yes       | The existing model, where the company has the figures for it                                              |
| Cash flow model, revenue and cash margin | Yes       | New. For a company the other refuses. Its margins are labelled as an illustration                         |
| Three cases and a grid of rates          | Yes       | Each cell is a full run. No case has a likelihood                                                         |
| What today's price needs                 | Yes       | Revenue, growth, margin or discount rate, one at a time                                                   |
| Today's profit with no growth            | Yes       | Only with a profit                                                                                        |
| Book value and return on it              | Yes       | New. Banks, insurers and brokers                                                                          |
| Property trusts                          | Multiples | Funds from operations are not in the data                                                                 |
| Dividend discount, sum of the parts      | No        | Segment margins and payout forecasts are not in the data                                                  |
| Funding rounds of a private company      | No method | The answer says there is no market price. A reported round is evidence with its date and never a multiple |

The cash margin arithmetic gives the worked example of the brief to the nearest billion. The example lives in a test and in no answer.

## What an answer never does

It does not say a company cannot be assessed while there are figures, name a case as the value, call one quarter times four a year, set a euro result beside a dollar price, or advise a trade.

## The trained reading of questions

`scripts/sonar-intent-candidate.mjs` fits one small model for each kind of question on the ideas the planner already finds. It was trained on 62 written questions, with limits set on 39 others and a regression run on 55 more. On valuation it did as well as the rules. On most other kinds it did worse. That regression set had been read before, so this is not an independent result: independent quality is not measured.

It is stored with the status `candidate`, unapproved, and a test fails if anything that answers a question imports it. It added no model call. The rules decide, as before.

## Limits

- The market-data provider decides how soon a new listing has statements and estimates. Until then the company's SEC figures stand in where it has filed them as data, and the answer names what is missing.
- A prospectus is not read by Sonar. Its figures appear when the market-data provider has entered them. Until then a company whose only accounts are in one has no model.
- The balance sheet of a new listing can be older than the listing. The money raised and debt that became shares are then not in it, and the answer says so.
- The detailed model in deep research holds growth at 30% a year. Where analysts expect more than 35%, the cases follow the analysts, so the two differ and the answer says why.
- The adaptive reports keep their own order of sections. Their list leaves out links to parts that are not on the page.
- Peers come from an industry list kept by hand. A company in an industry with no list has no peer table.
- No migration was needed. No paid model evaluation ran.

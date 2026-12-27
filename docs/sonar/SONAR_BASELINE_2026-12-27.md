# Sonar baseline before Phase IV (December 27, 2026)

What each part of Sonar did in production before anything was changed, against what the documents and registries said. Production was read with aggregate queries only. No reader's question or answer was opened.

## In one table

| Check                                       | Result                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Stored research runs, Nov 5 to Dec 27       | 93                                                                                          |
| Runs whose written step was not used        | 27 (last on Nov 28)                                                                         |
| Stored portfolio runs                       | **0**. The portfolio answers are tested on invented accounts and not yet seen in production |
| Sources registered                          | 41                                                                                          |
| Sources that returned records at least once | 32                                                                                          |
| Sources that ran and never returned one     | 4: `product_segments`, `lobbying_company`, `lobbying_associations`, `fund_mandate`          |
| Capabilities with a live written evaluation | 0                                                                                           |

The per-source counts are in `src/lib/sonar/capabilities/maturity.js`, and the level each capability reaches is in [SONAR_CAPABILITIES.md](SONAR_CAPABILITIES.md).

## Where the registries and production disagreed

| Documented as                                                    | What production showed                                                                                                                                     | Now                                                                                                                                                                                 |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company lobbying is an available source                          | Timed out in 19 of 22 runs, no records in the other 3. The database rebuilt a cleaned name for 232,000 filings on every call                               | Reads the indexed filing summary the Lobbying page uses                                                                                                                             |
| Lobbying leaders is an available source                          | Timed out in 4 of 5 runs, same cause                                                                                                                       | Faster function written and tested. **It needs one SQL file run in Supabase, [SQL_04](sql/SQL_04_lobbying_leaders_fast.md).** Until then the old one is used and may still time out |
| Product segments is an available source                          | No record in 24 of 24 runs. Quarterly rows never arrive, and the failure was recorded as a success                                                         | Falls back to the fiscal year, labelled as one. Its two suggested questions wait until a run returns records                                                                        |
| A source that fails is recorded as failed                        | Nine readers returned an empty list on a database error, so a failed read looked like "no records"                                                         | They report the failure                                                                                                                                                             |
| A question about government contracts reads the contract records | At the depth the widget uses, eight sources run and all tied, so the contracts reader was the one dropped                                                  | A method's own evidence is planned first                                                                                                                                            |
| The planner adapts to the question                               | "What does the technical picture look like?", "Who could succeed the CEO?" and "Why did the stock fall?" about one company all read the same eight sources | Six methods (valuation, technical, price move, government dependence, geopolitical exposure, succession)                                                                            |
| "How does my technology exposure compare with the S&P 500?"      | Not recognised as a portfolio question                                                                                                                     | Answered from public fund filings                                                                                                                                                   |
| "If the market dropped 30%"                                      | Answered for 20%: only the present tense was read                                                                                                          | Reads the size in either tense                                                                                                                                                      |
| Correlation, explained variation and beta are kept apart         | One answer said a share of variance "is the index's own", another that correlation is "how often" two things move together                                 | One interpretation layer, and a check that refuses those readings                                                                                                                   |

## Found and not changed

- `contracts_profile` and `lobbying_profile` (used in investment memos) do not carry the plan gate that `contracts_history` and `lobbying_company` have. Whether a memo should include them for every plan is a product decision.
- `lobbying_associations` and `fund_mandate` returned nothing in the 6 and 5 runs that called them. The first needs a trade group on file for the company, the second a council fund. Both may be right for those runs.
- `federal_rules`, `public_attention`, `campaign_finance`, `customer_capex` and `ipo_filings` are in no stored run. The first three have current records.

## Refresh the counts

```sql
select replace(leg, 'task:', '') as source,
       count(*) as runs,
       count(*) filter (where ok) as without_error,
       count(*) filter (where ok and coalesce(substring(note from 'items=(\d+)')::int, 0) > 0) as with_records,
       max(created_at)::date as last_run
  from sonar_research_events
 where leg like 'task:%'
 group by 1
 order by 2 desc;
```

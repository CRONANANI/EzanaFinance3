# Sonar: industry supply-chain research and the full-width Desk Summary (Dec 13 2026)

Trigger: "Tell me more about the major bottlenecks the supply industry in fashion is facing."
Sonar answered with a generic history, asked for evidence it should have retrieved, cited
nothing and drew no chart.

## 1. Root cause (from production logs, request `tt4bx-1797203456214-06aedc75c178`)

| Step               | What happened                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Adaptive router    | `scenario: null, confidence: 0, executable: false`. No scenario recognised an industry question that names no company. |
| Fallback           | The old landing pipeline: `understand: open_question`, `resolve: none` (no ticker), `retrieve: retrieved 0`, `news 0`. |
| Synthesis          | `synthesize-general` on Haiku with no evidence. The logged usage has `web_search_requests: undefined`: no search ran.  |
| Grounding guard    | Flagged one claim and regenerated; the regenerated text then explained it needed current evidence.                     |
| Charts             | No dataset was read, so the chart chooser received no quantitative data and the Charts and Data section was empty.     |
| Guest entitlements | Not the cause. The same path runs for signed-in readers; nothing in the trace was skipped for the guest.               |

So: **no executable scenario existed for an industry-level supply question; the general
fallback does no retrieval; and web search did not run on that path.**

Configuration: `SONAR_WEB_SEARCH` gates web search on the general path, and
`SONAR_ADAPTIVE_WEB_SEARCH=on` gates it for adaptive research steps. Listing the production
environment variables was refused (403), so their values are **not verified**. The logs from
the last 24 hours show no Sonar request with a web search, which is consistent with both
being off. See section 9.

## 2. Desk Summary: full width (every answer)

`SonarDeskSummary.jsx` / `sonar-desk-summary.css` is the one Desk Summary. The persistent
right-hand evidence column (`grid-template-columns: minmax(0, 1fr) minmax(260px, 32%)`, plus
the 960px and 600px container variants) is **removed from the grid**, not hidden.

- Grid: `'head actions' / 'main main' / 'foot foot' / 'panel panel'`. Headline, summary and
  takeaways span the card. Save, Share and More stay in the header's compact action area.
- Footer: an **Evidence & sources (N)** control (N is the board's deduplicated source count)
  beside the board's own actions (Run deep research, remaining pings). It opens the list on
  demand under the footer; "View all N sources" jumps to the full section (`#sa-sources`).
  With no sources it is a one-line statement, not an empty panel.
- Padding and gaps tightened (card 16px, rows 10px); a typical answer is about 210 to 240px tall.
- The loading skeleton has the same shape (header, headline, three lines, footer), so nothing
  shifts when the answer or its evidence arrives.
- Boards now pass up to eight evidence rows (`deskSourceRows(x, 8)`) for the on-demand list.
- **The adaptive report now uses the same Desk Summary** instead of its own hero, so ping,
  country, research, adaptive, deep, follow-up, saved and degraded answers all share one card.

## 3. Industry supply-chain scenario (C10, extended)

- `src/lib/sonar/adaptive/industry-supply.js`:
  - `industryIntent`: industry plus supply intent (bottlenecks, constraints, lead times,
    dependence, exposure, input costs, margins). No ticker needed; a named company keeps its
    own route.
  - Industries: fashion and apparel, semiconductors, automotive and EVs, aerospace,
    pharmaceuticals, agriculture, energy. Each has stages, research dimensions and the input
    series Ezana holds.
- `router.js`: puts C10 first and sets `plan.industry` when that intent is found and no
  geo-economic, currency or explainer route claimed the question.
- `orchestrator.js`: C10 runs `runIndustrySupply` when `plan.industry` is set, otherwise the
  existing sourced brief. If it can read nothing, the old pipeline answers on the same
  reservation, so a reader is never charged twice.

The run is concurrent and bounded:

1. Input prices from Ezana: World Bank Pink Sheet, monthly, five years (each 6s).
2. The global economic policy uncertainty index (an aggregate proxy, labelled as such).
3. One live research call: at most 5 web searches, within the request deadline.
4. The news cache (3.5s).

Routing for the brief's questions (all tested):

| Question                                                                          | Industry        | Intent        |
| --------------------------------------------------------------------------------- | --------------- | ------------- |
| Tell me more about the major bottlenecks the supply industry in fashion is facing | fashion         | bottlenecks   |
| What are the major bottlenecks in the semiconductor industry?                     | semiconductors  | bottlenecks   |
| What is limiting global electric vehicle production?                              | automotive      | bottlenecks   |
| Why are aerospace manufacturing lead times increasing?                            | aerospace       | bottlenecks   |
| What supply chain risks are pharmaceutical companies facing?                      | pharmaceuticals | bottlenecks   |
| How dependent is the apparel industry on China?                                   | fashion         | dependence    |
| Which fashion retailers are most exposed to rising transportation costs?          | fashion         | cost_exposure |
| How could higher cotton prices affect fashion retail margins?                     | fashion         | input_margin  |

Unrelated questions (an RSI, a country's economy, a succession, a definition, "fashion week")
do not get industry research.

## 4. Evidence and validation

- `validateIndustryReply`:
  - A URL survives only if the search returned it in that call.
  - A finding or bottleneck with no surviving link is labelled interpretation.
  - Severity must be one of Very high, High, Elevated, Moderate or Low. A percentage or a
    score is dropped. Direction must be Rising, Easing, Stable or Unclear.
  - Stage keys must exist in the industry's stages.
  - A reported figure needs a retrieved link and a number.
  - A company's exposure is "disclosed" only with a source; otherwise it is "inferred".
  - The model's own headline is used only when something is sourced.
- The prompt tells the model to treat web pages as untrusted, never write URLs from memory,
  and keep each figure's classification, denominator and period.
- `schema.js` checks the new section types. A bottleneck row loses unknown citations and is
  marked interpretation if none remain.
- Kinds are labelled on the page:
  - Measured: Pink Sheet prices.
  - Proxy: the policy uncertainty index.
  - Reported: a source's figure.
  - Analytical assessment: severity and direction.
  - Hypothetical: the margin model.
  - Inferred: company channels without a source.
- When research fails, the lead states what was measured and that no bottleneck is asserted
  from memory, and the Limits section names what is missing. The generic "I would need to
  verify" text cannot occur on this path.

## 5. Charts and components (order follows the wireframe)

1. Desk Summary.
2. **Key intelligence** (`kpi_strip`): the two main input prices with year-on-year change,
   policy uncertainty (Proxy), and up to two Reported figures. Each has its date, unit and
   source.
3. **Input prices** (`series_chart`): several inputs rebased to 100 at the first month all
   have a value; a missing month is a gap. A single input is drawn in its own units. It sits
   at about 62% width beside:
4. **Bottleneck assessment** (new `bottleneck_assessment`): constraint, stage, direction, a
   severity chip (a word, never colour alone). Expanding a row shows the evidence, its
   citations and the financial transmission.
5. **Where pressure sits across the supply chain** (new `supply_chain_flow`): conceptual
   stages in order, with constraints only where the research tied them. Hidden when none are
   placed.
6. What the evidence shows (`key_findings`).
7. **Public market implications** (`impact_network`): company, channel, disclosed or inferred.
8. **Gross margin sensitivity** (new `margin_model`): eight assumptions on sliders,
   deterministic arithmetic (`industry-margin.js`), the method stated, labelled hypothetical
   and not a forecast.
9. Indicators to monitor, recent coverage, Evidence and sources, Limits, follow-ups.

Sections with no data are omitted. The industry layout is set per run (`built._order`);
other scenarios are unchanged. On phones, long monthly axes now keep every other label.

## 6. Data sources

| Source                                                                               | Status                                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World Bank Pink Sheet (`macro_series_values`, source `pinksheet`)                    | Integrated, monthly to Nov 2026. Used: cotton, Brent, nickel, aluminum, copper, urea, DAP, potash, gas.                                                 |
| Economic Policy Uncertainty (`epu`)                                                  | Integrated; global index used as a labelled proxy                                                                                                       |
| News cache                                                                           | Integrated                                                                                                                                              |
| OTEXA, UN Comtrade/WITS, NY Fed GSCPI, USDA, ILOSTAT series, USTR, CBP, EDGAR, USFIA | **Not stored as Ezana datasets.** They are named as priority sources in the research prompt and reach the page only as cited pages the search returned. |

No new provider was added. Each needs an access, licence and rate-limit review first (see
section 9).

## 7. Deep Research

Not changed. The regular ping now does real research. Entitlements, quotas and locks are
untouched.

## 8. Tests

| Suite                                                                                                                                                                                                                 | Result                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `test:sonar-industry-supply` (new): 11 routing regressions, unrelated questions, arithmetic, reply validator, end to end with fixtures, research down, every source down, an industry with no inputs, layout contract | 25 pass                           |
| `test:sonar-adaptive`                                                                                                                                                                                                 | 131 pass                          |
| `test:sonar-6-7`, `universal-dashboard`, `correctness-repair`, `response-repair`, `presentation`, `answer-sections`, `contents`, `workspace`, `glass-spacing`, `universal-architecture`, `live-regression`            | all pass                          |
| `sonar-analyst-evals`, `sonar-heldout`, `sonar-objectives` (report scripts)                                                                                                                                           | identical totals before and after |
| `lint:branding`, `test:em-dash`, eslint                                                                                                                                                                               | clean                             |

Two older layout tests that asserted the 32% column were rewritten to the new contract.

**Live provider verification: not done.** No model or web call can be made from this
environment, and production web search appears to be off. Everything above is fixture-tested.

## 9. Needs your approval or credentials

1. **Turn on adaptive web search in production**: set `SONAR_ADAPTIVE_WEB_SEARCH=on` in Vercel.
   - Without it, the industry answer still runs: real input prices, the margin model, the news
     cache and an honest "could not be verified" lead.
   - It will not show sourced bottlenecks, findings or company channels.
   - Cost: one model call with at most 5 searches per industry ping.
2. **Optional dataset integrations**, each needing a licence and terms review:
   - US apparel imports by country (OTEXA): the ranked country bars and sourcing-migration
     chart in the wireframe;
   - the NY Fed GSCPI: the supply pressure chart.
3. **Live smoke test** after (1), with an authorised session: the triggering question and two
   variants.

## 10. Screenshots

The screenshots were rendered from the real components:

- Input prices: real Ezana production series, Dec 2021 to Nov 2026.
- Research text: a placeholder fixture, stamped "QA FIXTURE".

|                                           |                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------- |
| Desk Summary before (32% evidence column) | ![](screens/before-desk-summary.png)                                  |
| Desk Summary after                        | ![](screens/after-desk-summary.png)                                   |
| Evidence opened on demand                 | ![](screens/after-desk-evidence-open.png)                             |
| Loading skeleton                          | ![](screens/after-desk-skeleton.png)                                  |
| Full report, 1440                         | ![](screens/after-report-1440.png)                                    |
| 1920                                      | ![](screens/after-report-1920-top.png)                                |
| Light, 1440                               | ![](screens/after-report-light-1440-top.png)                          |
| 768                                       | ![](screens/after-report-768-top.png)                                 |
| 390                                       | ![](screens/after-report-390.png)                                     |
| Live research down                        | ![](screens/after-research-down-1440.png)                             |
| Wireframes received                       | ![](screens/wireframe-proposed.png) ![](screens/wireframe-mockup.png) |

Performance: four reads in parallel and one bounded model call. The page adds one small
client module (`SonarIndustrySections.jsx`) inside the already-loaded adaptive report bundle.

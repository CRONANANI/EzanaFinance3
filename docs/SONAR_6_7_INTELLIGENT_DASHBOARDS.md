# Sonar 6.7: intelligent dashboard composition

Nov 29 2026. Every full Sonar research answer keeps one Desk Summary at the top. The cards under
it are now selected, ordered and sized for the question and the evidence, by a deterministic
composer that sits between the research engine and the board. It also introduces an opaque,
compact Sonar design-token layer.

Companion docs: `docs/SONAR_6_7_VISUALIZATION_GRAMMAR.md` (which chart forms are valid for which
evidence) and `docs/SONAR_6_7_VALIDATION.md` (tests, rendered scenarios, regressions).

## 1. Architecture overview

```
research engine (unchanged)          evidence, calculations, visualizations, findings, models
  -> visualization plan              insight/viz-plan.js: dedupe, measure relevance, caps (unchanged)
  -> presentation plan               presentation/planner.js: registry component, sufficiency (unchanged)
  -> dashboard composer (new)        dashboard/compose.js:
       analytical tasks              dashboard/tasks.js (reuses the run's analytical intent)
       data-shape inspection         dashboard/grammar.js
       scoring, redundancy, budget   dashboard/compose.js
       reading order and spans       packDetailRows (the board's own packer)
       validated spec                validateDashboardSpec
  -> ResearchBoard renders the spec  one bento cell per card, each inside an error boundary
```

The three responsibilities stay separate. The research engine decides evidence and numbers.
The composer decides which existing, verified results to show and how prominently. The board
renders them with the Ezana components. The composer cannot add data, and it cannot render a
card type that is not registered. A spec that fails validation is ignored, and the board falls
back to its previous layout.

## 2. Existing components reused

- `ResearchBoard` and its cells: the Executive answer (Desk Summary), ranking Snapshot, KPI
  strip, Findings, Research team, Limits, Sources strip and Gaps.
- `LineChart`, `RankingModule` and `SonarAdaptiveVisual`: every presentation-registry
  component (metric card, research table, exposure breakdown, ranking evolution, heatmap,
  activity matrix, activity timeline, securities monitor).
- `ValuationSnapshot`, `ValuationSection` and the Sonar 6.6 `ModellingWorkbench` (unchanged,
  deterministic).
- `planVisualizations` and `planPresentation` (unchanged), the presentation registry's
  sufficiency checks (`presentation/registry.js`), `boardSpans` / `packDetailRows`,
  `anchorCells`, `canRender` and the twelve answer sections.

## 3. Design references and adapted patterns

The brief named three 21st.dev components (Creator Dashboard, Finance Bento, Web3 Bento). They
were not in the upload (only the brief was), so they were not inspected. The patterns the brief
lists were adapted:

- 12-column bento with mixed spans.
- A dominant primary chart.
- A compact KPI rail beside it.
- Tight gaps (the brief's 8 to 10px target, against the references' 12 to 14px).
- Opaque surfaces with tonal separation.
- Embedded table views.
- Consistent card headers.

No component code, demo data, branding, colour theme or 26 to 28px radius was copied.

## 4. Visual composition pipeline

`composeDashboard({ question, intent, spec, depth, candidates })` runs in this order:

1. **Classify** the analytical tasks and theme (section 5).
2. **Sort** candidates into non-visual cards (summary, KPIs, evidence, valuation) and visual cards.
3. **Apply non-visual rules.** Pinned evidence cards are always kept. Valuation de-duplication is
   in section 19. A ranking snapshot needs a ranking task.
4. **Check visuals**:
   - grammar (`grammarRejection`);
   - availability;
   - relevance to the tasks (zero means `unrelated_to_question`);
   - score;
   - redundancy by representation, measure and unit;
   - the visual budget by depth (quick 2, standard 4, deep 6).
5. **Drop a ranking snapshot** that shows the same five rows as a selected ranking chart.
6. **Order** the cards: group, then priority, then the research order.
7. **Size** the cards (section 11), then pack them with `packDetailRows` at 12 and 6 columns.
8. **Emit** the spec, with a reason on every selected card and a code on every rejected one.

## 5. Research intent classification

`classifyTasks` takes three inputs and calls no model:

- **The question.** Cue patterns cover 18 tasks: technical, sensitivity, valuation, scenario,
  lobbying, ownership, government, leadership, macro, comparison, correlation, distribution,
  composition, ranking, event, trend, risk and geography.
- **The run's analytical intent.** Its objectives map to tasks (`insight/intent.js`).
- **The query family.** The family maps to a theme (lobbying, government contracts,
  institutional flows, valuation, currency stress and others).

The theme is the most specific theme matched. The order of precedence is technical,
valuation, sensitivity, lobbying, ownership, government, leadership, macro, comparison,
ranking, event, trend; `general` applies when nothing matches.

Task weights work as follows:

- the theme's own task has weight 1;
- tasks the question names, or the theme implies, have weight 0.6;
- secondary intent objectives have weight 0.4.

## 6. Data-shape analysis

For each candidate, `inspectShape` reports:

- the representation and observation count;
- the entity count and units (including per-series units);
- missing and non-finite values;
- whether OHLC data exists;
- whether the parts form a whole, and whether they are mutually exclusive;
- whether every matrix cell is finite;
- the number of paired points.

Missing values are counted apart from zeros.

## 7. Visualization selection rules

See `SONAR_6_7_VISUALIZATION_GRAMMAR.md`. Two rules sit beyond the grammar:

- On a specific theme, a chart must serve one of the theme's tasks. On a generic question
  (general, trend, ranking, comparison, event), the research plan's own "answers the question"
  marking is enough.
- A share-price series belongs only to technical, comparison, general, trend and event answers.
  A DCF, lobbying, ownership or macro answer does not get the price chart.

## 8. Candidate scoring

The score runs from 0 to 100:

```
score = 50 relevance + 20 quality + 15 primary + 10 interaction + 5 (1 - complexity)
```

| Component   | How it is valued                                           |
| ----------- | ---------------------------------------------------------- |
| Relevance   | Task fit between the representation and the weighted tasks |
| Quality     | 1 when ready, 0.6 when partial                             |
| Primary     | Set when the research plan marked the chart as primary     |
| Interaction | 1 when the card has a table view                           |
| Complexity  | Matrix and table 0.6, metric 0.1, otherwise 0.3            |

Ties break on the research order, then on the id, so the ordering is fully deterministic. The
composition inspector shows each score.

## 9. Card registry

`dashboard/cards.js` (`sonar-cards-6.7`) registers 15 types:

| Group                   | Card types                                            |
| ----------------------- | ----------------------------------------------------- |
| Summary and context     | `desk_summary`, `lead`, `composition_result`          |
| At a glance             | `ranking_snapshot`, `valuation_snapshot`, `kpi_strip` |
| Visual                  | `visual`, `activity`                                  |
| Evidence                | `findings`, `research_team`                           |
| Valuation               | `valuation_model`                                     |
| Methodology and sources | `unavailable`, `methodology`, `sources`, `gaps`       |

Each type defines:

- its family and reading-order group;
- preferred, minimum and mid-width spans;
- the height it reserves;
- whether it is pinned or counts against the budget;
- its interactions and accessible alternative.

Visual spans are set per representation (`VISUAL_SPANS`). For example, a time series is 8
columns at minimum 6, a ranking 6 at minimum 4, and a table or events card 12.

## 10. Dashboard specification

```
{
  version: 'sonar-dashboard-6.7', researchIntent, researchIntentLabel, tasks, depth, budget,
  deskSummary: 'exec',
  layout: { density: 'compact', grid: '12-column', columns: { wide: 12, mid: 6, narrow: 1 } },
  cards: [{ id, type, title, family, representation, priority, row,
            span: { wide, mid, min }, minHeight, layout, dataRef, reason,
            provenance: { sources, evidenceIds }, coverage, missing, interactions, alt, score }],
  rejected: [{ id, type, title, reason, label, detail }],
  trace: [{ id, representation, shape, score parts, outcome }]
}
```

`validateDashboardSpec` rejects a spec that fails any of these checks:

- the version;
- no cards;
- the Desk Summary not first;
- duplicate ids;
- unregistered types;
- spans outside 1 to 12 (wide) or 1 to 6 (mid);
- invalid heights;
- unknown representations;
- missing reasons;
- any row that does not span exactly 12 columns.

The spec references data by `dataRef`; it never copies data arrays.

## 11. Grid composition rules

- 12 columns wide, 6 at mid width and 1 on a phone. These are the existing container
  queries keyed off the board's own width.
- The Desk Summary and the KPI strip come first. A KPI strip of three or four tiles takes a row.
- A strip of one or two tiles followed by the lead visual becomes a 4-column side rail with
  stacked tiles, beside the lead visual at 8 columns.
- Otherwise the lead visual is prominent. A compact card that follows it (minimum 4 columns or
  fewer) sits beside it at 4; two wide charts share the row 6 and 6; a lone lead visual takes
  the full row.
- `packDetailRows` closes every row at exactly 12 columns by widening its cards. There is never
  a lone narrow column or an empty slot.
- Reading order: summary, lead and composition, snapshot, KPIs, the valuation model on a
  valuation question, visuals, findings and team, the valuation model otherwise, unavailable
  analyses, methodology, sources and gaps.

## 12. Design tokens

`src/components/sonar/sonar-tokens.css` is declared on `.san`, `.srb` and `.snr-band`, so
`var(--card-bg)` resolves in each container's own theme:

| Token group       | Tokens                                                                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces          | `--sonar-surface`, `--sonar-surface-2`, `--sonar-surface-3`                                                                                                                                 |
| Shadow and radius | `--sonar-shadow`, `--sonar-radius` (12px), `--sonar-radius-tile`                                                                                                                            |
| Text              | `--sonar-text`, `--sonar-text-2`, `--sonar-text-3`                                                                                                                                          |
| Rhythm            | `--sonar-gap` (10px), `--sonar-gap-dense` (8px), `--sonar-pad` (16px 18px), `--sonar-pad-chart`, `--sonar-title-gap` (10px), `--sonar-section-gap` (12px)                                   |
| Chart palette     | `--sonar-series-primary`, `--sonar-series-benchmark`, `--sonar-series-compare`, `--sonar-forecast`, `--sonar-uncertainty`, `--sonar-pos`, `--sonar-neg`, `--sonar-neutral`, `--sonar-focus` |

On phones, the gaps drop to 8px and padding to 12px 14px. Every value derives from
`theme-variables.css`, and the branding guard is clean.

## 13. Card opacity changes

| Surface                                                                          | Before                                      | After                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------ |
| Research board card (`--srb-panel`, dark)                                        | black 34% transparent                       | `--card-bg`, opaque (measured `rgb(15, 21, 25)`) |
| Tiles inside cards (`--srb-row`)                                                 | black 24% transparent                       | emerald 5% over `--card-bg`, opaque              |
| Answer frame panel and row (`--san-panel`, `--san-row`), so the Desk Summary too | black 34% / 22%                             | `--sonar-surface` / `--sonar-surface-2`          |
| Valuation and workbench cards (`.vsn-card`)                                      | `--surface-card` (transparent in dark mode) | `--sonar-surface`                                |
| `/datasets` band answer cards (`--snr-panel`)                                    | alpha 0.54                                  | alpha 0.96                                       |
| Run bar under the board, evidence button                                         | black 30% / 26%                             | Sonar surfaces                                   |

Modals, tooltips and overlays were not changed. That includes the deep research overlay, the
sign-up overlay and the chart hover cards.

## 14. Chart style system

Charts keep their existing renderers and now share the token layer:

- one semantic palette (primary series, benchmark, comparison, forecast, uncertainty band,
  positive, negative, neutral);
- mono numerals;
- the 11px axis ticks enforced by the branding guard;
- table views on ranking and table cards;
- scroll shadows on horizontally scrolling tables.

Colour is never the only distinction: units, labels and the table view carry it too.

## 15. Responsive behaviour

The board was measured in a real browser at 1440, 1024, 390 and 320px across all eight
scenarios. There was no horizontal overflow at any width.

| Width       | Layout                                                                            |
| ----------- | --------------------------------------------------------------------------------- |
| 1440        | Dense multi-column bento                                                          |
| 1024        | Six columns: cards stack in reading order and the primary visual keeps full width |
| 390 and 320 | One column, 8px gaps, tables scroll with edge shadows                             |

The KPI side rail applies only at the 12-column width.

## 16. Interaction contracts

Existing interactions are unchanged:

- tooltips and crosshair inspection;
- the chart and table toggle, table sorting, search and export on research tables;
- citations and finding flags;
- the Desk Summary's Market Context range;
- the workbench's deterministic assumption edits (Sonar 6.6, no model call).

The composer adds no control, and no interaction triggers a research request or a provider
call. Each card renders inside `SonarCardBoundary`, so one failing card cannot take down the
answer.

## 17. Source and citation integration

Each card carries `provenance` (`sources`, `evidenceIds`) from its result. Charts show their
source line. The Desk Summary keeps its citations and its Evidence and sources card. The
Methodology, Sources and Gaps cards are pinned, so limitations stay visible: a free answer's
data gaps are never dropped by the budget.

## 18. Financial data integrity

- **No invented values.** The composer never invents, interpolates or rounds data. It only
  chooses among verified results.
- **Grammar refusals.** The grammar refuses any form the data cannot support (section 6 and
  the grammar doc).
- **Missing stays missing.** A missing value stays missing, not zero.
- **Unrelated themes are rejected.** No government, ownership or valuation card appears on an
  answer whose theme does not include it.
- **No cosmetic indicators.** No confidence gauge or probability is added. The KPI strip's
  confidence tile is the run's defined confidence grade (engine/confidence.js), already shown
  before 6.7.
- **Contract data rules hold.** The Palantir scenario keeps contract obligations apart from
  revenue, and the award-scope gate (6.5.2) still withholds award-level ratios.

## 19. Sonar 6.6 modelling integration

The `valuation_model` card is `ValuationSection` with its `ModellingWorkbench`. Neither was
changed.

- **On a valuation, sensitivity or scenario question:** the model card follows the KPIs
  directly and leads the answer. The separate `ValuationSnapshot` is rejected as
  `duplicate_valuation_summary`, and all source disclosures stay inside the model card.
- **On a general, comparison, trend or risk question about a company:** the snapshot and the
  model keep their earlier places.
- **On any other specific theme:** both are rejected as `valuation_not_requested`.

## 20. Organizational Sonar compatibility

Organizational reports (`SonarReportPage`, then `ResearchReport`, then `ResearchBoard`) use the
same composer. The composer is a pure function of the state it is given, which is already
loaded under the organization's access rules and RLS. It reads nothing else, and it adds no
card that the state does not contain. The Team Hub was not changed.

## 21. Performance

The composer:

- is a pure synchronous function, run once per render of a finished answer;
- makes no fetch call and no model call;
- loads no new dependency;
- produces a spec under 20 KB in the tests.

Chart renderers and their lazy loading are unchanged.

## 22. Testing

`npm run test:sonar-6-7` (`scripts/check-sonar-6-7.mjs`) runs 43 deterministic tests: card
selection, data compatibility, layout, rendering safety, performance and cost, the design
system, and the eight scenarios run through the real presentation planner. It is part of
`npm test`. Results are in `SONAR_6_7_VALIDATION.md`.

## 23. Visual verification

All eight scenarios were rendered through the real `ResearchBoard` on the gated development
page `/dev/sonar-dashboards?case=<key>`, using headless Chrome and Playwright. The page returns
404 in production unless `SONAR_DEV_FIXTURES=1`. Screenshots are in `docs/sonar/6-7-qa/`:
eight at 1440px, two at 390px.

Fixes the browser pass surfaced:

- **Desk Summary blank.** The Market Context slot reserved 360px even when no market data
  existed, which left a 300px blank in the card. The reservation is now released when the
  empty state renders.
- **KPI stretch.** A one- or two-tile KPI strip stretched beside a tall chart. It now becomes
  a stacked side rail.
- **Redundant snapshot.** The ranking snapshot duplicated the ranking chart. It is now
  rejected as redundant.
- **Phone gaps.** The phone gap override sat on the container itself, so it never applied. It
  now sits on the board's descendants.
- **Hidden columns.** A clipped peer table at 390px gave no hint of hidden columns. Scroll
  shadows were added.
- **Empty methodology cell.** An empty methodology cell rendered when there were no
  methodology lines. It is now omitted.

## 24. Known limitations

- **References missing.** The three 21st.dev reference files were not supplied, so the density
  comparison rests on the brief's stated values.
- **Composer scope.** The composer runs on `ResearchBoard` (standard and deep research,
  personal and organizational).
  - The quick-ping boards (`SonarPingBoard`, `SonarCountryBoard`) and the congressional
    activity board keep their existing specialized layouts.
  - Those boards do share the new opaque surfaces and compact gaps.
- **No new chart renderers.** Candlestick, distribution, scatter, sensitivity and waterfall
  are defined in the grammar and registry, and their data is validated. They render only where
  an existing component exists (the valuation section draws the 6.6 sensitivity grids). A new
  standalone renderer for each is follow-up work.
- **Inherited helper wording.** Some methodology lines come from existing board helpers
  (`methodologyLines`). On fixture data they can read generically, for example a ranking
  approach line on a non-ranking question. That wording predates 6.7.
- **Government contracts.** Award-level coverage remains partial
  (`docs/SONAR_GOV_CONTRACTS_WORKSTREAM.md`), and the composer does not change that.

## 25. Files changed

**New:**

- `src/lib/sonar/dashboard/compose.js`, `grammar.js`, `tasks.js`, `cards.js`, `fixtures.js`
  (fixtures are test and development only).
- `src/components/sonar/dashboard/SonarCardBoundary.jsx`,
  `SonarCompositionInspector.jsx` (development only).
- `src/components/sonar/sonar-tokens.css`.
- `src/app/dev/sonar-dashboards/page.js` and `DashboardsClient.jsx` (gated).
- `scripts/check-sonar-6-7.mjs`.
- `docs/SONAR_6_7_*.md` and `docs/sonar/6-7-qa/*.webp`.

**Changed:**

- `src/components/sonar/research/ResearchBoard.jsx`: composer integration, per-chart cells,
  error boundaries, inspector.
- `research-board.css`, `sonar-answer-frame.css`, `sonar-desk-summary.css`,
  `valuation/valuation.css`, `deep-research.css`, `landing/sonar-band.css`: opaque surfaces,
  compact rhythm, the Market Context reservation fix.
- `SonarAnswerFrame.jsx`: imports the token layer.
- `package.json`: `test:sonar-6-7`, added to `npm test`.

## 26. Dashboard card library additions (Nov 29 2026)

Five reference dashboards were supplied (a Spark Table, and Analytics, Web3, Finance and
Creator bento dashboards, all shadcn, Tailwind and TypeScript). Per the 6.7 rules they were not
installed: no TypeScript migration, no shadcn, no demo data, no creator or credit badges, no
third-party colour themes. The analytical patterns worth having were rebuilt as Ezana-native
JavaScript components on the Sonar tokens, registered in the presentation registry and the
dashboard grammar, so the composer selects them only when the evidence has the right shape.

| Card (component id)                           | Visualization type     | Adapted from                                                    | Draws only when                                                                                                    |
| --------------------------------------------- | ---------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Candlestick (`price-candlestick`)             | `candlestick`, `ohlc`  | Finance crypto OHLC rows                                        | every session has finite open, high, low, close; high and low bracket the body                                     |
| Relative performance (`relative-performance`) | `relative_performance` | Web3 portfolio vs benchmark, Creator previous-period comparison | a subject and at least one benchmark share at least two dates; lines rebased to 100, benchmark dashed, range pills |
| Measures with sparklines (`spark-table`)      | `spark_table`          | Spark Table                                                     | at least two measures share an axis; one crosshair moves every row; change chip coloured by `goodDirection`        |
| Opposing flows (`mirrored-flow`)              | `mirrored_flow`        | Analytics mirrored sessions, Finance cash-flow waves            | both flows are non-negative magnitudes in one unit; drawn as exact bars, not smoothed waves                        |
| Allocation (`allocation-bar`)                 | `allocation`           | Web3 allocation bar, Finance tick gauge                         | parts are mutually exclusive and sum to the stated total; overlapping categories fall back to values, never shares |
| Activity calendar (`activity-calendar`)       | `calendar`             | Creator activity calendar with streak and best day              | at least 14 dated, non-negative daily counts; a missing day is blank, a zero day is muted                          |

Every card has a table view (`table-views.js`), keyboard scrubbing or focus where it has a
readout, an `aria-live` readout, a text equivalent, and honours `prefers-reduced-motion`.
Shared code: `src/components/sonar/charts/dashboard-chart-kit.js` (finite scales, gap-aware
line paths, `useScrub`) and `sonar-dashboard-cards.css` (scoped `sdc-`, tokens only).

Composer changes: the representations `relative`, `spark_table`, `mirrored` and `calendar`
(with spans and minimum observations), new rejection codes `too_few_series`,
`no_subject_series` and `mirrored_negative_values`, and one redundancy rule: a candlestick and a
closing-price line of the same security are one price history, so only the higher scoring is
kept (the candlestick, which carries a table view, when real OHLC exists).

Deliberately not adapted: count-up number animation (a figure must be stable and readable at
once), the seasonality radar (polar area distorts comparison; the existing activity matrix shows
seasonality) and the treemap (Sonar already has the investment-universe heatmap). The Web3
tiles first left out here were added the same day (section 27).

Fixtures: NVIDIA technical now uses real-shaped OHLC and a relative-performance card (the
close-only candlestick is still refused); Palantir adds an award-type allocation; rates and the
dollar adds a related-measures spark table; a ninth scenario, Tesla insider filings, exercises
the calendar and opposing flows. QA captures: `docs/sonar/6-7-qa/cards-*.webp`.

## 27. Gas, liquidity range, staking, block stream and live feed tiles (Nov 29 2026)

At the founder's request the five Web3 dashboard tiles were added. Each is generalised so it
draws from any source with the right shape: the on-chain inputs (gas in gwei, staking APR,
blocks, transfers) when a crypto source supplies them, and Sonar's own evidence otherwise. No
chain data source is connected today, so in production these render only for evidence that
already exists (RSI, 52-week ranges, dividends, award actions, insider trades); the Ethereum
scenario is fixture data on the development page only.

| Tile (component id)               | Visualization type         | Draws only when                                                                                                                     | Sonar uses                                                           |
| --------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Gauge (`gauge-tile`)              | `gauge`                    | min and max are stated and the reading sits inside them; optional labelled bands                                                    | gas against its 30-day range, RSI 0 to 100, percentiles, utilisation |
| Position in range (`range-tile`)  | `range`                    | low below high; out-of-range values are labelled, not clipped; optional marks                                                       | 52-week range, analyst target range, DCF value range, liquidity band |
| Yield and payments (`yield-tile`) | `yield`                    | a rate between 0 and 100%; amount non-negative; per year = amount x rate, stated                                                    | staking APR, dividend yield and next payment, coupons                |
| Latest records (`event-stream`)   | `sequence`, `block_stream` | at least three dated records; sizes non-negative; ages from the payload's as-of time                                                | blocks, award actions, filings                                       |
| Activity feed (`live-feed`)       | `feed`, `live_feed`        | at least three dated records with a title; "Live" only when the source is live and the newest record is inside its freshness window | transfers, insider and congressional trades, award actions           |

Each tile has a table view and a text equivalent. Amounts in native units keep their label and
sensible decimals (`fmtAmount`: 9.4 gwei, 0.214 ETH). Grammar: new representations `gauge`,
`range`, `yield`, `stream`, `feed` and rejection codes `scale_not_stated` and
`value_outside_scale`. Task cues: "transfers", "transactions" and "blocks" read as event
questions, and "staking yield" or "dividend yield" no longer reads as a macro rates question.

Fixtures: a tenth scenario, Ethereum network (gas gauge, staking yield, latest blocks, transfer
feed); Tesla insiders adds the transaction feed; Microsoft adds its 52-week range. The browser
pass also fixed a pre-existing overflow: research line charts now print large axis ticks
compactly (75B), so a 12-digit tick no longer spills into the neighbouring card.
QA captures: `docs/sonar/6-7-qa/tiles-*.webp`. Tests: 52 to 59.

## Targeted composition refinements (Nov 29)

Additive changes to the composer above. Nothing in the 6.7 selection rules was replaced.

**Valuation parts as separate cards.** `src/lib/sonar/dashboard/valuation-parts.js` breaks a 6.6 modelling result into composable cards: summary, forecast, scenarios, sensitivity, drivers, assumptions with integrity, comps, and context.

- Every card is a view of the same `WorkbenchProvider` state, mounted once per answer in `ResearchBoard`. That state holds the snapshot spec, the edits, and the live `recalculate` result. A WACC, margin or capex edit therefore moves every card to the same numbers, and none of them calculates on its own.
- `selectValuationParts` picks parts from the 6.6 plan (ops, focus, preferred sensitivity) and the question:
  - a DCF question gets summary, forecast, sensitivity, scenarios and assumptions;
  - a what-if or sensitivity question adds the drivers card, which leads after the summary;
  - follow-ups such as "Change WACC to 10%" add drivers;
  - comps appear only for peer questions, and context only on deep runs;
  - a value never appears without its assumptions.
- When the 6.6 run did not produce a DCF, the single 6.6 card is kept.

**Height-aware bento** (replaced on January 2, 2027 by `packRows`, see section 17 of the design system). `layout.js packBento` kept reading order and only changes geometry:

- one tall card can sit beside two stacked short cards (`data-rows="2"`);
- a short card in a row with a much taller one keeps its natural height (`data-natural`) instead of stretching into an empty panel;
- extreme height pairs are split across rows.

It is CSS grid only (no masonry), active at the 1080px container width. The 10px and 8px gaps are unchanged.

**Candlestick and RSI.** `technical.js` validates an adaptive `ohlcv_technical` section and does no computation of its own:

- dates must be ordered and closes finite; OHLC must be consistent; RSI must be in 0..100; at least 30 bars.
- When the section is valid, the board shows the existing `SonarTechnicalChart` (candles, volume, the server-computed RSI and averages). That card then supersedes the separate RSI line and the bare candlestick as redundant.
- When there is no section, nothing changes. When the section has closes only, the card is a line, never candles.
- The board's research engine does not yet attach a technical section to standard answers, so in production this activates only where a run carries one.

Fixtures: `nvda-technical` now carries a technical section computed by the production `adaptive/technical.js` from its own bars. Its computed RSI therefore differs from the fixture's hand-written RSI line; both are illustrative. A new `amzn-sensitivity` fixture was added.

Validation:

- Suites: 6.6 59/59, 6.7 56/56, valuation 22/22, research board 13/13, and all 72 Sonar suites pass. Lint and the branding guard are clean, and `npm run build` succeeds.
- Browser fixture (production components) at 1440/1024/390/320 for MSFT DCF, NVIDIA technical, Amazon sensitivity, and the three-company comparison: no horizontal overflow and no console errors.
- Setting WACC to 10% moved the summary, the sensitivity base cell and the base scenario together from $163.58 to $134.42, with 0 network requests.
- Screenshots: `docs/sonar/6-7-qa/refine-*.webp`.

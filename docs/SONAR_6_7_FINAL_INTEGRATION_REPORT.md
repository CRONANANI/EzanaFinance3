# Sonar 6.7: final integration, architectural repair and benchmark acceptance (Nov 30 2026)

Scope: the "Sonar 6.7 final integration" brief. Everything below was verified with deterministic
tests and the fixture browser harness. **No authenticated live run was possible in this pass**,
so every "live" status is BLOCKED, not PASS. No paid model call was made, no migration was
applied, no backfill was run, and no flag or routing profile was changed.

## A. Relationship to the 6.7 architectural repair (18b76d7)

While this brief was in progress, a parallel session pushed `18b76d7` ("Sonar 6.7
architectural repair", `docs/sonar/SONAR_6_7_ARCHITECTURAL_REPAIR.md`). It already covers the
brief's P0 items: one composition owner (`dashboard/ownership.js`), the relevance gate
(direct / context / unrelated), one evidence registry, data-quality classes for screen rows
(margins above revenue held for review, off the ranking and chart scale), small-base
disclosure with no default floors, the coverage denominator (the 280 count is companies
pending SEC codes, not unchecked members), the writer's QoQ wording, paired screen layout,
unit-aware charts, a live-shape regression fixture (`live-semis-screen`) and the CRDO CUSIP
mapping SQL (`docs/sonar/sql/SQL_01_crdo_cusip_mapping.md`, not applied).

This session had built its own version of the same P0 items. To avoid overwriting concurrent
work, that version was **discarded** and main's implementation kept. This commit adds only what
main did not have, built on main's `ownership.js`:

- the correlation family (sections G and below);
- government coverage-first disclosure;
- full-width valuation and technical leads.

## B to F. P0 items

These are delivered by `18b76d7`; see its report and `test:sonar-live-regression`. This pass
re-ran that suite and the 6.7 suites on the merged tree (all pass).

## G. Correlation (benchmark 02)

New, deterministic, no model call:

- `src/lib/sonar/quant/correlation.js`: date intersection, daily log returns, Pearson, a
  minimum of 60 shared observations per coefficient (below it the cell is null, shown "n/a",
  never zero), symmetric matrix, ranked pairs, rebased paths, total return and annualized
  volatility.
- `src/lib/sonar/engine/correlation-panel.js`: universe = named tickers or a documented basket
  (large US semiconductors, fixed membership, disclosed); period = the named calendar year (to
  date when current) or the trailing twelve months; one bounded `getDailyOhlcv` request per
  ticker. Bars are used only when the provider states a split adjustment (`splits` or
  `splits_dividends`); unadjusted or unknown bars are excluded with the reason. The basis is
  stated: price returns, dividends included only when every series is dividend-adjusted.
  Fewer than two usable series or fewer than 60 shared returns withholds the output.
- `ownership.js` gains a `correlation` family (price data direct, news context, macro
  unrelated). The board uses it only when no composed analysis owns the answer.
- Engine wiring beside the technical panel (standard and deep only, never a replay); the panel
  is kept in saved snapshots.
- `CorrelationDashboard.jsx`: matrix heatmap (lead), pair ranking, rebased performance with
  de-collided end labels, scope and method. Correlation KPIs replace generic tiles.
- A computed correlation always gets the board layout, even if the writer returned no findings.

Rolling windows, clustering and factor decomposition are left to 6.8.

## H. Family layouts

- Valuation: the cash-flow history and the editor are full width (span 12).
- Technical: the price chart is full width with a minimum height of 360. A support and
  resistance levels card was **not** added: no levels computation exists, and levels are never
  invented.
- Government contracts: the Desk Summary leads with "Coverage first", the fiscal-year span and
  any missing years shown as missing, not zero; obligations are never called revenue. Hatched
  no-record bars in the year chart are not yet drawn.

## I. Tests

The new suite `scripts/check-sonar-6-7-final.mjs` has 12 tests and is registered as `test:sonar-6-7-final`, chained into `test`. It covers:

- the correlation owner family and the board wiring;
- the correlation math: Pearson, returns rather than levels, date intersection, and the minimum observation count;
- the panel's adjustment gate;
- universe and period resolution;
- the correlation Desk Summary and KPIs;
- government coverage;
- the full-width spans.

88 Sonar-related suites run on the merged tree. All pass except `test:quant`, which fails identically on untouched main. That failure comes from Quant Lab title strings added in separate work.

Prettier, ESLint, the branding guard and the em-dash check are clean. `next build` exits 0. The Sentry release upload fails with 403 in this sandbox, which does not fail the build.

## J. Visual QA (fixture harness, merged tree)

The harness was run at widths 1440, 1280, 1024, 768, 390 and 320. No case had a console error.

| Case              | Cards                                        | Elements wider than their box                                              |
| ----------------- | -------------------------------------------- | -------------------------------------------------------------------------- |
| corr-semis        | exec, correlation                            | 0 at every width                                                           |
| live-semis-screen | exec, composition, additional context        | 23 at 768 to 1280, 0 at 390 and 320 (identical on main before this commit) |
| msft-dcf          | valuation parts lead, full-width cash flow   | 1 (2 at 320)                                                               |
| nvda-technical    | exec, full-width technical, relative, limits | 4                                                                          |
| pltr-government   | coverage-first notice, 8 cards               | 1                                                                          |

Superseded by the release remediation (`docs/SONAR_6_7_RELEASE_REMEDIATION_REPORT.md`): the overflow counts above were root-caused and fixed; screenshots are in `docs/sonar/benchmark-validation/release/`.

## K. Not done, and why

- Live authenticated verification (Gate 8): no signed-in session is available to Claude, and
  entering credentials is not permitted.
- CRDO: main's repair traced it to a missing CUSIP mapping and ships the SQL (not applied); the
  effect is unverified until that SQL is applied and a live screen is re-run.
- Technical levels card: no levels computation exists; adding one is a separate feature.
- Government hatched no-record bars: coverage is disclosed in text, not yet in the chart.
- Screen overflow at 768 to 1280 px (23 elements, from main's screen dashboard).
- Correlation evidence: the price source is stated in the card and method, but is not yet a
  registry source, so "Evidence and sources" shows 0 for a pure correlation answer.

## L. Decision

**NO-GO** for declaring 6.7 accepted. The code is safe to deploy (it is additive, tested, and
falls back to the existing path), but acceptance requires Gate 8 (a signed-in live run of each
benchmark family), which is BLOCKED. See `SONAR_6_7_RELEASE_ACCEPTANCE.md`.

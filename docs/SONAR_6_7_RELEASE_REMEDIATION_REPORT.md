# Sonar 6.7: release blocker remediation (Nov 30 2026)

Scope: the seven outstanding acceptance blockers after `b7c231f`. No architecture was redesigned,
no query family was rebuilt, no approved benchmark visual was changed, and no Sonar 6.8 work was
started. No database change was made. No model call was made.

Verification levels used throughout:

- **Deterministic**: unit tests with fixed inputs.
- **Fixture rendering**: the real `ResearchReport` / `ResearchBoard` in headless Chrome, with
  sanitized or synthetic fixtures.
- **Browser interaction**: clicks and inputs in the same harness.
- **Authenticated production**: a signed-in run on ezana.world. **Not available in this
  session**; every item at this level is BLOCKED.

## 1. Layout overflow

Method: in headless Chrome at 1440, 1280, 1024, 768, 390 and 320 px, the harness counts elements
inside the board whose `scrollWidth` exceeds `clientWidth` with visible overflow. It also checks
page-level horizontal scroll (`documentElement.scrollWidth - innerWidth`) and whether any SVG
label's bounding box falls outside its `viewBox`.

### Root causes found and fixed

| Report                          | Element                                                                                 | Root cause                                                                                                                                                                                                                                       | Fix                                                                                                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 23 in the screen at 768 to 1280 | `.srb-cell--exec` (Desk Summary) squeezed to **50 px**, its 14 descendants, plus 8 more | The "Additional context" cell was given `mid: 12` on the **6-column** mid grid. The browser added 6 implicit columns, and the Desk Summary's span landed in 0 px tracks. This was a visible defect: the summary was unreadable at tablet widths. | `mid: 6` for that cell. Every span is now clamped where it is written (`clampSpan`: wide ≤ 12, mid ≤ 6), so no cell can create implicit columns again. |
| 4 in the technical chart        | `.sar-tech`, `.sar-tech-grid`, `.sxb-chart-x` (+15 px)                                  | The last x-axis label sat at `left: 99%` with a left anchor, so "Nov" ran 15 px past the plot.                                                                                                                                                   | In `SonarTechnicalChart` only, a label past 85% of the axis is right-anchored (`translateX(-100%)`). The approved exemplary chart is unchanged.        |
| (same count)                    | `p` inside `.ds-sr-only`                                                                | Screen-reader-only text, clipped by design.                                                                                                                                                                                                      | Not a defect; excluded from the detector.                                                                                                              |
| 1 in valuation at 320           | `section.vsn-mw-block` (+12 px)                                                         | The assumptions `<fieldset>` defaults to `min-inline-size: min-content`, and its `minmax(220px, 1fr)` column cannot fit inside a 320 px card.                                                                                                    | `min-width: 0` and `minmax(min(100%, 220px), 1fr)`.                                                                                                    |
| 1 to 2 in screen / government   | `text.ssd-axis` (SVG text)                                                              | False positive: `scrollWidth` on SVG text does not measure clipping. The label's bounding box is inside the `viewBox`.                                                                                                                           | Detector excludes SVG elements; a separate viewBox-bounds check runs instead.                                                                          |

The technical chart also turned out to be at 6 of 12 columns, despite the earlier full-width
intent. The composer's "lead plus next visual" rule halved both visuals. A lead that asks for the
full width (`preferSpan.wide === 12`) now keeps it.

### Result

| Case                | 1440 | 1280 | 1024 | 768 | 390 | 320 |
| ------------------- | ---- | ---- | ---- | --- | --- | --- |
| live-semis-screen   | 0    | 0    | 0    | 0   | 0   | 0   |
| corr-semis          | 0    | 0    | 0    | 0   | 0   | 0   |
| msft-dcf            | 0    | 0    | 0    | 0   | 0   | 0   |
| nvda-technical      | 0    | 0    | 0    | 0   | 0   | 0   |
| pltr-government     | 0    | 0    | 0    | 0   | 0   | 0   |
| gov-coverage-states | 0    | 0    | 0    | 0   | 0   | 0   |

Overflowing elements are 0 in every cell, page-level horizontal scroll is 0 in every cell, and no
SVG label falls outside its viewBox. No `overflow: hidden` was added. Screenshots of all 36:
`docs/sonar/benchmark-validation/release/<case>-<width>.webp`.

Layout fidelity is PASS **for fixtures only**. Production layout with live data is BLOCKED.

## 2. Correlation evidence attribution

- **Provenance per series:** `correlation-panel.js` records:
  - the provider of each series;
  - its sessions in the period;
  - its sessions missing against the union of all stocks' sessions;
  - its first and last date.
- **One adjustment basis per answer.** Split-only (price) and dividend-adjusted (total) returns
  are not mixed. The larger group is kept, with split-only winning a tie. The others are excluded
  with the reason. If fewer than two stocks share a stated basis, nothing numerical is shown.
- **Evidence registry:** `correlationEvidence(section)` produces two kinds of record.
  - A `market_data` record per provider: which stocks, the period, and the adjustment basis.
  - A `calculated` record for the matrix: the daily log-return definition, Pearson, the
    60-observation minimum, the overlapping observations per pair, the missing sessions per
    stock, pairs below the minimum, and exclusions.

  These records join `run.evidence` ahead of retrieval, and `researchResources` lists the
  provider. So the Desk Summary count and source list, the Evidence and sources menu, and the
  evidence section all read the same records.

- **Card:** "Scope and method" now states the overlapping returns per pair, and adds a "Price data
  used" table: stock, source, sessions, missing, first to last.
- **Adjustment basis of the provider:** FMP's `stable/historical-price-eod/full` is split-adjusted
  and not dividend-adjusted. FMP's own documentation contrasts its separate non-split-adjusted
  endpoint with "adjusted series" (site.financialmodelingprep.com, historical price APIs guide).
  This is documentation-based. A live spot check against a known split (NVDA, 10-for-1, June 2024) needs an authenticated production run: BLOCKED.

Browser interaction (fixture): the Evidence and sources menu shows "Financial Modeling Prep", and
a matrix cell's tooltip reads "NVDA and AVGO: 0.80 over 226 sessions".

## 3. Government contracts: record states in the chart

`contractYearStates(vis, { now })` classifies each federal fiscal year (FY ends September 30):

| State         | Meaning                                                          | Mark in the chart                   |
| ------------- | ---------------------------------------------------------------- | ----------------------------------- |
| observed      | record with obligations above zero                               | solid bar with value                |
| observed_zero | record with zero obligations                                     | baseline mark, "$0"                 |
| missing       | inside the recorded span, no record                              | hatched outline, "no record"        |
| incomplete    | fiscal year in progress (or flagged partial)                     | lighter dashed bar, value "to date" |
| unknown       | in the requested window, outside the dataset's declared coverage | dashed outline, "unknown"           |

`ContractYearsChart` draws the states in the chart itself. Below 520 px of card width it switches
to one row per fiscal year, because the vertical bars' labels would be unreadable. The
change line compares **complete fiscal years only**. The planner's generic takeaway is not used
here, because it compared FY2020 with the in-progress FY2027 ("Down 73.3%"). The text disclosure
and the "obligations, not revenue" wording are unchanged.

Production producers do not yet send `coverage` or `window` metadata. Without them the chart can
show observed, zero, missing and in-progress years, but not "unknown". The synthetic fixture
`gov-coverage-states` exercises all five states. PLTR (production-shaped values, FY2017 to
FY2026) renders as all observed, which is correct: FY2026 ended September 30, 2026.

## 4. CRDO mapping

**`SQL_01_crdo_cusip_mapping.md` had already been applied** before this session: `mapped`,
`manual`, `checked_at` 2026-11-30, with both blocks applied. It was reviewed read-only, and nothing
was changed. Full evidence and copy-paste verification SQL:
`docs/sonar/sql/SQL_02_crdo_cusip_mapping_verification.md`.

- All 19 CUSIP check digits are valid.
- One CUSIP maps to CRDO, with no conflicting or duplicate mapping.
- 773 of 777 13F rows under `G25457105` name Credo. One filer reports ISIN `KYG254571055`, which
  embeds the CUSIP. Of the four other rows:
  - one is a misspelled genuine Credo holding;
  - one sits in a superseded filing that is not counted;
  - two sit in filings outside the effective set.
- **CRDO qualifies** on stored data:
  - SIC 3674;
  - FY ending 2026-05-02: operating income $445.0M on revenue $1,335.1M, a **33.3%** margin;
  - comparable managers **158 → 164** (+6) by the screen's own `sonar_13f_ownership` (STABLE).
- **Manager counts reconcile in direction, not exactly.** Benchmark 01 stated 159 → 170. The
  difference is consistent with the comparable-filer rule (172 managers before it) and with
  amendments. The benchmark's filer list is not available for a row-level reconciliation.
- The 18 other foreign-domiciled CUSIPs are also mapped. Each one's dominant issuer name matches,
  and no ticker has a competing CUSIP.
- Whether CRDO appears in a **live** screen result: BLOCKED (needs an authenticated run).

## 5. Technical price levels

Feasible: the validated technical section carries real daily OHLC. `technical-levels.js` uses a
minimal, documented method:

- confirmed swing pivots (strict extreme of 5 bars each side; the last 5 bars cannot be
  confirmed);
- clustered within one ATR(14);
- level price = mean of the pivots, with touches and last touch;
- the nearest two levels above the last close (resistance) and below it (support).

A side with no pivot is stated as **none**, never filled. A closes-only series, fewer than 60 bars,
or no confirmed pivot gives an explicit unavailable state with the reason. `PriceLevelsCard`
sits under the price chart in the same full-width cell.

On the NVDA fixture the card shows resistance at $170.42 (+9.5%) and $176.49 (+13.4%), each with 2
pivots. No support is shown, because no swing high or low sits below the $155.61 close.

Remaining limitation: levels describe where the price turned. They are not tested as predictive,
volume is not used, and production technical runs with live bars are BLOCKED for verification.

## 6. Test coverage reconciliation

**Why earlier totals differed:**

- **"87 suites"** (the `b7c231f` pass) and **"88 suites"** (after rebasing) came from two
  ad-hoc name filters I wrote over the `npm test` chain. The second filter added
  `live-regression`, the suite that arrived with `18b76d7`. Neither was a full inventory.
- **This run** uses one documented pattern over **all** `test:*` scripts: 98 scripts, of which 87
  are chained into `npm test` and 11 are not.

**This run:** 98 scripts; **1,754 TAP tests passed, 1 failed, 0 skipped**. Three scripts are
evaluation reports, not pass/fail suites:

| Script                     | Result                |
| -------------------------- | --------------------- |
| `test:sonar-analyst-evals` | 153 of 253 cases pass |
| `test:sonar-heldout`       | lead accuracy 15/20   |
| `test:sonar-objectives`    | objective met 59/63   |

Exact command for every script, plus per-script results:
`docs/sonar/benchmark-validation/release/TEST_INVENTORY.md`.

**Not in `npm test` (11; all run here and passing or reporting):**

- `test:sonar-subject-sentence`
- `test:org-sonar-research`
- `test:org-research-library`
- `test:council-quant-lab`
- `test:sonar-congress-profile`
- `test:quant-models`
- `test:sonar-composer`
- `test:sonar-composer-v4`
- `test:sonar-heldout`
- `test:sonar-objectives`
- `test:6-4-compat`

**The failing test:** `test:quant` → `scripts/check-quant-lab-shell.mjs`, the test "the old page
title and subtitle are gone from src". It finds "Ezana Quant Lab" in:

- `src/lib/brand.js` (the SEO title and description);
- `src/lib/help-center-content.js`.

Run in isolation at b06353c (where the test and those files entered the repository), 8676423,
fca85f7, b7c231f and origin/main, it fails identically every time. It has never passed, and no
Sonar file is involved. **It remains unrelated to Sonar 6.7.** It was not changed here, because
renaming public SEO and help copy is a product decision.

**New this pass:** `check-sonar-6-7-final.mjs` grows from 12 to 20 tests. The new ones cover:

- span clamping, the axis anchor and the fieldset rule;
- the full-width lead;
- the mixed-basis exclusion and provenance;
- correlation evidence;
- all five contract-year states and the federal fiscal year;
- price levels: pivots, none-not-invented, and unavailable states.

**Also run:**

- Prettier, ESLint, `lint:branding` and the em-dash check: clean.
- `next build`: exit 0. The Sentry upload returns 403 in this sandbox, which does not fail the
  build.

## 7. Remaining blockers

1. **Authenticated production verification (Gate 8).** No signed-in session is available, and
   Claude may not enter credentials. One signed-in run of each benchmark question is needed:
   - semiconductor screen;
   - big chip correlation in 2026;
   - MSFT DCF;
   - NVDA technical;
   - PLTR government dependence.
2. **Live price-adjustment spot check.** Confirm an FMP series is continuous across a known
   split (NVDA, June 2024). This is part of the Gate 8 run.
3. **Government coverage metadata.** Producers should send the dataset's coverage window so the
   chart can show "unknown" years in production. Until then that state appears only when the
   payload declares it.
4. **`test:quant`.** Decide the Quant Lab name in `brand.js` and the help content, then update the
   copy or the test.

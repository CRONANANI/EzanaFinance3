# Sonar 6.6: Advanced financial modelling and valuation intelligence

Engine version `finmodel-6.6.0`. Code: `src/lib/sonar/finmodel/`. Renderer: `src/components/sonar/valuation/ModellingWorkbench.jsx`.

## What it is

A deterministic modelling layer under Sonar's deep valuation answers. Every number in a model comes from a reported fact, a derived metric, a stated assumption, or arithmetic on those. Model calls only explain results; they never produce a valuation figure. Recalculations run in plain JavaScript (on the server, or in the browser from a frozen snapshot) and make no network or model requests.

## Modules

| Module             | Responsibility                                                                                                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts.js`     | Engine version, statuses and labels, lineage kinds, assumption sources, issue codes, `assumption()`, `findNonFinite()`, `worstStatus()`                                                                                                                             |
| `periods.js`       | FMP statements to canonical facts, sign normalisation (capex as a positive outflow), quarter reconstruction from YTD and fiscal-year figures, TTM from four consecutive quarters, growth on comparable periods, fiscal alignment, predecessor and successor merging |
| `metrics.js`       | Margins, cash conversion, capex intensity, ROIC on average invested capital, net debt, interest coverage, each with a formula and a "not meaningful" reason when the denominator is invalid; deterministic performance findings                                     |
| `wacc.js`          | CAPM cost of equity, after-tax cost of debt, market-equity and book-debt weights; currency and staleness checks on the risk-free rate; equity-only fallback; user-supplied rate                                                                                     |
| `dcf.js`           | Five-to-ten-year FCFF forecast, perpetuity or exit-multiple terminal value, optional mid-year discounting, equity bridge, share-basis and price-basis verification, withholding rules                                                                               |
| `analysis.js`      | Bear, base and bull scenarios (full reruns), sensitivity tables, driver attribution by sequential substitution with a reverse-order interaction range                                                                                                               |
| `comps.js`         | Multiple registry with numerator and denominator contracts, NM handling, IQR outlier flagging, peer selection with coverage and reasons, implied values bridged with the subject's own cash and debt                                                                |
| `applicability.js` | Business-type classification and which models apply (banks, insurers, REITs, asset managers, pre-revenue and loss-making companies)                                                                                                                                 |
| `snapshot.js`      | Canonical JSON, FNV-1a hashes of facts and assumptions, snapshot diffs                                                                                                                                                                                              |
| `followup.js`      | Parses follow-up assumption changes ("use a 10% WACC", "reduce terminal growth to 2%", "capex stays elevated for five years") and applies them to the previous snapshot                                                                                             |
| `plan.js`          | Maps the question to the modelling operations and the order of the answer                                                                                                                                                                                           |
| `adapter.js`       | Bridges the existing valuation inputs into a 6.6 spec, builds the full modelling output, and exposes `recalculate()`                                                                                                                                                |

## Integration

- `valuation/fetch.js` builds TTM components for each peer (two cached statement calls per peer), the subject's comparison row, and the metadata the checks need: statement and price currencies, Treasury date, industry and sector, valuation date and peer universe.
- `valuation/model.js` runs the applicability gate before the DCF, verifies the price basis, withholds upside when the price cannot be verified, and attaches `modelling` (wrapped in a try/catch so a modelling error can never take the existing answer down).
- `engine/engine.js` passes the raw question through so the planner and the follow-up parser can see it.
- `ValuationSection` renders the workbench below the existing cards. The workbench orders its blocks by `plan.focus`, and its assumption editor recalculates in the browser.

The 6.6 base spec reproduces the v2 DCF exactly on the same inputs (pinned by a test), so the existing cards and the workbench never disagree.

## Not changed

- No database migration, RLS change, cron, feature flag or provider subscription.
- No change to model routing; no experimental profile is enabled. `SONAR_PRICE_CONTRACT` and `SONAR_PRICE_SYNC` are untouched.
- Organisation scoping in the engine is unchanged; finmodel modules have no database access.
- Government contract obligations are never used as forecast revenue (enforced by a source-scan test).
- The SUPN entity conflict remains withheld.

See `SONAR_6_6_FINANCIAL_MODEL_CONTRACTS.md` for the contracts and `SONAR_6_6_VALIDATION.md` for test evidence.

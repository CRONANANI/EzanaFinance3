# Sonar 6.6 validation

## How correctness was established

1. **Independent reference.** `scripts/sonar-6-6-reference.py` is a separate Python implementation of the DCF, WACC, scenarios, sensitivity table and comparable multiples, written from the formulas in the brief rather than from the JavaScript. Its output is frozen in `tests/fixtures/sonar-6-6/reference.json`. The JavaScript is tested against those numbers to a relative tolerance of 1e-9.
2. **Behavioural tests A to AO.** `scripts/check-sonar-6-6.mjs` (run with `npm run test:sonar-6-6`) covers the 41 behaviours the brief lists.
3. **v2 consistency.** One test feeds the same inputs to the existing valuation-model-v2 DCF and to the 6.6 engine, and requires identical enterprise value and value per share.
4. **Invariants.** No output contains a NaN or infinity (`findNonFinite`). Equity value equals enterprise value plus the signed bridge components.
5. **Source scans.** finmodel modules contain no database access, no network or model calls, and no reference to government contract obligations.

No live benchmark, paid model request, evaluation judge or provider backfill was run to validate this release.

## Reference cases

| Case                        | What it isolates                                                                                                 | Expected value per share                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `simple`                    | Revenue 1,000, growth 10%, margin 20%, tax 21%, D&A 5%, capex 6%, NWC 10% of the revenue change, WACC 9%, g 2.5% | 28.9673                                                |
| `changing_margin`           | A margin path instead of a constant                                                                              | from fixture                                           |
| `high_capex`                | Capex above NOPAT plus D&A (negative EV)                                                                         | withheld: EV is negative, so no equity value           |
| `working_capital_intensive` | Large NWC requirement                                                                                            | from fixture                                           |
| `exit_multiple`             | EV/EBITDA terminal value                                                                                         | from fixture                                           |
| `mid_year`                  | Mid-year discounting                                                                                             | from fixture                                           |
| `scenarios`                 | Bear, base and bull                                                                                              | 16.5550 / 28.9673 / 44.4102                            |
| `sensitivity_wacc_g`        | 5 x 5 grid, WACC 8 to 10%, g 1.5 to 3.5%                                                                         | every cell from fixture                                |
| `comps`                     | Four peers including one with negative EBITDA                                                                    | EV/EBITDA median 12.0x; the negative-EBITDA peer is NM |

The reference keeps the arithmetic going past a negative enterprise value; the engine instead reports the EV and withholds equity. The test asserts both: the EV matches, and equity is null with status `partial`.

## Results (2026-11-29)

| Suite                                                            | Result              |
| ---------------------------------------------------------------- | ------------------- |
| `check-sonar-6-6.mjs`                                            | 44 passed, 0 failed |
| `check-sonar-valuation.mjs`                                      | 22 passed, 0 failed |
| Every other `check-sonar-*.mjs` and `check-org-sonar*.mjs` suite | all passing         |
| `next lint` on touched files                                     | clean               |
| `check-branding.mjs`                                             | clean               |

## Known limitations

- DDM, residual income, sum-of-the-parts, NAV and FFO models are classified but not implemented; affected companies get a stated "not implemented" or "unsupported" status instead of a forced DCF.
- The equity risk premium is a documented default (5%), not a market-implied estimate.
- Peer components cost two cached statement calls per peer; peers with incomplete quarters are reported as missing data rather than estimated.
- The workbench has not been visually checked in a browser in this release.

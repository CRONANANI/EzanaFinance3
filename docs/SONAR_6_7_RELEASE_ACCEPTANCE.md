# Sonar 6.7: release acceptance (updated Nov 30 2026, after blocker remediation)

Statuses: **PASS**, **PARTIAL**, **FAIL**, **BLOCKED** (not verified). Nothing here is claimed from a
live production run. Fixture-level results are labelled as such.

Detail for every item: `docs/SONAR_6_7_RELEASE_REMEDIATION_REPORT.md`.

## Gates

| Gate | Requirement                                                        | Status          | Evidence                                                                                                                                          |
| ---- | ------------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Deterministic suites                                               | PASS            | 98 Sonar-pattern scripts, 1,754 tests passed; one failure, `test:quant`, has failed since it entered the repo and is unrelated (report section 6) |
| 2    | Production build                                                   | PASS            | `next build` exit 0                                                                                                                               |
| 3    | Lint, format, branding, em dash                                    | PASS            | ESLint, Prettier, `lint:branding`, `test:em-dash` clean                                                                                           |
| 4    | No paid model calls; no flags, routing or RLS changed; no backfill | PASS            | No-LLM guard in tests; no env, flag, profile or policy change                                                                                     |
| 5    | Fixture layout at 1440, 1280, 1024, 768, 390, 320                  | PASS (fixtures) | 0 overflowing elements, 0 page scroll and 0 clipped SVG labels in all 36 case/width combinations                                                  |
| 6    | Every benchmark family at least PARTIAL, none FAIL                 | PASS            | See the matrix                                                                                                                                    |
| 7    | Security and data constraints                                      | PASS            | Read-only database queries on public market-data tables only; no mutation; inspector dev-only                                                     |
| 8    | Authenticated production research run per family                   | **BLOCKED**     | No signed-in session; Claude may not enter credentials                                                                                            |

## Five-family matrix

| Dimension                                 | 01 Screen      | 02 Correlation | 03 Valuation   | 04 Technical   | 05 Gov contracts |
| ----------------------------------------- | -------------- | -------------- | -------------- | -------------- | ---------------- |
| **Deterministic calculation correctness** | PASS           | PASS           | PASS           | PASS           | PASS             |
| **Fixture rendering**                     | PASS           | PASS           | PASS           | PASS           | PASS             |
| **Browser interaction (fixture harness)** | PASS           | PASS           | PASS           | PASS           | PASS             |
| **Authenticated production research**     | BLOCKED        | BLOCKED        | BLOCKED        | BLOCKED        | BLOCKED          |
| Route                                     | PASS           | PASS           | PASS           | PASS           | PASS             |
| Evidence attribution                      | PASS           | PASS (fixture) | PASS           | PASS           | PASS             |
| Coverage disclosure                       | PASS           | PASS           | PASS           | PASS           | PARTIAL          |
| Composition ownership                     | PASS           | PASS           | PASS           | PASS           | PASS             |
| Card relevance                            | PASS           | PASS           | PASS           | PASS           | PASS             |
| Chart rendering                           | PASS           | PASS           | PASS           | PASS           | PASS (fixture)   |
| Layout fidelity (no visible overflow)     | PASS (fixture) | PASS (fixture) | PASS (fixture) | PASS (fixture) | PASS (fixture)   |
| Responsive, 6 widths                      | PASS (fixture) | PASS (fixture) | PASS (fixture) | PASS (fixture) | PASS (fixture)   |
| Live financial data                       | BLOCKED        | BLOCKED        | BLOCKED        | BLOCKED        | BLOCKED          |

What each verification level covered, by family:

- **Screen (01)**
  - Deterministic: `test:sonar-live-regression`, 16 tests.
  - Browser interaction: the Desk Summary is full width at 1024 (it was 50 px before the fix), and
    Additional context opens.
  - CRDO qualifies on stored data. Its live presence in the screen is BLOCKED.
- **Correlation (02)**
  - Deterministic: Pearson; returns rather than levels; date intersection; the 60-observation
    minimum; the adjustment gate; the mixed-basis exclusion; provenance.
  - Browser interaction: the Evidence menu names the price provider, and the matrix tooltips show
    the overlap.
  - The live split-continuity check is BLOCKED.
- **Valuation (03)**
  - Browser interaction: changing WACC to 10% recalculates in the page ($163.58 → $134.42) with no
    network request.
- **Technical (04)**
  - Deterministic: the price-levels method, including "none, not invented" and the unavailable
    states.
  - Browser interaction: the levels table renders, and the price chart spans the full grid.
- **Government contracts (05)**
  - Deterministic: all five fiscal-year record states and the federal fiscal year.
  - Browser interaction: all four marks render in both the bar and the row views.
  - Coverage disclosure is PARTIAL because production payloads do not yet declare their coverage
    window, so "unknown" years show only when declared.

## Decision

**NO-GO.** Gates 1 to 7 pass, but Gate 8 (an authenticated production research run per
family) is BLOCKED. Under the brief, unverified live financial data cannot be marked PASS.

The code is safe to deploy. Each change is additive and covered by tests, and falls back to the
existing path when its data is absent.

**To reach GO:** one signed-in run of each benchmark question, checked against this table:

- the semiconductor screen, including whether CRDO is present;
- big chip correlation in 2026, with the provider and the split continuity checked;
- the MSFT DCF;
- NVDA technical, with levels;
- PLTR government dependence.

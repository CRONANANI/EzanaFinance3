# Sonar 6.7: release acceptance (Nov 30 2026)

Statuses: PASS, PARTIAL, FAIL, BLOCKED (not verified). Nothing here is claimed from a live run.

## Gates

| Gate | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Deterministic suites pass | PASS | 88 Sonar suites including `test:sonar-live-regression` and `test:sonar-6-7-final` (12 tests); `test:quant` fails identically on untouched main, unrelated |
| 2 | Production build | PASS | `next build` exit 0 |
| 3 | Lint, format, branding, em dash | PASS | ESLint, Prettier, `lint:branding`, em-dash check clean |
| 4 | No paid model calls, no flags or routing changed | PASS | No-LLM guard in every new test; no env, flag or profile change |
| 5 | Fixture visual QA at six widths | PARTIAL | No console errors; correlation clean; the screen has 23 overflowing elements at 768 to 1280 and technical has 4 (both identical on main before this commit) |
| 6 | Every benchmark family at least PARTIAL, none FAIL | PASS | Correlation moved from FAIL to PARTIAL (fixture); see matrix |
| 7 | Security and data constraints | PASS | No RLS change, no backfill, no migration, inspector dev-only, fixtures sanitized |
| 8 | Signed-in live run of each family | BLOCKED | No authenticated session available; credentials may not be entered by Claude |

## Per-family dimensions

| Dimension | 01 Screen | 02 Correlation | 03 Valuation | 04 Technical | 05 Gov contracts |
| --- | --- | --- | --- | --- | --- |
| Route | PASS | PASS | PASS | PASS | PASS |
| Financial computation | PASS | PASS | PASS | PASS | PASS |
| Evidence | PASS | PARTIAL | PASS | PASS | PASS |
| Coverage | PASS | PASS | PASS | PASS | PARTIAL |
| Composition ownership | PASS | PASS | PASS | PASS | PASS |
| Card relevance | PASS | PASS | PASS | PASS | PASS |
| Chart rendering | PASS | PASS | PASS | PARTIAL | PARTIAL |
| Layout fidelity | PASS | PASS | PASS | PARTIAL | PASS |
| Shell | PASS | PASS | PASS | PASS | PASS |
| Interactions | BLOCKED | BLOCKED | BLOCKED | BLOCKED | BLOCKED |
| Responsive | PARTIAL | PASS | PARTIAL | PARTIAL | PARTIAL |
| Live verification | BLOCKED | BLOCKED | BLOCKED | BLOCKED | BLOCKED |

Notes: Correlation evidence is PARTIAL because the price source is not yet a registry source.
Technical chart and layout are PARTIAL because there is no levels card (never invented).
Government chart is PARTIAL because missing years are disclosed in text but not hatched in the
chart. Interactions were not re-exercised in this pass.

## Decision

**NO-GO** for acceptance, because Gate 8 is BLOCKED. Deploying the code is low risk: owners
apply only when a computed screen or correlation exists, and everything else keeps the generic
path.

To reach GO: one signed-in run of each of the five benchmark questions, compared against this
table; apply the CRDO CUSIP mapping SQL (main's repair) and re-run the screen.

P0 items (ownership, relevance, evidence registry, data quality, coverage denominator) were
delivered by the parallel architectural repair `18b76d7`; this release adds correlation,
government coverage-first and the full-width valuation and technical leads.

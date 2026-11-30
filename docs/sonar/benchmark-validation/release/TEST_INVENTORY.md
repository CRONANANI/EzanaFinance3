# Sonar test inventory, release remediation run (Nov 30 2026)

How the list was built: every `test:*` script in `package.json` whose name matches
`sonar|macro|rag|research|answer|insight|valuation|presentation|exemplary|adaptive|6-|ownership|execution|live-regression|key-chart|industry-layout|country|em-dash|quant`
(98 scripts; 87 are chained into `npm test`, 11 are not). Each was run with `npm run -s <script>` on the release tree.
Counts are summed from the TAP `# pass` / `# fail` / `# skipped` lines; three evaluation scripts print scores instead of TAP and are listed separately.

| Script | In `npm test` | Exit | Pass | Fail | Skipped | Command |
| --- | --- | --- | --- | --- | --- | --- |
| `test:sonar-deep-dialog` | yes | 0 | 5 | 0 | 0 | `node --no-warnings --test scripts/check-sonar-deep-dialog.mjs` |
| `test:rag-latency` | yes | 0 | 18 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-rag-latency.mjs` |
| `test:sonar-insight` | yes | 0 | 25 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-insight.mjs` |
| `test:sonar-valuation` | yes | 0 | 22 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-valuation.mjs` |
| `test:sonar-subject-sentence` | no | 0 | 6 | 0 | 0 | `node --no-warnings --test scripts/check-sonar-subject-sentence.mjs` |
| `test:sonar-6-7-final` | yes | 0 | 20 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-final.mjs` |
| `test:sonar-6-6` | yes | 0 | 59 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-6.mjs` |
| `test:org-sonar-research` | no | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-org-sonar-research.mjs` |
| `test:org-research-library` | no | 0 | 10 | 0 | 0 | `node --no-warnings --test scripts/check-org-research-library.mjs` |
| `test:council-quant-lab` | no | 0 | 10 | 0 | 0 | `node --no-warnings --test scripts/check-council-quant-lab.mjs` |
| `test:sonar-contents` | yes | 0 | 6 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-contents.mjs` |
| `test:sonar-presentation` | yes | 0 | 20 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-presentation.mjs` |
| `test:datasets-sonar` | yes | 0 | 14 | 0 | 0 | `node --no-warnings --test scripts/check-datasets-sonar.mjs` |
| `test:sonar-v2` | yes | 0 | 16 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-v2.mjs` |
| `test:sonar-coverage` | yes | 0 | 5 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-coverage.mjs` |
| `test:sonar-dataset-coverage` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-dataset-coverage.mjs` |
| `test:sonar-understand` | yes | 0 | 36 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-understand.mjs` |
| `test:industry-layout` | yes | 0 | 8 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-industry-layout.mjs` |
| `test:macro-rank` | yes | 0 | 15 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-macro-rank.mjs` |
| `test:macro-fresh` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-macro-fresh-data.mjs` |
| `test:sonar-sanctions-ranking` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-sanctions-ranking.mjs` |
| `test:sonar-ipo` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-ipo.mjs` |
| `test:sonar-exposure` | yes | 0 | 3 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-exposure.mjs` |
| `test:sonar-politician` | yes | 0 | 6 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-politician.mjs` |
| `test:sonar-congress-profile` | no | 0 | 19 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-congress-profile.mjs` |
| `test:sonar-nav-frame` | yes | 0 | 4 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-nav-frame.mjs` |
| `test:sonar-gov-exposure` | yes | 0 | 9 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-gov-exposure.mjs` |
| `test:sonar-flows` | yes | 0 | 8 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-flows.mjs` |
| `test:sonar-congress-activity` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-congress-activity.mjs` |
| `test:sonar-insider-windows` | yes | 0 | 6 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-insider-windows.mjs` |
| `test:sonar-sector` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-sector.mjs` |
| `test:sonar-engine` | yes | 0 | 21 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-engine.mjs` |
| `test:sonar-step3` | yes | 0 | 19 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-step3.mjs` |
| `test:sonar-positioning` | yes | 0 | 12 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-positioning.mjs` |
| `test:org-sonar` | yes | 0 | 38 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-org-sonar.mjs` |
| `test:org-sonar-intelligence` | yes | 0 | 28 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-org-sonar-intelligence.mjs` |
| `test:sonar-companion` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-companion.mjs` |
| `test:sonar-deep` | yes | 0 | 5 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-deep.mjs` |
| `test:sonar-research-mode` | yes | 0 | 15 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-research-mode.mjs` |
| `test:sonar-adaptive` | yes | 0 | 131 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-adaptive.mjs` |
| `test:sonar-exemplary` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-exemplary.mjs` |
| `test:sonar-loading` | yes | 0 | 9 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-loading.mjs` |
| `test:sonar-estimate` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-estimate.mjs` |
| `test:sonar-parity` | yes | 0 | 8 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-parity.mjs` |
| `test:research-company` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --test scripts/check-research-company.mjs` |
| `test:research-filters` | yes | 0 | 12 | 0 | 0 | `node --no-warnings --test scripts/check-research-filters.mjs` |
| `test:em-dash` | yes | 0 | 5 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-em-dash-rules.mjs` |
| `test:sonar-company-brief` | yes | 0 | 4 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-company-brief.mjs` |
| `test:sonar-ping-loader` | yes | 0 | 6 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-ping-loader.mjs` |
| `test:sonar-commodities` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-commodities.mjs` |
| `test:macro-sync` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --test scripts/check-macro-sync.mjs` |
| `test:research-sections` | yes | 0 | 11 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-research-sections.mjs` |
| `test:sonar-intel` | yes | 0 | 23 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-intel.mjs` |
| `test:sonar-country-layout` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-country-layout.mjs` |
| `test:sonar-country-board` | yes | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-country-board.mjs` |
| `test:sonar-research-board` | yes | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-research-board.mjs` |
| `test:sonar-saved` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --test scripts/check-sonar-saved.mjs` |
| `test:sonar-workspace` | yes | 0 | 25 | 0 | 0 | `node --no-warnings --test scripts/check-sonar-workspace.mjs` |
| `test:sonar-answer-sections` | yes | 0 | 10 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-answer-sections.mjs` |
| `test:sonar-ping-loading` | yes | 0 | 3 | 0 | 0 | `node --test scripts/check-sonar-ping-loading.mjs` |
| `test:sonar-board-polish` | yes | 0 | 16 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-board-polish.mjs` |
| `test:sonar-weo` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-weo.mjs` |
| `test:sonar-analysts` | yes | 0 | 15 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-analysts.mjs` |
| `test:sonar-skills` | yes | 0 | 7 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-skills.mjs` |
| `test:sonar-quant` | yes | 0 | 45 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-quant.mjs` |
| `test:sonar-team` | yes | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-team.mjs` |
| `test:sonar-analyst-evals` | yes | 0 | 253 cases, 153 pass (evaluation report, exits 0 by design) | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/check-sonar-analyst-evals.mjs --quiet` |
| `test:sonar-research-team` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-research-team.mjs` |
| `test:org-research-methodology` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-org-research-methodology.mjs` |
| `test:sonar-macro` | yes | 0 | 28 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-macro.mjs` |
| `test:key-chart` | yes | 0 | 17 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-key-chart.mjs` |
| `test:quant` | yes | 1 | 136 | 1 | 0 | `node --no-warnings --test scripts/check-quant-*.mjs` |
| `test:quant-models` | no | 0 | 12 | 0 | 0 | `node --no-warnings --test scripts/check-quant-models.mjs` |
| `test:sonar-composer` | no | 0 | 11 | 0 | 0 | `node --test scripts/check-sonar-composer.mjs` |
| `test:sonar-composer-v4` | no | 0 | 19 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-composer-v4.mjs` |
| `test:sonar-5` | yes | 0 | 20 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-5.mjs` |
| `test:sonar-ownership` | yes | 0 | 21 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-ownership.mjs` |
| `test:sonar-semantic` | yes | 0 | 15 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-semantic.mjs` |
| `test:sonar-model-routing` | yes | 0 | 25 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-model-routing.mjs scripts/check-sonar-model-bench-worker.mjs` |
| `test:sonar-execution` | yes | 0 | 45 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-execution.mjs` |
| `test:sonar-heldout` | no | 0 | held-out lead accuracy 15/20 (evaluation report) | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/check-sonar-heldout.mjs` |
| `test:sonar-objectives` | no | 0 | objective met 59/63; planned 61/63; executed 29/31 (evaluation report) | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/check-sonar-objectives.mjs` |
| `test:sonar-remediation` | yes | 0 | 15 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-remediation.mjs` |
| `test:sonar-hardening` | yes | 0 | 42 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-hardening.mjs` |
| `test:sonar-quota-exempt` | yes | 0 | 5 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-quota-exempt.mjs` |
| `test:sonar-6-5` | yes | 0 | 33 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-5.mjs` |
| `test:sonar-6-5-1` | yes | 0 | 23 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-5-1.mjs` |
| `test:sonar-live-regression` | yes | 0 | 16 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-live-regression.mjs` |
| `test:sonar-6-7` | yes | 0 | 63 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7.mjs` |
| `test:sonar-response-repair` | yes | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-response-repair.mjs` |
| `test:sonar-6-7-acceptance` | yes | 0 | 12 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-acceptance.mjs` |
| `test:sonar-universal-dashboard` | yes | 0 | 12 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-universal-dashboard.mjs` |
| `test:sonar-correctness-repair` | yes | 0 | 13 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-correctness-repair.mjs` |
| `test:sonar-universal-architecture` | yes | 0 | 11 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-universal-architecture.mjs` |
| `test:sonar-6-7-stabilization` | yes | 0 | 9 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-7-stabilization.mjs` |
| `test:sonar-benchmark-validation` | yes | 0 | 8 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-benchmark-validation.mjs` |
| `test:sonar-6-5-2` | yes | 0 | 44 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-sonar-6-5-2.mjs scripts/check-sonar-6-5-2-activation.mjs` |
| `test:6-4-compat` | no | 0 | 12 | 0 | 0 | `node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-6-4-compat.mjs` |

**Totals:** 98 scripts; 1754 TAP tests passed, 1 failed, 0 skipped. The one failure is `test:quant` (see the remediation report, section 6).

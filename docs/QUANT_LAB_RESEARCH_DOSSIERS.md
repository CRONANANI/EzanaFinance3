# Quant Lab Research Dossiers

One shared Research Dossier platform (see
`docs/ORG_RESEARCH_DOSSIERS_IMPLEMENTATION.md`) running in Quant Lab mode.
No second folder product, no second storage, upload, viewer or versioning
path. The migration is the same file and is **not applied** yet.

## 1. Current Quant Lab architecture

Routes under `/for-the-quants` share `QuantLabShell` and the sidebar
(`QuantLabSidebar.jsx`). Saved research lives in `quant_strategies`,
`quant_strategy_versions` (immutable spec + `spec_hash`),
`quant_backtest_runs` (config, engine version, metrics) and
`quant_validation_runs`, all owner-scoped by RLS (`user_id`). Strategy and
run selection travel in the address (`?strategy=`, `?run=`). Entitlement:
`requireFeature(user, 'quant-lab')` in `src/lib/billing/feature-access.js`.

## 2. Shared integration strategy

Same tables (`org_research_dossiers` and children), same server module
(`src/lib/org-dossiers-server.js`), same components (`DossierHome`,
`DossierWorkspace`, the frosted folder). Quant-specific parts are columns
(`workspace = 'quant'`, `quant_category`, `asset_class`, `methodology`,
`strategy_id`), deliverable types in the one shared taxonomy, three
reference source kinds and frozen `provenance`.

## 3. Entitlements

Every `/api/quants/dossiers` request runs the existing `quant-lab` plan
check first. Nothing is newly gated or unlocked; organizational research
still needs an active membership and its permissions.

## 4. Personal and organizational ownership

Exactly one governing context per dossier: `scope = 'personal'` (org_id
null, private to its owner, no seats, no review chain) or `scope = 'org'`
(the org's rules). Personal is the default in Quant Lab. "Share a copy with
my organization" is an explicit action that creates an org-scope **copy**
in Draft (desk visibility, the user as owner), copies files server-side and
carries quant links as their frozen provenance. The personal original stays
private and unchanged; nothing transfers ownership.

## 5. Data model

Quant columns on the dossier; deliverables gain `quant_ref_id` and
`provenance`. Quant categories: strategy research, backtest reports, factor
research, risk studies, statistical arbitrage, portfolio optimization, each
with its own checklist (`QUANT_REQUIREMENTS`).

## 6. Strategy and backtest relationships

- `strategy_id` must be one of the caller's own strategies (checked with
  their client).
- Deliverables can reference a finished backtest run, a validation run or a
  strategy version the caller owns. No foreign keys were added to the quant
  tables (they are not in the migration history); references are validated
  by the API.
- Strategy Lab shows "Linked research" for the open strategy. Backtesting
  shows "Add to Research Dossier" under a finished run, which opens the
  library to pick a dossier or create one, with the link dialog preset.

## 7. Reproducibility metadata

`buildProvenance` copies from the stored rows only: run id, strategy id and
name, strategy version and `spec_hash`, period, frequency, universe,
benchmark, costs, slippage, rebalancing, risk-free rate, parameters,
execution date, engine version, status and the run's own stored metrics.
Missing fields are listed as "Not recorded". The snapshot is frozen at
attach time; a later strategy version raises a "strategy changed" flag
instead of rewriting it. Approved revisions are append-only.

## 8. Relevance

Personal: linked to your strategy, your strategy ran a recent backtest (14
days), required research missing, updated since last visit, followed. Org
quant dossiers add the org signals (assigned, awaiting review, desk,
coverage, holdings, committee). Rows pass the read check before ranking.

## 9. Page integrations

| Page                                                         | Integration                                                                                                                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                                                     | "My quant research": three static folders and a link, under the prebuilt strategy library                                                                                                                     |
| Research Dossiers (new, `/for-the-quants/research-dossiers`) | For You, My Dossiers, Strategy Research, Backtest Reports, Factor Research, Risk Studies, Shared With Me and Organization Research (members only), Archived; search, category, status and asset class filters |
| Strategy Lab                                                 | Linked research panel, "New dossier" prefilled from the strategy (name only)                                                                                                                                  |
| Backtesting                                                  | "Add to Research Dossier" on finished runs                                                                                                                                                                    |
| Factor, Risk, Stat Arb, Datasets, Paper Trading              | Not wired yet: they have no saved-result tables to reference. Files from them can be uploaded.                                                                                                                |

## 10. Cover and previews

Cover eyebrow "QUANT LAB · CATEGORY", "Research Dossier · Version N · Month
Year", the real contents, count and status. Personal folders show "Personal
research" and no desk. Linked runs preview as their provenance table and
stored metrics (no chart is drawn, no metric computed). Notebooks show
metadata only.

## 11. Document permissions

As in the org document, plus: personal dossiers and their files are readable
only by their owner (row policies on every table check `scope` and
`created_by`); live run links open only for the run's owner.

## 12-13. Migration and RLS review

`docs/research-dossiers/SQL_01_org_research_dossiers.md`. Personal rows
carry `org_id null`, a check constraint forbids organizational seats on them,
and both readability functions branch on scope first.

## 14. Performance

Same as the org feature; the quant list merges two scoped queries
(personal and the active org). Run metadata is read only when linking.

## 15. Accessibility

Shared components; see the org document.

## 16. Regression results

`npm run test:org-dossiers` (includes the quant cases), `check-quant-*`
suites (shell test updated for the ninth workspace; one pre-existing
failure unrelated to this work).

## 17. Files changed

See the org document, section 20.

## 18. Limitations

Factor, risk, stat-arb and paper-trading results are not stored as rows, so
they cannot be referenced yet. No stored chart thumbnails exist for runs, so
none are rendered. Sharing copies files; re-sharing creates another copy.

## 19. Deployment

Apply SQL 01. No new environment variables.

## 20. Compatibility with the organizational release

Same tables, API contract, components and storage. An org quant dossier
also appears in the Research Library Dossiers tab, governed by the same
rules.

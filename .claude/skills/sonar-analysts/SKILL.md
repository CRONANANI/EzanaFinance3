---
name: sonar-analysts
description: How to add, change or debug a Sonar analyst (registry profile, methodology skill, dataset contract, routing, evaluation cases). Use whenever work touches src/lib/sonar/analysts/** or sonar-skills/**.
---

# Working on Sonar's analyst team

Sonar answers research questions with a team: a Research Director routes each question to one lead specialist and up to three supporting specialists (18 specialists in total), a Methodology Auditor checks every report, and a Red Team challenges deep research. This is a coordinated pipeline inside the existing research engine, not a set of free-running agents.

## Where things live

| Piece                                         | Path                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Analyst profiles (21)                         | `src/lib/sonar/analysts/registry.js`                                                 |
| Dataset contracts (capability -> real source) | `src/lib/sonar/analysts/dataset-capabilities.js`                                     |
| Router (lead, supporting, controls)           | `src/lib/sonar/analysts/analyst-router.js`                                           |
| Methodology skills (runtime, one per analyst) | `sonar-skills/<skill>/SKILL.md`                                                      |
| Skill evaluation cases                        | `sonar-skills/<skill>/tests/evaluation-cases.json`                                   |
| Generated skill bundle (do not edit)          | `src/lib/sonar/analysts/skills.generated.js` (from `scripts/build-sonar-skills.mjs`) |
| Quantitative engine                           | `src/lib/sonar/analysts/quant.js`                                                    |
| Orchestrator                                  | `src/lib/sonar/analysts/orchestrator.js`                                             |
| Deterministic audit checks                    | `src/lib/sonar/analysts/audit.js`                                                    |
| Tests                                         | `scripts/check-sonar-analysts.mjs`, `scripts/check-sonar-analyst-evals.mjs`          |

`.claude/skills/` is for Claude Code at development time. Sonar's runtime never reads it; it reads the generated bundle built from `sonar-skills/`.

## Adding or changing an analyst

1. Profile in `registry.js`: id, skill, domains (spec domain ids with weights), objectives, operations, themes and secondaryThemes, subjectKinds, required and preferred capabilities, modes, model tier, output token caps, and rules (testable, enforced by the auditor).
2. Every capability must exist in `dataset-capabilities.js` with a verified source, units, period semantics, freshness and failure behaviour. Never point a capability at a table you have not confirmed exists in production.
3. Skill in `sonar-skills/<skill>/SKILL.md` using the standard section template. Original wording only; no textbook text or author names; the "Methodology basis" section is never sent to the model.
4. Add or update 12+ evaluation cases (lead, supporting, boundary, adversarial) and the routing table in `check-sonar-analysts.mjs`.
5. Run `npm run build:sonar-skills && npm run test:sonar-analysts`.

## Non-negotiables

- Code computes every number (`quant.js`); models restate computed values with their metric ids.
- Every figure keeps its observation period; mixed dates are disclosed, never merged.
- Analysts read evidence only through the shared retrieval pass and approved engine sources. Organization data is tenant-scoped (active org, membership, RLS). No direct table access, no unrestricted service-role queries from analyst code.
- Findings only: no advice, no price targets in Ezana's voice, no motive or misconduct inferred from disclosures.
- Specialists agreeing is not verification when they read the same source; the auditor checks evidence diversity.
- Respect budgets: tokens per analyst, deadline per mode, cost cap per run.

## Adding a dataset or a link between datasets (Dec 31 2026)

The rules are in `CLAUDE.md`, "Datasets and research relationships". The order of work:

1. **Look at the rows first.** Count them, find the newest and the oldest day, and check that the columns a method needs are filled. No source for an empty table: `sources/registry.js` says it is empty.
2. **Source:** a pure builder in `engine/live-datasets.js` (its text states period, coverage and what it is not), a runner in `engine/sources-live.js` that calls the page's own loader, then `domains.js`, `planner.js` (gate and params), `data-scope.js`, `research-controls.js`, `ResearchReport.jsx`, `capabilities/maturity.js`, `analysts/dataset-capabilities.js`, `readiness/contracts.js` and `sources/registry.js`. `npm run test:sonar-live-datasets` fails when one is missing.
3. **Link:** a theme in `cross/themes.js`, its read in `engine/cross-panels.js` behind `may()`, the arithmetic in a pure file of `cross/`, an observer, a figure in `cross/study.js`, `scenario/ask.js`, `capabilities/research-capabilities.js`, `finance/figure-contract.js`, and the panel's source in `presentation/panel-source.js` (this decides which plan and which public link may show it).
4. **Say how weak it is.** Below the least amount of evidence an observation is `insufficient`. A sale, a stake or a holding is `context` or `exposure`, not support.
5. **Health** (`readiness/health.js`) is for the people who run the jobs. No answer quotes it.

Tests: `npm run test:sonar-research-integration`, `test:sonar-cross`, `test:sonar-live-datasets`.

## Valuation questions (Jan 1 2027)

- `scenario/valuation-case.js` works out the figures at every depth. An analyst explains them and adds no multiple, case or target
  of its own. A new method is a study there: its inputs, equation, limits, and which companies it does not fit.
- The reference arithmetic is `finmodel/cash-margin.js`, checked against a worked example in
  `scripts/check-sonar-valuation-case.mjs`. That example is for tests. It never reaches an answer.
- A read that failed is classed in `engine/provider.js`. Say what is missing and whether asking again can help. Never fill it in.

## What events do to markets (Jan 2 2027)

- "How does war affect oil?" names no event and needs none. `commodity/ask.js` decides by objective: history is answered from
  stored monthly prices; one recent event, a price this week or a stated percentage keeps its own path.
- The figures are studies in `commodity/studies.js` on the arithmetic of `finmodel/event-study.js`. An analyst explains them. It
  adds no change, correlation or odds of its own, and never says that an event caused a price.
- A new event in `episodes.js` needs a month, a public economic source, the markets it touched and a mechanism. What prices did is
  never written there. Choose events for their weight, and keep those after which prices fell.
- How far a market moved and how closely it moves with another are two rankings. Show both, each with its own sample.
- A market that does not answer costs its own row. Test that with `npm run test:sonar-commodity-shocks`.

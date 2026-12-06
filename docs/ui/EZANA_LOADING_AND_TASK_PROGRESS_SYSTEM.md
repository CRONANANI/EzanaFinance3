# Loading and task progress system

Dec 6 2026. One way to show that work is happening, from a two-second save to an upload
with real stages. Two components, never confused:

- `Spinner` (`@/components/ds`): the indeterminate "working right now" mark. Adapted from
  the Affect UI clean spinner (16x16 viewBox, faint ring, quarter arc, currentColor).
- `TaskProgress` (`@/components/ds`): a compact checklist for work whose stages the app
  can observe. Its model lives in `src/lib/task-progress.js`.

## 1. Audit of loading UI before this change

| Element                                                                                                           | Where                                                                                                          | Class                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `ds/Spinner` (bordered circle, announced "Loading" by default)                                                    | exported, no callers                                                                                           | Unify: rebuilt as the shared primitive                                                      |
| `ds/Button` `loading` (its own `.ds-btn-spinner`)                                                                 | every ds Button                                                                                                | Unify: renders the shared Spinner                                                           |
| `ui/button-clean` internal SVG spinner                                                                            | affect-style buttons                                                                                           | Unify: renders the shared Spinner                                                           |
| Spinning `bi-arrow-repeat` icons (`orl-spin`, `pcx-spin`, `sqb-spin`, `sfu-spin`, `hcs-spin`, `tpm-spin`)         | Research Library, competitions workspace, Sonar query bar, follow-up and composer, help centre, trader profile | Unify: shared Spinner                                                                       |
| Creator Video Studio uploader (button label plus a bar that showed 10% while preparing and 100% while processing) | `learning/video/VideoUploader.jsx`                                                                             | Enhance: TaskProgress from real states; Remove: the fake 10% and 100%                       |
| Sonar cube and stages (`SonarLoadingState`, `useSonarProgress`), widget `ThinkingLoader`                          | Sonar                                                                                                          | Preserve: specialized; the research route streams real stage events that already drive them |
| Skeletons (`ds-skeleton` and page skeletons)                                                                      | many pages                                                                                                     | Preserve: they hold layout                                                                  |
| Tailwind `animate-spin` icons                                                                                     | auth pages, legacy dashboard and research widgets (14 files)                                                   | Defer: legacy surfaces outside the ds canvas; migrate when those pages are rebuilt          |
| `aria-busy` on 180 files                                                                                          | widely                                                                                                         | Preserve                                                                                    |
| Quant backtest (`/api/quants/backtests`: one request, `running` then `completed` or `failed`)                     | Quant Lab                                                                                                      | Indeterminate: no stages are reported, so no checklist                                      |
| Org reports, dossier exports                                                                                      | org                                                                                                            | Indeterminate: generated in one request; no stages                                          |
| Mock trades, watchlist rules, payouts                                                                             | retail, partner                                                                                                | Indeterminate: single requests                                                              |

## 2. Spinner

```jsx
<Spinner />                               // 14px, silent next to text that says what happens
<Spinner size={16} label="Loading data" /> // announced as a status
<Spinner size="sm" | "md" | "lg" />        // legacy names: 14, 18, 26px
```

- SVG drawn in `currentColor`; colour it with the surrounding text.
- Without `label` it is `aria-hidden`, so many spinners never each announce "Loading".
- Styles in `ds.css` (`.ds-spinner`), one CSS animation, no injected style tag, no timers.
- Reduced motion: it keeps turning at a third of the speed (2400ms). It is the only sign
  that work goes on, and the adjacent text carries the meaning.
- Buttons: `Button loading` puts the Spinner in the icon slot (silent; `aria-busy` and
  the button text speak), so the width barely moves. Do not add a second spinner.

## 3. TaskProgress

```jsx
<TaskProgress
  title="Video upload"
  steps={[{ id, label, status, description?, startedAt?, completedAt?, error? }]}
  status="running" // authoritative overall state when the caller has one
  note="Still processing."
  onRetry={retry} // shown only after failed, timed_out or cancelled
/>
```

Step states: `pending`, `running`, `completed`, `failed`, `cancelled`, `skipped`.
Task states add `timed_out` ("Still working") and `unauthorized` (no step details shown).

- The header count is completed plus skipped over all steps, from the step states.
- Without `status`, the overall state is derived: failure, then cancellation, then
  running, then completed only when every step finished.
- Durations show only from two real timestamps in order, never while running, never
  from estimates.
- When the task stops (timed out, cancelled) a step still marked running shows a still
  hourglass: the indicator stops and the step is not claimed done.
- `applyEvent(steps, event)` merges stream or poll updates safely: duplicates are no-ops,
  a late "running" cannot undo "completed", terminal states stay until a retry replaces
  the steps.
- Accessibility: one polite live region whose sentence changes only with the state
  ("Video upload: 2 of 4 complete. Running: Upload file."); each step's state is also
  in words; the panel is understandable without colour or motion.

## 4. When to use which

1. Inline Spinner: saves, toggles, submits, load more, refreshes. Next to the control.
2. Section loading: keep the skeleton; a Spinner may sit beside a section title.
3. TaskProgress: only for workflows that report their stages (upload bytes, job steps,
   streamed stage events). Never drive steps from a timer. If the stages cannot be
   observed, use a Spinner and an honest label ("Running", "Generating report").

Never show success before the server confirms it; never show "Approved" before a
recorded decision; never present a payout as paid because a request returned.

## 5. Integrations

Genuine progress (TaskProgress):

- Creator Video Studio (partner): create session (the POST), upload (browser byte
  events, percentage shown as the step description), process (status route that
  reconciles with Mux; no percentage, Mux reports none), ready. A poll window that ends
  first reads "Still processing", not complete and not failed. 401/403 read as
  unauthorized. Retry restarts the upload after a failure.

Shared Spinner (indeterminate):

- Personal: Sonar query bar ping, follow-up ask, composer attachment run (secondary
  actions; the Sonar cube and ThinkingLoader are unchanged), trader profile loading.
- Partner and help: support centre submit, changelog feedback.
- Organizations: Research Library (ticker view, document panel, library), competitions
  workspace (command centre, config, deliverables, join, council fund).
- Every ds `Button loading` and every affect-style button.

Deferred: Quant backtests, org reports and dossier exports, mock trading, watchlist
rules and payouts have no observable stages; they keep their button loading states.
Legacy `animate-spin` icons (auth and legacy dashboard pages). Sonar research could use
TaskProgress from its streamed stages, but its specialized loading stays by design.

## 6. Migration

Replace a spinning Bootstrap icon with `<Spinner size={14} />` and delete its local
keyframes. Inside a container that pauses animations (the Sonar live band), keep the
spinner running with `animation-play-state: running` on `.ds-spinner`.

## 7. Tests and QA

`npm run test:loading-system` (`scripts/check-loading-system.mjs`, 20 tests): spinner
sizes, legacy names, class, currentColor geometry, decorative and announced modes,
reduced motion, Button loading, the model (counts, authoritative status, unknown
statuses, durations, missing timestamps, duplicate and out-of-order events,
announcements) and TaskProgress rendering (empty, running, completed, failed with
retry, cancelled, skipped, timed out, unauthorized), plus the integrations.

Rendered QA: `docs/ui/loading-qa/task-progress-dark.png` and `-light.png`, rendered from
the real components and stylesheets in headless Chrome (animation frozen). The
authenticated pages (Creator Video Studio, org workspaces) were not opened in a browser.

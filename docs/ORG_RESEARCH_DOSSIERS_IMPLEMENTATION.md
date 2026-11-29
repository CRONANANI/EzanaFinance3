# Research Dossiers: implementation (organizations)

Status: code shipped on `main`, migration written but **not applied**. Until
`docs/research-dossiers/SQL_01_org_research_dossiers.md` is run in the
Supabase SQL Editor, the Dossiers tab and the panels show their error or
empty states (the tables do not exist yet). Nothing else in the app changes.

Quant Lab uses the same platform; its specifics are in
`docs/QUANT_LAB_RESEARCH_DOSSIERS.md`.

## 1. Existing architecture audit

| Area             | What exists                                                                                                                                                                                                                                            | Decision                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Research Library | `org_research_notes` + versions, attachments, comments, templates, collections, lineage; page at `/org-team-hub/research-library` with Library, Ticker and Lineage views (`ResearchLibraryPage.jsx`, address state in `org-research-library-model.js`) | Kept intact. Dossiers is a fourth view. A note can be a dossier deliverable by reference (`research_note_id`), never copied. |
| Storage          | Private `org-uploads` bucket; policies let any active org member read, overwrite or delete any object in the org folder                                                                                                                                | Not reused for dossier files (see 9). New private `org-dossiers` bucket with no client policies.                             |
| Permissions      | `PERMISSION_TIERS`, `memberHasPermission` (`upload_deliverables`, `approve_deliverables`), `getCurrentOrgMember` (active org cookie), RLS helpers `auth_org_ids` etc.                                                                                  | Reused. Approval = executive, or PM with `approve_deliverables`, never an author.                                            |
| Pitch Pipeline   | `org_pitches` with its own stage enum; detail modal tabs (`PitchTabs.jsx`)                                                                                                                                                                             | Linked by `pitch_id`. The pitch stage is never read or written by dossier code. Pitch detail shows linked dossiers.          |
| Meetings         | `org_meetings` (category `ic`, `scheduled_at`), `MeetingDetail.jsx`                                                                                                                                                                                    | Linked by `meeting_id`; meeting detail shows attached dossiers.                                                              |
| Assignments      | `org_assignments`                                                                                                                                                                                                                                      | Linked by `assignment_ids[]` (validated against the org); API filter `?assignment=`.                                         |
| Sonar            | `org_sonar_reports` (versioned, visibility-aware)                                                                                                                                                                                                      | A report can be a deliverable by reference. No model calls, no second pipeline.                                              |
| Notifications    | `org_direct_messages` (pattern from `org-pitch-notifications.js`)                                                                                                                                                                                      | Reused, workflow events only, deduplicated.                                                                                  |
| Audit            | `org_audit_log` via `logOrgAction`                                                                                                                                                                                                                     | Reused for every write.                                                                                                      |

## 2. Product architecture

A dossier is one row (`org_research_dossiers`) with an ordered manifest
(`org_dossier_deliverables`), named members (`org_dossier_members`), an
append-only file history (`org_dossier_deliverable_versions`), append-only
frozen revisions (`org_dossier_revisions`), a workflow and review log
(`org_dossier_reviews`), configurable checklists
(`org_dossier_requirement_sets`) and per-viewer state for relevance
(`org_dossier_viewer_state`).

Relevance and authorization are separate systems. Row policies decide what a
member can read. `src/lib/org-dossiers-model.js` then ranks only those rows
and explains why. Capabilities (actions) are computed on the server from
membership rows and permission grants.

## 3. The 21st.dev component

`FrostedFolderLookbook` (TSX, Tailwind/shadcn) was adapted, not installed:

- `src/components/ui/research-dossier-folder.jsx` (JSX, the repo has no
  TypeScript or shadcn) keeps the geometry, springs and opening order
  (clip off, cover swings, sheets slide out, closing reverses).
- Colours moved to `research-dossier-folder.css` (`rdf-`, `rdc-`), derived
  from `--emerald` and `--bg` through `color-mix`. Literal colours exist only
  as component-scoped physical constants (clip metal, paper stock), the
  device-chrome precedent. Radii use the token scale.
- Removed: external fashion images, demo sheets, the four-photo contract.
- Added: real cover manifest, deliverable sheets as buttons, focus
  management, Escape that yields to dialogs, low-power tilt skip, a static
  thumbnail (`DossierCoverThumb`) for lists.

## 4. Component structure

| Component                                  | File                                            | Notes                                                                         |
| ------------------------------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------- |
| ResearchDossierFolder                      | `src/components/ui/research-dossier-folder.jsx` | The one animated folder per page, lazy-loaded (`next/dynamic`, `ssr: false`). |
| DossierCoverFace, DossierCoverThumb        | `src/components/ui/research-dossier-cover.jsx`  | Cover anatomy; static thumbnail for lists.                                    |
| DossierHome                                | `src/components/org/dossiers/DossierHome.jsx`   | Browse, open, create loop; `?dossier=` in the address.                        |
| DossierBrowser                             | `.../DossierBrowser.jsx`                        | Views, search pill, filters, three featured static folders, compact table.    |
| DossierWorkspace                           | `.../DossierWorkspace.jsx`                      | Folder stage, full manifest, context column, workflow, history, revisions.    |
| DossierDocumentViewer, ProvenancePanel     | `.../DossierDocumentViewer.jsx`                 | Honest previews; quant provenance.                                            |
| DossierCreateDialog, AddDeliverableDialog  | `.../DossierDialogs.jsx`                        | Metadata only; ownership from the server.                                     |
| DossierStatus, RelevanceLine, Completeness | `.../DossierParts.jsx`                          | Small shared pieces.                                                          |
| LinkedDossiersPanel                        | `.../LinkedDossiersPanel.jsx`                   | Pitch, meeting, assignment, strategy.                                         |
| RelevantResearchSection                    | `.../RelevantResearchSection.jsx`               | Command Center rows, no animation.                                            |
| dossierApi                                 | `.../dossier-api.js`                            | Browser client for both API homes.                                            |

Layout decision: the folder sits full width above a two-column workspace
(contents | context). The open spread needs about 2.5 folder widths, so a
narrow left column would shrink the cover text below a readable size.

## 5. Data model

See the migration header. Key columns on `org_research_dossiers`: `scope`
(`org` or `personal`), `workspace` (`research` or `quant`), `team_id`,
`dossier_type`, `sector`, `tickers[]`, seats (`owner_member_id`,
`responsible_pm_member_id`, `reviewer_member_id`), `status`, `visibility`,
`revision`, `snapshot_revision`, `approved_revision`, links (`pitch_id`,
`meeting_id`, `assignment_ids[]`), quant fields, `shared_from_dossier_id`.

## 6. Manifest contract

A deliverable has `title`, `deliverable_type` (one shared taxonomy),
`source_kind` (`file`, `research_note`, `sonar_report`, `backtest_run`,
`validation_run`, `strategy_version`), the matching reference, file metadata,
`version`, `completion_status` (`uploaded`/`complete`), `review_status`
(`not_reviewed`/`changes_requested`/`reviewed`/`approved`), `sort_order`,
`visibility` (`inherit`/`restricted`), `requirement_key`, `provenance`.
Storage paths never leave the server.

## 7. Relevance rules

Deterministic weights in `RELEVANCE_WEIGHTS`: awaiting your review 120, owner
100, contributor 90, responsible PM 70, related pitch 60, reviewer 55,
committee meeting 50, covered ticker 45, revisions requested 45, desk 40,
sector coverage 35, fund holding 30, followed 20, updated since last visit 15. Role families add a small emphasis (executives: committee packages; PMs:
items in review; analysts: their own active work). Signals come from
`org_sector_coverage`, `org_pitches` (analyst or approving PM), active
`org_positions`, meetings in the next 21 days and the viewer's own dossier
rows. No signal means no reason: the Relevant view falls back to recently
updated accessible dossiers and says so.

## 8. Permission matrix

| Action                                                   | Who (server-checked)                                                                                                                                                                                           |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read dossier                                             | Row policy `org_dossier_readable`: creator; seats; named members; `org`; `team` for the desk and managers; `executives` for executives. `private`, `collaborators` and `reviewers` exclude everyone not named. |
| Read restricted deliverable                              | `org_dossier_insider`: creator, seats, contributors and reviewers, executives. Others see "Restricted deliverable" with no title.                                                                              |
| Edit metadata, reorder, link                             | Creator, owner, contributor, responsible PM, executive                                                                                                                                                         |
| Upload                                                   | The above plus the `upload_deliverables` grant                                                                                                                                                                 |
| Change seats, visibility, contributors, restrict an item | Creator, owner, responsible PM, executive                                                                                                                                                                      |
| Submit                                                   | Creator, owner, contributor                                                                                                                                                                                    |
| Review, request revisions, set item review state         | Reviewer, responsible PM, executive, PM of the desk                                                                                                                                                            |
| Approve                                                  | Executive, or PM with `approve_deliverables`; never the creator, owner or a contributor; blocked while a required item is missing                                                                              |
| Archive, reopen                                          | Creator, owner, executive                                                                                                                                                                                      |
| Configure checklists                                     | Executive, or PM with `approve_deliverables`                                                                                                                                                                   |

## 9. File security

Private `org-dossiers` bucket with no `storage.objects` policies: only the
service role reaches it. Uploads: extension allowlist, MIME must match or be
generic, 25 MB cap, safe file names, canonical MIME stored. Paths:
`{org_id}/{dossier_id}/{uuid}-{name}` (personal:
`personal/{user_id}/...`). Opening a file reads the row with the member's
client first (policy check), then signs a five-minute URL. Opening a
restricted item is audited. Old versions are never overwritten or deleted.

## 10. Workflow lifecycle

Draft, In Progress, Ready for Review, Under Review, Revisions Requested,
Approved, Archived. Submit freezes the current revision (manifest snapshot).
Approve freezes it again with `approved_revision`. A material change (add,
replace, remove) after a freeze opens the next revision and moves the
dossier to In Progress; `approved_revision` stays on the revision that was
approved and the workspace says the new one is not approved. The status
update uses an optimistic check on the previous status.

## 11-15. Integrations

- Research Library: Dossiers tab (`?view=dossiers&dossier=<id>`).
- Pitch Pipeline: Supporting data tab lists linked dossiers.
- Assignments: linked by id; `GET /api/org/dossiers?assignment=<id>`. No new
  assignment UI yet (remaining work).
- Meetings: "Research dossiers" section on meeting detail.
- Command Center: "Research needing attention" (compact rows, hidden in
  sample mode).

## 16. Organization Sonar

Reports attach by reference only. No model is called by any dossier route,
nothing is sent to a model on upload.

## 17. Performance

One animated folder per page, lazy-loaded; lists use CSS thumbnails. List
queries are org-scoped and indexed (`org_id, updated_at`, team, pitch,
meeting, GIN on tickers and assignments), deliverables fetched in one batch,
no per-row requests. Signed URLs only on open.

## 18. Accessibility

Toggle button with `aria-expanded`; sheets are buttons (disabled while
closed); focus to the first sheet on open and back to the toggle on close;
Escape closes unless a dialog is open; the full manifest is a plain ordered
list reachable without the folder; "+N more" moves focus to it; phones show
the manifest first with "Show folder"; reduced motion snaps to the end state.

## 19. Tests executed

- `scripts/check-org-dossiers.mjs` (`npm run test:org-dossiers`, in `npm test`): 40 passing.
- Existing suites re-run: org research library, command center, page canvas,
  org-a, org-b, quant (one pre-existing failure unrelated to this work:
  "old page title and subtitle", which also fails on the previous commit).
- Migration applied twice to a local Postgres 16 stub schema (idempotent);
  row-policy behaviour checked for owner, executive, other desk, other org,
  personal owner, restricted item and client writes.
- `next lint` clean on touched files, branding guard clean, dependency-cruiser 0 errors, `next build` (see the commit notes).

## 20. Files changed

New: migration, `src/lib/org-dossiers-model.js`,
`src/lib/org-dossiers-server.js`, `src/app/api/org/dossiers/**`,
`src/app/api/quants/dossiers/**`, `src/components/ui/research-dossier-*`,
`src/components/org/dossiers/*`, `src/components/quants/dossiers/*`,
`src/components/quants/overview/QuantResearchStrip.jsx`,
`src/app/(dashboard)/for-the-quants/research-dossiers/*`,
`scripts/check-org-dossiers.mjs`, these docs.
Edited: `ResearchLibraryPage.jsx`, `org-research-library-model.js`,
`CommandCenter.jsx`, `PitchTabs.jsx`, `MeetingDetail.jsx`,
`QuantLabSidebar.jsx`, `QuantLabOverview.jsx`, `StrategyLabWorkspace.jsx`,
`BacktestingWorkspace.jsx`, `scripts/check-quant-lab-shell.mjs`,
`package.json` (test script).

## 21. SQL

`docs/research-dossiers/SQL_01_org_research_dossiers.md`.

## 22. Deployment

1. Run SQL 01 in the SQL Editor, then the verify block at its end.
2. Check Database > Advisors.
3. Deploy (already on `main`). No new environment variables.

## 23. Limitations

- Office files and notebooks have no in-app preview (download only).
- `window.confirm` guards archive and removal; a styled confirm modal is open work.
- Requirement checklists can be set through `PUT /api/org/dossiers/requirements`; there is no settings screen for them yet.
- Contributor management is API-only (`contributor_member_ids` on PATCH).
- Version comparison shows frozen revisions; a side-by-side diff view is not built (`diffManifests` exists in the model).

## 24. Remaining work

Assignment-page panel, checklist settings UI, contributor picker in the
workspace, revision diff view, Positions and Fund Analytics deep links,
Sonar Companion awareness of dossiers.

## 25. Sample content (admin and demo accounts)

`src/lib/org-dossiers-sample.js` serves read-only sample dossiers to master
admins, `COMMUNITY_DEMO_EMAILS` accounts and the review account
`noah@raymondleigh.com` (checked on the verified session). Nothing is stored
in the database and no other member receives them.

- Research Library Dossiers tab: six org samples (NVIDIA pitch, approved;
  Broadcom pitch under review with missing requirements; Eli Lilly committee
  package; large-cap banks rate sensitivity; copper sector thesis with eight
  files; quarterly rebalancing draft).
- Pitch Pipeline: the sample NVDA, AVGO, LLY and JPM pitches show their
  sample dossiers in the Supporting data tab.
- Quant Lab: five personal samples (multi-factor equity, pairs trading,
  minimum volatility, momentum rotation, commodity factors), two of them
  with a frozen sample backtest run.

The 49 files live in `public/samples/dossiers/` and are generated by
`python3 scripts/generate-dossier-samples.py` (deterministic). Every file is
stamped "Sample content": all figures are illustrative, not research, not
real company data and not real backtests. They are public static files by
design, since they contain nothing private. Sample ids answer read-only:
every write returns 409. Samples still appear before the migration is
applied.

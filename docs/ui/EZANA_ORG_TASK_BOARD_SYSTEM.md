# Organizational task board

Dec 6 2026. One shared Kanban board (`src/components/org/shared/OrgTaskBoard.jsx`) laid
over the organization's existing workflows. It adapts the PromptUI task board's
proportions (compact lanes, small cards, thin rules) to Ezana tokens and Bootstrap Icons.
It is not a project-management product: it stores nothing and owns no business logic.

## 1. Audit and integration matrix

| Workflow           | Statuses                                                                                        | Transitions and rights                                                                                                                                                                                | Detail UI          | Board?                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| Assignments        | assigned, in_progress, submitted, under_review, returned, complete, graded                      | `ALLOWED_FROM` in `org-assignments-model.js`, enforced by `PATCH /api/org/assignments`; assignees start and submit, executives and PMs review, return (comment required), complete and grade (rubric) | `AssignmentDetail` | Yes: full, with moves                                                                     |
| Pitch Pipeline     | `WORKING_STAGES` (idea to in_portfolio), rejected, exited                                       | Server stage machine with gates, sign-offs, meetings, IC ballots                                                                                                                                      | `PitchDialog`      | Yes: read-only (stage changes stay in the pitch)                                          |
| Cohort recruitment | `BOARD_STAGES` (applied to accepted), rejected, declined; blind screening redacts on the server | Advancing needs scores, interviews, offers                                                                                                                                                            | Applicant panel    | Yes: read-only, blind-safe                                                                |
| Research Library   | Draft, review and published states                                                              | Publishing permission-gated                                                                                                                                                                           | Document panel     | Deferred: the library's table, lineage and review queue already cover it                  |
| Command Center     | Member-built canvas (Dec 6)                                                                     | Read-only summary of the viewer's assignments                                                                                                                                                         | Links into Board   | Yes: "My work" card (counts and deadlines, links into the Assignments Board), not a board |
| Meetings           | Calendar, RSVP, IC votes                                                                        |                                                                                                                                                                                                       |                    | Not a board: preparation work is already assignments (type Meeting prep)                  |
| Dossiers           | Document manifests                                                                              |                                                                                                                                                                                                       |                    | Not a board: a collection of documents, not a workflow                                    |

## 2. Component API

```jsx
<OrgTaskBoard
  items={records}                 // the page's own authorized records
  columns={[{ id, label, hint? }]}
  card={(item) => ({ id, columnId, title, identifier?, kind?, status?: { label, icon, tone },
                     due?, people?, labels?, progress?, flags?, searchText? })}
  moves={(item) => [{ id, label, icon?, columnId, run?, open?, needs? }]}
  onMove={async (item, move) => ({ ok, error? })}
  onOpen={(item) => ...}          // the existing detail UI
  menuExtra={(item) => [...]}     // more ContextMenu items
  filters={[{ id, label, test }]}
  status="ready" | "loading" | "error"
  onRetry context actions label searchPlaceholder emptyColumn emptyBoard
/>
```

- Search, filter toggles, Compact, item count, empty columns, loading, error with Retry.
- Cards: identifier, kind, title (three lines at most), labels, status in words with an
  icon, progress, flags, due date, people (shared `MemberAvatar` and `AvatarGroup`), and an
  action button (shared `ActionMenuButton`); the whole card is a shared `ContextMenu`
  (right-click, long press on touch, Shift+F10).
- Moves: the action menu lists every move, so dragging is never the only way. Dragging
  (mouse) highlights the columns the card may go to and dims the rest; a refused column
  takes no drop. A move with `open` opens the existing form instead of changing anything.
- Server-confirmed only: the board never moves a card itself. It shows the shared
  `Spinner` on the card while the host's `onMove` runs, then a polite success line or an
  alert with the server's reason. The card changes column when the host's data does.
- Lanes are 240 to 300px with 12px gaps and scroll inside the board; the page never
  overflows sideways (checked at 1440, 768, 390 and 320px).

## 3. Assignments (first integration)

`/org-team-hub/assignments`: List, Board, Calendar. `?view=board` is kept in the address.

- Same data: the board receives `all` from `useAssignmentsData` (council or sample, never
  mixed), so List, Board, Calendar and the side counts always agree.
- Columns (presentation only): Not started (assigned), In progress (in_progress and
  returned), Review (submitted and under_review), Completed (complete and graded). Each
  card keeps its precise status label and tone.
- Moves (`assignmentMoves` in `src/lib/org-assignments-board.js`), checked against
  `canMove`:
  - Assignee: Start or Resume work (runs `start`), Submit work (opens the detail's
    submission form).
  - Reviewer: Start review (runs `review`), Mark complete (runs `approve`), Return for
    revision (opens the grade tab: a comment is required), Grade (opens the grade tab: a
    rubric score is required).
- Direct moves call the existing `act()` path (the same PATCH the List uses). A refusal,
  including a concurrent change by someone else, reloads the authoritative board.
- Group assignments stay one card with the shared status; assignees show as the
  existing `AssigneeMark` (team or role targets keep the people icon).
- Clicking a card opens the existing `AssignmentDetail`, as a 420px right-hand drawer in
  Board view (`ds/Modal` gained `placement="side"`; full screen below 640px) and as the
  usual dialog elsewhere. Its selected id stays in the address (`?a=`), and focus returns
  to the card when it closes.

## 4. Pitch Pipeline

A Table / Board toggle in the "All active pitches" section. Columns are
`WORKING_STAGES` with their existing names. Cards show ticker, company, desk, the row
status (including the existing blind-ballot wording), gates passed, days in stage or an
aging flag, the next owner and the lead analyst. No drag and no move: every card and its
menu open the existing pitch dialog, where gates, approvals and ballots apply. Rejected
and exited pitches stay in the table.

## 5. Cohort recruitment

A Table / Board toggle in Candidate pipeline (active applicants). Columns are
`BOARD_STAGES`. Cards use `applicantLabel` (the blind ID while blinded), never a name,
email, initials or avatar; a blinded applicant's program is neither shown nor searchable.
No drag and no move: cards open the existing applicant panel, where advancing is checked.

## 6. Command Center: My work

A placeable canvas card (`as-work-summary`, Assignments group, every role). It reads the
canvas's existing assignments source (`useAssignmentsData`, the same records as List,
Board and Calendar) and computes `workSummary` in `src/lib/org-assignments-board.js`:

- Assigned: the viewer's open work.
- In review (members) or To review (reviewers): submitted and under-review work, the
  viewer's own or the council's queue.
- Overdue and Due in 7 days: the viewer's open work, or for a reviewer every open
  assignment they can see. Complete, graded and archived work never counts.

Each count, each listed deadline (overdue first, at most four) and the "Open Task Board"
link go to `/org-team-hub/assignments?view=board` (with `tab=mine` or `a=<id>` where it
applies). The card stores nothing and makes no request of its own.

## 7. Rules for new adapters

- Pass the page's own records; never a second dataset or a task table.
- `moves` must come from the same rules the server enforces; the server still decides.
- Anything that needs input (a comment, a rubric, a vote, a decision) is an `open` move.
- Workflows with gates or committee decisions start read-only.
- Never put a hidden identity in `title`, `searchText`, labels or menus.

## 8. Tests and QA

`npm run test:org-task-board` (15 tests): column grouping, assignee and reviewer moves
against `ALLOWED_FROM`, form-opening moves, drop selection, board rendering (columns,
counts, empty columns, states, filters, draggable only with moves, action buttons), no
network calls and no local card state in the board, the Assignments integration (same
data, existing act, refusal reload, drawer), the read-only pitch board, the blind-safe
recruitment board, and the Command Center work summary (member and reviewer scope, card wiring). The assignments, pitch pipeline, cohorts, org-a, org-b, context menu,
avatar and loading-system suites still pass.

Screenshots (`docs/ui/task-board/`): the Assignments board in dark and light at 1440px,
the detail drawer, and 390px, rendered from the real components and stylesheets with the
canonical sample assignments in headless Chrome. The authenticated production page was
not opened.

/**
 * Assignments board adapter (Dec 6 2026): maps the real assignment records to the shared
 * OrgTaskBoard (src/components/org/shared/OrgTaskBoard.jsx). Pure, no I/O.
 *
 * Columns group the canonical statuses for reading; the status itself is never merged or
 * rewritten. Moves are the actions the existing page already offers, under the same rules
 * the server enforces (ALLOWED_FROM in org-assignments-model.js). Steps that need a form
 * (submit, return with a comment, grade with a rubric) open AssignmentDetail at the right
 * tab instead of changing anything; only start, start review and mark complete run
 * directly, through the existing act() path. The server remains the authority.
 */
import { STATUS_ICON, STATUS_LABEL, canMove, gradeText } from '@/lib/org-assignments-model';

export const ASSIGNMENT_COLUMNS = [
  { id: 'todo', label: 'Not started', statuses: ['assigned'] },
  { id: 'doing', label: 'In progress', statuses: ['in_progress', 'returned'] },
  { id: 'review', label: 'Review', statuses: ['submitted', 'under_review'] },
  { id: 'done', label: 'Completed', statuses: ['complete', 'graded'] },
];

const COLUMN_OF = Object.fromEntries(
  ASSIGNMENT_COLUMNS.flatMap((c) => c.statuses.map((s) => [s, c.id])),
);

export function columnOf(status) {
  return COLUMN_OF[status] || 'todo';
}

/** Tone per status, so the card says returned or graded in words and colour. */
export const STATUS_TONE = {
  assigned: 'muted',
  in_progress: 'default',
  returned: 'warn',
  submitted: 'info',
  under_review: 'info',
  complete: 'ok',
  graded: 'ok',
};

/**
 * The moves this viewer may make on this assignment, each with the column it lands in.
 * `run` is an existing act() type; `open` is the AssignmentDetail tab with the form.
 */
export function assignmentMoves(a, viewer) {
  if (!a) return [];
  const mine = Boolean(a.mine);
  const reviewer = Boolean(viewer?.canAssign ?? viewer?.canReview);
  const s = a.status;
  const out = [];
  if (mine && canMove(s, 'in_progress'))
    out.push({
      id: 'start',
      label: s === 'returned' ? 'Resume work' : 'Start',
      icon: 'bi-play-fill',
      columnId: 'doing',
      run: 'start',
    });
  if (mine && ['in_progress', 'returned'].includes(s) && canMove(s, 'submitted'))
    out.push({
      id: 'submit',
      label: 'Submit work',
      icon: 'bi-send',
      columnId: 'review',
      open: 'overview',
    });
  if (reviewer && canMove(s, 'under_review'))
    out.push({
      id: 'review',
      label: 'Start review',
      icon: 'bi-eye',
      columnId: 'review',
      run: 'review',
    });
  if (reviewer && canMove(s, 'complete'))
    out.push({
      id: 'approve',
      label: 'Mark complete',
      icon: 'bi-check2-circle',
      columnId: 'done',
      run: 'approve',
    });
  if (reviewer && canMove(s, 'returned'))
    out.push({
      id: 'return',
      label: 'Return for revision',
      icon: 'bi-arrow-counterclockwise',
      columnId: 'doing',
      open: 'grade',
      needs: 'a comment',
    });
  if (reviewer && canMove(s, 'graded') && !(s === 'complete' && gradeText(a) != null))
    out.push({
      id: 'grade',
      label: 'Grade',
      icon: 'bi-award',
      columnId: 'done',
      open: 'grade',
      needs: 'a rubric score',
    });
  return out;
}

/** The move a drop on `columnId` means: a direct step first, then one that opens a form. */
export function moveForColumn(moves, columnId) {
  const list = (moves || []).filter((m) => m.columnId === columnId);
  return list.find((m) => m.run) || list[0] || null;
}

/** Board card fields from an assignment (the board renders, it never computes status). */
export function assignmentCard(a) {
  return {
    id: a.id,
    columnId: columnOf(a.status),
    status: {
      key: a.status,
      label: STATUS_LABEL[a.status] || a.status,
      icon: STATUS_ICON[a.status] || 'bi-circle',
      tone: STATUS_TONE[a.status] || 'default',
    },
  };
}

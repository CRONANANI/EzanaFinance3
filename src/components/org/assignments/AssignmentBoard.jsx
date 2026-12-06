'use client';

/**
 * Assignments Board view (Dec 6 2026): the same assignments the List and Calendar show,
 * from the same useAssignmentsData state, laid out on the shared OrgTaskBoard. Columns
 * group the canonical statuses for reading (lib/org-assignments-board.js); the status on
 * each card is the stored one. Quick moves (start, start review, mark complete) run the
 * existing act() actions; submit, return and grade open AssignmentDetail at its form.
 * Group assignments stay one card with their shared status.
 */
import { useCallback, useMemo } from 'react';
import { OrgTaskBoard } from '@/components/org/shared/OrgTaskBoard';
import { stripDemoLabel } from '@/lib/org-display';
import { ASSIGNMENT_COLUMNS, assignmentCard, assignmentMoves } from '@/lib/org-assignments-board';
import { assigneeSummary } from '@/lib/org-assignments-model';
import { AssigneeMark, DueText, TypeMark } from './AssignmentList';

export function AssignmentBoard({
  status,
  items,
  viewer,
  refs,
  sample,
  act,
  onOpen,
  onRetry,
  onNew,
  scopeLabel,
}) {
  const reviewer = Boolean(viewer?.canAssign ?? viewer?.canReview);

  const card = useCallback(
    (a) => {
      const base = assignmentCard(a);
      const who = assigneeSummary(a, refs);
      const title = stripDemoLabel(a.title) || 'Untitled';
      return {
        ...base,
        title,
        identifier: a.ticker || null,
        kind: <TypeMark a={a} />,
        due: a.due_date || a.overdue ? <DueText a={a} /> : null,
        people: <AssigneeMark a={a} who={who} size={20} max={3} />,
        labels: a.sector ? [a.sector] : [],
        progress:
          a.status === 'in_progress' && Number(a.progress_pct) > 0
            ? `${Math.round(Number(a.progress_pct))}%`
            : null,
        searchText: `${title} ${a.ticker || ''} ${a.sector || ''} ${who.full || ''} ${base.status.label}`,
      };
    },
    [refs],
  );

  const moves = useCallback((a) => assignmentMoves(a, viewer), [viewer]);

  const onMove = useCallback(
    async (a, move) => {
      /* Forms (submission, return comment, rubric) live in AssignmentDetail. */
      if (move.open) {
        onOpen(a, move.open);
        return { ok: true };
      }
      const res = await act({ type: move.run, id: a.id });
      /* Refused, perhaps because someone else moved it first: reload the authoritative
         board so the card shows what the server holds. */
      if (!res.ok && !sample) onRetry?.();
      return res;
    },
    [act, onOpen, onRetry, sample],
  );

  const filters = useMemo(
    () =>
      [
        { id: 'mine', label: 'Mine', test: (a) => Boolean(a.mine) },
        reviewer && {
          id: 'review',
          label: 'Awaiting review',
          test: (a) => ['submitted', 'under_review'].includes(a.status),
        },
        { id: 'overdue', label: 'Overdue', test: (a) => Boolean(a.overdue) },
      ].filter(Boolean),
    [reviewer],
  );

  return (
    <OrgTaskBoard
      label="Assignments board"
      items={items}
      columns={ASSIGNMENT_COLUMNS.map((c) => ({
        ...c,
        hint:
          c.id === 'doing'
            ? 'Includes returned work'
            : c.id === 'review'
              ? 'Submitted and under review'
              : c.id === 'done'
                ? 'Complete and graded'
                : null,
      }))}
      card={card}
      moves={moves}
      onMove={onMove}
      onOpen={(a) => onOpen(a)}
      filters={filters}
      status={
        status === 'ready'
          ? 'ready'
          : status === 'loading'
            ? 'loading'
            : status === 'error'
              ? 'error'
              : 'ready'
      }
      onRetry={onRetry}
      context={<span>{scopeLabel || (sample ? 'Sample content' : 'Assignments')}</span>}
      searchPlaceholder="Search assignments, tickers, people"
      emptyBoard={
        onNew
          ? 'No assignments yet. Create one to start the board.'
          : 'Nothing has been assigned to you yet.'
      }
      emptyColumn="No assignments"
    />
  );
}

export default AssignmentBoard;

'use client';

/**
 * Pitch Pipeline board (Dec 6 2026): the pipeline's own rows, by their real stage
 * (WORKING_STAGES), on the shared OrgTaskBoard. Read-only by design: a stage change
 * needs gates, sign-offs, a scheduled meeting or a committee decision, so the board
 * offers no drag and no move; every card opens the existing pitch dialog, where the
 * stage machine, gates and ballots apply. Rejected and exited pitches stay in the table.
 * A blind ballot shows only its existing status words, never voters.
 */
import { useCallback } from 'react';
import { OrgTaskBoard } from '@/components/org/shared/OrgTaskBoard';
import { MemberAvatar } from '@/components/ds/Avatar';
import { WORKING_STAGES, rowStatus, stageName } from '@/lib/org-pitch-pipeline-model';
import { NA } from '@/lib/org-display';

const NO_MOVES = [];

export function PitchBoard({ rows, onOpen, status, onRetry }) {
  const card = useCallback((p) => {
    const s = rowStatus(p);
    const g = p.gate;
    return {
      id: p.id,
      columnId: p.stage,
      title: p.company_name || p.ticker || 'Pitch',
      identifier: p.ticker || null,
      kind: p.team_name || 'No desk',
      status: s
        ? {
            label: s.label,
            icon: s.icon,
            tone: s.tone === 'warn' ? 'warn' : s.tone === 'neg' ? 'neg' : 'default',
          }
        : null,
      progress: g?.total ? `${g.passed}/${g.total} gates` : null,
      flags: p.is_aging
        ? [
            {
              icon: 'bi-hourglass-split',
              label: `${p.days_in_stage}d`,
              title: `Aging: ${p.days_in_stage} days in ${stageName(p.stage)}`,
            },
          ]
        : [],
      due:
        p.status === 'active' && !p.is_aging && Number.isFinite(p.days_in_stage) ? (
          <span className="tcc-mono">{p.days_in_stage}d in stage</span>
        ) : null,
      labels: p.next_owner ? [`Next: ${p.next_owner}`] : [],
      people: p.analyst_member_id ? (
        <MemberAvatar
          member={{ member_id: p.analyst_member_id, name: p.analyst_name }}
          size={20}
          title={p.analyst_name || NA}
        />
      ) : null,
      searchText: `${p.ticker || ''} ${p.company_name || ''} ${p.analyst_name || ''} ${p.team_name || ''}`,
    };
  }, []);
  const moves = useCallback(() => NO_MOVES, []);
  const menuExtra = useCallback(
    (p) => [
      {
        id: 'next',
        label: 'Gates and next step',
        icon: 'bi-signpost-split',
        onSelect: () => onOpen(p),
      },
    ],
    [onOpen],
  );
  return (
    <OrgTaskBoard
      label="Pitch pipeline board"
      items={rows.filter((p) => WORKING_STAGES.includes(p.stage))}
      columns={WORKING_STAGES.map((s) => ({ id: s, label: stageName(s) }))}
      card={card}
      moves={moves}
      onOpen={(p) => onOpen(p)}
      menuExtra={menuExtra}
      status={status}
      onRetry={onRetry}
      context={<span>Stages move in the pitch, through its gates and the committee</span>}
      searchPlaceholder="Search ticker, company, analyst"
      emptyColumn="No pitches"
      emptyBoard="No active pitches."
    />
  );
}

export default PitchBoard;

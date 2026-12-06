'use client';

/**
 * Recruitment board (Dec 6 2026): the cohort's applicants in progress, by their real
 * stage (BOARD_STAGES), on the shared OrgTaskBoard. No drag and no direct move: advancing
 * an applicant needs scores, interviews or an offer, which live in the existing applicant
 * panel and its authorized actions, so every card opens that panel. Blind screening holds:
 * the server already redacts blinded applicants; the card, its search text, menu and
 * accessible names use only the blind ID and never the program of a blinded applicant.
 */
import { useCallback } from 'react';
import { OrgTaskBoard } from '@/components/org/shared/OrgTaskBoard';
import { BOARD_STAGES, STAGE_LABEL, applicantLabel } from '@/lib/org-cohorts-model';

const NO_MOVES = [];
const star = (v) =>
  Number.isFinite(Number(v)) && v != null ? `${Number(v).toFixed(1)} avg` : null;

export function RecruitmentBoard({ rows, onOpen }) {
  const card = useCallback((a) => {
    const label = applicantLabel(a);
    const scores = a.interviewer_count ? `${a.scores_in} of ${a.interviewer_count} scores` : null;
    return {
      id: a.id,
      columnId: a.stage,
      title: label,
      identifier: a.blinded ? 'Blind' : null,
      kind: a.blinded ? 'Identity hidden until the interview' : a.program || null,
      status: {
        label: STAGE_LABEL[a.stage] || a.stage,
        icon: a.blinded ? 'bi-eye-slash' : 'bi-person-badge',
        tone: 'default',
      },
      progress: [scores, star(a.aggregate_star)].filter(Boolean).join(', ') || null,
      labels: a.source ? [a.source] : [],
      searchText: a.blinded
        ? `${label} ${a.source || ''}`
        : `${label} ${a.program || ''} ${a.source || ''}`,
    };
  }, []);
  const moves = useCallback(() => NO_MOVES, []);
  const menuExtra = useCallback(
    (a) => [
      {
        id: 'review',
        label: a.interviewer_count > 0 ? 'Review scores' : 'Open applicant',
        icon: 'bi-clipboard-check',
        onSelect: () => onOpen(a),
      },
    ],
    [onOpen],
  );
  return (
    <OrgTaskBoard
      label="Recruitment board"
      items={rows.filter((a) => BOARD_STAGES.some((s) => s.key === a.stage))}
      columns={BOARD_STAGES.map((s) => ({ id: s.key, label: s.label }))}
      card={card}
      moves={moves}
      onOpen={onOpen}
      menuExtra={menuExtra}
      context={
        <span>Advance applicants from their panel, where scores and offers are checked</span>
      }
      searchPlaceholder="Search applicants"
      emptyColumn="No applicants"
      emptyBoard="No applicants in progress."
    />
  );
}

export default RecruitmentBoard;

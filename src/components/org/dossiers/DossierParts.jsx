'use client';

/**
 * Small shared pieces of the dossier UI: status, relevance line,
 * completeness, and the mapping from a deliverable row to a folder sheet.
 */
import {
  REQUIREMENT_STATE_LABEL,
  coverCapacity,
  coverModel,
  deliverableTypeOf,
  fmtShortDate,
  statusOf,
} from '@/lib/org-dossiers-model';

export function DossierStatus({ status, className = '' }) {
  const s = statusOf(status);
  return (
    <span className={`dsr-status dsr-status--${s.tone} ${className}`.trim()}>
      <i className={`bi ${s.icon}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}

/** Why this dossier is shown. Only reasons the server computed from real rows. */
export function RelevanceLine({ relevance, fallback = false, max = 2 }) {
  const reasons = relevance?.reasons || [];
  if (!reasons.length) {
    return fallback ? <span className="dsr-why dsr-why--muted">Recently updated</span> : null;
  }
  return (
    <span className="dsr-why">
      <i className="bi bi-stars" aria-hidden="true" />
      {reasons
        .slice(0, max)
        .map((r) => r.label)
        .join(' · ')}
    </span>
  );
}

/** Required items present over required total. Never implies approval. */
export function Completeness({ completeness, compact = false }) {
  const c = completeness || {};
  if (!c.requiredTotal) {
    return <span className="dsr-comp dsr-comp--none">No required items</span>;
  }
  const missing = c.requiredMissing || 0;
  return (
    <span
      className={`dsr-comp${missing ? ' dsr-comp--gap' : ''}`}
      title={`${c.requiredPresent} of ${c.requiredTotal} required deliverables present. Present is not the same as reviewed or approved.`}
    >
      <span className="dsr-mono">
        {c.requiredPresent}/{c.requiredTotal}
      </span>
      {compact ? null : <span>{missing ? `${missing} required missing` : 'Required present'}</span>}
    </span>
  );
}

export const REQ_ICON = {
  missing: 'bi-circle',
  uploaded: 'bi-cloud-check',
  complete: 'bi-check-circle',
  reviewed: 'bi-eye',
  changes_requested: 'bi-arrow-counterclockwise',
  approved: 'bi-patch-check',
};
export { REQUIREMENT_STATE_LABEL };

const REVIEW_LABEL = {
  not_reviewed: 'Not reviewed',
  changes_requested: 'Revision needed',
  reviewed: 'Reviewed',
  approved: 'Approved',
};
const REVIEW_TONE = {
  not_reviewed: 'muted',
  changes_requested: 'warn',
  reviewed: 'info',
  approved: 'pos',
};

export function reviewLabel(d) {
  if (d.review_status && d.review_status !== 'not_reviewed') return REVIEW_LABEL[d.review_status];
  return d.completion_status === 'complete' ? 'Marked complete' : 'Uploaded';
}
export function reviewTone(d) {
  return REVIEW_TONE[d.review_status] || 'muted';
}

/** A deliverable row as a sheet for ResearchDossierFolder. */
export function sheetOf(d) {
  const t = deliverableTypeOf(d.deliverable_type);
  return {
    id: d.id,
    title: d.title,
    typeLabel: t.label,
    icon: d.format?.icon || t.icon,
    format: d.format?.label || 'FILE',
    version: d.version,
    updated: fmtShortDate(d.updated_at || d.created_at),
    status: reviewLabel(d),
    statusTone: reviewTone(d),
    contributor: d.contributorName || null,
    raw: d,
  };
}

/** Cover for a list row or a detail payload. */
export function coverFor(d, deliverables, restrictedCount = 0, height = 380) {
  return coverModel(d, deliverables || [], {
    capacity: coverCapacity(height),
    restrictedCount,
    desk: d?.desk || null,
  });
}

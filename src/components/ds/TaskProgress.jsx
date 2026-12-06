'use client';

import { useMemo } from 'react';
import { cx } from './tokens';
import { Spinner } from './Spinner';
import {
  STATUS_TEXT,
  announcement,
  durationOf,
  formatDuration,
  normalizeSteps,
  summarize,
} from '@/lib/task-progress';

/**
 * TaskProgress (Dec 6 2026): a compact checklist for a workflow whose stages the app can
 * actually observe (an upload's bytes, a job's reported steps). Header: title, done/total
 * and the overall state; then one row per step with its state icon, label, an observed
 * duration and any error.
 *
 *   <TaskProgress title="Upload" steps={steps} status="running" onRetry={retry} />
 *
 * Never drive it from a timer: if the stages cannot be observed, use <Spinner> and an
 * honest label instead (docs/ui/EZANA_LOADING_AND_TASK_PROGRESS_SYSTEM.md). `status` is the
 * authoritative overall state when the caller has one (completed, failed, cancelled,
 * timed_out, unauthorized); otherwise it is derived from the steps.
 */
const ICON = {
  completed: 'bi-check-circle-fill',
  failed: 'bi-x-circle-fill',
  cancelled: 'bi-slash-circle',
  skipped: 'bi-dash-circle',
  pending: 'bi-circle',
};

/* A step still "running" after the task stopped (timed out, cancelled) keeps a still
   hourglass: the indicator stops with the task, and the step is not claimed done. */
function StepIcon({ status, live }) {
  if (status === 'running')
    return live ? (
      <Spinner size={14} className="ds-taskp__spin" />
    ) : (
      <i className="bi bi-hourglass-split" aria-hidden="true" />
    );
  return <i className={`bi ${ICON[status] || ICON.pending}`} aria-hidden="true" />;
}

export function TaskProgress({
  title,
  steps,
  status,
  note,
  meta,
  onRetry,
  retryLabel = 'Retry',
  className,
}) {
  const list = useMemo(() => normalizeSteps(steps), [steps]);
  const sum = summarize(list, status);
  const blocked = sum.status === 'unauthorized';
  const said = announcement(title, sum);
  const canRetry = onRetry && ['failed', 'timed_out', 'cancelled'].includes(sum.status);

  return (
    <section
      className={cx('ds-taskp', `is-${sum.status}`, className)}
      aria-label={title}
      aria-busy={sum.status === 'running' || undefined}
    >
      <header className="ds-taskp__head">
        <span className="ds-taskp__title">
          {title}
          {!blocked && sum.total > 0 ? (
            <span className="ds-taskp__count">
              {sum.done}/{sum.total}
            </span>
          ) : null}
        </span>
        <span className="ds-taskp__state">
          {sum.status === 'running' ? <Spinner size={12} /> : null}
          {STATUS_TEXT[sum.status]}
        </span>
      </header>

      {/* One polite announcement per real change of state; React leaves identical text alone. */}
      <span className="ds-taskp__sr" role="status" aria-live="polite">
        {blocked ? `${title}: not available to you.` : said}
      </span>

      {blocked ? (
        <p className="ds-taskp__note">You do not have access to this task.</p>
      ) : list.length === 0 ? (
        <p className="ds-taskp__note">No steps reported yet.</p>
      ) : (
        <ol className="ds-taskp__steps">
          {list.map((s) => {
            const took = formatDuration(durationOf(s));
            return (
              <li key={s.id} className={`ds-taskp__step is-${s.status}`}>
                <span className="ds-taskp__icon">
                  <StepIcon status={s.status} live={sum.status === 'running'} />
                </span>
                <span className="ds-taskp__body">
                  <span className="ds-taskp__label">
                    {s.label}
                    <span className="ds-taskp__sr">, {STATUS_TEXT[s.status]}</span>
                  </span>
                  {s.description ? <span className="ds-taskp__desc">{s.description}</span> : null}
                  {s.error ? <span className="ds-taskp__error">{s.error}</span> : null}
                </span>
                {took ? <span className="ds-taskp__time">{took}</span> : null}
              </li>
            );
          })}
        </ol>
      )}

      {note || meta || canRetry ? (
        <footer className="ds-taskp__foot">
          {note ? <span className="ds-taskp__note">{note}</span> : <span />}
          {meta}
          {canRetry ? (
            <button type="button" className="ds-taskp__retry" onClick={onRetry}>
              <i className="bi bi-arrow-clockwise" aria-hidden="true" />
              {retryLabel}
            </button>
          ) : null}
        </footer>
      ) : null}
    </section>
  );
}

export default TaskProgress;

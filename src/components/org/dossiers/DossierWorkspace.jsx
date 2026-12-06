'use client';

/**
 * DossierWorkspace: one Research Dossier, opened.
 *
 * Top: the interactive frosted folder (lazy-loaded, the only animated folder
 * on the page) showing the real cover and the first four deliverables.
 * Below it, the work happens in plain interface: the complete contents
 * manifest (every authorized deliverable, reorderable, each one opens in the
 * viewer), and a side column with the research context, requirements,
 * workflow actions, history and frozen revisions.
 *
 * On phones the folder starts hidden behind a "Show folder" button so the
 * manifest and document access come first. Every capability shown here was
 * computed by the server; the buttons only send requests.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  REQUIREMENT_STATE_LABEL,
  approvalIsStale,
  deliverableTypeOf,
  dossierTypeOf,
  fmtBytes,
  fmtShortDate,
  previewSheets,
  provenanceIsStale,
  quantCategoryOf,
  visibilityOf,
} from '@/lib/org-dossiers-model';
import { DossierDocumentViewer } from './DossierDocumentViewer';
import { AddDeliverableDialog } from './DossierDialogs';
import {
  Completeness,
  DossierStatus,
  REQ_ICON,
  RelevanceLine,
  coverFor,
  reviewLabel,
  reviewTone,
  sheetOf,
} from './DossierParts';
import './dossiers.css';
import { ActionMenuButton, ContextMenu } from '@/components/ui/context-menu';
import { dossierDeliverableActions } from '@/lib/ui/resource-actions';
import { DEMO_COUNCIL_LABEL } from '@/lib/org-demo/council';

const ResearchDossierFolder = dynamic(
  () => import('@/components/ui/research-dossier-folder').then((m) => m.ResearchDossierFolder),
  { ssr: false, loading: () => <div className="dsr-stage-skel" aria-hidden="true" /> },
);

const ACTION_LABEL = {
  submitted: 'submitted for review',
  review_started: 'started the review',
  comment: 'commented',
  changes_requested: 'requested revisions',
  approved: 'approved',
  archived: 'archived the dossier',
  reopened: 'opened a new revision',
  reviewer_assigned: 'assigned a reviewer',
};

function useMedia(query) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function DossierWorkspace({ api, dossierId, onBack, onChanged, addPreset = null }) {
  const [state, setState] = useState({ status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);
  const [viewing, setViewing] = useState(null);
  const [adding, setAdding] = useState(Boolean(addPreset));
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [showFolder, setShowFolder] = useState(false);
  const phone = useMedia('(max-width: 640px)');
  const manifestRef = useRef(null);
  const versionInput = useRef(null);
  const versionTarget = useRef(null);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ status: s.data ? 'refreshing' : 'loading', data: s.data }));
    api.detail(dossierId).then((res) => {
      if (!alive) return;
      setState(
        res.ok
          ? { status: 'ready', data: res.data }
          : { status: res.status === 404 ? 'missing' : 'error', data: null, error: res.error },
      );
    });
    return () => {
      alive = false;
    };
  }, [api, dossierId, attempt]);

  const data = state.data;
  const d = data?.dossier;
  const items = useMemo(() => data?.deliverables || [], [data]);
  const caps = data?.caps || {};
  const quant = d?.workspace === 'quant';
  const personal = d?.scope === 'personal';
  const cover = useMemo(
    () => (d ? coverFor(d, items, data?.restrictedCount || 0, 420) : null),
    [d, items, data?.restrictedCount],
  );
  const sheets = useMemo(() => previewSheets(items, 4).map(sheetOf), [items]);
  const loadFile = useCallback((did) => api.open(dossierId, did), [api, dossierId]);

  const done = (text, tone = 'ok') => {
    setNotice({ text, tone });
    reload();
    onChanged?.();
  };
  const run = async (fn, okText) => {
    setBusy(true);
    const res = await fn();
    setBusy(false);
    if (!res.ok) setNotice({ text: res.error, tone: 'error' });
    else done(okText);
    return res;
  };

  const move = async (idx, dir) => {
    const ids = items.map((x) => x.id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    await run(() => api.reorder(dossierId, ids), 'Order saved. The cover follows it.');
  };

  const workflow = (action, okText) =>
    run(() => api.workflow(dossierId, action, note || undefined), okText).then((res) => {
      if (res.ok) setNote('');
    });

  /* Dec 6 2026: deliverable actions, one definition for the row buttons, the right-click
     menu and the overflow button (dossierDeliverableActions). Same API calls as before. */
  const markComplete = (x) =>
    run(
      () => api.patchDeliverable(d.id, x.id, { completion_status: 'complete' }),
      'Marked complete. It still needs review.',
    );
  const newVersion = (x) => {
    versionTarget.current = x.id;
    versionInput.current?.click();
  };
  const markReviewed = (x) =>
    run(() => api.patchDeliverable(d.id, x.id, { review_status: 'reviewed' }), 'Marked reviewed.');
  const needsRevision = (x) =>
    run(
      () =>
        api.patchDeliverable(d.id, x.id, {
          review_status: 'changes_requested',
          note: note || undefined,
        }),
      'Revision requested on this deliverable.',
    );
  const removeFromManifest = (x) => {
    if (
      window.confirm(
        `Remove "${x.title}" from the dossier? It leaves the manifest; its history is kept and the stored file is not deleted.`,
      )
    )
      run(() => api.removeDeliverable(d.id, x.id), 'Removed from the manifest.');
  };
  const deliverableActions = (x, i) =>
    dossierDeliverableActions(x, {
      index: i,
      count: items.length,
      caps,
      personal,
      busy,
      onOpen: setViewing,
      onMove: move,
      onMarkComplete: markComplete,
      onNewVersion: newVersion,
      onReviewed: markReviewed,
      onNeedsRevision: needsRevision,
      onRemove: removeFromManifest,
    });

  if (state.status === 'loading') {
    return (
      <div className="dsr-ws" aria-busy="true">
        <div className="dsr-stage-skel" aria-hidden="true" />
        <p className="dsr-state" role="status">
          Opening the dossier
        </p>
      </div>
    );
  }
  if (state.status === 'missing' || state.status === 'error') {
    return (
      <div className="dsr-ws">
        <p
          className={`dsr-state${state.status === 'error' ? ' dsr-state--error' : ''}`}
          role="alert"
        >
          <span>
            {state.status === 'missing'
              ? 'This dossier does not exist or you do not have access to it.'
              : 'The dossier could not be loaded.'}
          </span>
          {state.status === 'error' ? (
            <button type="button" className="dsr-btn dsr-btn--accent" onClick={reload}>
              Retry
            </button>
          ) : null}
          {onBack ? (
            <button type="button" className="dsr-btn" onClick={onBack}>
              Back to dossiers
            </button>
          ) : null}
        </p>
      </div>
    );
  }

  const comp = data.completeness;
  const staleApproval = approvalIsStale(d);
  const qc = quantCategoryOf(d.quant_category);

  return (
    <div className="dsr-ws">
      <div className="dsr-ws__bar">
        {onBack ? (
          <button type="button" className="dsr-btn" onClick={onBack}>
            <i className="bi bi-arrow-left" aria-hidden="true" />
            All dossiers
          </button>
        ) : (
          <span />
        )}
        <div className="dsr-ws__barright">
          {data.sample ? (
            <span className="dsr-tag">{DEMO_COUNCIL_LABEL}</span>
          ) : (
            <button
              type="button"
              className="dsr-btn"
              aria-pressed={Boolean(d.followed)}
              onClick={() =>
                run(() => api.follow(d.id, !d.followed), d.followed ? 'Unfollowed.' : 'Following.')
              }
            >
              <i
                className={`bi ${d.followed ? 'bi-bookmark-fill' : 'bi-bookmark'}`}
                aria-hidden="true"
              />
              {d.followed ? 'Following' : 'Follow'}
            </button>
          )}
          {caps.canUpload || caps.canEdit ? (
            <button
              type="button"
              className="dsr-btn dsr-btn--primary"
              onClick={() => setAdding(true)}
            >
              <i className="bi bi-plus-lg" aria-hidden="true" />
              Add deliverable
            </button>
          ) : null}
        </div>
      </div>

      <h2 className="dsr-ws__title">{d.title}</h2>
      <p className="dsr-ws__sub">
        <DossierStatus status={d.status} />
        <span>{quant ? qc?.label || 'Quant research' : dossierTypeOf(d.dossier_type).label}</span>
        <span className="dsr-mono">Revision {d.revision}</span>
        {personal ? (
          <span>Personal, private to you</span>
        ) : (
          <span>{visibilityOf(d.visibility).label}</span>
        )}
        <RelevanceLine relevance={d.relevance} max={3} />
      </p>

      {notice ? (
        <p
          className={`dsr-notice dsr-notice--${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="dsr-iconbtn"
            aria-label="Dismiss"
            onClick={() => setNotice(null)}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </p>
      ) : null}

      {data.sample ? (
        <p className="dsr-note" role="status">
          Sample dossier, shown to admin and demo accounts only. It is read-only and every file in
          it is illustrative: no figure is real research, company data or a real backtest.
        </p>
      ) : null}

      {staleApproval ? (
        <p className="dsr-flag" role="status">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />
          Revision {d.revision} has not been approved. Revision {d.approved_revision} was approved
          {d.approved_at ? ` on ${fmtShortDate(d.approved_at)}` : ''}; that approval does not carry
          over.
        </p>
      ) : null}

      {phone && !showFolder ? (
        <button
          type="button"
          className="dsr-btn dsr-btn--accent dsr-showfolder"
          onClick={() => setShowFolder(true)}
        >
          <i className="bi bi-folder2-open" aria-hidden="true" />
          Show folder
        </button>
      ) : (
        <ResearchDossierFolder
          cover={cover}
          sheets={sheets}
          height={phone ? '520px' : '560px'}
          label={d.title}
          onOpenSheet={(s) => setViewing(s.raw)}
          onShowAll={() => manifestRef.current?.focus()}
        />
      )}

      <div className="dsr-ws__body">
        <section className="dsr-ws__main" aria-labelledby="dsr-contents">
          <div className="dsr-head">
            <h3 id="dsr-contents" className="dsr-h2" tabIndex={-1} ref={manifestRef}>
              Contents
            </h3>
            <span className="dsr-meta dsr-mono">
              {comp.deliverableCount} deliverable{comp.deliverableCount === 1 ? '' : 's'}
            </span>
          </div>
          {items.length === 0 && !data.restrictedCount ? (
            <p className="dsr-state">
              <span>No deliverables yet.</span>
              {caps.canUpload || caps.canEdit ? (
                <button
                  type="button"
                  className="dsr-btn dsr-btn--accent"
                  onClick={() => setAdding(true)}
                >
                  Add the first one
                </button>
              ) : null}
            </p>
          ) : (
            <ol className="dsr-manifest">
              {items.map((x, i) => {
                const t = deliverableTypeOf(x.deliverable_type);
                const stale = provenanceIsStale(x.provenance, d.strategyLatestVersion);
                return (
                  <ContextMenu
                    key={x.id}
                    label={`Actions for ${x.title}`}
                    items={() => deliverableActions(x, i)}
                  >
                    <li className="dsr-mrow">
                      <span className="dsr-mrow__n dsr-mono">{String(i + 1).padStart(2, '0')}</span>
                      <i
                        className={`bi ${x.format?.icon || t.icon} dsr-mrow__icon`}
                        aria-hidden="true"
                      />
                      <div className="dsr-mrow__body">
                        <button type="button" className="dsr-rowlink" onClick={() => setViewing(x)}>
                          {x.title}
                        </button>
                        <span className="dsr-mrow__meta">
                          {t.label}
                          {' · '}
                          <span className="dsr-mono">{x.format?.label}</span>
                          {x.version ? (
                            <span className="dsr-mono">{` · v${x.version}`}</span>
                          ) : null}
                          {fmtBytes(x.file_size) ? ` · ${fmtBytes(x.file_size)}` : ''}
                          {` · ${fmtShortDate(x.updated_at)}`}
                          {x.contributorName ? ` · ${x.contributorName}` : ''}
                          {x.visibility === 'restricted' ? ' · Restricted' : ''}
                        </span>
                        {stale ? (
                          <span className="dsr-mrow__flag">
                            <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Strategy
                            changed since this was frozen
                          </span>
                        ) : null}
                      </div>
                      <span className={`dsr-pill dsr-pill--${reviewTone(x)}`}>
                        {reviewLabel(x)}
                      </span>
                      <div className="dsr-mrow__ctl">
                        {caps.canEdit ? (
                          <>
                            <button
                              type="button"
                              className="dsr-iconbtn"
                              aria-label={`Move ${x.title} up`}
                              disabled={busy || i === 0}
                              onClick={() => move(i, -1)}
                            >
                              <i className="bi bi-arrow-up" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="dsr-iconbtn"
                              aria-label={`Move ${x.title} down`}
                              disabled={busy || i === items.length - 1}
                              onClick={() => move(i, 1)}
                            >
                              <i className="bi bi-arrow-down" aria-hidden="true" />
                            </button>
                            {x.completion_status !== 'complete' ? (
                              <button
                                type="button"
                                className="dsr-btn"
                                disabled={busy}
                                onClick={() => markComplete(x)}
                              >
                                Mark complete
                              </button>
                            ) : null}
                            {x.source_kind === 'file' && caps.canUpload ? (
                              <button
                                type="button"
                                className="dsr-btn"
                                disabled={busy}
                                onClick={() => newVersion(x)}
                              >
                                New version
                              </button>
                            ) : null}
                          </>
                        ) : null}
                        {(caps.canReview || caps.canApprove) && !personal ? (
                          <>
                            <button
                              type="button"
                              className="dsr-btn"
                              disabled={busy}
                              onClick={() => markReviewed(x)}
                            >
                              Reviewed
                            </button>
                            <button
                              type="button"
                              className="dsr-btn"
                              disabled={busy}
                              onClick={() => needsRevision(x)}
                            >
                              Needs revision
                            </button>
                          </>
                        ) : null}
                        {caps.canEdit ? (
                          <button
                            type="button"
                            className="dsr-iconbtn dsr-iconbtn--danger"
                            aria-label={`Remove ${x.title} from the dossier`}
                            disabled={busy}
                            onClick={() => removeFromManifest(x)}
                          >
                            <i className="bi bi-trash" aria-hidden="true" />
                          </button>
                        ) : null}
                        <ActionMenuButton
                          className="dsr-iconbtn"
                          label={`More actions for ${x.title}`}
                          items={deliverableActions(x, i)}
                        />
                      </div>
                    </li>
                  </ContextMenu>
                );
              })}
              {Array.from({ length: data.restrictedCount || 0 }).map((_, i) => (
                <li key={`r${i}`} className="dsr-mrow dsr-mrow--restricted">
                  <span className="dsr-mrow__n dsr-mono">
                    {String(items.length + i + 1).padStart(2, '0')}
                  </span>
                  <i className="bi bi-lock dsr-mrow__icon" aria-hidden="true" />
                  <div className="dsr-mrow__body">
                    <span>Restricted deliverable</span>
                    <span className="dsr-mrow__meta">
                      Visible to the owner, contributors and reviewers.
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <input
            ref={versionInput}
            type="file"
            className="dsr-sr"
            tabIndex={-1}
            aria-hidden="true"
            accept=".pdf,.pptx,.xlsx,.xls,.csv,.docx,.doc,.png,.jpg,.jpeg,.webp,.ipynb"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f && versionTarget.current)
                run(
                  () => api.uploadVersion(d.id, versionTarget.current, f),
                  'New version uploaded. The previous one is kept.',
                );
            }}
          />

          {data.revisions?.length ? (
            <section className="dsr-sub" aria-labelledby="dsr-revs">
              <h3 id="dsr-revs" className="dsr-h2">
                Frozen revisions
              </h3>
              <ul className="dsr-list">
                {data.revisions.map((r) => (
                  <li key={r.id}>
                    <span className="dsr-mono">Rev {r.revision}</span>
                    <span>
                      {r.reason === 'approved' ? 'Approved snapshot' : 'Submitted snapshot'}
                    </span>
                    <span className="dsr-dim">
                      {(r.manifest || []).length} items · {fmtShortDate(r.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </section>

        <aside className="dsr-ws__side" aria-label="Research context">
          <section className="dsr-sub" aria-labelledby="dsr-req">
            <div className="dsr-head">
              <h3 id="dsr-req" className="dsr-h2">
                Requirements
              </h3>
              <Completeness completeness={comp} compact />
            </div>
            {[...(comp.required || []), ...(comp.optional || [])].length === 0 ? (
              <p className="dsr-note">No checklist for this dossier type.</p>
            ) : (
              <ul className="dsr-reqs">
                {[...comp.required, ...comp.optional].map((r) => (
                  <li key={r.key} className={`dsr-req dsr-req--${r.state}`}>
                    <i className={`bi ${REQ_ICON[r.state]}`} aria-hidden="true" />
                    <span>
                      {r.label}
                      {r.required ? '' : ' (optional)'}
                    </span>
                    <span className="dsr-dim">{REQUIREMENT_STATE_LABEL[r.state]}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="dsr-note">
              Uploaded, marked complete, reviewed and approved are separate states. A full checklist
              is not an approval.
            </p>
          </section>

          <section className="dsr-sub" aria-labelledby="dsr-ctx">
            <h3 id="dsr-ctx" className="dsr-h2">
              Context
            </h3>
            <dl className="dsr-pairs">
              {!personal ? (
                <>
                  <div className="dsr-pair">
                    <dt>Owner</dt>
                    <dd>{d.owner?.name || d.creatorName || 'Not set'}</dd>
                  </div>
                  <div className="dsr-pair">
                    <dt>Reviewer</dt>
                    <dd>{d.reviewer?.name || 'Not assigned'}</dd>
                  </div>
                  <div className="dsr-pair">
                    <dt>Responsible PM</dt>
                    <dd>{d.responsiblePm?.name || 'Not set'}</dd>
                  </div>
                  <div className="dsr-pair">
                    <dt>Desk</dt>
                    <dd>{d.desk || 'Not set'}</dd>
                  </div>
                </>
              ) : null}
              {d.sector ? (
                <div className="dsr-pair">
                  <dt>Sector</dt>
                  <dd>{d.sector}</dd>
                </div>
              ) : null}
              {d.tickers?.length ? (
                <div className="dsr-pair">
                  <dt>Tickers</dt>
                  <dd className="dsr-mono">{d.tickers.join(', ')}</dd>
                </div>
              ) : null}
              {quant ? (
                <>
                  <div className="dsr-pair">
                    <dt>Strategy</dt>
                    <dd>
                      {d.strategy_id && d.strategyName ? (
                        <Link
                          className="dsr-link"
                          href={`/for-the-quants/strategy-lab?strategy=${d.strategy_id}`}
                        >
                          {d.strategyName}
                        </Link>
                      ) : d.strategy_id ? (
                        'Linked (owned by the author)'
                      ) : (
                        'Not linked'
                      )}
                    </dd>
                  </div>
                  <div className="dsr-pair">
                    <dt>Asset class</dt>
                    <dd>{d.asset_class || 'Not set'}</dd>
                  </div>
                  <div className="dsr-pair">
                    <dt>Methodology</dt>
                    <dd>{d.methodology || 'Not set'}</dd>
                  </div>
                </>
              ) : null}
              {data.linked?.pitch ? (
                <div className="dsr-pair">
                  <dt>Pitch</dt>
                  <dd>
                    <Link
                      className="dsr-link"
                      href={`/org-team-hub/pitches?pitch=${data.linked.pitch.id}`}
                    >
                      {data.linked.pitch.ticker}
                    </Link>{' '}
                    <span className="dsr-dim">
                      stage: {String(data.linked.pitch.stage || '').replace(/_/g, ' ')}
                    </span>
                  </dd>
                </div>
              ) : null}
              {data.linked?.meeting ? (
                <div className="dsr-pair">
                  <dt>Meeting</dt>
                  <dd>
                    <Link className="dsr-link" href="/org-team-hub/meetings">
                      {data.linked.meeting.title}
                    </Link>
                    {data.linked.meeting.scheduled_at ? (
                      <span className="dsr-dim">
                        {' '}
                        {fmtShortDate(data.linked.meeting.scheduled_at)}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ) : null}
              {(data.linked?.assignments || []).map((a) => (
                <div className="dsr-pair" key={a.id}>
                  <dt>Assignment</dt>
                  <dd>
                    {a.title}
                    {a.due_date ? (
                      <span className="dsr-dim"> due {fmtShortDate(a.due_date)}</span>
                    ) : null}
                  </dd>
                </div>
              ))}
              <div className="dsr-pair">
                <dt>Updated</dt>
                <dd>{fmtShortDate(d.updated_at)}</dd>
              </div>
            </dl>
            {d.description ? <p className="dsr-desc">{d.description}</p> : null}
          </section>

          <section className="dsr-sub" aria-labelledby="dsr-act">
            <h3 id="dsr-act" className="dsr-h2">
              Actions
            </h3>
            {!personal && (caps.canSubmit || caps.canReview || caps.canApprove || caps.canEdit) ? (
              <label className="dsr-field dsr-field--wide">
                <span className="dsr-field__label">Note (optional)</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={4000}
                />
              </label>
            ) : null}
            <div className="dsr-actions">
              {caps.canSubmit &&
              ['draft', 'in_progress', 'revisions_requested'].includes(d.status) ? (
                <button
                  type="button"
                  className="dsr-btn dsr-btn--primary"
                  disabled={busy}
                  onClick={() =>
                    workflow('submit', 'Submitted. This revision is frozen for review.')
                  }
                >
                  Submit for review
                </button>
              ) : null}
              {caps.canReview && d.status === 'ready_for_review' ? (
                <button
                  type="button"
                  className="dsr-btn"
                  disabled={busy}
                  onClick={() => workflow('start_review', 'Review started.')}
                >
                  Start review
                </button>
              ) : null}
              {(caps.canReview || caps.canApprove) &&
              ['ready_for_review', 'under_review'].includes(d.status) ? (
                <button
                  type="button"
                  className="dsr-btn"
                  disabled={busy}
                  onClick={() => workflow('request_revisions', 'Revisions requested.')}
                >
                  Request revisions
                </button>
              ) : null}
              {caps.canApprove && ['ready_for_review', 'under_review'].includes(d.status) ? (
                <button
                  type="button"
                  className="dsr-btn dsr-btn--primary"
                  disabled={busy || comp.requiredMissing > 0}
                  title={
                    comp.requiredMissing > 0 ? 'Required deliverables are missing.' : undefined
                  }
                  onClick={() => workflow('approve', `Revision ${d.revision} approved.`)}
                >
                  Approve revision {d.revision}
                </button>
              ) : null}
              {!personal && (caps.canReview || caps.canEdit || caps.canApprove) ? (
                <button
                  type="button"
                  className="dsr-btn"
                  disabled={busy || !note.trim()}
                  onClick={() => workflow('comment', 'Comment added.')}
                >
                  Comment
                </button>
              ) : null}
              {caps.canShare && personal ? (
                <button
                  type="button"
                  className="dsr-btn"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Share a copy with your organization? A draft copy is created under your organization and its permissions. This private dossier stays private and unchanged.',
                      )
                    )
                      run(() => api.share(d.id), 'A draft copy was created in your organization.');
                  }}
                >
                  <i className="bi bi-share" aria-hidden="true" />
                  Share a copy with my organization
                </button>
              ) : null}
              {caps.canArchive ? (
                <button
                  type="button"
                  className="dsr-btn dsr-btn--danger"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Archive "${d.title}"? It can be reopened later.`))
                      workflow('archive', 'Archived.');
                  }}
                >
                  Archive
                </button>
              ) : null}
              {caps.canReopen ? (
                <button
                  type="button"
                  className="dsr-btn"
                  disabled={busy}
                  onClick={() => workflow('reopen', 'Reopened.')}
                >
                  Reopen
                </button>
              ) : null}
            </div>
            {personal ? (
              <p className="dsr-note">
                Personal dossiers have no review chain. Nothing here marks a strategy as validated.
              </p>
            ) : null}
          </section>

          {data.reviews?.length ? (
            <section className="dsr-sub" aria-labelledby="dsr-hist">
              <h3 id="dsr-hist" className="dsr-h2">
                History
              </h3>
              <ul className="dsr-history">
                {data.reviews.slice(0, 20).map((r) => (
                  <li key={r.id}>
                    <span>
                      <strong>{r.actorName}</strong> {ACTION_LABEL[r.action] || r.action}
                      <span className="dsr-dim dsr-mono"> · rev {r.revision}</span>
                    </span>
                    {r.body ? <span className="dsr-history__body">{r.body}</span> : null}
                    <span className="dsr-dim">{fmtShortDate(r.created_at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      <DossierDocumentViewer
        open={Boolean(viewing)}
        deliverable={viewing}
        onClose={() => setViewing(null)}
        loadFile={loadFile}
        latestStrategyVersion={d.strategyLatestVersion}
      />
      <AddDeliverableDialog
        open={adding}
        onClose={() => setAdding(false)}
        api={api}
        dossier={d}
        requirements={[...(comp.required || []), ...(comp.optional || [])]}
        preset={addPreset}
        onAdded={() => {
          setAdding(false);
          done('Deliverable added.');
        }}
      />
    </div>
  );
}

export default DossierWorkspace;

'use client';

/**
 * LinkedDossiersPanel: the dossiers tied to a pitch, a meeting, an
 * assignment or a Quant Lab strategy, as compact rows. Reads the same
 * authorized list endpoint with a filter, so a restricted dossier never
 * appears and nothing is uploaded twice: the pitch and the library point at
 * the same underlying dossier.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { fmtShortDate } from '@/lib/org-dossiers-model';
import { dossierApi } from './dossier-api';
import { Completeness, DossierStatus } from './DossierParts';
import './dossiers.css';

export function LinkedDossiersPanel({
  pitchId,
  meetingId,
  assignmentId,
  strategyId,
  base = '/api/org/dossiers',
  hrefFor = (id) => `/org-team-hub/research-library?view=dossiers&dossier=${id}`,
  createHref,
  title = 'Research dossiers',
  emptyText = 'No research dossier is linked yet.',
}) {
  const api = useMemo(() => dossierApi(base), [base]);
  const [state, setState] = useState({ status: 'loading', rows: [] });
  const params = useMemo(() => {
    const p = { view: 'all', limit: '20' };
    if (pitchId) p.pitch = pitchId;
    if (meetingId) p.meeting = meetingId;
    if (assignmentId) p.assignment = assignmentId;
    if (strategyId) p.strategy = strategyId;
    return p;
  }, [pitchId, meetingId, assignmentId, strategyId]);

  useEffect(() => {
    let alive = true;
    api.list(params).then((res) => {
      if (!alive) return;
      setState(
        res.ok ? { status: 'ready', rows: res.data.dossiers || [] } : { status: 'error', rows: [] },
      );
    });
    return () => {
      alive = false;
    };
  }, [api, params]);

  return (
    <section className="dsr-linked" aria-label={title}>
      <div className="dsr-head">
        <p className="dsr-h3">
          <i className="bi bi-folder2" aria-hidden="true" /> {title}
        </p>
        {createHref ? (
          <Link className="dsr-link" href={createHref}>
            New dossier <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {state.status === 'loading' ? (
        <p className="dsr-note">Loading</p>
      ) : state.status === 'error' ? (
        <p className="dsr-note">Dossiers are unavailable right now.</p>
      ) : state.rows.length === 0 ? (
        <p className="dsr-note">{emptyText}</p>
      ) : (
        <ul className="dsr-linked__list">
          {state.rows.map((d) => (
            <li key={d.id}>
              <Link className="dsr-rowlink" href={hrefFor(d.id)}>
                {d.title}
              </Link>
              <span className="dsr-linked__meta">
                <DossierStatus status={d.status} />
                <Completeness completeness={d.completeness} compact />
                {d.approved_revision ? (
                  <span className="dsr-dim">Approved rev {d.approved_revision}</span>
                ) : null}
                <span className="dsr-dim dsr-mono">{fmtShortDate(d.updated_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default LinkedDossiersPanel;

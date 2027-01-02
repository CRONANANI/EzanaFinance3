'use client';

/**
 * Pitch Archive (/org-team-hub/pitch-archive): every decided pitch, what the committee said, and what the shares
 * did afterwards beside the market. Pitches are picked here and compared side by side.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Checkbox, Input, VisuallyHidden } from '@/components/ds';
import { useOrg } from '@/contexts/OrgContext';
import { orgRequest } from '@/lib/org-request';
import { OrgKpi } from '@/components/org/shared/OrgKpi';
import { OrgPageTop } from '@/components/org/shared/OrgPageTop';
import { Empty, Section, SectionError, Skel } from '@/components/org/command-center/parts';
import {
  COMPARE_MAX,
  COMPARE_MIN,
  archiveFigures,
  compareHref,
  decidedOn,
  decisionOf,
  outcomeOf,
  votesOf,
} from '@/lib/org-pitch-archive';
import '@/components/org/command-center/command-center.css';
import '@/styles/home-canvas.css';
import './pitch-pipeline.css';
import './pitch-archive.css';

const FILTER_WAIT = 250;

export function ArchiveFigures({ page, analytics, error, actions }) {
  const f = archiveFigures(analytics);
  const busy = !f && !error;
  const figure = (label, value, sub) => (
    <OrgKpi label={label} value={value} loading={busy} sub={sub} />
  );
  return (
    <OrgPageTop page={page} label="Archive figures" busy={busy} actions={actions}>
      {figure('Decided', f?.decided)}
      {figure('Accepted', f?.accepted)}
      {figure('Rejected', f?.rejected)}
      {figure('Hit rate', f?.hitRate, 'accepted, ahead of the market')}
      {figure('Missed', f?.missRate, 'rejected, over 5 pp ahead')}
    </OrgPageTop>
  );
}

export function Outcome({ p }) {
  const o = outcomeOf(p);
  const tone = o.gapValue == null ? 'na' : o.gapValue > 0 ? 'pos' : o.gapValue < 0 ? 'neg' : 'na';
  return (
    <>
      <td className="opp-num tcc-mono">{o.return}</td>
      <td className="opp-num tcc-mono">{o.market}</td>
      <td className={`opp-num tcc-mono tcc-${tone}`}>{o.gap}</td>
    </>
  );
}

export function Decision({ p }) {
  const d = decisionOf(p);
  return (
    <span className={`opa-decision tcc-${d.tone}`}>
      {d.icon ? <i className={`bi ${d.icon}`} aria-hidden="true" /> : null}
      {d.label}
    </span>
  );
}

function useArchive({ search, decision, teamId, attempt }) {
  const [state, setState] = useState({ status: 'loading', pitches: [] });
  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (decision) params.set('decision', decision);
    if (teamId) params.set('team_id', teamId);
    /* Typing asks once it stops, and the rows on screen stay until the new ones are here. */
    const timer = setTimeout(
      () =>
        orgRequest(`/api/org/archive?${params}`)
          .then((d) => alive && setState({ status: 'ready', pitches: d.pitches || [] }))
          .catch((e) => alive && setState({ status: 'error', pitches: [], message: e.message })),
      search ? FILTER_WAIT : 0,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [search, decision, teamId, attempt]);
  return state;
}

export function ArchivePage() {
  const { orgData } = useOrg();
  const teams = orgData?.teams || [];
  const [search, setSearch] = useState('');
  const [decision, setDecision] = useState('');
  const [teamId, setTeamId] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState([]);
  const [figures, setFigures] = useState({ analytics: null, error: '' });
  const { status, pitches } = useArchive({ search, decision, teamId, attempt });
  useEffect(() => {
    let alive = true;
    orgRequest('/api/org/archive/report/inception')
      .then((d) => alive && setFigures({ analytics: d.analytics || {}, error: '' }))
      .catch((e) => alive && setFigures({ analytics: null, error: e.message || 'error' }));
    return () => {
      alive = false;
    };
  }, []);

  const filtered = Boolean(search || decision || teamId);
  const toggle = (id) =>
    setPicked((was) =>
      was.includes(id) ? was.filter((x) => x !== id) : [...was, id].slice(0, COMPARE_MAX),
    );
  const clear = () => {
    setSearch('');
    setDecision('');
    setTeamId('');
  };

  return (
    <div className="dashboard-page-inset ez-canvas tcc-page">
      <VisuallyHidden as="h1">Pitch Archive</VisuallyHidden>
      <ArchiveFigures
        page="pitch-archive"
        analytics={figures.analytics}
        error={figures.error}
        actions={
          <>
            <Link href="/org-team-hub/pitch-archive/report" className="tcc-textbtn opp-action">
              Council report
            </Link>
            <Link href="/org-team-hub/pitches" className="tcc-textbtn opp-action">
              Pitch pipeline
            </Link>
          </>
        }
      />
      <div className="opa-body">
        <Section
          id="opa-list"
          title="Decided pitches"
          aside={
            picked.length >= COMPARE_MIN ? (
              <Link href={compareHref(picked)} className="tcc-btn">
                Compare {picked.length} pitches
              </Link>
            ) : (
              <span className="tcc-meta">
                {picked.length ? 'Pick one more to compare' : 'Pick two or more to compare'}
              </span>
            )
          }
        >
          <div className="opp-filters">
            <label className="opp-search opa-search">
              <i className="bi bi-search" aria-hidden="true" />
              <VisuallyHidden>Search the archive</VisuallyHidden>
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ticker, analyst or thesis"
              />
            </label>
            <span className="opa-selects">
              <select
                className="ds-select"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                aria-label="Decision"
              >
                <option value="">All decisions</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
                <option value="watchlist">Watchlist</option>
                <option value="deferred">Deferred</option>
              </select>
              <select
                className="ds-select"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                aria-label="Desk"
              >
                <option value="">All desks</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </span>
          </div>
          {status === 'loading' ? (
            <div className="opa-skel" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <Skel key={i} h={14} />
              ))}
            </div>
          ) : status === 'error' ? (
            <SectionError
              message="Could not load the archive."
              onRetry={() => setAttempt((n) => n + 1)}
            />
          ) : pitches.length === 0 ? (
            filtered ? (
              <Empty action="Clear filters" onAction={clear}>
                No decided pitch matches.
              </Empty>
            ) : (
              <Empty href="/org-team-hub/pitches" action="Open the pipeline">
                No pitch has been decided yet. Decided pitches are kept here.
              </Empty>
            )
          ) : (
            <>
              <div className="opp-scroll">
                <table className="opp-table opa-table">
                  <thead>
                    <tr>
                      <th scope="col">
                        <VisuallyHidden>Compare</VisuallyHidden>
                      </th>
                      <th scope="col">Pitch</th>
                      <th scope="col">Decision</th>
                      <th scope="col">Analyst and desk</th>
                      <th scope="col" className="opp-num">
                        Return since
                      </th>
                      <th scope="col" className="opp-num">
                        Market
                      </th>
                      <th scope="col" className="opp-num">
                        Excess return
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pitches.map((p) => {
                      const on = picked.includes(p.id);
                      return (
                        <tr key={p.id} className="opp-static">
                          <td>
                            <Checkbox
                              checked={on}
                              disabled={!on && picked.length >= COMPARE_MAX}
                              onChange={() => toggle(p.id)}
                              aria-label={`Compare ${p.ticker}, decided ${decidedOn(p)}`}
                            />
                          </td>
                          <td className="opa-what">
                            <Link href={`/org-team-hub/pitches/${p.id}`} className="tcc-rowlink">
                              <span className="tcc-mono tcc-ticker">{p.ticker}</span>{' '}
                              <span className="opp-sub">
                                {[
                                  p.pitch_type_label,
                                  p.horizon_label && `${p.horizon_label} horizon`,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                            </Link>
                            {p.thesis_short ? <p className="opa-thesis">{p.thesis_short}</p> : null}
                            {p.decision === 'rejected' && p.decision_rationale ? (
                              <p className="opa-thesis">Rejected because: {p.decision_rationale}</p>
                            ) : null}
                          </td>
                          <td>
                            <Decision p={p} />
                            <span className="opp-sub opa-line">{decidedOn(p)}</span>
                            <span className="opp-sub opa-line">{votesOf(p)}</span>
                          </td>
                          <td>
                            {p.analyst_name}
                            <span className="opp-sub opa-line">{p.team_name || 'No desk'}</span>
                          </td>
                          <Outcome p={p} />
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="opp-note">
                {pitches.length} {pitches.length === 1 ? 'pitch' : 'pitches'}. Returns run from the
                first close after the decision. Market is SPY over the same days, and excess return
                is the gap between the two, not adjusted for risk. N/A until there is a price on
                both.
              </p>
            </>
          )}
        </Section>
      </div>
    </div>
  );
}

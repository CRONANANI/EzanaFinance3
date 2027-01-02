'use client';

/** The council's pitch report for a period, on screen and on paper. The sidebar and the controls do not print. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { orgRequest } from '@/lib/org-request';
import { VisuallyHidden } from '@/components/ds';
import {
  Empty,
  Section,
  SectionError,
  Skel,
  TextToggle,
} from '@/components/org/command-center/parts';
import { PERIODS, decidedOn } from '@/lib/org-pitch-archive';
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { count } from '@/lib/format/financial';
import { ArchiveFigures, Decision, Outcome } from './ArchivePage';

export function ArchiveReport() {
  const [period, setPeriod] = useState('semester');
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', report: null });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, status: 'loading' }));
    orgRequest(`/api/org/archive/report/${period}`)
      .then((report) => alive && setState({ status: 'ready', report }))
      .catch(() => alive && setState({ status: 'error', report: null }));
    return () => {
      alive = false;
    };
  }, [period, attempt]);
  const { report, status } = state;
  const name = PERIODS.find(([id]) => id === period)[1];
  const pitches = report?.pitches || [];
  return (
    <div className="dashboard-page-inset ez-canvas tcc-page opa-report">
      <VisuallyHidden as="h1">Council pitch report</VisuallyHidden>
      <ArchiveFigures
        page="pitch-archive"
        analytics={report ? report.analytics || {} : null}
        error={status === 'error' ? 'error' : ''}
        actions={
          <>
            <span className="tcc-actions__context tcc-meta">All decided pitches</span>
            <Link href="/org-team-hub/pitch-archive" className="tcc-textbtn opp-action">
              Pitch archive
            </Link>
            <button
              type="button"
              className="tcc-btn"
              onClick={() => window.print()}
              disabled={status !== 'ready'}
            >
              Print or save as PDF
            </button>
          </>
        }
      />
      <div className="opa-body">
        <Section
          id="opa-report"
          title={`Pitches decided, ${name.toLowerCase()}`}
          aside={
            <span className="tcc-toggles opa-noprint" role="group" aria-label="Period">
              {PERIODS.map(([id, label]) => (
                <TextToggle key={id} pressed={period === id} onClick={() => setPeriod(id)}>
                  {label}
                </TextToggle>
              ))}
            </span>
          }
        >
          {status === 'error' ? (
            <SectionError
              message="Could not load the report."
              onRetry={() => setAttempt((n) => n + 1)}
            />
          ) : status === 'loading' ? (
            <div className="opa-skel" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <Skel key={i} h={14} />
              ))}
            </div>
          ) : pitches.length === 0 ? (
            <Empty
              action={period === 'inception' ? null : 'Show since inception'}
              onAction={period === 'inception' ? null : () => setPeriod('inception')}
            >
              No pitch was decided in this period.
            </Empty>
          ) : (
            <>
              {/* Since inception they are the same figures as the row above. */}
              {period === 'inception' ? null : (
                <SummaryMetrics label="In this period" variant="analytical" className="opa-period">
                  <SummaryMetric label="Decided">
                    {count(report.summary?.decided_in_period)}
                  </SummaryMetric>
                  <SummaryMetric label="Accepted">{count(report.summary?.accepted)}</SummaryMetric>
                  <SummaryMetric label="Rejected">{count(report.summary?.rejected)}</SummaryMetric>
                </SummaryMetrics>
              )}
              <div className="opp-scroll">
                <table className="opp-table opa-table">
                  <thead>
                    <tr>
                      <th scope="col">Pitch</th>
                      <th scope="col">Decision</th>
                      <th scope="col">Analyst</th>
                      <th scope="col">Decided on</th>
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
                    {pitches.map((p) => (
                      <tr key={p.id} className="opp-static">
                        <td className="opa-what">
                          <Link href={`/org-team-hub/pitches/${p.id}`} className="tcc-rowlink">
                            <span className="tcc-mono tcc-ticker">{p.ticker}</span>
                          </Link>
                          {p.thesis_short ? <p className="opa-thesis">{p.thesis_short}</p> : null}
                        </td>
                        <td>
                          <Decision p={p} />
                        </td>
                        <td>{p.analyst_name}</td>
                        <td>{decidedOn(p)}</td>
                        <Outcome p={p} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="opp-note">
                Written {decidedOn({ decision_at: report.generated_at })}. Market is SPY over the
                same days. Excess return is the gap between the two returns, not adjusted for risk.
                The rates above count every decided pitch and not only this period.
              </p>
            </>
          )}
        </Section>
      </div>
    </div>
  );
}

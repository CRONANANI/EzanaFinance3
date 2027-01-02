'use client';

import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert, EmptyState, SkeletonTable } from '@/components/ds';
import { TIE_RULES } from '@/lib/competitions/retail/leaderboard';
import { api, money, when } from './client';
import { Leaderboard } from './Leaderboard';
import { VisuallyHidden } from '@/components/ds';

function DemoPreview() {
  const [demo, setDemo] = useState(undefined);
  useEffect(() => {
    api('/api/retail-competitions/demo').then((r) => setDemo(r.ok ? r.data.demo : null));
  }, []);
  if (demo === undefined) return <SkeletonTable rows={4} />;
  if (!demo) return null;
  return (
    <section className="hc-section" aria-labelledby="hc-demo-title">
      <h2 id="hc-demo-title" className="hc-section-title">
        <span>
          See a running game: {demo.game.name} <span className="hc-demo-label">{demo.label}</span>
        </span>
      </h2>
      <p className="hc-muted">
        {demo.pricesNote} Players, trades and dates are invented to show what the host console looks
        like.
      </p>
      <SummaryMetrics label="Competition figures">
        {[
          ['Players', demo.counts.approved],
          ['Waiting for approval', demo.counts.pending],
          ['Trades', demo.counts.trades],
          ['Starting cash', money(demo.game.rules.startingCash)],
        ].map(([label, v]) => (
          <SummaryMetric key={label} label={label}>
            {v}
          </SummaryMetric>
        ))}
      </SummaryMetrics>
      <Leaderboard rows={demo.standings.slice(0, 8)} kind="provisional" tieRules={TIE_RULES} />
    </section>
  );
}

export function HostedCompetitionsList() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api('/api/retail-competitions/mine').then((r) => {
      if (r.ok) setState(r.data);
      else setError(r.data.error || 'Your competitions could not be loaded.');
    });
  }, []);

  const canHost = state?.standing?.canHost;
  return (
    <>
      <div className="hc-head">
        <VisuallyHidden>
          <h1>Competitions</h1>
        </VisuallyHidden>
        {canHost ? (
          <div className="hc-actions">
            <Link href="/partner-dashboard/welcome?replay=1" className="hc-link">
              Replay the tour
            </Link>
            <Link href="/partner-dashboard/competitions/new" className="hc-btn hc-btn--primary">
              <i className="bi bi-plus-lg" aria-hidden /> Create a competition
            </Link>
          </div>
        ) : null}
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
      {state && state.standing?.enabled === false ? (
        <Alert tone="info">Hosting is being switched on for Ezana. Check back shortly.</Alert>
      ) : null}
      {state && state.standing?.enabled !== false && !canHost ? (
        <Alert tone="info">
          Hosting is not turned on for your partner account. Contact Ezana to host a competition.
        </Alert>
      ) : null}
      <section className="hc-section">
        {!state && !error ? <SkeletonTable rows={4} /> : null}
        {state && canHost && !state.games.length ? (
          <EmptyState
            icon="bi-trophy"
            title="No competitions yet"
            description="Start from the Casual preset and publish when the dates are set."
            action={
              <Link
                href="/partner-dashboard/competitions/new?preset=casual"
                className="hc-btn hc-btn--primary"
              >
                Create your first competition
              </Link>
            }
          />
        ) : null}
        {state?.games?.length ? (
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th scope="col">Game</th>
                  <th scope="col">Status</th>
                  <th scope="col">Trading</th>
                  <th scope="col" className="hc-num">
                    Players
                  </th>
                  <th scope="col" className="hc-num">
                    Waiting
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.games.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <Link href={`/partner-dashboard/competitions/${g.id}`} className="hc-link">
                        {g.name}
                      </Link>
                      {g.cohost ? <span className="hc-muted"> (co-host)</span> : null}
                    </td>
                    <td>{g.phase_label}</td>
                    <td>
                      {g.trading_starts_at
                        ? `${when(g.trading_starts_at, false)} to ${when(g.trading_ends_at, false)}`
                        : 'Dates not set'}
                    </td>
                    <td className="hc-num">{g.players}</td>
                    <td className="hc-num">{g.pending}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
      {canHost ? <DemoPreview /> : null}
    </>
  );
}

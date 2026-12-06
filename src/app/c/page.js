'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert, EmptyState, SkeletonTable } from '@/components/ds';
import { api, money, when } from '@/components/competitions/retail/client';

const JOIN_LABEL = { open: 'Open', request: 'Request to join', invite: 'Invite only', password: 'Password' };

export default function GameDirectoryPage() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/api/retail-competitions').then((r) => {
      if (r.ok) setState(r.data);
      else setError(r.data.error || 'Games could not be loaded.');
    });
  }, []);

  return (
    <>
      <div className="hc-head">
        <div>
          <span className="hc-label">Hosted games</span>
          <h1 className="hc-title">Stock market games</h1>
          <p className="hc-sub">Virtual cash, real US market prices, live standings. Free to join.</p>
        </div>
      </div>
      <section className="hc-section">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {!state && !error ? <SkeletonTable rows={4} /> : null}
        {state && !state.games.length ? (
          <EmptyState icon="bi-trophy" title="No public games right now" description="Games appear here when a host publishes one. A host can also share a private link." />
        ) : null}
        {state?.games?.length ? (
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th scope="col">Game</th>
                  <th scope="col">Host</th>
                  <th scope="col">Status</th>
                  <th scope="col">Trading</th>
                  <th scope="col" className="hc-num">Starting cash</th>
                  <th scope="col" className="hc-num">Players</th>
                  <th scope="col">Joining</th>
                </tr>
              </thead>
              <tbody>
                {state.games.map((g) => (
                  <tr key={g.slug}>
                    <td>
                      <Link href={`/c/${g.slug}`} className="hc-link">
                        {g.name}
                      </Link>
                      {g.description ? <div className="hc-muted">{g.description.slice(0, 140)}</div> : null}
                    </td>
                    <td>{g.host}</td>
                    <td>{g.phaseLabel}</td>
                    <td>
                      {when(g.tradingStartsAt, false)} to {when(g.tradingEndsAt, false)}
                    </td>
                    <td className="hc-num">{money(g.startingCash)}</td>
                    <td className="hc-num">
                      {g.players}
                      {g.capacity ? ` / ${g.capacity}` : ''}
                    </td>
                    <td>{JOIN_LABEL[g.joinMode]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </>
  );
}

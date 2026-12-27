'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, EmptyState, SkeletonTable } from '@/components/ds';
import { api, money, pct, tone, when } from './client';
import { PriceNotice } from './PriceNotice';

/**
 * Standings for a game. `rows` may be passed in (demo, host console);
 * otherwise they load from the API.
 */
export function Leaderboard({ gameId, rows: given, kind: givenKind, tieRules }) {
  const [state, setState] = useState(given ? { rows: given, kind: givenKind || 'provisional' } : null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (given || !gameId) return;
    const r = await api(`/api/retail-competitions/${gameId}/leaderboard`);
    if (!r.ok) setError(r.data.error || 'Standings could not be loaded.');
    else {
      setError(null);
      setState(r.data);
    }
  }, [gameId, given]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!state) return <SkeletonTable rows={6} />;
  if (!state.rows?.length) {
    return <EmptyState icon="bi-trophy" title="No players yet" description="Standings appear once players join." />;
  }
  return (
    <div>
      <p className="hc-muted">
        {state.kind === 'final' ? 'Final standings' : 'Live standings, provisional until the game ends'}.
        Ranked by total return on starting cash.
        {state.pricedAt ? ` Priced ${when(state.pricedAt)}.` : ''}
      </p>
      <PriceNotice unpriced={state.unpriced} delayed={state.delayed} audience="standings" />
      <div className="hc-table-wrap">
        <table className="hc-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Player</th>
              <th scope="col" className="hc-num">Portfolio value</th>
              <th scope="col" className="hc-num">Return on starting cash</th>
              <th scope="col" className="hc-num">Trades</th>
              <th scope="col" className="hc-num">Max drawdown</th>
              <th scope="col" className="hc-num">Change</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((r) => (
              <tr key={r.participantId} className={r.me ? 'hc-me' : undefined}>
                <td className="hc-num" style={{ textAlign: 'left' }}>
                  {r.rank ?? 'Unranked'}
                  {r.tied ? ' (tied)' : ''}
                </td>
                <td>
                  {r.displayName}
                  {r.me ? <span className="hc-muted"> (you)</span> : null}
                  {r.priceNote ? <span className="hc-muted"> (waiting on a price)</span> : null}
                  {!r.eligible ? <span className="hc-muted"> (below the minimum trades)</span> : null}
                </td>
                <td className="hc-num">{money(r.equity)}</td>
                <td className={`hc-num ${tone(r.returnPct)}`}>{pct(r.returnPct)}</td>
                <td className="hc-num">{r.trades}</td>
                <td className="hc-num">{(Number(r.maxDrawdown) * 100).toFixed(2)}%</td>
                <td className={`hc-num ${tone(r.movement)}`}>
                  {r.movement == null ? '' : r.movement === 0 ? 'Same' : r.movement > 0 ? `Up ${r.movement}` : `Down ${-r.movement}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {tieRules?.length ? (
        <p className="hc-muted" style={{ marginTop: 12 }}>
          Ties: {tieRules.join('; ')}.
        </p>
      ) : null}
    </div>
  );
}

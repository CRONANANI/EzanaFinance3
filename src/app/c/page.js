'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Alert, EmptyState, SkeletonText } from '@/components/ds';
import { api, money, when } from '@/components/competitions/retail/client';
import { Banner, Section, Status } from '@/components/competitions/retail/ui';
import { useAuth } from '@/components/auth-context';

const JOIN = {
  open: 'Open to everyone',
  request: 'The host approves each person',
  invite: 'By invitation',
  password: 'With a password from the host',
};

export default function CompetitionDirectoryPage() {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [mine, setMine] = useState([]);
  const { user } = useAuth() || {};
  const load = useCallback(async () => {
    setError(null);
    const r = await api('/api/retail-competitions');
    if (r.ok) setState(r.data);
    else setError(r.data.error || 'The competitions could not be loaded.');
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (user?.id) api('/api/retail-competitions/joined').then((r) => r.ok && setMine(r.data.games));
    else setMine([]);
  }, [user?.id]);

  return (
    <div className="hc-stack-lg">
      <div>
        <h1 className="hc-page-title">Investment competitions</h1>
        <p className="hc-body">
          Trade US stocks and ETFs with virtual cash, and see how you rank. Free to join, with no
          real money.
        </p>
      </div>
      {mine.length ? (
        <Section id="mine" title="Your competitions">
          <ul className="hc-directory">
            {mine.map((g) => (
              <li key={g.slug}>
                <Link href={`/c/${g.slug}`}>
                  <Banner url={g.bannerUrl} name={g.name} />
                  <span className="hc-directory-body">
                    <Status state={g.entry === 'pending' ? 'pending' : g.phase}>
                      {g.entry === 'pending' ? 'Waiting for the host' : g.phaseLabel}
                    </Status>
                    <strong>{g.name}</strong>
                    <span className="hc-muted">
                      {when(g.tradingStartsAt, false)} to {when(g.tradingEndsAt, false)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {error ? (
        <div className="hc-stack">
          <Alert tone="error">{error}</Alert>
          <div>
            <ActionButton icon="bi-arrow-clockwise" onClick={load}>
              Try again
            </ActionButton>
          </div>
        </div>
      ) : null}
      {!state && !error ? <SkeletonText lines={6} /> : null}
      {state && !state.games.length ? (
        <EmptyState
          icon="bi-trophy"
          title="No public competitions right now"
          description="They appear here when a host publishes one. If you were invited to a private competition, open the link in your invitation."
        />
      ) : null}
      {state?.games?.length ? (
        <Section id="public" title={mine.length ? 'Public competitions' : null}>
          <ul className="hc-directory">
            {state.games.map((g) => (
              <li key={g.slug}>
                <Link href={`/c/${g.slug}`}>
                  <Banner url={g.bannerUrl} name={g.name} />
                  <span className="hc-directory-body">
                    <Status state={g.phase}>
                      {g.registrationOpen ? 'Registration open' : g.phaseLabel}
                    </Status>
                    <strong>{g.name}</strong>
                    <span className="hc-muted">Hosted by {g.host}</span>
                    <span className="hc-muted">
                      {when(g.tradingStartsAt, false)} to {when(g.tradingEndsAt, false)} ·{' '}
                      {money(g.startingCash).replace('.00', '')} virtual cash
                    </span>
                    <span className="hc-muted">
                      {JOIN[g.joinMode]} · {g.players}{' '}
                      {g.players === 1 ? 'participant' : 'participants'}
                      {g.capacity ? ` of ${g.capacity}` : ''}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

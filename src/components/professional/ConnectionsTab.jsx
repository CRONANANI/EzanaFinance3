'use client';

/** People you are connected to, and requests waiting for an answer. Messages open once both agreed. */
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionButton } from '@/components/ds';
import { EmptyState, ErrorState, Skeleton } from '@/components/dashboard/kit';
import { call } from './api';
import s from './professional.module.css';

function Person({ c, children }) {
  return (
    <li className={s.row}>
      <div>
        <h3 className={s.itemTitle}>{c.page ? <a href={c.page}>{c.name}</a> : c.name}</h3>
        {c.headline ? <p className={s.muted}>{c.headline}</p> : null}
        {c.employer ? (
          <p className={s.muted}>
            <i className={`bi bi-check-circle ${s.checked}`} aria-hidden="true" /> For {c.employer},
            an employer approved by Ezana
          </p>
        ) : null}
        {c.note && c.state === 'requested' ? <p className={s.prose}>{c.note}</p> : null}
      </div>
      <div className={s.actions}>{children}</div>
    </li>
  );
}

export function ConnectionsTab({ recruiting = false }) {
  const router = useRouter();
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(() => {
    setFailed(null);
    return call('connections', 'GET').then((d) => setList(d.connections), setFailed);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const step = async (c, name) => {
    setBusy(true);
    setError(null);
    try {
      const out = await call(`connections/${c.id}`, 'POST', { step: name });
      if (out.conversation) router.push(`/community/messages?conversation=${out.conversation}`);
      else await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const act = (c, name, label, variant) => (
    <ActionButton size="sm" variant={variant} disabled={busy} onClick={() => step(c, name)}>
      {label}
    </ActionButton>
  );

  if (failed) return <ErrorState message={failed.message} onRetry={load} />;
  if (!list) return <Skeleton rows={4} height={40} />;
  const asked = list.filter((c) => c.state === 'requested' && c.incoming);
  const sent = list.filter((c) => c.state === 'requested' && !c.incoming);
  const mine = list.filter((c) => c.state === 'accepted');
  const block = (c) => (
    <ActionButton
      size="sm"
      disabled={busy}
      onClick={() =>
        window.confirm(`Block ${c.name}? Neither of you can connect with or message the other.`) &&
        step(c, 'block')
      }
    >
      Block
    </ActionButton>
  );
  return (
    <div className={s.view}>
      {error ? (
        <p className={s.error} role="alert">
          {error}
        </p>
      ) : null}
      {asked.length ? (
        <section>
          <h2 className={s.title}>Waiting for you</h2>
          <ul className={s.list}>
            {asked.map((c) => (
              <Person key={c.id} c={c}>
                {act(c, 'accept', 'Accept', 'primary')}
                {act(c, 'decline', 'Decline')}
                {block(c)}
              </Person>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2 className={s.title}>Connections</h2>
        {mine.length ? (
          <ul className={s.list}>
            {mine.map((c) => (
              <Person key={c.id} c={c}>
                {act(c, 'message', 'Message')}
                {act(c, 'remove', 'Remove')}
                {block(c)}
              </Person>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon="bi-people"
            message="Nobody yet. Open someone’s Ezana Card or professional page and ask to connect. They decide."
          />
        )}
      </section>
      {sent.length ? (
        <section>
          <h2 className={s.title}>You asked</h2>
          <ul className={s.list}>
            {sent.map((c) => (
              <Person key={c.id} c={c}>
                {act(c, 'withdraw', 'Take back')}
              </Person>
            ))}
          </ul>
        </section>
      ) : null}
      {recruiting ? null : (
        <p className={s.muted}>
          Hiring for an employer?{' '}
          <a className={s.link} href="/employer">
            Open the employer workspace
          </a>
        </p>
      )}
    </div>
  );
}

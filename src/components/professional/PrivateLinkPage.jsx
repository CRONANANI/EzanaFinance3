'use client';

import { useEffect, useRef, useState } from 'react';
import { ActionButton } from '@/components/ds';
import { ProfessionalView } from './ProfessionalView';
import s from './professional.module.css';

/** Opens the page with the key of a private link, if the address has one after its #. */
export function PrivateLinkPage({ handle, children }) {
  const [state, setState] = useState({ status: 'server' });
  /* Kept here once it is out of the address, for an effect that runs again. */
  const key = useRef(null);
  useEffect(() => {
    key.current ||= new URLSearchParams(window.location.hash.slice(1)).get('k');
    const token = key.current;
    if (!token) return undefined;
    /* Out of the address bar and the history once it has been read. */
    window.history.replaceState(null, '', window.location.pathname);
    let alive = true;
    setState({ status: 'loading' });
    fetch('/api/professional/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, token }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(
        (d) => alive && setState(d?.page ? { status: 'link', page: d.page } : { status: 'server' }),
      );
    return () => {
      alive = false;
    };
  }, [handle]);

  if (state.status === 'loading')
    return (
      <p className={s.muted} role="status">
        Opening the page
      </p>
    );
  if (state.status === 'link') return <ProfessionalView page={state.page} />;
  return (
    children || (
      <div className={s.closed}>
        <h1 className={s.name}>This page is not open</h1>
        <p className={s.note}>
          The address may be wrong, the link may have ended, or the member keeps the page private.
          If it is open to members, sign in to see it.
        </p>
        <ActionButton href={`/auth/signin?redirect=/p/${encodeURIComponent(handle)}`}>
          Sign in
        </ActionButton>
      </div>
    )
  );
}

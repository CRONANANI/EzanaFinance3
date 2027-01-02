'use client';

/**
 * Whether employers may see you at a competition you play in. Under Sharing for every game, and on
 * the game's own page with `slug`. Playing never depends on it.
 */
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Toggle } from '@/components/ds';
import { call } from './api';
import s from './professional.module.css';

const names = (list) =>
  list.length ? `Let in by Ezana so far: ${list.join(', ')}.` : 'No employer has been let in yet.';

export function EventChoices({ slug = null }) {
  const [events, setEvents] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(
    () =>
      call(slug ? `events?game=${encodeURIComponent(slug)}` : 'events', 'GET').then(
        (d) => setEvents(d.events),
        () => setEvents([]),
      ),
    [slug],
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!events?.length) return null;
  const choose = async (id, on) => {
    setBusy(true);
    setError(null);
    try {
      await call('events', 'POST', { id, on });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={slug ? s.eventPart : undefined}>
      <h2 className={s.title}>{slug ? 'Meet employers, if you want to' : 'At a competition'}</h2>
      <p className={s.note}>
        Employers that Ezana has approved and let into the event can read your professional page as
        a signed-in member would, with your career interests. It ends when you turn it off, or six
        months after the event. The host sees nothing more than before, and it changes nothing about
        your entry.
      </p>
      <ul className={s.list} style={{ marginTop: 16 }}>
        {events.map((e) => (
          <li key={e.id}>
            <Toggle
              label={slug ? 'Employers at this event may see me' : e.name}
              checked={e.on}
              disabled={busy}
              onChange={(x) => choose(e.id, x.target.checked)}
            />
            <p className={s.muted}>{names(e.employers)}</p>
          </li>
        ))}
      </ul>
      {error ? (
        <p className={s.error} role="alert">
          {error.message}
        </p>
      ) : null}
      {slug ? (
        <div className={s.actions} style={{ marginTop: 12 }}>
          <ActionButton href="/professional">My professional profile</ActionButton>
          <ActionButton href="/professional?tab=card" icon="bi-qr-code">
            My Ezana Card
          </ActionButton>
        </div>
      ) : null}
    </section>
  );
}

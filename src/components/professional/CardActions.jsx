'use client';

/** What someone who scanned a card can do. Nothing happens by itself. */
import { useState } from 'react';
import { ActionButton } from '@/components/ds';
import { ConnectForm } from './ConnectForm';
import s from './professional.module.css';

export function CardActions({ code, page, mine, signedIn, connection, employers }) {
  const [note, setNote] = useState(null);
  const save = async (employer) => {
    setNote(null);
    const res = await fetch(`/api/employer/${employer.id}/saved`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card: code }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => null)) || {};
    setNote(
      res?.ok
        ? { text: `Saved for ${employer.name}.` }
        : { text: d.error || 'That did not work. Please try again.', bad: true },
    );
  };
  return (
    <div className={s.stack}>
      {page ? (
        <div className={s.actions}>
          <ActionButton href={page}>Open the full profile</ActionButton>
        </div>
      ) : null}
      {mine ? (
        <p className={s.muted}>This is your own card, as others see it.</p>
      ) : !signedIn ? (
        <div className={s.stack} style={{ gap: 12 }}>
          <p className={s.note}>Sign in to ask to connect. The other person decides.</p>
          <div className={s.actions}>
            <ActionButton variant="primary" href={`/auth/signin?redirect=/card/${code}`}>
              Sign in
            </ActionButton>
          </div>
        </div>
      ) : connection ? (
        <div className={s.actions}>
          <p className={s.note}>
            {connection.state === 'accepted'
              ? 'You are connected.'
              : connection.incoming
                ? 'They asked to connect with you.'
                : 'You asked to connect. They have not answered yet.'}
          </p>
          <ActionButton href="/professional?tab=connections">Connections</ActionButton>
        </div>
      ) : (
        <section>
          <h2 className={s.title}>Connect</h2>
          <ConnectForm target={{ card: code }} employers={employers} />
        </section>
      )}
      {employers.length && !mine ? (
        <div className={s.actions}>
          {employers.map((e) => (
            <ActionButton key={e.id} icon="bi-bookmark" onClick={() => save(e)}>
              Save for {e.name}
            </ActionButton>
          ))}
        </div>
      ) : null}
      {note ? (
        <p className={note.bad ? s.error : s.note} role={note.bad ? 'alert' : 'status'}>
          {note.text}
        </p>
      ) : null}
    </div>
  );
}

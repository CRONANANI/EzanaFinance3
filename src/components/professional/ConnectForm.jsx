'use client';

/** Asks one person to connect, as yourself or for an employer you belong to. They decide. */
import { useState } from 'react';
import { ActionButton, Select, Textarea } from '@/components/ds';
import { call } from './api';
import s from './professional.module.css';

export function ConnectForm({ target, employers = [], employer = null, onSent }) {
  const [as, setAs] = useState(employer || '');
  const [note, setNote] = useState('');
  const [state, setState] = useState({});
  if (state.sent)
    return (
      <p className={s.note} role="status">
        Asked. You will be told when they answer.
      </p>
    );
  return (
    <form
      className={s.form}
      onSubmit={async (e) => {
        e.preventDefault();
        setState({ busy: true });
        try {
          await call('connections', 'POST', { ...target, note, employer: as || null });
          setState({ sent: true });
          onSent?.();
        } catch (err) {
          setState({
            error: err.message,
            start: err.status === 404 && /Create your/.test(err.message),
          });
        }
      }}
    >
      {employers.length && !employer ? (
        <Select
          id="connect-as"
          label="Ask as"
          value={as}
          options={[
            { value: '', label: 'Myself' },
            ...employers.map((x) => ({ value: x.id, label: x.name })),
          ]}
          onChange={(e) => setAs(e.target.value)}
        />
      ) : null}
      <Textarea
        id="connect-note"
        label="A few words, if you like"
        rows={3}
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {state.error ? (
        <p className={s.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={s.actions}>
        <ActionButton type="submit" variant="primary" loading={state.busy}>
          Ask to connect
        </ActionButton>
        {state.start ? <ActionButton href="/professional">Start my profile</ActionButton> : null}
      </div>
    </form>
  );
}

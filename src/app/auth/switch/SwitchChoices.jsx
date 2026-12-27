'use client';

import { useState } from 'react';
import { chooseContext } from '@/lib/app-context/client';

const TONE = { member: '', partner: ' as-choice--gold', org: ' as-choice--org' };

export default function SwitchChoices({ choices }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const open = async (c, i) => {
    setBusy(i);
    setError('');
    const r = await chooseContext(c.context, { organizationId: c.organizationId });
    if (r.ok) window.location.replace(c.href);
    else {
      setBusy(null);
      setError(r.data?.error || 'Could not switch. Please try again.');
    }
  };
  return (
    <>
      {error ? (
        <div className="as-alert" role="alert">
          {error}
        </div>
      ) : null}
      <div className="as-choices">
        {choices.map((c, i) => (
          <button
            key={`${c.context}:${c.organizationId || ''}`}
            type="button"
            data-native-button
            className={`portal-login-choice as-choice${TONE[c.context]}`}
            disabled={busy !== null}
            aria-busy={busy === i}
            onClick={() => open(c, i)}
          >
            <span className="as-choice-ic" aria-hidden="true">
              <i className={`bi ${c.icon}`} />
            </span>
            <span className="as-choice-body">
              <span className="as-choice-title">{c.title}</span>
              <span className="as-choice-text">{busy === i ? 'Opening' : c.text}</span>
            </span>
            <i className="bi bi-chevron-right" aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  );
}

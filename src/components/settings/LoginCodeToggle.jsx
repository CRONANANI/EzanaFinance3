'use client';

/**
 * LoginCodeToggle (Nov 30 2026): "Email me a sign-in code every time I log in". Stored on
 * profiles.login_otp_enabled through /api/auth/login-code/settings; takes effect at the next
 * sign-in (src/lib/auth/login-otp.js). Hidden until the setting is available.
 */
import { useEffect, useState } from 'react';

export function LoginCodeToggle() {
  const [state, setState] = useState({ loading: true, available: false, enabled: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let off = false;
    fetch('/api/auth/login-code/settings', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!off) setState({ loading: false, available: !!d?.available, enabled: !!d?.enabled });
      })
      .catch(() => !off && setState({ loading: false, available: false, enabled: false }));
    return () => {
      off = true;
    };
  }, []);

  if (state.loading || !state.available) return null;

  const toggle = async () => {
    const next = !state.enabled;
    setBusy(true);
    setMsg('');
    setState((s) => ({ ...s, enabled: next }));
    try {
      const res = await fetch('/api/auth/login-code/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error('save failed');
      setMsg(next ? 'From your next sign-in, we will email you a code.' : 'Sign-in codes are off.');
    } catch {
      setState((s) => ({ ...s, enabled: !next }));
      setMsg('That did not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="settings-toggle-row">
        <div className="settings-toggle-info">
          <span className="settings-toggle-label" id="login-code-label">
            Email sign-in code
          </span>
          <span className="settings-toggle-desc">Email me a 6-digit code every time I log in</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={state.enabled}
          aria-labelledby="login-code-label"
          className={`settings-switch ${state.enabled ? 'on' : ''}`}
          onClick={toggle}
          disabled={busy}
        />
      </div>
      {msg ? (
        <p className="settings-toggle-desc" role="status">
          {msg}
        </p>
      ) : null}
    </>
  );
}

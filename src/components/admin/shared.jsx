'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Alert, Button, Input } from '@/components/ds';
import { supabase } from '@/lib/supabase-browser';
import './security-admin.css';

const PAGES = [
  ['/admin/access', 'Administrators'],
  ['/admin/audit', 'Security log'],
  ['/admin/organizations', 'Organizations'],
  ['/admin/network', 'Network'],
  ['/admin/demo-access', 'Demo access'],
  ['/admin/councils', 'Council directory'],
];

export function SecurityNav() {
  const path = usePathname();
  return (
    <nav className="sadm-nav" aria-label="Security">
      {PAGES.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

export const when = (iso) =>
  iso && !Number.isNaN(Date.parse(iso))
    ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : 'Never';

/** One admin request. `code` is the server's own reason, for the page to act on. */
export async function adminFetch(url, init) {
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok && json.ok !== false, status: res.status, code: json.code, json };
  } catch {
    return { ok: false, status: 0, json: { error: 'Could not connect. Try again.' } };
  }
}

const post = (url, body) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => ({})) }));

/**
 * Asks for the authenticator code when the server wants a recent second step. The server checks
 * the code and the session; this only collects it. `code` is the server's answer.
 */
export function SecondStep({ code, onPassed }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (code === 'mfa_enrollment_required')
    return (
      <Alert tone="warning" title="Set up two-step sign-in first">
        Changing administrators needs a code from an authenticator app. Set it up in{' '}
        <Link href="/settings">Settings, Password and security</Link>, then come back.
      </Alert>
    );
  const submit = async (e) => {
    e.preventDefault();
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await supabase.auth.mfa.listFactors();
      const factorId = data?.totp?.find((f) => f.status === 'verified')?.id;
      if (!factorId) throw new Error('No authenticator app is set up on this account.');
      const ch = await post('/api/auth/mfa/challenge', { factorId });
      if (!ch.ok) throw new Error(ch.json.error || 'Could not start. Try again.');
      const ok = await post('/api/auth/mfa/verify', {
        factorId,
        challengeId: ch.json.challengeId,
        code: value,
      });
      if (!ok.ok) throw new Error(ok.json.error || 'That code did not work. Try the next one.');
      onPassed();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form className="sadm-form" onSubmit={submit}>
      <Input
        id="sadm-code"
        label="Code from your authenticator app"
        hint="Changing administrators asks for a code from the last hour."
        error={error}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
      />
      <Button type="submit" variant="primary" loading={busy} disabled={value.length !== 6}>
        Continue
      </Button>
    </form>
  );
}

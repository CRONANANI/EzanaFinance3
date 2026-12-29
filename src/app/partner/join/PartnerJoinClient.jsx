'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Checkbox, Input, SkeletonText } from '@/components/ds';
import { useAuth } from '@/components/auth-context';
import { supabase } from '@/lib/supabase-browser';
import { switchTo } from '@/lib/app-context/client';
import { api } from '@/components/competitions/retail/client';

/**
 * Private partner invite. Asks only for a password (the invite already holds
 * the name and email). The server claims the invite atomically, so a link can
 * be redeemed once; a retry after a failure is safe.
 */
export function PartnerJoinClient({ token }) {
  const router = useRouter();
  const { user } = useAuth() || {};
  const [invite, setInvite] = useState(null);
  const [dead, setDead] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [age, setAge] = useState(false);
  const [terms, setTerms] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setDead(true);
      return;
    }
    api(`/api/partner-invite?token=${encodeURIComponent(token)}`).then((r) => {
      if (r.ok && r.data.ok) setInvite(r.data);
      else setDead(true);
    });
  }, [token]);

  const signedInAsInvitee =
    user?.email && invite?.email && user.email.toLowerCase() === invite.email.toLowerCase();
  /* The email already has an Ezana account: sign in to it and come straight back here. */
  const needsSignIn = Boolean(invite?.accountExists && !signedInAsInvitee);
  const backHere = `/partner/join?invite=${encodeURIComponent(token)}`;
  const signInHref = `/auth/signin?redirect=${encodeURIComponent(backHere)}`;

  async function switchAccount() {
    await supabase.auth.signOut();
    window.location.assign(signInHref);
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    if (!signedInAsInvitee && password !== confirm) {
      setMsg('The passwords do not match.');
      return;
    }
    setBusy(true);
    const r = await api('/api/partner-invite', {
      method: 'POST',
      body: {
        token,
        password: signedInAsInvitee ? undefined : password,
        ageConfirmed: age,
        termsAccepted: terms,
      },
    });
    if (!r.ok || !r.data.ok) {
      setBusy(false);
      setMsg(r.data.error || 'The account could not be set up.');
      return;
    }
    if (!signedInAsInvitee) {
      const { error } = await supabase.auth.signInWithPassword({ email: r.data.email, password });
      if (error) {
        setBusy(false);
        setMsg('Your partner account is ready. Sign in with your email and new password.');
        router.push('/auth/partner/signin?redirect=/partner-dashboard/welcome');
        return;
      }
    }
    const opened = await switchTo('partner', { next: '/partner-dashboard/welcome' });
    if (!opened.ok) {
      setBusy(false);
      setMsg(opened.data?.error || 'Your partner account is ready. Sign in to open it.');
    }
  }

  if (dead) {
    return (
      <div className="hc-walk">
        <h1 className="hc-title">This invite link has expired or was already used</h1>
        <p className="hc-body" style={{ marginTop: 12 }}>
          If you already set up your account,{' '}
          <a className="hc-link" href="/auth/partner/signin">
            sign in to the partner area
          </a>
          . Otherwise ask Ezana for a new link.
        </p>
      </div>
    );
  }
  if (!invite) return <SkeletonText lines={4} />;

  return (
    <div className="hc-walk">
      <div className="hc-head">
        <div>
          <span className="hc-label">Ezana partner invite</span>
          <h1 className="hc-title">
            Welcome{invite.fullName ? `, ${invite.fullName.split(' ')[0]}` : ''}
          </h1>
          <p className="hc-sub">
            {invite.accountExists || signedInAsInvitee
              ? `Partner access is ready for ${invite.email}. Finish below to add it to your Ezana account.`
              : `Your partner account is set up for ${invite.email}. Choose a password, then confirm your email address.`}
          </p>
        </div>
      </div>
      <section className="hc-section">
        {invite.note ? <p className="hc-body">{invite.note}</p> : null}
        {needsSignIn ? (
          <div style={{ marginTop: 12 }}>
            <p className="hc-body">
              You already have an Ezana account with {invite.email}. Sign in with it and you come
              straight back here to add partner access. Your password stays the same.
            </p>
            {user ? (
              <p className="hc-muted">
                You are signed in as {user.email}. Switch to {invite.email} to continue.
              </p>
            ) : null}
            <div className="hc-actions" style={{ marginTop: 12 }}>
              {user ? (
                <button type="button" className="hc-btn hc-btn--primary" onClick={switchAccount}>
                  Sign out and sign in as {invite.email}
                </button>
              ) : (
                <a href={signInHref} className="hc-btn hc-btn--primary">
                  Sign in to continue
                </a>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="hc-form" style={{ marginTop: 12 }}>
            <Input id="pj-email" label="Email" value={invite.email} readOnly />
            <div />
            {signedInAsInvitee ? (
              <p className="hc-muted hc-wide">
                You are signed in as this email. Finishing adds partner access to this account.
              </p>
            ) : (
              <>
                <Input
                  id="pj-pass"
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  hint="At least 8 characters with upper and lower case, a number and a symbol."
                  autoComplete="new-password"
                  required
                />
                <Input
                  id="pj-confirm"
                  label="Confirm password"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </>
            )}
            <div className="hc-wide">
              <Checkbox
                label="I am 18 or older"
                checked={age}
                onChange={(e) => setAge(e.target.checked)}
              />
              <Checkbox
                label={
                  <>
                    I accept the{' '}
                    <a
                      className="hc-link"
                      href="/terms-of-service"
                      target="_blank"
                      rel="noreferrer"
                    >
                      terms of service
                    </a>
                  </>
                }
                checked={terms}
                onChange={(e) => setTerms(e.target.checked)}
              />
            </div>
            <div className="hc-wide hc-actions">
              <button
                type="submit"
                className="hc-btn hc-btn--primary"
                disabled={busy || !age || !terms}
              >
                {busy ? 'Setting up' : 'Create my partner account'}
              </button>
            </div>
            {msg ? (
              <div className="hc-wide">
                <Alert tone="error">{msg}</Alert>
              </div>
            ) : null}
          </form>
        )}
        {invite.accountExists || signedInAsInvitee ? null : (
          <p className="hc-muted" style={{ marginTop: 16 }}>
            Next, we email a six-digit code to {invite.email}. Enter it once to confirm the address
            is yours, and your partner dashboard opens.
          </p>
        )}
      </section>
    </div>
  );
}

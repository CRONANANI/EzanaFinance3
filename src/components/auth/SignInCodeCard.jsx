'use client';

/**
 * SignInCodeCard (Nov 30 2026): the emailed six-digit sign-in code, entered in the affectUI OTP
 * Input. Sends a code when the card opens (at most once a minute, so a refresh does not spam the
 * inbox), verifies when the last box fills, and continues to the page the reader asked for.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { OtpInput } from '@/components/ui/otp-input-clean';
import { supabase } from '@/lib/supabase-browser';
import { LOGIN_OTP_RESEND_SECONDS } from '@/lib/auth/login-otp';
import './sign-in-code.css';

const SENT_KEY = 'ez-login-code-sent-at';

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body || {}),
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

export default function SignInCodeCard({ redirectTo = '/home' }) {
  const [status, setStatus] = useState('idle');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState("That code didn't work. Try again.");
  const [resendKey, setResendKey] = useState(0);
  const started = useRef(false);

  const send = useCallback(async () => {
    setNote('Sending a code...');
    const { res, json } = await postJson('/api/auth/login-code/send');
    if (res.status === 401) {
      window.location.assign(`/auth/signin?redirect=${encodeURIComponent(redirectTo)}`);
      return;
    }
    if (!res.ok) {
      setNote(json.error || 'We could not send the code. Try again in a moment.');
      return;
    }
    try {
      sessionStorage.setItem(SENT_KEY, String(Date.now()));
    } catch {
      /* storage unavailable */
    }
    if (json.email) setEmail(json.email);
    setNote('');
  }, [redirectTo]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let recent = false;
    try {
      recent = Date.now() - Number(sessionStorage.getItem(SENT_KEY) || 0) < 60_000;
    } catch {
      /* storage unavailable */
    }
    if (!recent) send();
  }, [send]);

  const verify = async (code) => {
    setStatus('verifying');
    const { res, json } = await postJson('/api/auth/login-code/verify', { code });
    if (res.ok && json.ok) {
      setStatus('success');
      try {
        sessionStorage.removeItem(SENT_KEY);
      } catch {
        /* storage unavailable */
      }
      /* A full navigation so the middleware reads the new cookie. */
      setTimeout(() => window.location.assign(redirectTo), 900);
      return;
    }
    setError(json.error || "That code didn't work. Try again.");
    setStatus('error');
    if (!json.retry && (res.status === 410 || res.status === 429)) setResendKey((k) => k + 1);
  };

  async function signOut() {
    await supabase.auth.signOut();
    window.location.assign('/auth/signin');
  }

  return (
    <div className="ez-code-card">
      <span className="ez-code-icon" aria-hidden="true">
        <i className="bi bi-envelope-check" />
      </span>
      <h1 className="ez-code-title">Check your email</h1>
      <p className="ez-code-text">
        {email ? (
          <>
            We sent a 6-digit code to <strong>{email}</strong>.
          </>
        ) : (
          'We sent a 6-digit code to the email on your account.'
        )}{' '}
        Enter it to finish signing in.
      </p>
      <OtpInput
        key={resendKey}
        align="center"
        autoFocus
        status={status}
        errorMessage={error}
        onChange={() => status === 'error' && setStatus('idle')}
        onComplete={verify}
        onResend={() => {
          setStatus('idle');
          send();
        }}
        resendIn={LOGIN_OTP_RESEND_SECONDS}
        label="Sign-in code"
        successLabel="Verified"
      />
      {note ? (
        <p className="ez-code-note" role="status">
          {note}
        </p>
      ) : null}
      <p className="ez-code-fine">The code expires in 10 minutes. Never share it with anyone.</p>
      <button type="button" className="ez-code-signout" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { safeInternalPath } from '@/lib/sanitize';
import Link from 'next/link';
import OAuthButtons from './OAuthButtons';
import { supabase } from '@/lib/supabase-browser';
import { chooseContext } from '@/lib/app-context/client';
import { contextForDoor, signInLanding } from '@/lib/app-context/core';

const SignInCard = ({ variant = 'user', redirectTo, oauthErrorMessage }) => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const destination = safeInternalPath(redirectTo);

  useEffect(() => {
    if (oauthErrorMessage) {
      try {
        setError(decodeURIComponent(oauthErrorMessage));
      } catch {
        setError(oauthErrorMessage);
      }
    }
  }, [oauthErrorMessage]);

  /* The door decides the environment (src/lib/app-context/core.js) and the server checks the
     account is allowed there. Partner status, membership or admin rights never decide it. */
  const context = contextForDoor(variant);

  const handleSignIn = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    let navigating = false;
    try {
      /* No app-level lockout (QA RET-9): brute force is limited by Supabase
         Auth's own rate limits. Only a successful sign-in is recorded, by the
         now-authenticated session; failures are never client-reported. */
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (!signInError) {
        await fetch('/api/auth/record-attempt', {
          method: 'POST',
          headers: signInData?.session?.access_token
            ? { Authorization: `Bearer ${signInData.session.access_token}` }
            : {},
        }).catch(() => {});
      }

      if (signInError) {
        if (signInError.message?.toLowerCase().includes('disabled')) {
          setError('This account has been locked. Contact support if you need help.');
        } else {
          setError('Invalid credentials. Please try again.');
        }
        return;
      }

      const chosen = await chooseContext(context, {
        accessToken: signInData?.session?.access_token,
      });
      /* A competition account has no Personal, Partner or Organization version to choose: it
         opens its competitions, and comes back to the one it was sent from. */
      if (chosen.data?.code === 'COMPETITION_SCOPE') {
        navigating = true;
        window.location.assign(destination.startsWith('/c/') ? destination : '/c');
        return;
      }
      if (!chosen.ok) {
        /* Signed in but not where they asked: never drop them into another environment. */
        await supabase.auth.signOut({ scope: 'local' });
        setError(
          chosen.status === 403
            ? 'This account is not registered as a partner. Contact partnersupport@ezana.world or apply to become a partner.'
            : chosen.data?.error || 'Could not finish signing in. Please try again.',
        );
        return;
      }

      // Hard-navigate with a full document load. We do NOT do MFA inline here: if this
      // account needs a second factor, the middleware sends this request to /auth/mfa, where
      // the step-up page handles it on a fresh page load. Doing the challenge in this page
      // deadlocks the shared Supabase auth Web Lock and hangs the button on "Signing in…".
      // New partners meet the questionnaire through the middleware's onboarding gate.
      navigating = true;
      window.location.assign(signInLanding(context, redirectTo ? destination : null));
    } catch {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      // Keep the spinner only while the full-load navigation is in flight.
      if (!navigating) setIsLoading(false);
    }
  };

  /* One centred, rounded card (Nov 2026). The email and password pills carry
     no visible label: the placeholder and icon say what they are, and the
     label stays in the markup for screen readers. */
  return (
    <div className="as-panel">
      <h1 className="as-title">Welcome back</h1>
      <p className="as-sub">
        {variant === 'partner' ? 'Sign in to your partner account' : 'Sign in to your account'}
      </p>

      {error ? (
        <div className="as-alert" role="alert">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSignIn} className="as-form">
        <div className="as-pill">
          <label htmlFor="email" className="sr-only">
            Email
          </label>
          <i className="bi bi-envelope" aria-hidden="true" />
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            required
            className="as-input"
          />
        </div>

        <div className="as-pill">
          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <i className="bi bi-lock" aria-hidden="true" />
          <input
            id="password"
            type={isPasswordVisible ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            required
            className="as-input"
          />
          <button
            type="button"
            className="as-eye"
            aria-label={isPasswordVisible ? 'Hide password' : 'Show password'}
            onClick={() => setIsPasswordVisible(!isPasswordVisible)}
          >
            <i
              className={`bi ${isPasswordVisible ? 'bi-eye-slash' : 'bi-eye'}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <p className="as-center">
          <Link href="/auth/forgot-password" className="as-link">
            Forgot password?
          </Link>
        </p>

        <button type="submit" disabled={isLoading} className="as-btn as-btn--primary">
          {isLoading ? (
            <>
              <span className="as-spin" aria-hidden="true" />
              Signing in
            </>
          ) : (
            <>
              Sign in
              <i className="bi bi-arrow-right" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <OAuthButtons
        flow="signin"
        type={variant === 'partner' ? 'partner' : undefined}
        redirect={redirectTo ? destination : undefined}
        onError={setError}
      />

      <div className="as-foot">
        {variant === 'partner' ? (
          <p>
            Not a partner yet? Reach out to{' '}
            <a href="mailto:partnersupport@ezana.world" className="as-link">
              partnersupport@ezana.world
            </a>
          </p>
        ) : (
          <>
            <p>
              New to Ezana?{' '}
              <Link href="/auth/signup" className="as-link">
                Join the waitlist
              </Link>
            </p>
            <p>
              Partner or creator?{' '}
              <Link href="/auth/partner/signin" className="as-link">
                Login as Partner
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
};

export default SignInCard;

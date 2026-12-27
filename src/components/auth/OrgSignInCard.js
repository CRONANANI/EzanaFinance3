'use client';

import { chooseContext } from '@/lib/app-context/client';
import { landingFor, switchHref } from '@/lib/app-context/core';
import React, { useState } from 'react';
import { safeInternalPath } from '@/lib/sanitize';
import { isInviteReturnPath } from '@/lib/org-invites';
import Link from 'next/link';
import { supabase } from '@/lib/supabase-browser';

const OrgSignInCard = ({ redirectTo = '/org-team-hub' }) => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const domain = email.split('@')[1]?.toLowerCase();
      if (!domain) {
        setError('Please enter a valid university email address.');
        return;
      }

      // Use the shared browser client; a second GoTrueClient deadlocks the auth lock.
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        setError(signInError.message);
        return;
      }
      const back = safeInternalPath(redirectTo, '/org-team-hub');

      // Returning to an invite: they are not a member yet. The accept screen joins them.
      if (isInviteReturnPath(redirectTo)) {
        window.location.assign(back);
        return;
      }

      /* The server checks for an active membership and picks nothing on its own: a member of
         several councils says which one. */
      const r = await chooseContext('org', { accessToken: data?.session?.access_token });
      if (r.ok) {
        window.location.assign(landingFor('org', back));
        return;
      }
      if (r.data?.code === 'choose_organization') {
        window.location.assign(switchHref('org', back));
        return;
      }
      await supabase.auth.signOut({ scope: 'local' });
      setError(
        r.status === 403
          ? 'This account is not an active member of an organization on Ezana. Contact your organization administrator or email orgsupport@ezana.world.'
          : r.data?.error || 'Could not finish signing in. Please try again.',
      );
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  /* Nov 29, 2026: the same card and form as the user and partner sign-in
     (SignInCard, as-* styles in auth-shell.css). The organizational frame
     (AuthShell tone="org") gives it the emerald and purple accent. */
  return (
    <div className="as-panel">
      <h1 className="as-title">Welcome back</h1>
      <p className="as-sub">Sign in to your organization account</p>

      {error ? (
        <div className="as-alert" role="alert">
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSignIn} className="as-form">
        <div className="as-pill">
          <label htmlFor="org-email" className="sr-only">
            University email
          </label>
          <i className="bi bi-envelope" aria-hidden="true" />
          <input
            id="org-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="University email"
            required
            className="as-input"
          />
        </div>

        <div className="as-pill">
          <label htmlFor="org-password" className="sr-only">
            Password
          </label>
          <i className="bi bi-lock" aria-hidden="true" />
          <input
            id="org-password"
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

      <div className="as-foot">
        <p>
          Not a member? Contact your investment council executives or email{' '}
          <a href="mailto:orgsupport@ezana.world" className="as-link">
            orgsupport@ezana.world
          </a>
        </p>
        <p>
          Personal account?{' '}
          <Link href="/auth/signin" className="as-link">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
};

export default OrgSignInCard;

'use client';

import { setPortal } from '@/lib/auth/portal';
import React, { useState } from 'react';
import { safeInternalPath } from '@/lib/sanitize';
import { isInviteReturnPath } from '@/lib/org-invites';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase-browser';

const OrgSignInCard = ({ redirectTo = '/org-team-hub' }) => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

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

      // Match the email domain against the org's ARRAY of allowed domains.
      // Canadian schools use .ca and often student subdomains (e.g. mail.mcgill.ca),
      // so one org has many domains. The lookup is a narrow RPC (id and name of
      // the one active org for this domain) because the organizations table is
      // not readable with the public key. Use the shared browser client; do NOT
      // create a second client here: multiple GoTrueClient instances deadlock
      // the auth lock and hang the sign-in.
      let org = null;
      const { data: orgRows } = await supabase.rpc('org_for_email_domain', {
        p_domain: domain,
      });
      const orgByDomain = Array.isArray(orgRows) ? orgRows[0] || null : orgRows || null;

      org = orgByDomain;

      // Sign in the user
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        setError(signInError.message);
        return;
      }

      // Returning to an invite: skip the "not a member" sign-outs and go back
      // to the accept screen, which joins them to the org.
      if (isInviteReturnPath(redirectTo)) {
        setPortal('org');
        router.replace(safeInternalPath(redirectTo, '/org-team-hub'));
        return;
      }

      // If domain didn't match, check if user is already in org_members directly.
      // This allows test accounts with non-university emails (gmail.com, etc.) to
      // log in through the org login page as long as they exist in org_members.
      if (!org) {
        const {
          data: { user: signedInUser },
        } = await supabase.auth.getUser();
        if (signedInUser) {
          const { data: memberOrg } = await supabase
            .from('org_members')
            .select('org_id, organizations(*)')
            .eq('user_id', signedInUser.id)
            .eq('is_active', true)
            .limit(1)
            .maybeSingle();

          if (memberOrg?.organizations) {
            org = { id: memberOrg.organizations.id, name: memberOrg.organizations.name };
          } else {
            await supabase.auth.signOut();
            setError(
              'Your university is not registered with Ezana Finance. Contact your organization administrator or email orgsupport@ezana.world.',
            );
            return;
          }
        }
      }

      if (!org) {
        setError(
          'Your university is not registered with Ezana Finance. Contact your organization administrator or email orgsupport@ezana.world.',
        );
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: member } = await supabase
        .from('org_members')
        .select('id, role')
        .eq('user_id', user?.id)
        .eq('org_id', org.id)
        .eq('is_active', true)
        .maybeSingle();

      if (!member) {
        await supabase.auth.signOut();
        setError(
          `Your account is not registered as a member of ${org.name}. Contact your organization administrator.`,
        );
        return;
      }

      setPortal('org');
      router.push(safeInternalPath(redirectTo, '/org-team-hub'));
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

'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase-browser';
import { clearLocalAuth } from '@/lib/clear-auth';
import { AuthContext, useAuth } from '@/components/auth-context';
import { pageIsStale, withPageContext } from '@/lib/app-context/page';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  /* QA RET-15: an API call from an aal1 session (when MFA is enforced and
     the user has a verified factor) answers 401 { error: 'mfa_required' }.
     One watcher on fetch sends the visitor to the MFA challenge instead of
     every caller handling it. Only same-origin /api/ 401s are inspected.
     Dec 27 2026: it also tells our own API which version of Ezana the page was drawn in, and
     reloads a page the server says is out of date (409 context_changed). */
  useEffect(() => {
    if (typeof window === 'undefined' || window.__ezMfaFetchWatch) return undefined;
    const original = window.fetch.bind(window);
    window.__ezMfaFetchWatch = true;
    window.fetch = async (input, init) => {
      let url = null;
      try {
        url = new URL(input?.url || input, window.location.href);
      } catch {
        /* not a URL we can read: pass it on */
      }
      const ours = url?.origin === window.location.origin && url.pathname.startsWith('/api/');
      const res = await original(input, ours ? withPageContext(input, init) : init);
      if (ours && (res.status === 401 || res.status === 409)) {
        try {
          const body = await res.clone().json();
          if (res.status === 409) {
            if (body?.code === 'context_changed') pageIsStale();
          } else if (
            body?.error === 'mfa_required' &&
            !window.location.pathname.startsWith('/auth/mfa')
          ) {
            const back = window.location.pathname + window.location.search;
            window.location.assign(`/auth/mfa?redirect=${encodeURIComponent(back)}`);
          }
        } catch {
          /* not JSON or not ours: leave the response alone */
        }
      }
      return res;
    };
    return undefined;
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const anonId =
          typeof window !== 'undefined' ? window.localStorage.getItem('ezana_anon_id') : null;
        if (anonId) {
          fetch('/api/auth/merge-anon', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ anonId }),
          })
            .then(() => {
              window.localStorage.removeItem('ezana_anon_id');
            })
            .catch(() => {});
        }
        fetch('/api/notifications/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event_type: 'session_start',
            event_data: {
              timestamp: Date.now(),
              device: typeof navigator !== 'undefined' ? navigator.userAgent : '',
            },
          }),
        }).catch(() => {});
      }
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = () => {
    // Clear LOCAL auth state synchronously and unconditionally (no network
    // dependency) so a failed/hung sign-out can't leave a stale session that
    // re-hydrates as logged-in on the next load. Then hand off to the
    // authoritative server sign-out route (clears the cookie + redirects).
    clearLocalAuth();
    setUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/api/auth/signout';
    }
  };

  const value = {
    user,
    loading,
    signOut,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/* Re-exported so the many existing `import { useAuth } from '@/components/AuthProvider'`
   call sites keep working. A consumer that only READS auth state should import
   it from '@/components/auth-context' instead, to keep supabase-js out of its
   route's bundle. */
export { useAuth };

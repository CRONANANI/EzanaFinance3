'use client';

/**
 * The active application context for the browser (src/lib/app-context/core.js).
 *
 * The first value comes from the server with the page, so the right shell is there on first
 * paint. It is then checked in the background: on load outside Personal, when the tab is
 * focused again, when another tab switches, and when the page comes back from the browser's
 * cache. If the environment changed or access ended, the page reloads in the right one.
 */
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/components/auth-context';
import { DEFAULT_CONTEXT, homeFor, contextForPath, isContext } from '@/lib/app-context/core';
import { forgetEnvironment, onContextChange } from '@/lib/app-context/client';

const Ctx = createContext({ context: DEFAULT_CONTEXT });
const RECHECK_MS = 60_000;

/** Load the current environment again; leave a page that belongs to another one. A sign-in page
    has no environment yet and is left alone. */
function reopen(context) {
  if (window.location.pathname.startsWith('/auth')) return;
  forgetEnvironment();
  const owner = contextForPath(window.location.pathname);
  if (owner && owner !== context) window.location.replace(homeFor(context));
  else window.location.reload();
}

export function AppContextProvider({ initial, children }) {
  const context = isContext(initial) ? initial : DEFAULT_CONTEXT;
  const { user } = useAuth() || {};
  const userId = user?.id || null;
  const checkedAt = useRef(0);

  useEffect(() => {
    if (!userId) return undefined;
    let live = true;
    const check = async () => {
      if (Date.now() - checkedAt.current < RECHECK_MS) return;
      checkedAt.current = Date.now();
      try {
        const res = await fetch('/api/app-context', { credentials: 'include', cache: 'no-store' });
        if (!res.ok || !live) return;
        const now = (await res.json())?.context;
        if (isContext(now) && now !== context) reopen(now);
      } catch {
        /* offline: the next focus tries again */
      }
    };
    /* Personal has nothing to lose access to, so an ordinary page load asks nothing. */
    if (context !== DEFAULT_CONTEXT) check();
    else checkedAt.current = Date.now();
    const onFocus = () => document.visibilityState === 'visible' && check();
    const onShow = (e) => e.persisted && window.location.reload();
    const off = onContextChange(
      ({ context: c, organizationId }) =>
        isContext(c) && (c !== context || (c === 'org' && organizationId)) && reopen(c),
    );
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('pageshow', onShow);
    return () => {
      live = false;
      off();
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('pageshow', onShow);
    };
  }, [userId, context]);

  const value = useMemo(() => ({ context }), [context]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** @returns {{ context: 'member'|'partner'|'org' }} */
export const useAppContext = () => useContext(Ctx);

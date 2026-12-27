'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { switchTo } from '@/lib/app-context/client';

/**
 * The versions of Ezana this account may open, for the account menus. Asked of the server
 * when the menu opens, so it is never a stale list of capabilities kept in the page.
 */
export function useEnvironments(enabled = true) {
  const { context } = useAppContext();
  const [environments, setEnvironments] = useState([]);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    fetch('/api/app-context', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setEnvironments(Array.isArray(d?.environments) ? d.environments : []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [enabled]);

  const choose = useCallback(
    async (id) => {
      if (id === context) return;
      setPending(id);
      setError('');
      const r = await switchTo(id);
      if (!r.ok && r.data?.code !== 'choose_organization') {
        setPending(null);
        setError(r.data?.error || 'Could not switch. Please try again.');
      }
    },
    [context],
  );

  return { context, environments, pending, error, choose };
}

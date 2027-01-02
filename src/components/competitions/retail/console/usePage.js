'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../client';

/** One page of a list from the server. An answer that arrives late never replaces a newer one. */
export function usePage(path, params) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const turn = useRef(0);
  const query = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== '' && v != null),
  ).toString();
  useEffect(() => {
    const mine = (turn.current += 1);
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(async () => {
      const r = await api(`${path}?${query}`);
      if (mine !== turn.current) return;
      setState(
        r.ok
          ? { data: r.data, error: null, loading: false }
          : { data: null, error: r.data.error || 'This list could not be loaded.', loading: false },
      );
    }, 200);
    return () => clearTimeout(t);
  }, [path, query, tick]);
  return { ...state, reload: useCallback(() => setTick((n) => n + 1), []) };
}

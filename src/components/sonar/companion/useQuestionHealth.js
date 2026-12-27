'use client';

/**
 * useQuestionHealth (Dec 27 2026): which suggested questions are switched off because they kept
 * leading to answers Sonar could not give, and how useful the others have been, over all
 * readers (GET /api/sonar/questions/health). One small request per page load, cached; without
 * it every question counts as unmeasured and none is switched off.
 */
import { useEffect, useState } from 'react';

let cache = null;
let inflight = null;

export function useQuestionHealth(enabled) {
  const [health, setHealth] = useState(cache);
  useEffect(() => {
    if (!enabled || cache) return undefined;
    let live = true;
    inflight =
      inflight ||
      fetch('/api/sonar/questions/health', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    inflight.then((d) => {
      cache = d || { disabled: [], usefulness: {} };
      if (live) setHealth(cache);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return health;
}

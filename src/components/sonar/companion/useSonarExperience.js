'use client';

/**
 * useSonarExperience (Dec 27 2026): the reader's investment experience for the wording of
 * suggested questions. The Elo tier comes from the app's own GET /api/elo/me, read once per
 * page load and again when a rating changes (elo-events); without a rating it is the
 * onboarding answer the app shell already holds (BeginnerLevelContext). Display only: nothing
 * is authorized from it, and an error simply gives the accessible questions.
 *
 * -> { level, source, ready }
 */
import { useEffect, useState } from 'react';
import { subscribeEloChanged } from '@/lib/elo-events';
import { useBeginnerLevelOptional } from '@/contexts/BeginnerLevelContext';
import { resolveLevel } from '@/lib/sonar/companion/question-engine';

/* One entry per signed-in user, so switching accounts never shows the last one's level. */
let cache = { userId: null, elo: null };
let inflight = null;
/* The shell's onboarding answer, kept for the dataset pages, which do not mount its provider. */
let onboardingSeen = { userId: null, level: null };

function load(userId, fresh = false) {
  if (!fresh && cache.userId === userId) return Promise.resolve(cache.elo);
  if (!inflight || inflight.userId !== userId) {
    const p = fetch('/api/elo/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        cache = { userId, elo: d?.elo || null };
        return cache.elo;
      })
      .catch(() => null)
      .finally(() => {
        inflight = null;
      });
    inflight = { userId, p };
  }
  return inflight.p;
}

export function useSonarExperience(userId, enabled = true) {
  const beginner = useBeginnerLevelOptional();
  const [elo, setElo] = useState(() => (cache.userId === userId ? cache.elo : undefined));
  useEffect(() => {
    if (!enabled || !userId) return undefined;
    let live = true;
    const set = (e) => live && setElo(e || null);
    load(userId).then(set);
    const off = subscribeEloChanged(() => load(userId, true).then(set));
    return () => {
      live = false;
      off();
    };
  }, [userId, enabled]);

  const answered = beginner?.investorProfile?.level || null;
  if (userId && answered) onboardingSeen = { userId, level: answered };
  const onboarding = answered || (onboardingSeen.userId === userId ? onboardingSeen.level : null);
  const { level, source } = resolveLevel({ elo, onboarding });
  return {
    level,
    source,
    ready: elo !== undefined && (source === 'elo' || !beginner || !beginner.loading),
  };
}

export default useSonarExperience;

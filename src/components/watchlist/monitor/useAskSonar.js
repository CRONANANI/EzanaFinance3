'use client';

/**
 * Watchlist Sonar actions (Dec 5 2026): every Sonar button on the page
 * (Ping Sonar, Review in Sonar, a row's Ping Sonar, a catalyst's Research
 * with Sonar) opens the Sonar Companion in the bottom-right corner and asks
 * the question there, instead of leaving the page. The Companion runs the
 * question through the existing Sonar research route (standard research,
 * the reader's plan and quotas unchanged), and its expand control opens the
 * full report on the Sonar page (/sonar/history/[id]).
 *
 * If the Companion is not mounted (it lives in the dashboard shell), the
 * button falls back to the Sonar page with the question, as before.
 */
import { useCallback } from 'react';
import { useSonarCompanion } from '@/components/sonar/companion/SonarCompanionContext';

export function useAskSonar() {
  const sonar = useSonarCompanion();
  return useCallback(
    (prompt) => {
      const q = String(prompt || '').trim();
      if (!q) return;
      if (sonar && typeof sonar.ask === 'function' && typeof sonar.open === 'function') {
        sonar.open();
        /* A run already in progress makes ask() decline with a notice the
           window shows; nothing is queued behind the reader's back. */
        sonar.ask(q);
        return;
      }
      window.location.assign(`/sonar?q=${encodeURIComponent(q)}`);
    },
    [sonar],
  );
}

export default useAskSonar;

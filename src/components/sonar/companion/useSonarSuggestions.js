'use client';

/**
 * useSonarSuggestions (Dec 27 2026): everything the question engine reads about this page and
 * reader, in one place, for the question by the icon (SonarQuestions.jsx) and for the list in
 * Sonar's window (SuggestedQuestions.jsx), so both offer the same questions.
 *
 * -> { family, level, context, signalKey, known, select(options) }
 *    context    contextKeyOf(): what the questions are about
 *    signalKey  the findings on the page; it changes when a new one loads
 *    known      the plan, the level and the page's own data have loaded
 *    select     selectQuestions() with the current input; each question carries `context`
 */
import { useMemo, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-context';
import { usePlanAccess } from '@/hooks/usePlanAccess';
import { useSonarPlan } from '@/components/sonar/useSonarPlan';
import {
  contextKeyOf,
  missingFacts,
  resolveFamily,
  selectQuestions,
  visitKey,
} from '@/lib/sonar/companion/question-engine';
import { detectSignals } from '@/lib/sonar/companion/research-signals';
import { useSonarCompanion } from './SonarCompanionContext';
import { useSonarExperience } from './useSonarExperience';
import { useQuestionHealth } from './useQuestionHealth';

export function useSonarSuggestions() {
  const { ctx, facts, orgMember } = useSonarCompanion();
  const { user } = useAuth();
  const pathname = usePathname() || '/';
  const params = useSearchParams();
  const dataset = params?.get('dataset') || null;
  const plan = useSonarPlan();
  const access = usePlanAccess();
  const experience = useSonarExperience(user?.id || null);
  const health = useQuestionHealth(Boolean(user?.id));

  const family = resolveFamily(pathname, ctx, facts, { dataset });
  const context = contextKeyOf(pathname, ctx, facts, { dataset });
  const { level } = experience;
  const signalKey = useMemo(
    () =>
      family
        ? detectSignals({ family, metrics: facts.metrics, level })
            .active.map((s) => `${s.id}:${s.entity?.id || ''}`)
            .sort()
            .join(',')
        : '',
    [family, facts.metrics, level],
  );

  /* Read when a selection is made, so a refreshed figure never starts one. */
  const input = useRef(null);
  input.current = {
    family,
    level,
    ctx,
    facts,
    plan,
    features: access?.features || {},
    orgMember,
    health,
  };
  const contextNow = useRef(context);
  contextNow.current = context;
  const select = useMemo(
    () => (options) =>
      selectQuestions({ ...input.current, ...options }).map((q) => ({
        ...q,
        context: contextNow.current,
      })),
    [],
  );

  return {
    family,
    level,
    subject: ctx?.entity || null,
    visit: visitKey(pathname, ctx),
    context,
    signalKey,
    known:
      experience.ready && plan.ready && access !== null && !missingFacts(family, ctx, facts).length,
    select,
  };
}

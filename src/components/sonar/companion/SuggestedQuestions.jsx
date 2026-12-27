'use client';

/**
 * SuggestedQuestions (Dec 27 2026): the page's questions listed in Sonar's window, for a reader
 * who opened it from the icon. The same engine as the question by the icon, so a page with no
 * room for that one still has its questions one click away. Pages the engine has no questions
 * for keep the general suggestions (lib/sonar/companion/suggestions.js).
 */
import { useMemo } from 'react';
import Link from 'next/link';
import { suggestionsFor } from '@/lib/sonar/companion/suggestions';
import { useSonarCompanion } from './SonarCompanionContext';
import { useSonarSuggestions } from './useSonarSuggestions';
import { trackSonar } from './track';

export function SuggestedQuestions() {
  const c = useSonarCompanion();
  const { family, level, context, signalKey, known, select } = useSonarSuggestions();
  const questions = useMemo(
    () => (family && known ? select() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chosen again when these change
    [family, known, context, signalKey, level, select],
  );
  const general = suggestionsFor(c.ctx, { orgMember: c.orgMember }).filter(
    (g) => !questions.length || g.kind === 'navigate',
  );
  if (family && !known) return null;
  if (!questions.length && !general.length) return null;

  const pick = (q, i) => {
    const meta = {
      id: q.id,
      rev: q.rev,
      intent: q.intent,
      signal: q.signal,
      family,
      level,
      from: 'window',
    };
    trackSonar('sonar_question_click', { ...meta, position: i + 1 });
    c.askQuestion(q, meta);
  };

  return (
    <div className="scc-suggest" role="group" aria-label="Suggested research">
      {questions.map((q, i) => (
        <button key={q.id} type="button" className="scc-sugg" onClick={() => pick(q, i)}>
          {q.text}
          {q.kind === 'council' ? <span className="scc-sugg-tag">Council records</span> : null}
        </button>
      ))}
      {general.map((g) =>
        g.kind === 'navigate' ? (
          <Link key={g.id} href={g.href} className="scc-sugg">
            {g.label} <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        ) : (
          <button
            key={g.id}
            type="button"
            className="scc-sugg"
            onClick={() =>
              g.kind === 'council' ? c.askCouncil(g.capability, g.params, g.label) : c.ask(g.query)
            }
          >
            {g.label}
            {g.kind === 'council' ? <span className="scc-sugg-tag">Council records</span> : null}
          </button>
        ),
      )}
    </div>
  );
}

export default SuggestedQuestions;

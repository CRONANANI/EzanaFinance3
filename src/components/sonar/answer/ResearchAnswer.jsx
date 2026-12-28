'use client';

/**
 * A company, market, policy or council answer in the widget and its sidebar (Dec 27 2026).
 * The layout follows what the question asked and what came back (researchDashboard): a figure or
 * chart appears only when the run returned it, and a short explanation stays text.
 */
import {
  AnswerComponent,
  AnswerHead,
  Disclosure,
  Findings,
  Insight,
  ResearchActions,
  StateNote,
} from './AnswerParts';
import { researchDashboard } from '@/lib/sonar/presentation/answer-dashboard';

const text = (l) =>
  typeof l === 'string' ? l : [l?.measure, l?.reason].filter(Boolean).join(': ');

export function ResearchAnswer({ v, level = null, running = false, onAsk = null }) {
  const d = researchDashboard(v, { level });
  const limits = (v.limitations || []).map(text).filter(Boolean);
  const methods = (v.metrics || []).filter((m) => m.method);
  const about = v.citations.length || limits.length || methods.length;
  return (
    <div className="sda">
      <AnswerHead
        category={running ? `${d.category}, in progress` : d.category}
        nature={v.hypothetical ? 'Hypothetical, no trade made' : null}
        title={d.title}
      >
        {v.degraded ? (
          <StateNote>
            The written analysis was not available for this run. These are the records it found.
          </StateNote>
        ) : null}
        {d.lead ? <p className={d.plain ? undefined : 'sda-lead'}>{d.lead}</p> : null}
        {v.qualification ? <p className="sda-note">{v.qualification}</p> : null}
      </AnswerHead>

      {d.primary || d.kpis ? (
        <div className={d.primary && d.kpis ? 'sda-top' : 'sda-stack'}>
          {d.primary ? <AnswerComponent c={d.primary} /> : null}
          {d.kpis ? <AnswerComponent c={d.kpis} explain={d.explain} /> : null}
        </div>
      ) : null}
      {v.unavailable ? <StateNote>{v.unavailable}</StateNote> : null}
      {d.beside ? <StateNote>{d.beside}</StateNote> : null}
      {d.secondary.map((c) => (
        <AnswerComponent key={c.id} c={c} />
      ))}
      {d.library.length ? (
        <AnswerComponent c={{ id: 'library', type: 'visual', visuals: d.library }} />
      ) : null}
      <Findings items={d.findings} />
      {d.insight ? <Insight>{d.insight}</Insight> : null}
      {running ? null : <ResearchActions actions={d.actions} onAsk={onAsk} />}

      {about && !running ? (
        <Disclosure
          title={
            v.citations.length
              ? `Sources (${v.citations.length}), method and limitations`
              : undefined
          }
        >
          {limits.length ? (
            <div>
              <h5>Limitations</h5>
              <ul>
                {limits.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {methods.length ? (
            <div>
              <h5>How the figures were calculated</h5>
              <ul>
                {methods.map((m) => (
                  <li key={m.id}>
                    <b>{m.label}</b>: {m.method}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {v.citations.length ? (
            <div>
              <h5>Sources</h5>
              <ul>
                {v.citations.map((s) => (
                  <li key={s.id || s.title}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Disclosure>
      ) : null}
    </div>
  );
}

export default ResearchAnswer;

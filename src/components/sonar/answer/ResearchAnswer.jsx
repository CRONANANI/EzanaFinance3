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

const FINDINGS_TITLE = { under: 'What else the research found', definition: 'What to know' };

/* `under`: the answer follows the price-move card, which already has the heading and the first
   part of the question, so only the rest is drawn. */
export function ResearchAnswer({ v, level = null, running = false, onAsk = null, under = false }) {
  const d = researchDashboard(v, { level });
  const limits = (v.limitations || []).map(text).filter(Boolean);
  const methods = (v.metrics || []).filter((m) => m.method);
  const about =
    v.citations.length || limits.length || methods.length || d.notDrawn.length || v.fromHistory;
  /* The implication shown as the insight is not repeated beside its finding. */
  const findings = d.findings.map((f) =>
    f.implication && f.implication === d.insight ? { ...f, implication: null } : f,
  );
  return (
    <div className="sda">
      {under ? null : (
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
      )}

      {d.primary || d.kpis ? (
        <div className={d.primary && d.kpis ? 'sda-top' : 'sda-stack'}>
          {d.primary && !d.kpisFirst ? <AnswerComponent c={d.primary} /> : null}
          {d.kpis ? <AnswerComponent c={d.kpis} explain={d.explain} /> : null}
          {d.primary && d.kpisFirst ? <AnswerComponent c={d.primary} /> : null}
        </div>
      ) : null}
      {v.unavailable ? <StateNote>{v.unavailable}</StateNote> : null}
      {d.beside.map((t) => (
        <StateNote key={t}>{t}</StateNote>
      ))}
      {d.secondary.map((c) => (
        <AnswerComponent key={c.id} c={c} />
      ))}
      {d.library.length ? (
        <AnswerComponent c={{ id: 'library', type: 'visual', visuals: d.library }} />
      ) : null}
      <Findings items={findings} title={FINDINGS_TITLE[under ? 'under' : v.method]} />
      {d.insight ? <Insight>{d.insight}</Insight> : null}
      {d.analysis.length && !running ? (
        <Disclosure title="More detail" icon="bi-text-paragraph">
          {d.analysis.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </Disclosure>
      ) : null}
      {running ? null : <ResearchActions actions={d.actions} onAsk={onAsk} />}

      {about && !running ? (
        <Disclosure
          title={
            v.citations.length
              ? `Methodology, limitations and sources (${v.citations.length})`
              : 'Methodology and limitations'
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
          {d.notDrawn.length ? (
            <div>
              <h5>Also read, not charted here</h5>
              <p>{`${d.notDrawn.join(', ')}. The full Sonar page keeps the whole run.`}</p>
            </div>
          ) : null}
          {v.fromHistory ? (
            <p>
              Charts are not stored with a past answer. Ask again to draw them from current data.
            </p>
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

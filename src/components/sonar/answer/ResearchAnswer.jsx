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
  MainFigure,
  ResearchActions,
  StateNote,
} from './AnswerParts';
import { researchDashboard } from '@/lib/sonar/presentation/answer-dashboard';
import { distinctLines, distinctSources } from '@/lib/sonar/presentation/emphasis';

const text = (l) =>
  typeof l === 'string' ? l : [l?.measure, l?.reason].filter(Boolean).join(': ');

const savedOn = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
/** A figure's definition, what it is a share of, its source and its limit (finance/figure-contract.js). */
const measureText = (m) =>
  [
    `${m.definition}${m.numerator && m.denominator ? ` (${m.numerator} over ${m.denominator})` : ''}`,
    m.source,
    m.limitation?.replace(/\.$/, ''),
  ]
    .filter(Boolean)
    .join('. ') + '.';

/* An answer made of several methods: what leads it, what stays in view in a narrow answer, and the heading the
   rest opens under. The page shows all of it. */
const WHOLE = [
  {
    is: /^valuation_/,
    leads: ['valuation_range'],
    keeps: [],
    title: 'The cases, peers and what the price needs',
  },
  {
    is: /^shock_/,
    leads: ['shock_price', 'shock_lines', 'shock_commodities', 'shock_correlation', 'shock_older'],
    keeps: ['shock_price', 'shock_lines'],
    title: 'Every case, how markets move together, and what was behind them',
  },
];

const FINDINGS_TITLE = { under: 'What else the research found', definition: 'What to know' };

/* `under`: the answer follows the price-move card, which already has the heading and the first
   part of the question, so only the rest is drawn. */
export function ResearchAnswer({ v, level = null, running = false, onAsk = null, under = false }) {
  const d = researchDashboard(v, { level });
  const limits = distinctLines((v.limitations || []).map(text).filter(Boolean));
  const cited = distinctSources(v.citations);
  const whole = WHOLE.find((w) => w.leads.includes(d.primary?.id));
  const isModel = (c) =>
    Boolean(whole) &&
    !whole.keeps.includes(c.id) &&
    (whole.is.test(c.id) || c.id === 'forward_assumptions');
  const models = d.secondary.filter(isModel);
  const rest = d.secondary.filter((c) => !isModel(c));
  /* The narrow answer keeps what carries it. What only adds to it opens on request, and the page shows it all. */
  const extra = rest.filter((c) => c.tier === 'supplementary');
  const shown = rest.filter((c) => c.tier !== 'supplementary');
  const methods = (v.metrics || []).filter((m) => m.method);
  const measures = [d.primary, d.kpis, ...d.secondary]
    .map((c) => c?.meta && { ...c.meta, title: c.title || c.meta.definition })
    .filter(Boolean);
  const about =
    measures.length ||
    cited.length ||
    limits.length ||
    methods.length ||
    d.notDrawn.length ||
    v.fromHistory;
  /* The implication shown as the insight is not repeated beside its finding. */
  const findings = d.findings.map((f) =>
    f.implication && f.implication === d.insight ? { ...f, implication: null } : f,
  );
  return (
    <div className="sda">
      {under ? null : (
        <AnswerHead
          category={running ? `${d.category}, in progress` : d.category}
          nature={v.hypothetical ? 'Hypothetical, no trade made' : d.nature}
          title={d.title}
        >
          {v.degraded ? (
            <StateNote>
              The written analysis was not available for this run. These are the records it found.
            </StateNote>
          ) : null}
          {d.lead ? <p className={d.plain ? undefined : 'sda-lead'}>{d.lead}</p> : null}
          {v.stored ? (
            <p className="sda-note">
              {`Saved answer, as it was on ${savedOn(v.stored.asOf)}. Figures are not updated.`}{' '}
              {onAsk && v.question ? (
                <button
                  type="button"
                  data-native-button
                  className="sda-refresh"
                  onClick={() => onAsk(v.question)}
                >
                  <i className="bi bi-arrow-repeat" aria-hidden="true" /> Refresh with current data
                </button>
              ) : null}
            </p>
          ) : null}
          {v.withheld?.length ? (
            <StateNote>
              {`Your plan does not include ${v.withheld.join(' or ')} now, so what rested on it is not shown.`}
            </StateNote>
          ) : null}
          {v.qualification ? <p className="sda-note">{v.qualification}</p> : null}
        </AnswerHead>
      )}

      {/* The figure that answers it, the chart that shows it, then the figures beside it. */}
      {d.primary || d.kpis ? (
        <div className={d.primary && d.kpis ? 'sda-top' : 'sda-stack'}>
          <div className="sda-lede">
            {under ? null : <MainFigure m={d.main} />}
            {d.kpisFirst && d.kpis ? (
              <AnswerComponent c={d.kpis} explain={d.explain} without={under ? null : d.main?.id} />
            ) : null}
            {d.primary ? <AnswerComponent c={d.primary} /> : null}
          </div>
          {d.kpis && !d.kpisFirst ? (
            <AnswerComponent c={d.kpis} explain={d.explain} without={under ? null : d.main?.id} />
          ) : null}
        </div>
      ) : null}
      {v.unavailable ? <StateNote>{v.unavailable}</StateNote> : null}
      {d.beside.map((t) => (
        <StateNote key={t}>{t}</StateNote>
      ))}
      {shown.map((c) => (
        <AnswerComponent key={c.id} c={c} />
      ))}
      {d.library.length ? (
        <AnswerComponent c={{ id: 'library', type: 'visual', visuals: d.library }} />
      ) : null}
      <Findings items={findings} title={FINDINGS_TITLE[under ? 'under' : v.method]} />
      {d.insight ? <Insight>{d.insight}</Insight> : null}
      {models.length ? (
        <Disclosure title={whole.title} icon="bi-table">
          {models.map((c) => (
            <AnswerComponent key={c.id} c={c} />
          ))}
        </Disclosure>
      ) : null}
      {extra.length ? (
        <Disclosure title="Related figures" icon="bi-bar-chart">
          {extra.map((c) => (
            <AnswerComponent key={c.id} c={c} />
          ))}
        </Disclosure>
      ) : null}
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
            cited.length
              ? `Methodology, limitations and sources (${cited.length})`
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
          {measures.length ? (
            <div>
              <h5>What each figure measures</h5>
              <ul>
                {measures.map((m) => (
                  <li key={m.id}>
                    <b>{m.title}</b>: {measureText(m)}
                  </li>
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
          {v.fromHistory && !v.stored ? (
            <p>
              Charts are not stored with a past answer. Ask again to draw them from current data.
            </p>
          ) : null}
          {cited.length ? (
            <div>
              <h5>Sources</h5>
              <ul>
                {cited.map((s) => (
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

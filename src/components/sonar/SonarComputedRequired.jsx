'use client';

/**
 * SonarComputedRequired (P0, Nov 30 2026): the honest state a Quick answer shows for a
 * question that is a calculation (a screen, a company comparison, a government-dependence
 * read). It names what the question needs, the conditions the screen would evaluate (and
 * how each is read), and offers the run that computes it. Nothing is written from retrieved
 * passages and nothing was spent. The contract comes from lib/sonar/answer-contract.js.
 *
 * contract   { capability, screen: { universeLabel, conditions, unsupported }, readingNotes, normalized }
 * onRun()    runs the question as standard research, where the Composer executes it
 * onRephrase(q)  asks the normalized wording instead (shown only when the wording changed)
 */
import './sonar-computed-required.css';

const RESOLUTION = {
  exact: 'Computed exactly',
  proxy: 'Computed by a stated proxy',
};

export default function SonarComputedRequired({ contract, onRun, onRephrase, running = false }) {
  if (!contract) return null;
  const screen = contract.screen || null;
  const isScreen = contract.capability === 'financial-screen';
  return (
    <section className="scq" role="status" aria-label="This question needs a calculation">
      <p className="scq-kicker">{isScreen ? 'Screen required' : 'Calculation required'}</p>
      <h3 className="scq-title">
        {isScreen
          ? 'This question is a screen over filed figures, so it is answered by running it.'
          : 'This question is a calculation over Ezana datasets, so it is answered by running it.'}
      </h3>
      <p className="scq-body">
        A Quick answer writes from retrieved passages and cannot evaluate these conditions company
        by company. No answer was written and nothing was spent.
      </p>
      {screen ? (
        <dl className="scq-plan">
          {screen.universeLabel ? (
            <>
              <dt>Universe</dt>
              <dd>{screen.universeLabel}</dd>
            </>
          ) : null}
          {(screen.conditions || []).map((c) => (
            <div key={c.id} className="scq-cond">
              <dt>{c.label}</dt>
              <dd>
                {RESOLUTION[c.resolution] || 'Computed'}
                {c.note ? <span className="scq-note"> {c.note}</span> : null}
              </dd>
            </div>
          ))}
          {(screen.unsupported || []).map((u) => (
            <div key={u} className="scq-cond is-off">
              <dt>{u}</dt>
              <dd>Not evaluated: no dataset holds it.</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {contract.readingNotes?.length ? (
        <ul className="scq-notes">
          {contract.readingNotes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      <div className="scq-actions">
        {typeof onRun === 'function' ? (
          <button type="button" className="scq-run" onClick={onRun} disabled={running}>
            <i className="bi bi-play-fill" aria-hidden="true" />
            {isScreen ? 'Run the screen as research' : 'Run it as research'}
          </button>
        ) : null}
        {contract.normalized && typeof onRephrase === 'function' ? (
          <button type="button" className="scq-alt" onClick={() => onRephrase(contract.normalized)}>
            Ask it as: {contract.normalized}
          </button>
        ) : null}
      </div>
    </section>
  );
}

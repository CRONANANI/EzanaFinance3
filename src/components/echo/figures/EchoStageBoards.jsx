'use client';

import { useState } from 'react';
import { EchoFigureShell } from './EchoFigureShell';
import { echoInk } from '@/lib/echo/ink';

/**
 * Stage boards: one block per subject, each a line of the same stages with the current one
 * filled and named. All blocks have equal weight, so they share one grid: title, stages,
 * the chosen stage's record, two figures, one line of summary, each on the same row as its
 * neighbour's. The record is open on the current stage, so opening another never changes how
 * many rows a board has.
 *
 * boards: [{ id, title, color, currentIndex, stages: [{ label, sub, note }],
 *            stats: [{ value, label, source }], summary }]
 */
export function EchoStageBoards({
  figureLabel,
  kicker,
  hint,
  description,
  method,
  source,
  boards = [],
}) {
  const [open, setOpen] = useState({}); // board id -> stage index; the current stage if unset

  return (
    <EchoFigureShell
      figureLabel={figureLabel}
      /* Published kickers name the old filled cell; the mark is a dot now. */
      kicker={kicker?.replace(/filled cell/i, (m) =>
        m === 'FILLED CELL' ? 'FILLED DOT' : 'filled dot',
      )}
      hint={hint}
      description={description}
      method={method}
      source={source}
    >
      <div className="echo-boards">
        {boards.map((b) => {
          const shown = open[b.id] ?? b.currentIndex;
          const stage = b.stages[shown];
          return (
            <section key={b.id} className="echo-board" aria-label={b.title}>
              <h5 className="echo-board-title">{b.title}</h5>
              <ol
                className="echo-board-stages"
                style={{
                  '--echo-board-n': b.stages.length,
                  '--echo-board-ink': echoInk(b.color, 70),
                }}
              >
                {b.stages.map((s, i) => {
                  const cur = i === b.currentIndex;
                  return (
                    <li
                      key={s.label}
                      className={cur ? 'is-current' : i < b.currentIndex ? 'is-done' : undefined}
                    >
                      <button
                        type="button"
                        data-native-button
                        className="echo-board-stage"
                        aria-pressed={shown === i}
                        aria-current={cur ? 'step' : undefined}
                        onClick={() => setOpen((o) => ({ ...o, [b.id]: i }))}
                      >
                        <span className="echo-board-dot" aria-hidden="true" />
                        <span className="echo-board-label">{s.label}</span>
                        <span className="echo-board-sub">{s.sub}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <p className="echo-board-note" aria-live="polite">
                <strong>
                  {stage.label}
                  {shown === b.currentIndex ? ' (now)' : ''}
                </strong>{' '}
                {stage.note}
              </p>
              <dl className="echo-board-stats">
                {(b.stats || []).map((st) => (
                  <div key={st.label}>
                    <dt>{st.label}</dt>
                    <dd>{st.value}</dd>
                    {st.source ? <dd className="echo-board-stat-source">{st.source}</dd> : null}
                  </div>
                ))}
              </dl>
              {b.summary ? <p className="echo-board-summary">{b.summary}</p> : null}
            </section>
          );
        })}
      </div>
    </EchoFigureShell>
  );
}

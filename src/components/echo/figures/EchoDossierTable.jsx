'use client';

import { useId, useState } from 'react';
import { EchoFigureShell } from './EchoFigureShell';
import { EchoDossierPanel } from './EchoDossierPanel';

/**
 * Table with dossiers, for values that cannot share an axis. The row already shows the role,
 * value and risk, so the panel holds only the records, and opens under its own row: under the
 * whole table it could land several screens from the button.
 */
export function EchoDossierTable({
  figureLabel,
  kicker,
  hint,
  description,
  method,
  source,
  headers,
  rows = [],
}) {
  const id = `echo-dossier-${useId().replace(/:/g, '')}`;
  const [open, setOpen] = useState(null);
  const h = (headers || ['Power', 'What it is on the board', 'Anchor metric', 'Key risk']).slice(
    0,
    4,
  );

  return (
    <EchoFigureShell
      figureLabel={figureLabel}
      kicker={kicker}
      hint={hint}
      description={description}
      method={method}
      source={source}
    >
      <div className="echo-fig-dossier">
        <div className="echo-fig-dossier-row echo-fig-dossier-head" aria-hidden>
          {h.map((x, i) => (
            <span key={i}>{x}</span>
          ))}
          <span />
        </div>
        {rows.map((r, i) => {
          const on = open === i;
          return (
            <div key={`${r.name}-${i}`} className="echo-fig-dossier-row">
              <div>
                <span className="echo-fig-dossier-name">{r.name}</span>
                {r.tag && <span className="echo-fig-dossier-ticker">{r.tag}</span>}
              </div>
              {[r.role, r.anchor, r.keyRisk].map((cell, k) => (
                <div key={k} className="echo-fig-dossier-cell">
                  <span className="echo-fig-dossier-cellhead">{h[k + 1]}</span>
                  {cell}
                </div>
              ))}
              <div>
                {r.dossier?.length ? (
                  <button
                    type="button"
                    data-native-button
                    className="echo-dossier-btn"
                    aria-expanded={on}
                    aria-controls={on ? `${id}-${i}` : undefined}
                    aria-label={`Dossier: ${r.name}`}
                    onClick={() => setOpen(on ? null : i)}
                  >
                    Dossier
                  </button>
                ) : null}
              </div>
              {on ? <EchoDossierPanel id={`${id}-${i}`} row={r} summary={false} /> : null}
            </div>
          );
        })}
      </div>
    </EchoFigureShell>
  );
}

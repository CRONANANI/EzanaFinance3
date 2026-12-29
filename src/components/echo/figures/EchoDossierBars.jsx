'use client';

import { useId, useState } from 'react';
import { EchoFigureShell } from './EchoFigureShell';
import { EchoDossierPanel } from './EchoDossierPanel';

/** Up to this many entities stand side by side; more become compact rows on the same scale. */
const UPRIGHT_MAX = 10;

/**
 * Bar chart with dossiers: the reference for comparing entities that each need explaining.
 * Upright bars on one baseline from zero, the value above each bar, the full name and a
 * Dossier button below it. One region under the whole chart shows the chosen dossier; choosing
 * another replaces it, and the bars never move. The first is open to begin with, so the page
 * does not shift on the first click and nothing the figure knows is hidden.
 *
 * In a narrow column, or past UPRIGHT_MAX entities, the same list lies down as rows. No bar is
 * dropped and nothing scrolls sideways.
 *
 * rows: [{ name, tag, role, anchor, anchorValue, keyRisk, dossier: [{ label, text }] }]
 */
export function EchoDossierBars({
  figureLabel,
  kicker,
  hint,
  description,
  method,
  source,
  rows = [],
  headers,
}) {
  const id = `echo-dossier-${useId().replace(/:/g, '')}`;
  const [open, setOpen] = useState(0);
  const max = Math.max(1e-9, ...rows.map((r) => Number(r.anchorValue) || 0));
  const metric = headers?.[2] || 'Value';
  const picked = open == null ? null : rows[open];
  const lying = rows.length > UPRIGHT_MAX;
  const width = rows.length <= 5 ? 's' : rows.length <= 8 ? 'm' : 'l';

  return (
    <EchoFigureShell
      figureLabel={figureLabel}
      kicker={kicker}
      hint={hint}
      description={description}
      method={method}
      source={source}
      detail={
        picked ? (
          <div aria-live="polite">
            <EchoDossierPanel
              id={id}
              row={picked}
              metric={metric}
              riskLabel={headers?.[3] || 'Key risk'}
              onClose={() => setOpen(null)}
            />
          </div>
        ) : null
      }
    >
      <div className="echo-bars">
        <ul
          className={`echo-bars__list echo-bars__list--${lying ? 'rows' : width}`}
          style={{ '--echo-bars-n': rows.length }}
          aria-label={metric}
        >
          {rows.map((r, i) => {
            const on = open === i;
            return (
              <li key={`${r.name}-${i}`} className={`echo-bars__item${on ? ' is-open' : ''}`}>
                <div
                  className="echo-bars__plot"
                  style={{ '--echo-bar': Math.max(0, Number(r.anchorValue) || 0) / max }}
                >
                  <span className="echo-bars__value">{r.anchor}</span>
                  <span className="echo-bars__bar" aria-hidden="true" />
                </div>
                <span className="echo-bars__name">{r.name}</span>
                <button
                  type="button"
                  data-native-button
                  className="echo-dossier-btn"
                  aria-expanded={on}
                  aria-controls={on ? id : undefined}
                  aria-label={`Dossier: ${r.name}`}
                  onClick={() => setOpen(on ? null : i)}
                >
                  Dossier
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </EchoFigureShell>
  );
}

export default EchoDossierBars;

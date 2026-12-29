'use client';

import { Fragment } from 'react';
import { EchoFigureShell } from './EchoFigureShell';

/**
 * Scenarios (redrawn Dec 28 2026). Each one is a row of its own: its name and reading on top at
 * full width, then its steps and its outcome in equal columns that share one top line, with the
 * signs centred in the gaps between them. On a narrow column the same parts stack, and the
 * signs sit between them. Everything wraps inside its own column.
 */
export function EchoScenarioChain({
  figureLabel,
  kicker,
  hint,
  source,
  scenarios = [],
  killSwitch,
}) {
  return (
    <EchoFigureShell figureLabel={figureLabel} kicker={kicker} hint={hint} source={source}>
      <ol className="echo-scn">
        {scenarios.map((s) => {
          const steps = s.steps || [];
          return (
            <li key={s.id || s.label} className={`echo-scn__item echo-scn--${s.tone || 'alt'}`}>
              <div className="echo-scn__head">
                <span className="echo-scn__label">{s.label}</span>
                {s.range ? <strong className="echo-scn__range">{s.range}</strong> : null}
              </div>
              <div className="echo-scn__flow" data-steps={steps.length}>
                {steps.map((st, i) => (
                  <Fragment key={st.label}>
                    {i > 0 ? <Sign text="×" says="and" /> : null}
                    <div className="echo-scn__step">
                      <strong>{st.label}</strong>
                      {st.sub ? <span>{st.sub}</span> : null}
                    </div>
                  </Fragment>
                ))}
                <Sign text="→" says="leads to" />
                <div className="echo-scn__step echo-scn__result">
                  <strong>{s.result?.value}</strong>
                  {s.result?.sub ? <span>{s.result.sub}</span> : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {killSwitch ? (
        <p className="echo-scn__kill">
          <strong>Kill switch</strong>
          {killSwitch}
        </p>
      ) : null}
    </EchoFigureShell>
  );
}

function Sign({ text, says }) {
  return (
    <span className="echo-scn__sign">
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{says}</span>
    </span>
  );
}

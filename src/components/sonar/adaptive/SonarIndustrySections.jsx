'use client';

/**
 * Industry supply-chain sections (Dec 13 2026) for SonarAdaptiveReport: the bottleneck
 * assessment, the supply chain stage diagram and the gross margin sensitivity model. The
 * data comes from lib/sonar/adaptive/industry-supply.js; the margin arithmetic is its
 * `marginModel` (industry-margin.js), so this file computes nothing of its own. Styles: sonar-adaptive.css (sind-).
 */
import { useId, useMemo, useState } from 'react';
import { marginModel } from '@/lib/sonar/adaptive/industry-margin';

function Head({ title, note, children }) {
  return (
    <div className="sxb-section-top">
      <h2 className="sxb-section-title">{title}</h2>
      {note ? <p className="sxb-section-note">{note}</p> : null}
      {children}
    </div>
  );
}

const DIRECTION_ICON = {
  Rising: 'bi-arrow-up-right',
  Easing: 'bi-arrow-down-right',
  Stable: 'bi-arrow-right',
  Unclear: 'bi-dash',
};

/** F. Each constraint with its assessed severity (a word, never a score), direction, stage,
    the evidence and how it reaches the financials. */
export function BottleneckAssessment({ s, sources, Cites }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <Head title={s.title} note={s.note} />
      <ul className="sind-bn">
        {s.rows.map((r, i) => {
          const isOpen = open === i;
          const id = `sind-bn-${i}`;
          return (
            <li key={`${r.constraint}-${i}`} className="sind-bn-row">
              <button
                type="button"
                className="sind-bn-head"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() => setOpen(isOpen ? null : i)}
              >
                <span className="sind-bn-name">{r.constraint}</span>
                {r.stage ? <span className="sind-bn-stage">{r.stage}</span> : null}
                <span className="sind-bn-dir" title={`Direction: ${r.direction}`}>
                  <i
                    className={`bi ${DIRECTION_ICON[r.direction] || 'bi-dash'}`}
                    aria-hidden="true"
                  />
                  <span className="sxb-sr">Direction: </span>
                  {r.direction}
                </span>
                <span className={`sind-sev sind-sev--${r.tone}`}>
                  <span className="sxb-sr">Assessed severity: </span>
                  {r.severity || 'Not rated'}
                </span>
                <i
                  className={`bi bi-chevron-${isOpen ? 'up' : 'down'} sind-bn-caret`}
                  aria-hidden="true"
                />
              </button>
              <div id={id} className="sind-bn-body" hidden={!isOpen}>
                <p>
                  {r.evidence}
                  <Cites ids={r.cites} sources={sources} />
                  {r.interpretation ? (
                    <span className="sxb-finding-note"> Analyst interpretation, not sourced</span>
                  ) : null}
                </p>
                {r.transmission ? (
                  <p className="sind-bn-fin">
                    <span>Financial transmission</span>
                    {r.transmission}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** G. The stages in the order goods move, with the constraints the research tied to each. */
export function SupplyChainFlow({ s }) {
  return (
    <>
      <Head title={s.title} note={s.note} />
      <ol className="sind-flow" aria-label="Supply chain stages, in order">
        {s.stages.map((st, i) => (
          <li key={st.key} className={`sind-stage${st.constraints.length ? ' is-pressed' : ''}`}>
            <span className="sind-stage-head">
              <i className={`bi ${st.icon || 'bi-circle'}`} aria-hidden="true" />
              <span className="sind-stage-name">{st.label}</span>
            </span>
            {st.constraints.length ? (
              <ul className="sind-stage-tags" aria-label={`Constraints at ${st.label}`}>
                {st.constraints.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <span className="sind-stage-none">No constraint placed</span>
            )}
            {i < s.stages.length - 1 ? (
              <i className="bi bi-arrow-right sind-stage-arrow" aria-hidden="true" />
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}

const FIELDS = [
  {
    key: 'grossMargin',
    label: 'Starting gross margin',
    unit: '% of revenue',
    min: 5,
    max: 90,
    step: 1,
  },
  { key: 'materialShare', label: 'Materials', unit: '% of COGS', min: 0, max: 100, step: 1 },
  {
    key: 'freightShare',
    label: 'Freight and logistics',
    unit: '% of COGS',
    min: 0,
    max: 50,
    step: 1,
  },
  { key: 'importShare', label: 'Imported', unit: '% of COGS', min: 0, max: 100, step: 1 },
  {
    key: 'materialChange',
    label: 'Change in material costs',
    unit: '%',
    min: -50,
    max: 100,
    step: 1,
  },
  {
    key: 'freightChange',
    label: 'Change in freight costs',
    unit: '%',
    min: -50,
    max: 200,
    step: 1,
  },
  { key: 'tariffChange', label: 'Change in tariff rate', unit: 'pp', min: -25, max: 100, step: 1 },
  { key: 'passThrough', label: 'Recovered through prices', unit: '%', min: 0, max: 100, step: 5 },
];

/** I. Gross margin sensitivity: the reader's assumptions, deterministic arithmetic. */
export function MarginModel({ s }) {
  const base = useId();
  const [a, setA] = useState(s.defaults);
  const out = useMemo(() => marginModel(a), [a]);
  const set = (k, v) => setA((cur) => ({ ...cur, [k]: v }));
  const sign = (v) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(1)}`;
  return (
    <>
      <Head title={s.title} note={s.note}>
        <button type="button" className="sind-reset" onClick={() => setA(s.defaults)}>
          Reset assumptions
        </button>
      </Head>
      <div className="sind-mm">
        <fieldset className="sind-mm-inputs">
          <legend className="sxb-sr">Hypothetical assumptions</legend>
          {FIELDS.map((f) => (
            <div key={f.key} className="sind-mm-field">
              <label htmlFor={`${base}-${f.key}`}>
                {f.label} <span>{f.unit}</span>
              </label>
              <div className="sind-mm-control">
                <input
                  id={`${base}-${f.key}`}
                  type="range"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={a[f.key]}
                  onChange={(e) => set(f.key, Number(e.target.value))}
                />
                <output htmlFor={`${base}-${f.key}`}>{a[f.key]}</output>
              </div>
            </div>
          ))}
        </fieldset>
        <div className="sind-mm-out" aria-live="polite">
          <p className="sind-mm-label">Hypothetical gross margin</p>
          <p className="sind-mm-value">
            {out.after.toFixed(1)}%
            <span className={out.changePp < 0 ? 'is-down' : out.changePp > 0 ? 'is-up' : ''}>
              {sign(out.changePp)} pp
            </span>
          </p>
          <dl className="sind-mm-detail">
            <div>
              <dt>Starting margin</dt>
              <dd>{out.before.toFixed(1)}%</dd>
            </div>
            <div>
              <dt>Added cost</dt>
              <dd>{out.addedCost.toFixed(2)} per 100 of revenue</dd>
            </div>
            <div>
              <dt>Recovered in price</dt>
              <dd>{out.recovered.toFixed(2)} per 100 of revenue</dd>
            </div>
          </dl>
          <p className="sind-mm-method">
            Added cost = COGS × (materials share × change + freight share × change + imported share
            × tariff change). Revenue rises by the recovered part. Not a forecast.
          </p>
        </div>
      </div>
    </>
  );
}

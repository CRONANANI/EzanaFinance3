'use client';

/**
 * ModellingWorkbench (Sonar 6.6): the deterministic financial model behind a deep valuation
 * answer, organised around the question (model.modelling.plan.focus sets the order).
 *
 *   Summary      enterprise value, the bridge to equity, value per share and the market
 *                comparison, each withheld with its reason when an input is missing
 *   Assumptions  every assumption with its origin; editable controls that recompute the
 *                model in the browser (no network request, no model call)
 *   Scenarios    bear, base and bull with the assumptions each one uses
 *   Sensitivity  WACC x terminal growth (or exit multiple x EBITDA), growth x margin and
 *                capex x margin: every cell a full recalculation, the base cell marked
 *   Drivers      what moves the value between two assumption sets, with interactions
 *   Comparables  multiples with numerator and denominator, NM and excluded peers, implied values
 *   Performance  margins, returns and leverage, with the deterministic findings
 *   Integrity    status, issues, lineage, applicability and the reproducible snapshot id
 *
 * Data: lib/sonar/finmodel (adapter.buildModelling). Styles: valuation.css (vsn-).
 */
import { createContext, useCallback, useContext, useId, useMemo, useState } from 'react';
import { LINEAGE, STATUS_LABEL, recalculate, valueOf } from '@/lib/sonar/finmodel';
import './valuation.css';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const money = (v, ccy = 'USD') => {
  if (!num(v)) return 'n/a';
  const a = Math.abs(v);
  const [d, s] = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : [1, ''];
  const sym = ccy === 'USD' ? '$' : `${ccy} `;
  return `${v < 0 ? '−' : ''}${sym}${(a / d).toFixed(d === 1 ? 2 : 1)}${s}`;
};
const pct = (v, d = 1) => (num(v) ? `${(v * 100).toFixed(d)}%` : 'n/a');
const signedPct = (v, d = 1) =>
  num(v) ? `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(d)}%` : 'n/a';
const two = (v) =>
  v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const per = (v, ccy) =>
  num(v) ? (ccy === 'USD' ? `${v < 0 ? '−' : ''}$${two(Math.abs(v))}` : `${two(v)} ${ccy}`) : 'n/a';
const count = (v) =>
  !num(v)
    ? 'n/a'
    : v >= 1e9
      ? `${(v / 1e9).toFixed(2)}B`
      : v >= 1e6
        ? `${(v / 1e6).toFixed(1)}M`
        : v.toLocaleString('en-US');
const xx = (v) => (num(v) ? `${v.toFixed(1)}x` : 'n/a');

const SOURCE_LABEL = {
  source_observed: 'Reported or market',
  user_provided: 'Your input',
  documented_default: 'Default convention',
  derived_method: 'Derived',
  illustrative_scenario: 'Illustrative scenario',
  model_assumption: 'Model assumption',
};
const KIND_LABEL = {
  [LINEAGE.REPORTED]: 'Reported fact',
  [LINEAGE.DERIVED]: 'Derived metric',
  [LINEAGE.ASSUMPTION]: 'Model assumption',
  [LINEAGE.SCENARIO]: 'Scenario assumption',
  [LINEAGE.OUTPUT]: 'Model output',
  [LINEAGE.MARKET]: 'Market observation',
};

function Block({ id, title, icon, children }) {
  return (
    <section className="vsn-card is-wide vsn-mw-block" aria-labelledby={id}>
      <h3 id={id} className="vsn-card-title">
        <i className={`bi ${icon}`} aria-hidden="true" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function Issues({ issues }) {
  if (!issues?.length) return null;
  return (
    <ul className="vsn-mw-issues">
      {issues.map((i, k) => (
        <li key={k}>
          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> {i.detail}
        </li>
      ))}
    </ul>
  );
}

function Summary({ res, wacc, ccy, modified }) {
  const id = useId();
  if (!res) return null;
  const withheld = res.bridge?.withheld || [];
  return (
    <Block
      id={id}
      title={modified ? 'Valuation summary (modified assumptions)' : 'Valuation summary'}
      icon="bi-calculator"
    >
      <p className="vsn-mw-status">
        <span className={`vsn-mw-pill is-${res.status}`}>
          {STATUS_LABEL[res.status] || res.status}
        </span>
        <span className="vsn-muted">
          {' '}
          Model output under the assumptions below, not a fact or a forecast.
        </span>
      </p>
      <dl className="vsn-bridge">
        <div>
          <dt>PV of forecast cash flows</dt>
          <dd>{money(res.pvForecast, ccy)}</dd>
        </div>
        <div>
          <dt>PV of terminal value ({pct(res.terminal?.shareOfEv, 0)} of EV)</dt>
          <dd>{money(res.terminal?.pv, ccy)}</dd>
        </div>
        <div className="is-total">
          <dt>Enterprise value</dt>
          <dd>{money(res.enterpriseValue, ccy)}</dd>
        </div>
        {(res.bridge?.components || []).map((c, k) => (
          <div key={k}>
            <dt>
              {c.sign > 0 ? 'Plus' : 'Less'} {c.label.toLowerCase()}
              {c.source ? <span className="vsn-muted"> ({c.source})</span> : null}
            </dt>
            <dd>{money(c.sign * c.value, ccy)}</dd>
          </div>
        ))}
        <div className="is-total">
          <dt>Equity value</dt>
          <dd>{res.equity != null ? money(res.equity, ccy) : 'withheld'}</dd>
        </div>
        <div>
          <dt>Diluted shares{res.shares?.asOf ? ` (${res.shares.asOf})` : ''}</dt>
          <dd>{res.shares ? count(res.shares.diluted) : 'n/a'}</dd>
        </div>
        <div className="is-total">
          <dt>Intrinsic value per share</dt>
          <dd>{res.perShare != null ? per(res.perShare, ccy) : 'withheld'}</dd>
        </div>
        <div>
          <dt>Against the share price</dt>
          <dd>
            {res.market?.verified
              ? `${per(res.market.price, ccy)} (${res.market.asOf}): ${signedPct(res.market.upside)}`
              : 'withheld'}
          </dd>
        </div>
      </dl>
      {res.bridge?.notReported?.length ? (
        <p className="vsn-note">
          Not reported, so not deducted or added: {res.bridge.notReported.join(', ').toLowerCase()}.
        </p>
      ) : null}
      {withheld.length || (res.market && !res.market.verified) ? (
        <ul className="vsn-mw-issues">
          {withheld.map((w, k) => (
            <li key={k}>
              <i className="bi bi-slash-circle" aria-hidden="true" /> {w.detail}
            </li>
          ))}
          {res.market && !res.market.verified ? (
            <li>
              <i className="bi bi-slash-circle" aria-hidden="true" /> Market comparison withheld:{' '}
              {res.market.reasons.join(' ')}
            </li>
          ) : null}
        </ul>
      ) : null}
      <Issues
        issues={(res.issues || []).filter(
          (i) =>
            !withheld.includes(i) &&
            i.code !== 'unverified_price_basis' &&
            !/withheld/.test(i.detail),
        )}
      />
      {wacc?.components ? (
        <details className="vsn-details">
          <summary>How the {pct(wacc.wacc, 2)} discount rate is built</summary>
          <dl className="vsn-assume">
            <div>
              <dt>Risk-free rate</dt>
              <dd>
                {pct(wacc.components.riskFree.value, 2)}{' '}
                <span className="vsn-muted">
                  {wacc.components.riskFree.meaning}, {wacc.components.riskFree.asOf || 'date n/a'}
                </span>
              </dd>
            </div>
            <div>
              <dt>Beta</dt>
              <dd>
                {wacc.components.beta.value.toFixed(2)}{' '}
                <span className="vsn-muted">{wacc.components.beta.note}</span>
              </dd>
            </div>
            <div>
              <dt>Equity risk premium</dt>
              <dd>
                {pct(wacc.components.erp.value, 2)}{' '}
                <span className="vsn-muted">{wacc.components.erp.note}</span>
              </dd>
            </div>
            <div>
              <dt>Cost of equity</dt>
              <dd>{pct(wacc.components.costOfEquity, 2)}</dd>
            </div>
            <div>
              <dt>After-tax cost of debt</dt>
              <dd>{pct(wacc.components.costOfDebtAfterTax, 2)}</dd>
            </div>
            <div>
              <dt>Weights</dt>
              <dd>
                {pct(wacc.components.equityWeight, 0)} equity, {pct(wacc.components.debtWeight, 0)}{' '}
                debt <span className="vsn-muted">(market equity, book debt)</span>
              </dd>
            </div>
          </dl>
        </details>
      ) : null}
    </Block>
  );
}

function Forecast({ res, ccy }) {
  const id = useId();
  if (!res?.years?.length) return null;
  return (
    <Block id={id} title="Forecast model" icon="bi-table">
      <div className="vsn-tablewrap" role="region" aria-label="Forecast cash flows" tabIndex={0}>
        <table className="vsn-table">
          <caption className="vsn-sr">Forecast free cash flow to the firm by year</caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              {[
                'Growth',
                'Revenue',
                'EBIT',
                'Taxes',
                'D&A',
                'Capex',
                'Change in NWC',
                'FCFF',
                'PV',
              ].map((h) => (
                <th key={h} scope="col" className="is-num">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {res.years.map((y) => (
              <tr key={y.year}>
                <th scope="row">{y.year}</th>
                <td className="is-num">{pct(y.growth)}</td>
                <td className="is-num">{money(y.revenue, ccy)}</td>
                <td className="is-num">{money(y.ebit, ccy)}</td>
                <td className="is-num">{money(-y.taxes, ccy)}</td>
                <td className="is-num">{money(y.da, ccy)}</td>
                <td className="is-num">{money(-y.capex, ccy)}</td>
                <td className="is-num">{money(-y.dNwc, ccy)}</td>
                <td className="is-num">{money(y.fcff, ccy)}</td>
                <td className="is-num">{money(y.pv, ccy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">
        Terminal value:{' '}
        {res.terminal.method === 'perpetuity'
          ? `final-year FCFF x (1 + ${pct(res.terminal.growth, 2)}) / (WACC - g)`
          : `final-year ${String(res.terminal.metric).toUpperCase()} x ${xx(res.terminal.multiple)}`}
        {res.terminal.impliedMultiple
          ? `; implied ${res.terminal.impliedMultiple.label} ${xx(res.terminal.impliedMultiple.value)}`
          : ''}
        {num(res.terminal.impliedGrowth)
          ? `; implied perpetual growth ${pct(res.terminal.impliedGrowth, 2)}`
          : ''}
        . Forecast years are model projections, not company guidance.
      </p>
    </Block>
  );
}

const CONTROLS = [
  {
    key: 'growthShift',
    label: 'Revenue growth, every year',
    unit: 'pts',
    step: 0.5,
    min: -10,
    max: 10,
  },
  {
    key: 'marginShift',
    label: 'Operating margin, every year',
    unit: 'pts',
    step: 0.5,
    min: -15,
    max: 15,
  },
  {
    key: 'capexShift',
    label: 'Capex share of revenue, every year',
    unit: 'pts',
    step: 0.5,
    min: -15,
    max: 15,
  },
  { key: 'wacc', label: 'Discount rate (WACC)', unit: '%', step: 0.1, min: 3, max: 20 },
  { key: 'terminalGrowth', label: 'Terminal growth', unit: '%', step: 0.1, min: -2, max: 5 },
];

/* Nov 29 2026: the assumption inputs on their own, shared by the full assumptions card and
   the compact editor card (one set of edits in WorkbenchProvider either way). */
function AssumptionControls({
  id,
  A,
  edits,
  setEdits,
  onReset,
  compact = false,
  only = null,
  legend = 'Change an assumption (recalculated here, nothing is sent anywhere)',
}) {
  return (
    <fieldset className={`vsn-mw-controls${compact ? ' is-compact' : ''}`}>
      <legend>{legend}</legend>
      {CONTROLS.filter((c) => !only || only.includes(c.key)).map((c) => (
        <label key={c.key} className="vsn-mw-control">
          <span>{c.label}</span>
          <input
            type="number"
            inputMode="decimal"
            step={c.step}
            min={c.min}
            max={c.max}
            value={edits[c.key] ?? ''}
            placeholder={
              c.key === 'wacc'
                ? (valueOf(A.wacc) * 100).toFixed(2)
                : c.key === 'terminalGrowth' && A.terminal.method === 'perpetuity'
                  ? (A.terminal.growth * 100).toFixed(2)
                  : '0'
            }
            onChange={(e) =>
              setEdits((p) => ({
                ...p,
                [c.key]: e.target.value === '' ? undefined : Number(e.target.value),
              }))
            }
            aria-describedby={`${id}-${c.key}`}
          />
          <span id={`${id}-${c.key}`} className="vsn-muted">
            {c.unit === 'pts' ? 'percentage points added' : 'percent'}
          </span>
        </label>
      ))}
      <button
        type="button"
        className="vsn-mw-reset"
        onClick={onReset}
        disabled={!Object.values(edits).some((v) => v != null)}
      >
        Reset to the original assumptions
      </button>
    </fieldset>
  );
}

function Assumptions({ spec, edits, setEdits, onReset, wacc }) {
  const id = useId();
  const A = spec.assumptions;
  const rows = [
    ['Revenue growth', A.growth],
    ['Operating margin', A.ebitMargin],
    ['Cash tax rate', A.taxRate],
    ['D&A share of revenue', A.daPct],
    ['Capex share of revenue', A.capexPct],
    ['Working capital share of the revenue change', A.nwcPct],
    ['Discount rate (WACC)', A.wacc],
  ];
  const fmtPath = (v) =>
    Array.isArray(v)
      ? v.every((x) => Math.abs(x - v[0]) < 1e-12)
        ? pct(v[0])
        : v.map((x) => pct(x)).join(' → ')
      : pct(v, 2);
  return (
    <Block id={id} title="Assumptions" icon="bi-sliders">
      <dl className="vsn-assume">
        {rows.map(([label, a]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {fmtPath(valueOf(a))}
              <span className="vsn-src">{SOURCE_LABEL[a?.source] || 'Default convention'}</span>
              {a?.note ? <span className="vsn-muted"> {a.note}</span> : null}
            </dd>
          </div>
        ))}
        {wacc?.components?.erp ? (
          <div>
            <dt>Equity risk premium (inside the WACC)</dt>
            <dd>
              {pct(wacc.components.erp.value, 2)}
              <span className="vsn-src">
                {wacc.components.erp.assumption
                  ? 'Modelling assumption'
                  : SOURCE_LABEL[wacc.components.erp.source]}
              </span>
              {wacc.components.erp.note ? (
                <span className="vsn-muted"> {wacc.components.erp.note}</span>
              ) : null}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Terminal value</dt>
          <dd>
            {A.terminal.method === 'perpetuity'
              ? `Perpetuity growth ${pct(A.terminal.growth, 2)}`
              : `Exit ${xx(A.terminal.multiple)} ${String(A.terminal.metric).toUpperCase()}`}
            <span className="vsn-src">
              {SOURCE_LABEL[A.terminal.source] || 'Default convention'}
            </span>
          </dd>
        </div>
      </dl>
      <AssumptionControls id={id} A={A} edits={edits} setEdits={setEdits} onReset={onReset} />
    </Block>
  );
}

function Scenarios({ list, ccy }) {
  const id = useId();
  if (!list?.length) return null;
  return (
    <Block id={id} title="Scenarios" icon="bi-signpost-split">
      <div className="vsn-tablewrap" role="region" aria-label="Scenarios" tabIndex={0}>
        <table className="vsn-table vsn-mw-scen">
          <caption className="vsn-sr">Bear, base and bull scenarios with their assumptions</caption>
          <thead>
            <tr>
              <th scope="col">Scenario</th>
              <th scope="col" className="is-num">
                Year 1 growth
              </th>
              <th scope="col" className="is-num">
                Margin
              </th>
              <th scope="col" className="is-num">
                Capex, year 1
              </th>
              <th scope="col" className="is-num">
                WACC
              </th>
              <th scope="col" className="is-num">
                Terminal
              </th>
              <th scope="col" className="is-num">
                Enterprise value
              </th>
              <th scope="col" className="is-num">
                Per share
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <th scope="row">
                  {s.label}
                  {s.illustrative ? <span className="vsn-src">Illustrative</span> : null}
                  <span className="vsn-mw-sub">{s.description}</span>
                </th>
                <td className="is-num">{pct(s.assumptions?.growth?.[0])}</td>
                <td className="is-num">{pct(s.assumptions?.ebitMargin?.[0])}</td>
                <td className="is-num">{pct(s.assumptions?.capexPct?.[0])}</td>
                <td className="is-num">{pct(s.assumptions?.wacc, 2)}</td>
                <td className="is-num">
                  {s.assumptions?.terminal?.method === 'perpetuity'
                    ? pct(s.assumptions.terminal.growth, 2)
                    : xx(s.assumptions?.terminal?.multiple)}
                </td>
                <td className="is-num">{money(s.enterpriseValue, ccy)}</td>
                <td className="is-num">{s.perShare != null ? per(s.perShare, ccy) : 'withheld'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">
        Each scenario reruns the whole model with its own assumptions. They are illustrative ranges,
        not forecasts, and carry no probabilities.
      </p>
    </Block>
  );
}

const TABLES = [
  ['waccTerminalGrowth', 'WACC against terminal growth'],
  ['exitMultipleEbitda', 'Exit multiple against final-year EBITDA'],
  ['growthMargin', 'Revenue growth against operating margin'],
  ['capexMargin', 'Capex against operating margin'],
];
const axisFmt = (axis, v) =>
  axis.kind === 'absolute'
    ? axis.key === 'exitMultiple'
      ? xx(v)
      : pct(v, 2)
    : axis.kind === 'scale'
      ? signedPct(v - 1, 0)
      : `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)} pts`;

function Sensitivity({ tables, ccy, preferred }) {
  const id = useId();
  const available = TABLES.filter(([k]) => tables?.[k]);
  const [pick, setPick] = useState(
    available.find(([k]) => k === preferred)?.[0] || available[0]?.[0],
  );
  if (!available.length) return null;
  const t = tables[pick] || tables[available[0][0]];
  return (
    <Block id={id} title="Sensitivity" icon="bi-grid-3x3">
      <div className="vsn-mw-tabs" role="group" aria-label="Sensitivity tables">
        {available.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={pick === k}
            className={`vsn-mw-tab${pick === k ? ' is-on' : ''}`}
            onClick={() => setPick(k)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="vsn-tablewrap" role="region" aria-label={t.row.label} tabIndex={0}>
        <table className="vsn-table vsn-grid">
          <caption className="vsn-sr">
            {t.output === 'perShare' ? 'Value per share' : 'Enterprise value'} by {t.row.label} and{' '}
            {t.col.label}
          </caption>
          <thead>
            <tr>
              <th scope="col">
                {t.row.label} \ {t.col.label}
              </th>
              {t.col.values.map((v, j) => (
                <th key={j} scope="col" className="is-num">
                  {axisFmt(t.col, v)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.cells.map((row, i) => (
              <tr key={i}>
                <th scope="row">{axisFmt(t.row, t.row.values[i])}</th>
                {row.map((c, j) => (
                  <td
                    key={j}
                    className={`is-num${c.base ? ' vsn-mw-base' : ''}`}
                    title={c.reason || undefined}
                  >
                    {c.value == null
                      ? 'n/a'
                      : t.output === 'perShare'
                        ? per(c.value, ccy)
                        : money(c.value, ccy)}
                    {c.base ? <span className="vsn-sr"> (base case)</span> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">{t.note} The outlined cell is the base case.</p>
    </Block>
  );
}

function Waterfall({ a, title, ccy }) {
  if (!a || a.total == null || !a.steps?.length) return null;
  const max = Math.max(...a.steps.map((s) => Math.abs(s.contribution)), 1e-12);
  const f = (v) => (a.output === 'perShare' ? per(v, ccy) : money(v, ccy));
  return (
    <div className="vsn-mw-wf">
      <p className="vsn-grid-title">
        {title}: {f(a.from)} to {f(a.to)} ({a.total >= 0 ? '+' : '−'}
        {f(Math.abs(a.total))})
      </p>
      <ul>
        {a.steps.map((s) => (
          <li key={s.key}>
            <span className="vsn-mw-wf-label">{s.label}</span>
            <span className="vsn-mw-wf-bar" aria-hidden="true">
              <span
                className={s.contribution >= 0 ? 'is-up' : 'is-down'}
                style={{ width: `${(Math.abs(s.contribution) / max) * 100}%` }}
              />
            </span>
            <span className="vsn-mw-wf-val">
              {s.contribution >= 0 ? '+' : '−'}
              {f(Math.abs(s.contribution))}
              {Math.abs(s.interaction || 0) > Math.abs(a.total) * 0.02 ? (
                <span className="vsn-muted">
                  {' '}
                  (reverse order {s.reverseContribution >= 0 ? '+' : '−'}
                  {f(Math.abs(s.reverseContribution))})
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Drivers({ drivers, capexElevated, live, ccy }) {
  const id = useId();
  if (!drivers && !live) return null;
  return (
    <Block id={id} title="Valuation drivers" icon="bi-bar-chart-steps">
      {live ? <Waterfall a={live} title="Original assumptions to your changes" ccy={ccy} /> : null}
      {drivers?.baselineToModified ? (
        <Waterfall
          a={drivers.baselineToModified}
          title="Baseline to the follow-up's changes"
          ccy={ccy}
        />
      ) : null}
      <Waterfall a={drivers?.bearToBase} title="Bear to base" ccy={ccy} />
      <Waterfall a={drivers?.baseToBull} title="Base to bull" ccy={ccy} />
      {capexElevated?.attribution ? (
        <Waterfall
          a={capexElevated.attribution}
          title="If capex intensity stays at its year-1 level"
          ccy={ccy}
        />
      ) : null}
      <p className="vsn-note">{drivers?.bearToBase?.method || live?.method}</p>
    </Block>
  );
}

function Comps({ c }) {
  const id = useId();
  if (!c) return null;
  if (!c.table)
    return (
      <Block id={id} title="Comparable companies (6.6 multiples)" icon="bi-people">
        <p className="vsn-note">{c.reason}</p>
      </Block>
    );
  const peers = c.table[0]?.peers?.map((p) => p.ticker) || [];
  return (
    <Block id={id} title="Comparable companies (6.6 multiples)" icon="bi-people">
      <p className="vsn-mw-status">
        <span className={`vsn-mw-pill is-${c.status}`}>{STATUS_LABEL[c.status] || c.status}</span>
        <span className="vsn-muted">
          {' '}
          {c.basis === 'ttm' ? 'Trailing twelve months for every company.' : ''} {c.note}
        </span>
      </p>
      <div className="vsn-tablewrap" role="region" aria-label="Multiples" tabIndex={0}>
        <table className="vsn-table">
          <caption className="vsn-sr">Subject and peer multiples</caption>
          <thead>
            <tr>
              <th scope="col">Multiple</th>
              <th scope="col" className="is-num">
                Subject
              </th>
              {peers.map((t) => (
                <th key={t} scope="col" className="is-num">
                  {t}
                </th>
              ))}
              <th scope="col" className="is-num">
                Peer median
              </th>
              <th scope="col" className="is-num">
                Subject vs median
              </th>
              <th scope="col" className="is-num">
                Implied per share
              </th>
            </tr>
          </thead>
          <tbody>
            {c.table.map((r) => (
              <tr key={r.key}>
                <th scope="row" title={r.subject.formula}>
                  {r.label}
                </th>
                <td className="is-num" title={r.subject.reason || undefined}>
                  {r.kind === 'yield'
                    ? pct(r.subject.value, 2)
                    : r.subject.status === 'nm'
                      ? 'NM'
                      : xx(r.subject.value)}
                </td>
                {r.peers.map((p) => (
                  <td key={p.ticker} className="is-num" title={p.reason || undefined}>
                    {p.status === 'nm' ? 'NM' : r.kind === 'yield' ? pct(p.value, 2) : xx(p.value)}
                    {r.stats.outliers.includes(p.ticker) ? (
                      <span
                        className="vsn-mw-mark"
                        title="Outlier: outside 1.5x the interquartile range"
                      >
                        *<span className="vsn-sr"> outlier</span>
                      </span>
                    ) : null}
                  </td>
                ))}
                <td className="is-num">
                  {r.kind === 'yield' ? pct(r.stats.median, 2) : xx(r.stats.median)}
                </td>
                <td className="is-num">
                  {r.relative == null
                    ? 'n/a'
                    : r.kind === 'yield'
                      ? `${(r.relative * 100).toFixed(2)} pts`
                      : signedPct(r.relative)}
                </td>
                <td className="is-num">
                  {num(r.implied?.perShare) ? per(r.implied.perShare, c.currency) : 'n/a'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">
        * outlier (outside 1.5x the interquartile range; kept in the median, left out of the mean).
        NM: not meaningful, the denominator is zero or negative.
      </p>
      <details className="vsn-details">
        <summary>How the peers were chosen</summary>
        <ul className="vsn-mw-list">
          {(c.peerReasons || []).map((p) => (
            <li key={p.ticker}>
              <strong>{p.ticker}</strong>: {p.reasons.join(', ')}
            </li>
          ))}
          {[
            ...(c.selection?.excluded || []),
            ...(c.excluded || []),
            ...(c.selection?.missingData || []),
          ].map((e, k) => (
            <li key={`x${k}`} className="vsn-muted">
              {e.ticker} excluded: {e.reason}
            </li>
          ))}
        </ul>
        <p className="vsn-note">
          * marks an outlier. {c.selection?.universe} {c.outlierPolicy} NM means the denominator is
          zero or negative, so the multiple is not meaningful.
        </p>
      </details>
    </Block>
  );
}

function Performance({ p }) {
  const id = useId();
  if (!p) return null;
  const keys = [
    'revenueGrowth',
    'grossMargin',
    'operatingMargin',
    'ebitdaMargin',
    'netMargin',
    'fcfMargin',
    'cashConversion',
    'capexIntensity',
    'roic',
    'netDebt',
    'interestCoverage',
  ];
  return (
    <Block id={id} title="Financial performance" icon="bi-activity">
      <dl className="vsn-assume">
        {keys
          .map((k) => p.metrics[k])
          .filter(Boolean)
          .map((m) => (
            <div key={m.key}>
              <dt title={m.formula}>{m.label}</dt>
              <dd>
                {m.value == null ? (
                  <span className="vsn-muted">{m.reason}</span>
                ) : m.key === 'netDebt' ? (
                  money(m.value)
                ) : m.key === 'interestCoverage' || m.key === 'cashConversion' ? (
                  xx(m.value)
                ) : (
                  pct(m.value)
                )}
              </dd>
            </div>
          ))}
      </dl>
      {p.findings?.length ? (
        <ul className="vsn-mw-list">
          {p.findings.map((f) => (
            <li key={f.key}>{f.text}</li>
          ))}
        </ul>
      ) : null}
      <p className="vsn-note">
        Trailing twelve months to {p.period || 'the latest quarter'} against the same window a year
        earlier. Computed from filed statements; a ratio with an invalid denominator is shown as not
        meaningful.
      </p>
    </Block>
  );
}

function Integrity({ m, snap, lineage }) {
  const id = useId();
  return (
    <Block id={id} title="Source and model integrity" icon="bi-shield-check">
      <dl className="vsn-assume">
        <div>
          <dt>Business type</dt>
          <dd>{m.applicability?.label}</dd>
        </div>
        {Object.entries(m.applicability?.models || {}).map(([k, v]) => (
          <div key={k}>
            <dt>{v.label}</dt>
            <dd>
              {v.supported
                ? 'Supported'
                : v.status === 'not_implemented'
                  ? 'Not implemented in 6.6'
                  : 'Unsupported for this business type'}
              {v.reason ? <span className="vsn-muted"> {v.reason}</span> : null}
            </dd>
          </div>
        ))}
        <div>
          <dt>Engine</dt>
          <dd>{m.engineVersion}</dd>
        </div>
        {snap ? (
          <div>
            <dt>Model snapshot</dt>
            <dd>
              {snap.id}{' '}
              <span className="vsn-muted">
                facts {snap.factsId}, assumptions {snap.assumptionsId}: the same inputs reproduce
                the same numbers
              </span>
            </dd>
          </div>
        ) : null}
      </dl>
      <Issues issues={m.issues} />
      {lineage?.length ? (
        <details className="vsn-details">
          <summary>Where the forecast numbers come from</summary>
          <ul className="vsn-mw-list">
            {lineage.map((l, k) => (
              <li key={k}>
                <strong>{l.label}</strong>{' '}
                <span className="vsn-src">{KIND_LABEL[l.kind] || l.kind}</span> {l.derivation}
                {l.source ? <span className="vsn-muted"> Source: {l.source}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Block>
  );
}

function buildPatch(spec, edits) {
  const A = spec.assumptions;
  const p = {};
  const shift = (key, d) =>
    Array.isArray(valueOf(A[key])) ? valueOf(A[key]).map((v) => v + d) : valueOf(A[key]) + d;
  if (num(edits.growthShift) && edits.growthShift !== 0)
    p.growth = { value: shift('growth', edits.growthShift / 100), source: 'user_provided' };
  if (num(edits.marginShift) && edits.marginShift !== 0)
    p.ebitMargin = { value: shift('ebitMargin', edits.marginShift / 100), source: 'user_provided' };
  if (num(edits.capexShift) && edits.capexShift !== 0) {
    const v = shift('capexPct', edits.capexShift / 100);
    p.capexPct = {
      value: Array.isArray(v) ? v.map((x) => Math.max(0, x)) : Math.max(0, v),
      source: 'user_provided',
    };
  }
  if (num(edits.wacc)) p.wacc = { value: edits.wacc / 100, source: 'user_provided' };
  if (num(edits.terminalGrowth) && A.terminal?.method === 'perpetuity')
    p.terminal = { growth: edits.terminalGrowth / 100, source: 'user_provided' };
  return p;
}

function Reconcile({ r, ccy }) {
  const id = useId();
  if (!r) return null;
  return (
    <Block id={id} title="Why the DCF and the comparables differ" icon="bi-arrow-left-right">
      {r.rows.length ? (
        <div
          className="vsn-tablewrap"
          role="region"
          aria-label="DCF against comparable values"
          tabIndex={0}
        >
          <table className="vsn-table">
            <caption className="vsn-sr">Implied value per share by method</caption>
            <thead>
              <tr>
                <th scope="col">Method</th>
                <th scope="col" className="is-num">
                  Implied per share
                </th>
                <th scope="col" className="is-num">
                  Against the DCF
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">DCF (base case)</th>
                <td className="is-num">{per(r.dcfPerShare, ccy)}</td>
                <td className="is-num">n/a</td>
              </tr>
              {r.rows.map((x) => (
                <tr key={x.key}>
                  <th scope="row">Peer median {x.label}</th>
                  <td className="is-num">{per(x.compsPerShare, ccy)}</td>
                  <td className="is-num">{signedPct(x.gap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {r.findings.length ? (
        <ul className="vsn-mw-list">
          {r.findings.map((f, k) => (
            <li key={k}>{f}</li>
          ))}
        </ul>
      ) : null}
      <p className="vsn-note">{r.note}</p>
    </Block>
  );
}

const ORDER = [
  'summary',
  'forecast',
  'assumptions',
  'scenarios',
  'sensitivity',
  'drivers',
  'comps',
  'reconcile',
  'performance',
  'integrity',
];

/* ── Sonar 6.7: shared workbench state, so each part can be its own dashboard card ──
   One state per answer: the frozen snapshot spec, the reader's edits and the deterministic
   recalculation (finmodel recalculate, no network, no model call). Every part reads it, so an
   edit in the assumptions card updates the summary, scenarios, sensitivity and drivers cards
   wherever the dashboard placed them. Reported facts never change: recalculate() patches
   assumptions on a copy of the snapshot spec. */
const WorkbenchContext = createContext(null);

export function useWorkbenchState(m) {
  const [edits, setEdits] = useState({});
  const spec = m?.dcf?.snapshot?.spec || null;
  const patch = useMemo(() => (spec ? buildPatch(spec, edits) : {}), [spec, edits]);
  const modified = Object.keys(patch).length > 0;
  const live = useMemo(
    () => (spec && modified ? recalculate(spec, { assumptions: patch }) : null),
    [spec, patch, modified],
  );
  const reset = useCallback(() => setEdits({}), []);
  return useMemo(
    () => ({ m, spec, edits, setEdits, reset, patch, modified, live }),
    [m, spec, edits, reset, patch, modified, live],
  );
}

/** Holds the workbench state for an answer; parts and the dashboard composer read it. */
export function WorkbenchProvider({ modelling, children }) {
  const value = useWorkbenchState(modelling);
  return <WorkbenchContext.Provider value={value}>{children}</WorkbenchContext.Provider>;
}

/** The workbench state from the nearest provider, or null outside one. */
export function useWorkbench() {
  return useContext(WorkbenchContext);
}

/** One part of the workbench from shared state: summary | forecast | assumptions | ... */
export function renderPart(key, w) {
  const m = w?.m;
  if (!m) return null;
  const { spec, edits, setEdits, reset, modified, live } = w;
  const ccy = m.dcf?.result?.currency || 'USD';
  const res = live?.result || m.dcf?.result || null;
  switch (key) {
    case 'summary':
      return (
        <Summary
          key="summary"
          res={res}
          wacc={modified ? null : m.wacc}
          ccy={ccy}
          modified={modified}
        />
      );
    case 'forecast':
      return <Forecast key="forecast" res={res} ccy={ccy} />;
    case 'assumptions':
      return spec ? (
        <Assumptions
          key="assumptions"
          spec={live?.snapshot?.spec || spec}
          edits={edits}
          setEdits={setEdits}
          onReset={reset}
          wacc={m.wacc}
        />
      ) : null;
    case 'scenarios':
      return <Scenarios key="scenarios" list={live?.scenarios || m.scenarios} ccy={ccy} />;
    case 'sensitivity':
      return (
        <Sensitivity
          key="sensitivity"
          tables={live?.sensitivity || m.sensitivity}
          ccy={ccy}
          preferred={m.plan?.preferredSensitivity || undefined}
        />
      );
    case 'drivers':
      return (
        <Drivers
          key="drivers"
          drivers={m.drivers}
          capexElevated={m.capexElevated}
          live={live?.attribution || null}
          ccy={ccy}
        />
      );
    case 'comps':
      return <Comps key="comps" c={m.comps} />;
    case 'performance':
      return <Performance key="performance" p={m.performance} />;
    case 'reconcile':
      return <Reconcile key="reconcile" r={m.reconcile} ccy={ccy} />;
    case 'integrity':
      return (
        <Integrity
          key="integrity"
          m={m}
          snap={live?.snapshot || m.dcf?.snapshot}
          lineage={m.dcf?.lineage}
        />
      );
    default:
      return null;
  }
}

/* ── Nov 29 repair: headline figures and capex intensity, from the same live state ───── */

/**
 * The model's four headline figures (value per share, the market comparison, WACC, terminal
 * share of enterprise value). Every figure is read from the one live result, so an assumption
 * edit moves them with the other valuation cards. The market comparison appears only when the
 * price is verified (named source, as-of date, currency); otherwise it says why it is withheld.
 */
export function ValuationKpis() {
  const w = useWorkbench();
  const m = w?.m;
  const res = w?.live?.result || m?.dcf?.result || null;
  if (!res || !num(res.perShare)) return null;
  const ccy = res.currency || 'USD';
  const mk = res.market || {};
  const wacc = valueOf(res.assumptions?.wacc);
  const tiles = [
    {
      k: 'value',
      value: per(res.perShare, ccy),
      label: 'Intrinsic value per share',
      basis: w?.modified ? 'Your assumptions' : 'Model output, base case',
    },
    mk.verified && num(mk.price)
      ? {
          k: 'market',
          value: num(mk.upside) ? signedPct(mk.upside) : per(mk.price, ccy),
          label: `Against the share price of ${per(mk.price, ccy)}`,
          basis: mk.asOf ? `Price as of ${String(mk.asOf).slice(0, 10)}` : 'Verified price',
        }
      : {
          k: 'market',
          value: 'Withheld',
          label: 'Against the share price',
          basis: (mk.reasons && mk.reasons[0]) || 'The price could not be verified',
          muted: true,
        },
    {
      k: 'wacc',
      value: pct(wacc, 2),
      label: 'Discount rate (WACC)',
      basis: SOURCE_LABEL[res.assumptions?.wacc?.source] || 'Model assumption',
    },
    {
      k: 'terminal',
      value: pct(res.terminal?.shareOfEv, 0),
      label: 'Terminal value share of EV',
      basis:
        res.terminal?.method === 'perpetuity'
          ? `Perpetuity growth ${pct(res.terminal.growth, 2)}`
          : 'Exit multiple',
    },
  ];
  return (
    <ul className="vsn-kpis" aria-label="Valuation at a glance">
      {tiles.map((t) => (
        <li key={t.k} className={`vsn-kpi${t.muted ? ' is-muted' : ''}`} data-kpi={t.k}>
          <span className="vsn-kpi-value">{t.value}</span>
          <span className="vsn-kpi-label">{t.label}</span>
          <span className="vsn-kpi-basis">{t.basis}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Capex intensity and free cash flow: reported capex as a share of revenue for the
 * fiscal-year-spaced trailing windows (history.capexHistory, ratios of filed figures), then
 * the model's capex path and projected FCFF for the forecast years. Forecast points are
 * labelled as model projections; nothing is interpolated or estimated here.
 */
export function CapexCashFlow({ history = [], cashFlow = [] }) {
  const w = useWorkbench();
  const id = useId();
  const res = w?.live?.result || w?.m?.dcf?.result || null;
  if (!res?.years?.length) return null;
  const ccy = res.currency || 'USD';
  /* Nov 29 2026: reported free cash flow (operating cash flow minus capex, levered) by fiscal
     year or year-apart trailing window, from the filed cash-flow statements. When it exists
     its windows carry the reported capex share too, so both series read the same periods. */
  const cf = (cashFlow || [])
    .filter((h) => h && h.period && num(h.fcf) && num(h.revenue) && h.revenue > 0)
    .slice()
    .reverse();
  const hist = cf.length
    ? cf.map((h) => ({
        x: h.label || String(h.period).slice(0, 7),
        capex: num(h.capex) ? h.capex / h.revenue : null,
        cap: num(h.capex) ? h.capex : null,
        kind: 'reported',
        quarters: h.quarters || [],
        sources: h.sources || [],
      }))
    : (history || [])
        .filter((h) => h && h.period && num(h.capexPct))
        .slice()
        .reverse()
        .map((h) => ({
          x: String(h.period).slice(0, 7),
          capex: h.capexPct,
          cap: null,
          kind: 'reported',
        }));
  const fut = res.years.map((y) => ({
    x: `Y${y.year}`,
    capex: num(y.capex) && num(y.revenue) && y.revenue > 0 ? y.capex / y.revenue : null,
    cap: num(y.capex) ? y.capex : null,
    kind: 'forecast',
  }));
  const pts = [...hist, ...fut];
  const W = 560;
  const H = 230;
  const pad = { l: 52, r: 44, t: 14, b: 30 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const step = iw / pts.length;
  const flows = pts.map((p) => p.cap).filter(num);
  const fMax = Math.max(...flows, 0) || 1;
  const fMin = Math.min(...flows, 0);
  const cVals = pts.map((p) => p.capex).filter(num);
  const cMax = Math.max(...cVals, 0.01) * 1.15;
  const span = fMax - fMin || 1;
  const yF = (v) => pad.t + ((fMax - v) / span) * ih;
  const zero = yF(0);
  const yC = (v) => pad.t + ih - (v / cMax) * ih;
  const xc = (i) => pad.l + step * i + step / 2;
  const line = pts
    .map((p, i) => (num(p.capex) ? `${xc(i).toFixed(1)},${yC(p.capex).toFixed(1)}` : null))
    .filter(Boolean)
    .join(' ');
  const split = hist.length ? pad.l + step * hist.length : null;
  const bar = (p, i, v, cls) => (
    <rect
      key={`${cls}${i}`}
      className={cls}
      x={xc(i) - step * 0.3}
      width={step * 0.6}
      y={Math.min(yF(v), zero)}
      height={Math.max(1, Math.abs(zero - yF(v)))}
    />
  );
  return (
    <Block id={id} title="Capex and capex intensity" icon="bi-bar-chart-line">
      <div className="vsn-cx-legend" aria-hidden="true">
        {cf.length ? <span className="vsn-cx-key is-bar">Capex, reported</span> : null}
        <span className="vsn-cx-key is-model">Capex, model</span>
        <span className="vsn-cx-key is-line">Capex share of revenue</span>
      </div>
      <svg
        className="vsn-cx"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Capital expenditure${cf.length ? ` reported ${hist[0].x} to ${hist.at(-1).x}, then` : ''} under the model for ${fut.length} forecast years, with capex as a share of revenue`}
      >
        {[0, 0.5, 1].map((g) => (
          <g key={g}>
            <line
              className="vsn-cx-grid"
              x1={pad.l}
              x2={W - pad.r}
              y1={pad.t + ih * (1 - g)}
              y2={pad.t + ih * (1 - g)}
            />
            <text
              className="vsn-cx-axis"
              x={pad.l - 6}
              y={pad.t + ih * (1 - g) + 3}
              textAnchor="end"
            >
              {money(fMin + span * g, ccy)}
            </text>
            <text className="vsn-cx-axis" x={W - pad.r + 6} y={pad.t + ih * (1 - g) + 3}>
              {pct(cMax * g, 0)}
            </text>
          </g>
        ))}
        {split ? (
          <>
            <line className="vsn-cx-split" x1={split} x2={split} y1={pad.t} y2={pad.t + ih} />
            <text className="vsn-cx-axis" x={split - 4} y={pad.t + 9} textAnchor="end">
              Reported
            </text>
            <text className="vsn-cx-axis" x={split + 4} y={pad.t + 9}>
              Model
            </text>
          </>
        ) : null}
        {pts.map((p, i) =>
          num(p.cap)
            ? bar(p, i, p.cap, p.kind === 'reported' ? 'vsn-cx-bar' : 'vsn-cx-bar is-model')
            : null,
        )}
        <polyline className="vsn-cx-line" points={line} />
        {pts.map((p, i) =>
          num(p.capex) ? (
            <circle
              key={`d${i}`}
              className={`vsn-cx-dot is-${p.kind}`}
              cx={xc(i)}
              cy={yC(p.capex)}
              r={3}
            />
          ) : null,
        )}
        {pts.map((p, i) => (
          <text key={`x${i}`} className="vsn-cx-axis" x={xc(i)} y={H - 10} textAnchor="middle">
            {p.x}
          </text>
        ))}
      </svg>
      <div className="ds-sr-only">
        <table>
          <caption>Capital expenditure and capex share of revenue, reported then model</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Basis</th>
              <th scope="col">Capex share of revenue</th>
              <th scope="col">Capex</th>
            </tr>
          </thead>
          <tbody>
            {pts.map((p) => (
              <tr key={p.x}>
                <th scope="row">{p.x}</th>
                <td>{p.kind === 'reported' ? 'Reported' : 'Model projection'}</td>
                <td>{pct(p.capex)}</td>
                <td>{num(p.cap) ? money(p.cap, ccy) : 'n/a'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">
        {cf.length
          ? `Reported capex and revenue come from the filed statements (${cf[0].basis === 'fiscal_year' ? 'fiscal years' : 'trailing twelve-month windows a year apart'}); both axes are labelled, dollars left and share of revenue right. `
          : hist.length
            ? 'Reported points are capex over revenue for year-apart trailing windows from filed statements; no complete reported free cash flow windows were available. '
            : 'Fewer than two reported capex windows were available, so only the model path is shown. '}
        Forecast years are model projections under the current assumptions, not company guidance.
      </p>
      {cf.some((h) => h.sources?.length) ? (
        <p className="vsn-note">
          Filings:{' '}
          {cf
            .flatMap((h) => h.sources.slice(-1).map((u) => ({ u, x: h.label || h.period })))
            .map((s, i) => (
              <span key={s.u}>
                {i ? ', ' : ''}
                <a href={s.u} target="_blank" rel="noopener noreferrer">
                  {s.x}
                </a>
              </span>
            ))}
        </p>
      ) : null}
    </Block>
  );
}

/* ── Nov 29 2026: the approved dashboard's valuation primitives ──────────────────────
   Each reads the one live state (WorkbenchProvider): the reader's edits move all of them
   together, and none calculates anything of its own. */

const liveOf = (w) => {
  const m = w?.m || null;
  const res = w?.live?.result || m?.dcf?.result || null;
  return { m, res, ccy: res?.currency || 'USD' };
};

/** One small SVG chart frame: grid, left money axis, optional right percent axis. */
function chartFrame({ W = 560, H = 220, pad = { l: 56, r: 44, t: 16, b: 30 } } = {}) {
  return { W, H, pad, iw: W - pad.l - pad.r, ih: H - pad.t - pad.b };
}

/**
 * Historical and forecast cash flow: reported free cash flow (operating cash flow minus
 * capex, levered, filed statements) and the model's projected FCFF (unlevered). Two series,
 * never joined into one line: the reported line ends, a divider marks the model, and the
 * forecast is dashed. Without reported history the forecast shows alone, with a note.
 */
export function CashFlowTrend({ cashFlow = [] }) {
  const w = useWorkbench();
  const id = useId();
  const { res, ccy } = liveOf(w);
  if (!res?.years?.length) return null;
  const hist = (cashFlow || [])
    .filter((h) => h && h.period && num(h.fcf))
    .slice()
    .reverse()
    .map((h) => ({ x: h.label || String(h.period).slice(0, 7), v: h.fcf }));
  const fut = res.years.map((y) => ({ x: `Y${y.year}`, v: num(y.fcff) ? y.fcff : null }));
  const pts = [
    ...hist.map((p) => ({ ...p, kind: 'reported' })),
    ...fut.map((p) => ({ ...p, kind: 'model' })),
  ];
  const vals = pts.map((p) => p.v).filter(num);
  if (!vals.length) return null;
  const F = chartFrame();
  const max = Math.max(...vals, 0) * 1.1 || 1;
  const min = Math.min(...vals, 0);
  const span = max - min || 1;
  const step = F.iw / pts.length;
  const x = (i) => F.pad.l + step * i + step / 2;
  const y = (v) => F.pad.t + ((max - v) / span) * F.ih;
  const path = (kind) =>
    pts
      .map((p, i) =>
        p.kind === kind && num(p.v) ? `${x(i).toFixed(1)},${y(p.v).toFixed(1)}` : null,
      )
      .filter(Boolean)
      .join(' ');
  const split = hist.length ? F.pad.l + step * hist.length : null;
  return (
    <Block id={id} title="Historical and forecast cash flow" icon="bi-graph-up">
      <div className="vsn-cx-legend" aria-hidden="true">
        {hist.length ? (
          <span className="vsn-cx-key is-line">FCF, reported (OCF minus capex)</span>
        ) : null}
        <span className="vsn-cx-key is-dash">FCFF, model (unlevered)</span>
      </div>
      <svg
        className="vsn-cx"
        viewBox={`0 0 ${F.W} ${F.H}`}
        role="img"
        aria-label={`${hist.length ? `Reported free cash flow ${hist[0].x} to ${hist.at(-1).x}, then ` : ''}model free cash flow to the firm for ${fut.length} forecast years`}
      >
        {[0, 0.5, 1].map((g) => (
          <g key={g}>
            <line
              className="vsn-cx-grid"
              x1={F.pad.l}
              x2={F.W - F.pad.r}
              y1={F.pad.t + F.ih * (1 - g)}
              y2={F.pad.t + F.ih * (1 - g)}
            />
            <text
              className="vsn-cx-axis"
              x={F.pad.l - 6}
              y={F.pad.t + F.ih * (1 - g) + 3}
              textAnchor="end"
            >
              {money(min + span * g, ccy)}
            </text>
          </g>
        ))}
        {split ? (
          <>
            <line className="vsn-cx-split" x1={split} x2={split} y1={F.pad.t} y2={F.pad.t + F.ih} />
            <text className="vsn-cx-axis" x={split - 4} y={F.pad.t + 9} textAnchor="end">
              Reported
            </text>
            <text className="vsn-cx-axis" x={split + 4} y={F.pad.t + 9}>
              Model
            </text>
          </>
        ) : null}
        {hist.length ? <polyline className="vsn-cx-line" points={path('reported')} /> : null}
        <polyline className="vsn-cx-line is-dash" points={path('model')} />
        {pts.map((p, i) =>
          num(p.v) ? (
            <circle
              key={`d${i}`}
              className={`vsn-cx-dot is-${p.kind === 'model' ? 'forecast' : 'reported'}`}
              cx={x(i)}
              cy={y(p.v)}
              r={3}
            >
              <title>{`${p.x}: ${money(p.v, ccy)} (${p.kind === 'model' ? 'model FCFF' : 'reported FCF'})`}</title>
            </circle>
          ) : null,
        )}
        {pts.map((p, i) => (
          <text key={`x${i}`} className="vsn-cx-axis" x={x(i)} y={F.H - 10} textAnchor="middle">
            {p.x}
          </text>
        ))}
      </svg>
      <div className="ds-sr-only">
        <table>
          <caption>Reported free cash flow and model free cash flow to the firm</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Measure</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {pts.map((p) => (
              <tr key={p.x}>
                <th scope="row">{p.x}</th>
                <td>
                  {p.kind === 'model'
                    ? 'FCFF, model projection (unlevered)'
                    : 'FCF, reported (levered)'}
                </td>
                <td>{num(p.v) ? money(p.v, ccy) : 'n/a'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="vsn-note">
        {hist.length
          ? 'Reported FCF is after interest (levered) and comes from filed cash-flow statements; model FCFF is before financing (unlevered). They are different measures, shown side by side, not one series. '
          : 'No complete reported free cash flow windows were available, so only the model projection is shown. '}
        Forecast years are model projections under the current assumptions.
      </p>
    </Block>
  );
}

/** The compact assumption editor: the inputs that drive the value, then the controls. */
export function ValuationEditor({ cashFlow = [] }) {
  const w = useWorkbench();
  const id = useId();
  const { m, res, ccy } = liveOf(w);
  const spec = w?.live?.snapshot?.spec || w?.spec;
  if (!m || !res || !spec) return null;
  const A = spec.assumptions;
  const latest = (cashFlow || []).find((h) => num(h?.fcf));
  const capexNow = valueOf(A.capexPct);
  const rows = [
    [
      'WACC (discount rate)',
      pct(valueOf(A.wacc), 2),
      SOURCE_LABEL[A.wacc?.source] || 'Model assumption',
    ],
    [
      'Terminal growth',
      A.terminal?.method === 'perpetuity'
        ? pct(A.terminal.growth, 2)
        : `Exit ${xx(A.terminal?.multiple)}`,
      SOURCE_LABEL[A.terminal?.source] || 'Default convention',
    ],
    latest
      ? [
          `Reported FCF (${latest.label || latest.period})`,
          money(latest.fcf, ccy),
          'Filed statements',
        ]
      : null,
    [
      'Capex share of revenue',
      Array.isArray(capexNow) ? pct(capexNow[0]) : pct(capexNow),
      SOURCE_LABEL[A.capexPct?.source] || 'Model assumption',
    ],
    ['Projection horizon', `${res.years.length} years`, 'Model setting'],
  ].filter(Boolean);
  return (
    <Block id={id} title="Valuation assumptions" icon="bi-sliders">
      <dl className="vsn-editor">
        {rows.map(([k, v, src]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              <span className="vsn-editor-v">{v}</span>
              <span className="vsn-src">{src}</span>
            </dd>
          </div>
        ))}
      </dl>
      <AssumptionControls
        id={id}
        A={A}
        edits={w.edits}
        setEdits={w.setEdits}
        onReset={w.reset}
        compact
        only={['wacc', 'terminalGrowth']}
        legend="Change the discount rate or terminal growth (recalculated here)"
      />
      <details className="vsn-editor-more">
        <summary>Growth, margin and capex</summary>
        <AssumptionControls
          id={`${id}-more`}
          A={A}
          edits={w.edits}
          setEdits={w.setEdits}
          onReset={w.reset}
          compact
          only={['growthShift', 'marginShift', 'capexShift']}
          legend="Shift every forecast year (percentage points)"
        />
      </details>
    </Block>
  );
}

/** Bear, base and bull as three tiles: per-share value, labelled illustrative where it is. */
export function ScenarioTiles() {
  const w = useWorkbench();
  const id = useId();
  const { m, res, ccy } = liveOf(w);
  const list = w?.live?.scenarios || m?.scenarios || [];
  const pick = ['bull', 'base', 'bear'].map((k) => list.find((s) => s.id === k)).filter(Boolean);
  if (!pick.length) return null;
  const mk = res?.market;
  return (
    <Block id={id} title="Valuation scenarios" icon="bi-signpost-split">
      <ul className="vsn-scen-tiles">
        {pick.map((s) => (
          <li key={s.id} className={`vsn-scen-tile is-${s.id}`}>
            <span className="vsn-scen-name">{s.label} case</span>
            <span className="vsn-scen-v">
              {num(s.perShare) ? per(s.perShare, ccy) : 'withheld'}
            </span>
            <span className="vsn-scen-sub">
              {mk?.verified && num(s.perShare) && num(mk.price)
                ? `${signedPct(s.perShare / mk.price - 1)} vs ${per(mk.price, ccy)}`
                : s.illustrative
                  ? 'Illustrative assumptions'
                  : 'Model base case'}
            </span>
          </li>
        ))}
      </ul>
      {mk && !mk.verified ? (
        <p className="vsn-note">
          The share-price comparison is withheld:{' '}
          {(mk.reasons && mk.reasons[0]) || 'the price could not be verified'}.
        </p>
      ) : null}
    </Block>
  );
}

/** Enterprise to equity, as a bridge of the model's own present values and claims. */
export function EquityBridge() {
  const w = useWorkbench();
  const id = useId();
  const { res, ccy } = liveOf(w);
  if (!res || !num(res.enterpriseValue)) return null;
  const steps = [
    { k: 'pvf', label: 'PV of forecast FCFF', v: res.pvForecast, kind: 'add' },
    { k: 'pvt', label: 'PV of terminal value', v: res.terminal?.pv, kind: 'add' },
    ...(res.bridge?.components || []).map((c) => ({
      k: c.key,
      label: `${c.sign > 0 ? 'Plus' : 'Less'} ${c.label.toLowerCase()}`,
      v: c.sign * c.value,
      kind: c.sign > 0 ? 'add' : 'less',
    })),
  ].filter((s) => num(s.v));
  const equity = num(res.equity) ? res.equity : null;
  const all = [
    ...steps,
    ...(equity != null ? [{ k: 'eq', label: 'Equity value', v: equity, kind: 'total' }] : []),
  ];
  const top = Math.max(...all.map((s) => Math.abs(s.v)), 1);
  return (
    <Block id={id} title="Valuation bridge (base case)" icon="bi-bar-chart-steps">
      <ul className="vsn-bridge-bars">
        {all.map((s) => (
          <li key={s.k} className={`is-${s.kind}`}>
            <span className="vsn-bb-label">{s.label}</span>
            <span className="vsn-bb-track" aria-hidden="true">
              <span
                className="vsn-bb-fill"
                style={{ width: `${Math.max(2, (Math.abs(s.v) / top) * 100)}%` }}
              />
            </span>
            <span className="vsn-bb-v">{money(s.v, ccy)}</span>
          </li>
        ))}
      </ul>
      <p className="vsn-note">
        {equity != null && num(res.perShare)
          ? `Equity value over ${count(res.shares?.diluted)} diluted shares: ${per(res.perShare, ccy)} per share. `
          : 'Equity value is withheld: a claim in the bridge could not be verified. '}
        {res.bridge?.notReported?.length
          ? `Not reported, so not counted: ${res.bridge.notReported.join(', ').toLowerCase()}.`
          : ''}
      </p>
    </Block>
  );
}

/** Terminal value: its present value as a share of enterprise value (the two parts of EV). */
export function TerminalValue() {
  const w = useWorkbench();
  const id = useId();
  const { res, ccy } = liveOf(w);
  const t = res?.terminal;
  if (!t || !num(t.pv) || !num(res.enterpriseValue) || !num(t.shareOfEv)) return null;
  const share = Math.max(0, Math.min(1, t.shareOfEv));
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <Block id={id} title="Terminal value" icon="bi-infinity">
      <div className="vsn-tv">
        <svg
          className="vsn-tv-ring"
          viewBox="0 0 90 90"
          role="img"
          aria-label={`Terminal value is ${pct(share, 0)} of enterprise value`}
        >
          <circle className="vsn-tv-track" cx="45" cy="45" r={R} />
          <circle
            className="vsn-tv-arc"
            cx="45"
            cy="45"
            r={R}
            strokeDasharray={`${(share * C).toFixed(2)} ${C.toFixed(2)}`}
            transform="rotate(-90 45 45)"
          />
          <text x="45" y="49" textAnchor="middle" className="vsn-tv-pct">
            {pct(share, 0)}
          </text>
        </svg>
        <dl className="vsn-editor">
          {num(t.value) ? (
            <div>
              <dt>Terminal value (undiscounted)</dt>
              <dd>
                <span className="vsn-editor-v">{money(t.value, ccy)}</span>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>PV of terminal value</dt>
            <dd>
              <span className="vsn-editor-v">{money(t.pv, ccy)}</span>
            </dd>
          </div>
          <div>
            <dt>{t.method === 'perpetuity' ? 'Terminal growth' : 'Exit multiple'}</dt>
            <dd>
              <span className="vsn-editor-v">
                {t.method === 'perpetuity' ? pct(t.growth, 2) : xx(t.multiple)}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      <p className="vsn-note">
        Share of enterprise value: present value of the terminal value over PV of forecast FCFF plus
        PV of terminal value.
      </p>
    </Block>
  );
}

/** A single workbench part as a dashboard card (inside WorkbenchProvider). */
export function WorkbenchPart({ part }) {
  const w = useWorkbench();
  return renderPart(part, w);
}

/**
 * Sonar 6.7 refinement: one line that explains a reader's edit wherever the drivers card is
 * not on the page (the assumptions card shows it). Same attribution as the drivers card
 * (finmodel attributeChange via recalculate), no new calculation.
 */
export function WorkbenchChange() {
  const w = useWorkbench();
  const a = w?.modified ? w.live?.attribution : null;
  if (!a || a.total == null || !a.steps?.length) return null;
  const ccy = w.m?.dcf?.result?.currency || 'USD';
  const f = (v) => (a.output === 'perShare' ? per(v, ccy) : money(v, ccy));
  const top = [...a.steps].sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution))[0];
  return (
    <p className="vsn-note" role="status">
      Your changes move the {a.output === 'perShare' ? 'value per share' : 'enterprise value'} from{' '}
      {f(a.from)} to {f(a.to)} ({a.total >= 0 ? '+' : '−'}
      {f(Math.abs(a.total))}); the largest effect is {top.label.toLowerCase()} (
      {top.contribution >= 0 ? '+' : '−'}
      {f(Math.abs(top.contribution))}). Reported company figures are unchanged.
    </p>
  );
}

/** The model's context notes (no DCF, a direction without an amount, a follow-up recalculation). */
export function WorkbenchNotes({ m: mProp = null, modified: modProp = null }) {
  const w = useWorkbench();
  const m = mProp || w?.m;
  const modified = modProp ?? w?.modified;
  if (!m) return null;
  return (
    <>
      {modified ? (
        <p className="vsn-note">
          <span className="vsn-mw-pill is-modified">Modified by you</span> The valuation cards show
          your assumptions; the reported company figures are unchanged.
        </p>
      ) : null}
      {m.dcf && !m.dcf.result ? (
        <p className="vsn-note">
          No DCF: {String(m.dcf.reason || (m.dcf.missing || []).join(', ')).replace(/\.$/, '')}.
          {m.dcf.status === 'unsupported_business_type'
            ? ''
            : ' A model without its inputs would be a guess presented as a value.'}
        </p>
      ) : null}
      {m.plan?.needsMagnitude?.length ? (
        <p className="vsn-note">
          {m.plan.needsMagnitude.map((d) => `"${d.text}"`).join(', ')} names a direction but no
          amount, so no number was assumed. The sensitivity below shows how the value moves across a
          range; give an amount (for example &quot;capex at 30% of revenue&quot;) to recalculate, or
          use the assumption editor.
        </p>
      ) : null}
      {m.basis?.kind === 'previous_snapshot' ? (
        <p className="vsn-note">
          Recalculated from the model you were viewing (snapshot {m.basis.snapshotId}), so its
          reported facts are unchanged.
          {m.basis.factDrift?.length
            ? ` Company data has since updated (${m.basis.factDrift.join(', ')}); ask again without a change to rebuild on current data.`
            : ''}
        </p>
      ) : null}
      {m.dcf?.applied?.length ? (
        <p className="vsn-note">
          Recalculated from your follow-up: {m.dcf.applied.map((a) => `"${a.text}"`).join(', ')}.
          Everything else, including the company facts, is unchanged. {m.dcf.diff?.explanation}
        </p>
      ) : null}
    </>
  );
}

function WorkbenchBody({ w }) {
  const id = useId();
  const m = w.m;
  const focus = [...(m.plan?.focus || []), ...ORDER].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <section className="vsn-mw" aria-labelledby={id}>
      <h3 id={id} className="vsn-eyebrow">
        <i className="bi bi-cpu" aria-hidden="true" />
        Financial model
        <span className="vsn-meta"> {STATUS_LABEL[m.status] || m.status}</span>
        {w.modified ? <span className="vsn-mw-pill is-modified">Modified by you</span> : null}
      </h3>
      <WorkbenchNotes m={m} modified={false} />
      <div className="vsn-cards">{focus.map((k) => renderPart(k, w)).filter(Boolean)}</div>
    </section>
  );
}

function StandaloneWorkbench({ m }) {
  const w = useWorkbenchState(m);
  return <WorkbenchBody w={w} />;
}

/** The whole workbench in one section (used where no dashboard places the parts). */
export function ModellingWorkbench({ modelling: m }) {
  const shared = useWorkbench();
  if (!m) return null;
  /* Inside a provider for the same model, share its state (one edit state per answer). */
  if (shared && shared.m === m) return <WorkbenchBody w={shared} />;
  return <StandaloneWorkbench m={m} />;
}

export default ModellingWorkbench;

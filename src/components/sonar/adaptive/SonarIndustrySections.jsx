'use client';

/**
 * Industry supply-chain sections (Dec 13 2026) for SonarAdaptiveReport: the bottleneck
 * assessment, the supply chain stage diagram and the gross margin sensitivity model. The
 * data comes from lib/sonar/adaptive/industry-supply.js; the margin arithmetic is its
 * `marginModel` (industry-margin.js), so this file computes nothing of its own. Styles: sonar-adaptive.css (sind-).
 */
import { useId, useMemo, useState } from 'react';
import { marginModel } from '@/lib/sonar/adaptive/industry-margin';
import { windowStats, monthLabel } from '@/lib/sonar/adaptive/industry-math';
import { AssetLogo } from '@/components/ds';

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

/* ══ Dec 14 2026: the reusable analytical components (component-registry.js) ═══════════════
   Each takes a validated section `s`, the report's `sources` and its `Cites` renderer.
   Arithmetic comes from industry-math.js; nothing here invents or estimates a value. */

const fmt = (v, d = 2) =>
  typeof v === 'number' && Number.isFinite(v)
    ? v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d })
    : 'N/A';
const DIR_ICON = { up: 'bi-arrow-up', down: 'bi-arrow-down', flat: 'bi-arrow-right' };
const DIR_WORD = { up: 'up', down: 'down', flat: 'unchanged' };

function SourceLine({ cites, sources, Cites, children }) {
  return (
    <p className="sind-src">
      {children}
      <Cites ids={cites} sources={sources} />
    </p>
  );
}

/** A. Key intelligence: two to four metrics; tone by what the change means, never by sign. */
export function KeyMetrics({ s, sources, Cites }) {
  return (
    <>
      <h2 className="sxb-sr">{s.title}</h2>
      <ul className={`sind-km sind-km--${s.items.length}`}>
        {s.items.map((m) => {
          const body = (
            <>
              <span className="sind-km-icon" aria-hidden="true">
                <i className={`bi ${m.icon || 'bi-bar-chart'}`} />
              </span>
              <span className="sind-km-main">
                <span className="sind-km-label">
                  <span className="sind-km-name">{m.label}</span>
                  {m.tip ? (
                    <span className="sind-km-tip" title={m.tip}>
                      <i className="bi bi-info-circle" aria-hidden="true" />
                      <span className="sxb-sr">{m.tip}</span>
                    </span>
                  ) : null}
                  {/* Dec 14: the observation period sits on the title line, so a metric is
                      two lines (title and period; value and change), not three. */}
                  <span className="sind-km-period">
                    {m.kind} · {m.date}
                    {m.unit && m.unit.length > 6 ? ` · ${m.unit}` : ''}
                  </span>
                </span>
                <span className="sind-km-row">
                  <span className={`sind-km-value sind-tone--${m.tone || 'neutral'}`}>
                    {m.value}
                    {m.unit && m.unit.length <= 6 && !/[%$]|\/|σ/.test(m.value) ? (
                      <span className="sind-km-unit"> {m.unit}</span>
                    ) : null}
                  </span>
                  <span className="sind-km-meta">
                    {m.change ? (
                      <span className={`sind-km-change sind-tone--${m.tone || 'neutral'}`}>
                        <i
                          className={`bi ${DIR_ICON[m.change.dir] || 'bi-dash'}`}
                          aria-hidden="true"
                        />
                        <span className="sxb-sr">{DIR_WORD[m.change.dir]}: </span>
                        {m.change.text}
                      </span>
                    ) : null}
                    {m.secondary ? <span className="sind-km-sub">{m.secondary}</span> : null}
                  </span>
                </span>
              </span>
            </>
          );
          return (
            <li key={m.id} className="sind-km-item">
              {m.href ? (
                <a className="sind-km-card" href={m.href}>
                  {body}
                </a>
              ) : (
                <div className="sind-km-card">{body}</div>
              )}
              <Cites ids={m.cites} sources={sources} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** B. Ranked concentration: horizontal bars, one source and classification; a row reveals
    the findings tied to it by country id. */
export function RankedBars({ s, sources, Cites }) {
  const [sel, setSel] = useState(null);
  const max = Math.max(...s.rows.map((r) => r.value)) || 1;
  const c = s.concentration;
  const related = sel ? s.related?.[sel] || [] : [];
  return (
    <>
      <Head title={s.title} note={[s.period, s.unit].filter(Boolean).join(', ')} />
      <ol className="sind-rb" aria-label={`${s.title}, ranked`}>
        {s.rows.map((r, i) => (
          <li key={r.id}>
            <button
              type="button"
              className="sind-rb-row"
              aria-pressed={sel === r.id}
              aria-label={`${i + 1}. ${r.label}: ${fmt(r.value)} ${s.unit}${r.share != null ? `, ${r.share}% of total` : ''}${s.related?.[r.id] ? ', has related findings' : ''}`}
              onClick={() => setSel(sel === r.id ? null : r.id)}
              title={`${r.label}: ${fmt(r.value)} ${s.unit}`}
            >
              <span className="sind-rb-label">{r.label}</span>
              <span className="sind-rb-track" aria-hidden="true">
                <span className="sind-rb-bar" style={{ width: `${(r.value / max) * 100}%` }} />
              </span>
              <span className="sind-rb-value">
                {fmt(r.value)}
                {r.share != null ? <span className="sind-rb-share"> {r.share}%</span> : null}
              </span>
              {s.related?.[r.id] ? (
                <i className="bi bi-chevron-down sind-rb-more" aria-hidden="true" />
              ) : null}
            </button>
          </li>
        ))}
      </ol>
      {related.length ? (
        <ul className="sind-rel" aria-live="polite">
          {related.map((x, i) => (
            <li key={i}>
              <span className="sind-rel-kind">{x.kind}</span> <strong>{x.title}</strong>: {x.text}
              <Cites ids={x.cites} sources={sources} />
            </li>
          ))}
        </ul>
      ) : null}
      {c && (c.top3 != null || c.hhi != null) ? (
        <p className="sind-conc">
          {c.top3 != null ? <span>Top 3: {c.top3}%</span> : null}
          {c.top5 != null ? <span>Top 5: {c.top5}%</span> : null}
          {c.hhi != null ? <span>HHI: {c.hhi.toLocaleString('en-US')}</span> : null}
        </p>
      ) : null}
      <SourceLine cites={s.cites} sources={sources} Cites={Cites}>
        {s.classification}
      </SourceLine>
      <details className="sind-table">
        <summary>Show as a table</summary>
        <div className="sind-scroll">
          <table>
            <caption className="sxb-sr">{s.title}</caption>
            <thead>
              <tr>
                <th scope="col">Rank</th>
                <th scope="col">{/country|supplier/i.test(s.title) ? 'Supplier' : 'Entity'}</th>
                <th scope="col">Value ({s.unit})</th>
                {s.rows.some((r) => r.share != null) ? <th scope="col">Share of total</th> : null}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r, i) => (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <th scope="row">{r.label}</th>
                  <td>{fmt(r.value)}</td>
                  {s.rows.some((x) => x.share != null) ? (
                    <td>{r.share != null ? `${r.share}%` : 'N/A'}</td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

/** C. Risk matrix: constraint, severity, trend, stage; a row expands in place. */
export function RiskMatrix({ s, sources, Cites }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <Head title={s.title} note={s.note} />
      <div className="sind-rm">
        <div className="sind-rm-head" aria-hidden="true">
          {s.columns.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        {s.rows.map((r) => {
          const isOpen = open === r.id;
          const panel = `sind-rm-${r.id}`;
          return (
            <div key={r.id} className="sind-rm-rowwrap">
              <button
                type="button"
                className="sind-rm-row"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => setOpen(isOpen ? null : r.id)}
              >
                <span className="sind-rm-c">
                  <i className={`bi ${r.icon}`} aria-hidden="true" />
                  {r.constraint}
                </span>
                <span>
                  <span className={`sind-sev sind-sev--${r.tone}`}>
                    <span className="sxb-sr">, assessed severity </span>
                    {r.severity}
                  </span>
                </span>
                <span className="sind-rm-trend" title={`Trend: ${r.trend}`}>
                  <span className="sxb-sr">, trend </span>
                  <i className={`bi ${DIRECTION_ICON[r.trend] || 'bi-dash'}`} aria-hidden="true" />
                  <span className="sind-rm-trendw">{r.trend}</span>
                </span>
                <span className="sind-rm-stage">
                  <span className="sxb-sr">, stage </span>
                  {r.stage || 'Not placed'}
                </span>
              </button>
              <div id={panel} className="sind-rm-body" hidden={!isOpen}>
                {r.why ? (
                  <p>
                    <span className="sind-k">Why it exists</span>
                    {r.why}
                  </p>
                ) : null}
                <p>
                  <span className="sind-k">Evidence · {r.sufficiency}</span>
                  {r.evidence}
                  <Cites ids={r.cites} sources={sources} />
                </p>
                {r.transmission ? (
                  <p>
                    <span className="sind-k">Financial consequences</span>
                    {r.transmission}
                  </p>
                ) : null}
                {r.regions?.length || r.companies?.length ? (
                  <p className="sind-rm-tags">
                    {r.regions.map((g) => (
                      <span key={g} className="sind-tag">
                        <i className="bi bi-geo-alt" aria-hidden="true" /> {g}
                      </span>
                    ))}
                    {r.companies.map((c) => (
                      <a key={c.id} className="sind-tag" href={`#sind-co-${c.id}`}>
                        <i className="bi bi-building" aria-hidden="true" /> {c.ticker || c.name}
                      </a>
                    ))}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** D. Comparative change: two observations, the point change for percentages, the basis. */
export function ChangeCompare({ s, sources, Cites }) {
  const BASIS = {
    'survey share': 'Share of surveyed companies, not a share of imports or capacity.',
    'import share': 'Share of the import total for the stated classification.',
    'capacity share': 'Share of production capacity.',
    'production share': 'Share of production.',
    other: '',
  };
  return (
    <>
      <Head title={s.title} />
      {s.items.map((c, i) => {
        const max = Math.max(Math.abs(c.previous.value), Math.abs(c.latest.value)) || 1;
        const v = (x) => (c.unit === '%' ? `${fmt(x, 1)}%` : `${fmt(x)} ${c.unit}`);
        const ch = c.change;
        return (
          <div key={i} className="sind-cc">
            <p className="sind-cc-measure">{c.measure}</p>
            <div className="sind-cc-pair">
              {[c.previous, c.latest].map((o, j) => (
                <div key={o.period} className={`sind-cc-obs${j ? ' is-latest' : ''}`}>
                  <span className="sind-cc-value">{v(o.value)}</span>
                  <span className="sind-cc-bar" aria-hidden="true">
                    <span style={{ height: `${(Math.abs(o.value) / max) * 100}%` }} />
                  </span>
                  <span className="sind-cc-period">{o.period}</span>
                </div>
              ))}
            </div>
            {ch ? (
              <p className="sind-cc-change">
                {ch.pp != null ? (
                  <strong>
                    {ch.pp > 0 ? '+' : ''}
                    {fmt(ch.pp, 1)} percentage points
                  </strong>
                ) : (
                  <strong>
                    {ch.absolute > 0 ? '+' : ''}
                    {fmt(ch.absolute)} {c.unit}
                  </strong>
                )}
                {ch.pct != null ? (
                  <span>
                    {' '}
                    ({ch.pct > 0 ? '+' : ''}
                    {fmt(ch.pct, 1)}% relative)
                  </span>
                ) : null}
              </p>
            ) : null}
            {BASIS[c.basis] ? <p className="sind-cc-basis">{BASIS[c.basis]}</p> : null}
            <SourceLine cites={c.cites} sources={sources} Cites={Cites} />
          </div>
        );
      })}
    </>
  );
}

/** E. Economic indicator: a line for a consecutive series, labelled bars for selected
    observations (never drawn as a continuous series), with the baseline. */
export function IndicatorChart({ s, sources, Cites }) {
  const W = 320;
  const H = 150;
  const P = { l: 34, r: 8, t: 12, b: 22 };
  const vals = s.points.map((p) => p.value);
  const lo = Math.min(0, ...vals, s.baseline ?? Infinity);
  const hi = Math.max(0, ...vals, s.baseline ?? -Infinity);
  const span = hi - lo || 1;
  const y = (v) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b);
  const x = (i) => P.l + (i / Math.max(1, s.points.length - 1)) * (W - P.l - P.r);
  const band = (W - P.l - P.r) / s.points.length;
  const ch = s.change;
  const summary = `${s.title}: latest ${fmt(s.latest?.value)} ${s.unit} (${s.latest?.period}), previous ${fmt(s.previous?.value)} (${s.previous?.period})${s.baseline != null ? `, baseline ${fmt(s.baseline)}` : ''}.`;
  return (
    <>
      <Head
        title={s.title}
        note={s.mode === 'selected' ? `Selected observations, ${s.unit}` : s.unit}
      />
      <svg className="sind-ic" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line className="sind-grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} />
            <text className="sind-tick" x={P.l - 4} y={y(t) + 3} textAnchor="end">
              {fmt(t, 1)}
            </text>
          </g>
        ))}
        {lo < 0 ? <line className="sind-zero" x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} /> : null}
        {s.baseline != null ? (
          <line className="sind-base" x1={P.l} x2={W - P.r} y1={y(s.baseline)} y2={y(s.baseline)} />
        ) : null}
        {s.mode === 'selected' ? (
          s.points.map((p, i) => (
            <g key={p.period}>
              <rect
                className={p.value < 0 ? 'sind-bar is-neg' : 'sind-bar'}
                x={P.l + band * i + band * 0.2}
                width={band * 0.6}
                y={Math.min(y(p.value), y(0))}
                height={Math.max(1, Math.abs(y(p.value) - y(0)))}
              >
                <title>{`${p.period}: ${fmt(p.value)} ${s.unit}`}</title>
              </rect>
              <text className="sind-tick" x={P.l + band * (i + 0.5)} y={H - 6} textAnchor="middle">
                {p.period}
              </text>
            </g>
          ))
        ) : (
          <>
            <path
              className="sind-line"
              d={s.points
                .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
                .join('')}
            />
            <text className="sind-tick" x={P.l} y={H - 6}>
              {s.points[0].period}
            </text>
            <text className="sind-tick" x={W - P.r} y={H - 6} textAnchor="end">
              {s.points.at(-1).period}
            </text>
          </>
        )}
      </svg>
      <p className="sind-ic-read">
        <span>
          Latest <strong>{fmt(s.latest?.value)}</strong> {s.latest?.period}
        </span>
        {ch ? (
          <span>
            {ch.absolute > 0 ? '+' : ''}
            {fmt(ch.absolute)} vs {s.previous?.period}
          </span>
        ) : null}
        {s.baseline != null ? (
          <span>
            <i className="sind-base-key" aria-hidden="true" /> {s.baselineLabel}: {fmt(s.baseline)}
          </span>
        ) : null}
      </p>
      {s.note ? <p className="sind-note">{s.note}</p> : null}
      <SourceLine cites={s.cites} sources={sources} Cites={Cites} />
    </>
  );
}

const RANGE_MONTHS = { '1Y': 12, '3Y': 36, '5Y': 60 };

/** F. Input cost trend: one input in its own units, or several as an index; ranges. */
export function InputTrend({ s, sources, Cites }) {
  const [range, setRange] = useState(s.defaultRange || '1Y');
  const [pick, setPick] = useState(s.inputs[0].id);
  const indexed = pick === 'indexed' && s.indexed;
  const inp = s.inputs.find((i) => i.id === pick) || s.inputs[0];
  const n = RANGE_MONTHS[range] || 12;
  const pts = indexed ? null : inp.points.slice(-n);
  const st = indexed ? null : windowStats(pts, n);
  const W = 320;
  const H = 150;
  const P = { l: 38, r: 10, t: 10, b: 22 };
  const lines = indexed
    ? s.indexed.series.map((sr) => ({ name: sr.name, values: sr.values.slice(-n) }))
    : [{ name: inp.name, values: pts.map((p) => p.value) }];
  const labels = indexed
    ? s.indexed.months.slice(-n).map(monthLabel)
    : pts.map((p) => monthLabel(p.period));
  const all = lines.flatMap((l) => l.values).filter((v) => v != null);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.1 || 1;
  const y = (v) => P.t + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (H - P.t - P.b);
  const x = (i) => P.l + (i / Math.max(1, labels.length - 1)) * (W - P.l - P.r);
  const path = (vals) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const money = (v) => `$${fmt(v)}/${inp.unit.replace(/^\$\//, '')}`;
  const label = indexed
    ? `Indexed comparison, ${s.indexed.base} = 100, last ${range}`
    : `${inp.name}, ${inp.unit}, last ${range}: latest ${money(st.last.value)} (${monthLabel(st.last.period)}), high ${money(st.high.value)}, low ${money(st.low.value)}.`;
  return (
    <>
      <Head
        title={indexed ? 'Input prices, indexed' : `${inp.name} price trend`}
        note={indexed ? `Index, ${s.indexed.base} = 100` : `${inp.unit}, monthly`}
      >
        <div className="sind-ctl">
          <div className="sind-seg" role="group" aria-label="Range">
            {s.ranges.map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {r}
              </button>
            ))}
          </div>
          {s.inputs.length > 1 || s.indexed ? (
            <div className="sind-seg" role="group" aria-label="Series">
              {s.inputs.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  aria-pressed={pick === i.id}
                  onClick={() => setPick(i.id)}
                >
                  {i.name.split(',')[0]}
                </button>
              ))}
              {s.indexed ? (
                <button
                  type="button"
                  aria-pressed={pick === 'indexed'}
                  onClick={() => setPick('indexed')}
                >
                  Compare
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </Head>
      <svg className="sind-ic" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line className="sind-grid" x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} />
            <text className="sind-tick" x={P.l - 4} y={y(t) + 3} textAnchor="end">
              {fmt(t, 2)}
            </text>
          </g>
        ))}
        {lines.map((l, i) => (
          <path
            key={l.name}
            className={`sind-line${i ? ` sind-line--${i}` : ''}`}
            d={path(l.values)}
          />
        ))}
        {!indexed ? (
          <circle className="sind-dot" cx={x(pts.length - 1)} cy={y(st.last.value)} r="3">
            <title>{`${monthLabel(st.last.period)}: ${money(st.last.value)}`}</title>
          </circle>
        ) : null}
        <text className="sind-tick" x={P.l} y={H - 6}>
          {labels[0]}
        </text>
        <text className="sind-tick" x={W - P.r} y={H - 6} textAnchor="end">
          {labels.at(-1)}
        </text>
      </svg>
      {indexed ? (
        <p className="sind-ic-read">
          {s.indexed.series.map((sr, i) => (
            <span key={sr.name}>
              <i className={`sind-key sind-key--${i}`} aria-hidden="true" /> {sr.name}
            </span>
          ))}
        </p>
      ) : (
        <p className="sind-ic-read">
          <span>
            Latest <strong>{money(st.last.value)}</strong> {monthLabel(st.last.period)}
          </span>
          <span>
            {st.changePct != null
              ? `${st.changePct > 0 ? '+' : ''}${fmt(st.changePct, 1)}% over ${range}`
              : ''}
          </span>
          <span>
            High {money(st.high.value)} · Low {money(st.low.value)}
          </span>
        </p>
      )}
      <p className="sind-note">{s.note}</p>
      <SourceLine
        cites={indexed ? s.inputs.flatMap((i) => i.cites) : inp.cites}
        sources={sources}
        Cites={Cites}
      />
    </>
  );
}

/** G. Relationship flow: ordered stages; selecting one shows its constraints, companies and
    findings, linked by id. */
export function RelationshipFlow({ s, sources, Cites }) {
  const [sel, setSel] = useState(null);
  const stage = s.stages.find((x) => x.key === sel);
  return (
    <>
      <Head title={s.title} note={s.note} />
      <ol className="sind-rf" aria-label="Stages, in order">
        {s.stages.map((st, i) => (
          <li key={st.key} className="sind-rf-item">
            <button
              type="button"
              className={`sind-rf-stage${st.constraints.length ? ' is-pressed' : ''}`}
              aria-expanded={sel === st.key}
              aria-controls="sind-rf-detail"
              onClick={() => setSel(sel === st.key ? null : st.key)}
            >
              <i className={`bi ${st.icon}`} aria-hidden="true" />
              <span className="sind-rf-text">
                <span className="sind-rf-name">{st.label}</span>
                {st.description ? <span className="sind-rf-desc">{st.description}</span> : null}
              </span>
              {st.severity ? (
                <span
                  className={`sind-dot-sev sind-sev--${st.tone}`}
                  title={`Highest assessed severity: ${st.severity}`}
                >
                  <span className="sxb-sr">Highest assessed severity: {st.severity}</span>
                </span>
              ) : null}
            </button>
            {i < s.stages.length - 1 ? (
              <i className="bi bi-arrow-right sind-rf-arrow" aria-hidden="true" />
            ) : null}
          </li>
        ))}
      </ol>
      <div id="sind-rf-detail" className="sind-rf-detail" hidden={!stage} aria-live="polite">
        {stage ? (
          <>
            <p className="sind-k">{stage.label}</p>
            {stage.constraints.length ? (
              <p>
                Constraints:{' '}
                {stage.constraints.map((c, i) => (
                  <span key={c.id}>
                    {i ? ', ' : ''}
                    {c.name} ({c.severity})
                  </span>
                ))}
                <Cites ids={stage.cites} sources={sources} />
              </p>
            ) : (
              <p>No constraint was placed on this stage by the research.</p>
            )}
            {stage.companies.length ? (
              <p>
                Companies:{' '}
                {stage.companies.map((c, i) => (
                  <span key={c.id}>
                    {i ? ', ' : ''}
                    <a href={`#sind-co-${c.id}`}>{c.ticker || c.name}</a>
                  </span>
                ))}
              </p>
            ) : null}
            {stage.findings.map((f) => (
              <p key={f.id}>
                {f.title}
                <Cites ids={f.cites} sources={sources} />
              </p>
            ))}
          </>
        ) : null}
      </div>
    </>
  );
}

/** H. Company exposure: compact cards; expanding shows the channel, detail and links. */
export function CompanyExposure({ s, sources, Cites, onAsk, hasMargin }) {
  const [open, setOpen] = useState(null);
  const co = s.rows.find((r) => r.id === open);
  return (
    <>
      <Head title={s.title} note={s.note} />
      <ul className="sind-co">
        {s.rows.map((r) => (
          <li key={r.id} id={`sind-co-${r.id}`}>
            <button
              type="button"
              className="sind-co-card"
              aria-expanded={open === r.id}
              aria-controls="sind-co-detail"
              onClick={() => setOpen(open === r.id ? null : r.id)}
            >
              {r.ticker ? (
                <AssetLogo ticker={r.ticker} size={28} />
              ) : (
                <span className="sind-co-ph" aria-hidden="true">
                  <i className="bi bi-building" />
                </span>
              )}
              <span className="sind-co-text">
                <span className="sind-co-tk">
                  {r.ticker || r.name}
                  {r.exchange ? <span className="sind-co-ex"> {r.exchange}</span> : null}
                </span>
                <span className="sind-co-ch">{r.channel}</span>
              </span>
              <span className={`sind-co-basis is-${r.basis}`}>
                {r.basis === 'disclosed' ? 'Disclosed' : 'Inferred'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div id="sind-co-detail" className="sind-co-detail" hidden={!co} aria-live="polite">
        {co ? (
          <>
            <p className="sind-k">
              {co.name}
              {co.ticker ? ` (${co.ticker})` : ''}
            </p>
            <p>
              {co.channel}
              <Cites ids={co.cites} sources={sources} />
            </p>
            {co.detail ? <p>{co.detail}</p> : null}
            {co.bottlenecks.length || co.stages.length ? (
              <p className="sind-rm-tags">
                {co.bottlenecks.map((b) => (
                  <span key={b} className="sind-tag">
                    <i className="bi bi-exclamation-diamond" aria-hidden="true" /> {b}
                  </span>
                ))}
                {co.stages.map((b) => (
                  <span key={b} className="sind-tag">
                    <i className="bi bi-diagram-3" aria-hidden="true" /> {b}
                  </span>
                ))}
              </p>
            ) : null}
            <p className="sind-co-actions">
              {co.href ? (
                <a href={co.href}>
                  Company research <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                </a>
              ) : null}
              {onAsk ? (
                <button
                  type="button"
                  onClick={() =>
                    onAsk(
                      `How exposed is ${co.name}${co.ticker ? ` (${co.ticker})` : ''} to these supply constraints, from its filings?`,
                    )
                  }
                >
                  Research this company
                </button>
              ) : null}
              {onAsk ? (
                <button
                  type="button"
                  onClick={() =>
                    onAsk(
                      `What does ${co.name} disclose about its sourcing and supplier concentration?`,
                    )
                  }
                >
                  Sourcing dependencies
                </button>
              ) : null}
              {hasMargin ? <a href="#sar-margin_model">Margin sensitivity</a> : null}
            </p>
          </>
        ) : null}
      </div>
    </>
  );
}

/** I. What to monitor: indicators that could change the conclusion. No alert control:
    nothing watches these in the background. */
export function MonitorList({ s, sources, Cites }) {
  return (
    <>
      <Head title={s.title} />
      <ul className="sind-mon">
        {s.items.map((w) => (
          <li key={w.id}>
            <i className="bi bi-eye" aria-hidden="true" />
            <span>
              {w.href ? (
                <a href={w.href}>{w.name}</a>
              ) : (
                <span className="sind-mon-name">{w.name}</span>
              )}
              {w.source ? <span className="sind-mon-src"> ({w.source})</span> : null}
              {w.latest ? (
                <span className="sind-mon-latest">
                  {' '}
                  · {w.latest}
                  {w.frequency ? `, ${w.frequency.toLowerCase()}` : ''}
                </span>
              ) : null}
              {w.why ? <span className="sind-mon-why">{w.why}</span> : null}
              {w.cites?.length ? <Cites ids={w.cites} sources={sources} /> : null}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** J. Analysis: headings and paragraphs that add to the summary, each with its sources. */
export function Analysis({ s, sources, Cites }) {
  return (
    <>
      <Head title={s.title} />
      <div className="sind-an">
        {s.items.map((a, i) => (
          <article key={i}>
            <p className="sind-k">{a.kindLabel}</p>
            <h3>{a.heading}</h3>
            <p>
              {a.text}
              <Cites ids={a.cites} sources={sources} />
              {a.interpretation ? (
                <span className="sxb-finding-note"> Analyst interpretation, not sourced</span>
              ) : null}
            </p>
          </article>
        ))}
      </div>
    </>
  );
}

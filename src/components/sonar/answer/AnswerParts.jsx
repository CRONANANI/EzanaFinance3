'use client';

/**
 * The pieces of a Sonar answer in the widget (Dec 27 2026): one library for portfolio, company,
 * market and policy answers. Each takes a component from lib/sonar/presentation/
 * answer-dashboard.js and draws it; none works out a financial figure.
 *
 * Charts are plain SVG and CSS on the app's own tokens, so they follow light and dark, need no
 * chart library and print their figures as text. Styles: sonar-answer.css (sda-).
 */
import { useId, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { drawable } from '@/lib/sonar/presentation/answer-dashboard';
import './sonar-answer.css';

const ok = (x) => typeof x === 'number' && Number.isFinite(x);
const day = (iso) => {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });
};

/* ── heading ───────────────────────────────────────────────────────────── */

export function AnswerHead({ category, nature = null, title, conclusion = null, children = null }) {
  return (
    <header className="sda-head">
      <p className="sda-eyebrow">
        <span>{category}</span>
        {nature ? <span className="sda-nature">{nature}</span> : null}
      </p>
      {title ? <h3 className="sda-title">{title}</h3> : null}
      {conclusion ? <p className="sda-conclusion">{conclusion}</p> : null}
      {children}
    </header>
  );
}

export function Section({ title, unit = null, period = null, children, className = '' }) {
  const id = useId();
  return (
    <section className={`sda-section ${className}`.trim()} aria-labelledby={title ? id : undefined}>
      {title || unit ? (
        <div className="sda-section-head">
          {title ? <h4 id={id}>{title}</h4> : null}
          {unit ? <span>{unit}</span> : null}
        </div>
      ) : null}
      {period ? <p className="sda-note">{period}</p> : null}
      {children}
    </section>
  );
}

/** Opens the rest of a list where it stands: nothing above it moves. */
function More({ open, onToggle, total, shown, noun }) {
  if (total <= shown) return null;
  return (
    <button
      type="button"
      data-native-button
      className="sda-more"
      aria-expanded={open}
      onClick={onToggle}
    >
      {open ? 'Show fewer' : `Show all ${total} ${noun}`}
      <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
    </button>
  );
}

/* ── how much of the whole ─────────────────────────────────────────────── */

export function ShareCard({ c }) {
  const R = 33;
  const round = 2 * Math.PI * R;
  const at = Math.max(0, Math.min(1, c.value));
  return (
    <section className="sda-share" aria-label={`${c.title}: ${c.text} ${c.label}`}>
      <div className="sda-share-fig">
        <p className="sda-label">{c.title}</p>
        <p className="sda-big">{c.text}</p>
        <p className="sda-share-name">{c.label}</p>
      </div>
      <svg viewBox="0 0 80 80" className="sda-donut" aria-hidden="true">
        <circle cx="40" cy="40" r={R} className="sda-donut-rest" />
        <circle
          cx="40"
          cy="40"
          r={R}
          className="sda-donut-on"
          strokeDasharray={`${at * round} ${round}`}
          transform="rotate(-90 40 40)"
        />
        <text x="40" y="44.5" className="sda-donut-v">
          {c.text}
        </text>
      </svg>
      <ul className="sda-legend">
        <li>
          <i className="sda-dot is-on" aria-hidden="true" />
          {c.short || c.label}
        </li>
        <li>
          <i className="sda-dot" aria-hidden="true" />
          {c.restLabel} <b>{c.restText}</b>
        </li>
      </ul>
      <p className="sda-note">{c.basis}</p>
    </section>
  );
}

/* ── figures ───────────────────────────────────────────────────────────── */

export function KpiGrid({ c, explain = false }) {
  const [open, setOpen] = useState(false);
  const items = open ? c.items : c.items.slice(0, c.shown);
  const said = items.filter((m) => m.says);
  const id = useId();
  return (
    <section className="sda-kpis-wrap" aria-labelledby={c.title ? id : undefined}>
      {c.title ? (
        <h4 id={id} className="sda-kpis-t">
          {c.title}
        </h4>
      ) : null}
      <dl className="sda-kpis">
        {items.map((m) => (
          <div key={m.id} title={m.basis || undefined}>
            <dt>{m.label}</dt>
            <dd className="sda-kpi-v">{m.text}</dd>
            {m.sub ? <dd className="sda-kpi-s">{m.sub}</dd> : null}
          </div>
        ))}
      </dl>
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={c.items.length}
        shown={c.shown}
        noun="figures"
      />
      {said.length ? (
        <details className="sda-means" open={explain || undefined}>
          <summary>What these figures mean</summary>
          <dl>
            {said.map((m) => (
              <div key={m.id}>
                <dt>{m.label}</dt>
                <dd>{`${m.says[0].toUpperCase()}${m.says.slice(1)}.`}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </section>
  );
}

/* ── bars ──────────────────────────────────────────────────────────────── */

const part = (x) => `${Math.max(0, Math.min(100, x * 100))}%`;

/* Zero sits where the axis puts it, so one small loss does not halve every other bar. */
function Bar({ v, c, tone = '' }) {
  const lo = c.diverging ? c.lo : 0;
  const span = c.end - lo;
  const zero = -lo / span;
  const size = Math.abs(v) / span;
  return (
    <span
      className={`sda-track${c.diverging ? ' is-div' : ''}`}
      style={c.diverging ? { '--z': part(zero) } : undefined}
      aria-hidden="true"
    >
      <span
        className={`sda-fill ${tone}${v < 0 ? ' is-neg' : ''}`}
        style={{ '--w': part(size), left: part(v < 0 && c.diverging ? zero - size : zero) }}
      />
    </span>
  );
}

const axisText = (c) => {
  const share = /%|share/i.test(c.unit || '');
  const n = (x) =>
    share
      ? `${+(x * 100).toFixed(2)}%`
      : `${/dollar/i.test(c.unit || '') ? '$' : ''}${new Intl.NumberFormat('en-US', { notation: 'compact' }).format(x)}${c.unit === 'percent' ? '%' : ''}`;
  return c.diverging ? `${n(c.lo)} to ${n(c.end)}` : `0 to ${n(c.below ? -c.end : c.end)}`;
};

/* Tickers sit close to their bars; a long name gets its own line instead of being cut. */
const fit = (rows) => {
  const n = Math.max(...rows.map((r) => r.label.length));
  return n <= 6 ? 'is-short' : n > 15 ? 'is-long' : '';
};

export function BarList({ c, bare = false, children = null }) {
  const [open, setOpen] = useState(false);
  const rows = open ? c.rows : c.rows.slice(0, c.shown);
  const top = Math.max(...c.rows.map((r) => Math.abs(r.value)));
  const some = rows.length < c.total;
  const marked = c.rows.some((r) => r.on);
  return (
    <Section title={bare ? null : c.title} unit={c.unit} period={c.period || c.lead}>
      <ul className={`sda-bars ${fit(c.rows)}`}>
        {rows.map((r) => (
          <li key={r.key || r.label} className={r.on ? 'is-on' : undefined}>
            <span className="sda-bar-l" title={r.title || r.label}>
              {r.label}
            </span>
            <Bar
              v={r.value}
              c={c}
              tone={(marked ? r.on : Math.abs(r.value) === top) ? 'is-top' : ''}
            />
            <b>{r.text}</b>
          </li>
        ))}
      </ul>
      <p className="sda-note">
        {some ? `Largest ${rows.length} of ${c.total} ${c.noun}. ` : ''}Bars share one scale,{' '}
        {axisText(c)}.{c.note ? ` ${c.note}` : ''}
        {c.source ? ` ${c.source}.` : ''}
      </p>
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={c.rows.length}
        shown={c.shown}
        noun={c.noun}
      />
      {children}
    </Section>
  );
}

export function PairBars({ c, bare = false }) {
  const [open, setOpen] = useState(false);
  const rows = open ? c.rows : c.rows.slice(0, c.shown);
  return (
    <Section title={bare ? null : c.title} unit={c.unit} className="is-ruled">
      <ul className="sda-pairs">
        {rows.map((r) => (
          <li key={r.key}>
            <b className="sda-pair-n">{r.label}</b>
            {[
              [c.a, r.a, r.aText, ''],
              [c.b, r.b, r.bText, 'is-risk'],
            ].map(([k, v, t, tone]) => (
              <span key={k} className="sda-pair">
                <span className="sda-bar-l">{k}</span>
                <Bar v={v} c={c} tone={tone} />
                <b>{t}</b>
              </span>
            ))}
          </li>
        ))}
      </ul>
      <p className="sda-note">
        {c.a} is the share of {c.basis}, {c.b.toLowerCase()} the share of measured variance, on one
        scale of {axisText(c)}. {c.note}
      </p>
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={c.rows.length}
        shown={c.shown}
        noun={c.noun}
      />
    </Section>
  );
}

const heading = (k) => `${k[0].toUpperCase()}${k.slice(1).replace(/_/g, ' ')}`;

/**
 * One or two values per period on one axis. A few single columns carry their figure above them;
 * more than that are read from the table. A period without a record is a gap, never a zero.
 */
export function Columns({ c }) {
  const H = 84;
  const few = c.keys.length === 1 && c.columns.length <= 6;
  const text = (x, i) => x.texts?.[i] ?? x.values[i];
  return (
    <Section title={c.title} unit={c.unit} period={c.period}>
      {c.keys.length > 1 ? (
        <p className="sda-key">
          {c.keys.map((k, i) => (
            <span key={k}>
              <i className={`sda-dot ${i ? 'is-risk' : 'is-on'}`} aria-hidden="true" />
              {heading(k)}
            </span>
          ))}
        </p>
      ) : null}
      <div className={`sda-cols${few ? ' is-few' : ''}`} aria-hidden="true">
        {c.columns.map((x) => (
          <span key={x.x} className={x.open ? 'is-open' : undefined}>
            {x.values.map((v, i) => (
              <span key={c.keys[i]}>
                {few ? <b>{ok(v) ? text(x, i) : 'N/A'}</b> : null}
                <i
                  className={i ? 'is-risk' : ''}
                  style={{ height: ok(v) ? Math.max(v ? 2 : 0, (v / c.end) * H) : 0 }}
                />
              </span>
            ))}
          </span>
        ))}
      </div>
      {few ? (
        <div className="sda-cols-x" aria-hidden="true">
          {c.columns.map((x) => (
            <span key={x.x}>{x.x}</span>
          ))}
        </div>
      ) : (
        <div className="sda-axis" aria-hidden="true">
          <span>{c.columns[0].x}</span>
          <span>{c.columns.at(-1).x}</span>
        </div>
      )}
      <p className="sda-note">
        Scale 0 to {c.endText || c.end.toLocaleString('en-US')}.{c.note ? ` ${c.note}.` : ''}
        {c.source ? ` ${c.source}.` : ''}
      </p>
      <Figures
        head={['Period', ...c.keys]}
        rows={c.columns.map((x) => [x.x, ...x.values.map((v, i) => (ok(v) ? text(x, i) : null))])}
      />
    </Section>
  );
}

/** The figures behind a drawing, for anyone who cannot or would rather not read the drawing. */
function Figures({ head, rows }) {
  return (
    <details className="sda-figures">
      <summary>Show the figures</summary>
      <div className="sda-table" tabIndex={0} role="region" aria-label="Figures in this chart">
        <table>
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h[0].toUpperCase() + h.slice(1).replace(/_/g, ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>
                {r.map((x, i) =>
                  i ? (
                    <td key={head[i]}>{x ?? 'N/A'}</td>
                  ) : (
                    <th key={head[i]} scope="row">
                      {x}
                    </th>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const POINT = {
  for: ['bi-plus-circle', 'Supports it'],
  against: ['bi-dash-circle', 'Counts against it'],
  missing: ['bi-question-circle', 'Not read'],
};
/** Records, each with how firm it is and where it is written. Dated ones carry their date; an
    explanation carries what supports it and what counts against it. */
export function RecordList({ c }) {
  const [open, setOpen] = useState(false);
  const rows = open ? c.rows : c.rows.slice(0, c.shown);
  return (
    <Section title={c.title} unit={c.unit} period={c.period || c.lead}>
      <ul className={`sda-records${c.rows.some((r) => r.when) ? '' : ' is-undated'}`}>
        {rows.map((r) => (
          <li key={r.key}>
            {r.when ? <span className="sda-record-w">{r.when}</span> : null}
            <span className="sda-record-b">
              <b>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer">
                    {r.label}
                  </a>
                ) : (
                  r.label
                )}
              </b>
              <span>{r.text}</span>
              {r.points?.map((x) => (
                <span key={`${x.kind}-${x.text}`} className="sda-record-p">
                  <i
                    className={`bi ${POINT[x.kind][0]}`}
                    role="img"
                    aria-label={POINT[x.kind][1]}
                  />
                  <span>{x.text}</span>
                </span>
              ))}
            </span>
            {r.status ? <span className="sda-record-s">{r.status}</span> : null}
          </li>
        ))}
      </ul>
      {c.note ? <p className="sda-note">{c.note}</p> : null}
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={c.rows.length}
        shown={c.shown}
        noun={c.noun}
      />
    </Section>
  );
}

/**
 * A table of cases, or one figure across two assumptions. Every cell prints its value; the cell with the
 * stated assumptions is marked by weight and a border, and named for a screen reader, not by colour alone.
 */
export function MatrixTable({ c }) {
  const why = c.rows.flatMap((r) => r.cells).find((x) => x.why)?.why;
  return (
    <Section title={c.title} unit={c.unit} period={c.lead}>
      <div className="sda-table sda-matrix" tabIndex={0} role="region" aria-label={c.title}>
        <table>
          <thead>
            {c.across ? (
              <tr>
                <td />
                <th scope="colgroup" colSpan={c.columns.length}>
                  {c.across}
                </th>
              </tr>
            ) : null}
            <tr>
              <th scope="col">{c.corner}</th>
              {c.columns.map((x) => (
                <th key={x.id} scope="col">
                  {x.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.label}</th>
                {r.cells.map((x, i) => (
                  <td
                    key={c.columns[i].id}
                    className={x.on ? 'is-on' : c.columns[i].own ? 'is-own' : undefined}
                    title={x.why || undefined}
                  >
                    {x.text}
                    {x.sub ? <small>{x.sub}</small> : null}
                    {x.on ? <span className="sda-sr"> (assumptions as listed)</span> : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.note || why ? (
        <p className="sda-note">{[c.note, why ? `n/a: ${why}` : null].filter(Boolean).join(' ')}</p>
      ) : null}
    </Section>
  );
}

/* What a record says about a link, by icon and by word. */
const RELATION = {
  direct: 'bi-check-circle',
  indirect: 'bi-check-circle',
  association: 'bi-arrow-left-right',
  exposure: 'bi-geo-alt',
  against: 'bi-x-circle',
  alternative: 'bi-signpost-split',
  precedes: 'bi-clock-history',
  context: 'bi-info-circle',
  insufficient: 'bi-question-circle',
  unavailable: 'bi-slash-circle',
};

/** A link between datasets: the steps it would take, and each record by what it says about it. */
export function LinkMap({ c }) {
  const [open, setOpen] = useState(false);
  const rows = open ? c.rows : c.rows.slice(0, c.shown);
  return (
    <Section title={c.title} period={c.lead}>
      <ol className="sda-steps" aria-label="How it could work">
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <ul className="sda-records is-undated">
        {rows.map((r) => (
          <li key={r.key}>
            <span className="sda-record-b">
              <b>
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer">
                    {r.label}
                  </a>
                ) : (
                  r.label
                )}
              </b>
              <span>{r.text}</span>
              {r.when || r.note ? (
                <small className="sda-link-n">
                  {[r.when ? `${r.when}.` : null, r.note].filter(Boolean).join(' ')}
                </small>
              ) : null}
            </span>
            <span className="sda-record-s">
              <i className={`bi ${RELATION[r.relation] || 'bi-dot'}`} aria-hidden="true" />{' '}
              {r.status}
            </span>
          </li>
        ))}
      </ul>
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={c.rows.length}
        shown={c.shown}
        noun={c.noun}
      />
      <p className="sda-note">
        <b>Other explanations:</b> {c.alternatives.join(', ').toLowerCase()}.{' '}
        <b>What would settle it:</b> {c.settles}
      </p>
    </Section>
  );
}

/** How a figure is worked out and what it leaves out, beside the figure. */
function About({ about }) {
  return (
    <details className="sda-figures">
      <summary>How this is calculated, and its limits</summary>
      <p className="sda-note">{about.method}</p>
      <ul className="sda-limits">
        {about.limits.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </details>
  );
}

/* ── lines ─────────────────────────────────────────────────────────────── */

/**
 * Lines against time. `zero` keeps the zero line in view (returns); a price keeps its own range
 * and prints both ends of it. A missing day breaks the line instead of falling to zero.
 */
export function LineChart({ lines, label, height = 128, zero = false, format, area = false }) {
  const [at, setAt] = useState(null);
  const box = useRef(null);
  const gid = useId().replace(/:/g, '');
  const all = lines.flatMap((l) => l.points.map((p) => p.y)).filter(ok);
  if (all.length < 2) return null;
  const lo = zero ? Math.min(0, ...all) : Math.min(...all);
  const hi = zero ? Math.max(0, ...all) : Math.max(...all);
  const span = hi - lo || 1;
  const W = 400;
  const n = lines[0].points.length;
  const x = (i) => (i / Math.max(1, n - 1)) * W;
  const y = (v) => 6 + (1 - (v - lo) / span) * (height - 12);
  const path = (pts) => {
    let d = '';
    let pen = false;
    pts.forEach((p, i) => {
      if (!ok(p.y)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const move = (e) => {
    const r = box.current.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const step = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    setAt((v) => Math.max(0, Math.min(n - 1, (v ?? n - 1) + d)));
  };
  const show = at ?? n - 1;
  return (
    <figure className="sda-line">
      <p className="sda-key" aria-live={at == null ? 'off' : 'polite'}>
        {lines.map((l, i) => (
          <span key={l.id}>
            <i className={`sda-dot is-l${i}`} aria-hidden="true" />
            {l.label} <b>{ok(l.points[show]?.y) ? format(l.points[show].y) : 'N/A'}</b>
          </span>
        ))}
        <span className="sda-key-day">{day(lines[0].points[show].x)}</span>
      </p>
      <div
        ref={box}
        className="sda-plot"
        role="img"
        tabIndex={0}
        aria-label={label}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={step}
      >
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ height }}>
          {area ? (
            <defs>
              <linearGradient id={`a${gid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--emerald)" stopOpacity="0.16" />
                <stop offset="1" stopColor="var(--emerald)" stopOpacity="0" />
              </linearGradient>
            </defs>
          ) : null}
          {zero ? <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="sda-zero" /> : null}
          {area && lines[0].points.every((p) => ok(p.y)) ? (
            <path
              d={`${path(lines[0].points)}L${W},${height}L0,${height}Z`}
              fill={`url(#a${gid})`}
            />
          ) : null}
          {lines.map((l, i) => (
            <path key={l.id} d={path(l.points)} className={`sda-l is-l${i}`} />
          ))}
          {at != null ? (
            <line x1={x(at)} x2={x(at)} y1="0" y2={height} className="sda-cursor" />
          ) : null}
        </svg>
        <span className="sda-hi" aria-hidden="true">
          {format(hi)}
        </span>
        <span className="sda-lo" aria-hidden="true">
          {format(lo)}
        </span>
      </div>
      <figcaption className="sda-axis">
        <span>{day(lines[0].points[0].x)}</span>
        <span>{day(lines[0].points.at(-1).x)}</span>
      </figcaption>
    </figure>
  );
}

export function SeriesCard({ c }) {
  const first = c.points[0];
  const last = c.points.at(-1);
  const money = /dollar|usd/i.test(c.unit || '');
  const format = (v) =>
    `${money ? '$' : ''}${v.toLocaleString('en-US', { maximumFractionDigits: 2, notation: Math.abs(v) >= 1e5 ? 'compact' : 'standard' })}`;
  return (
    <Section title={c.title} unit={c.unit}>
      <LineChart
        area
        lines={[{ id: c.id, label: 'Value', points: c.points }]}
        label={`${c.title}: ${c.firstText} on ${day(first.x)}, ${c.lastText} on ${day(last.x)}`}
        format={format}
      />
      {c.source ? <p className="sda-note">{c.source}.</p> : null}
    </Section>
  );
}

export function TechnicalCard({ c }) {
  const close = c.lines[0].points;
  const usd = (v) => `$${v.toFixed(2)}`;
  return (
    <Section title={c.title} unit={c.unit}>
      <LineChart
        height={148}
        lines={c.lines}
        label={`Daily closes from ${usd(close[0].y)} on ${day(close[0].x)} to ${usd(close.at(-1).y)} on ${day(close.at(-1).x)}, with ${
          c.lines
            .slice(1)
            .map((l) => l.label.toLowerCase())
            .join(' and ') || 'no averages'
        }`}
        format={usd}
      />
      {c.note ? <p className="sda-note">{c.note}</p> : null}
    </Section>
  );
}

/* ── words ─────────────────────────────────────────────────────────────── */

export function Insight({ children }) {
  return (
    <aside className="sda-insight" aria-label="Sonar insight">
      <p className="sda-insight-t">
        <i className="bi bi-lightbulb" aria-hidden="true" /> Sonar insight
      </p>
      <p>{children}</p>
    </aside>
  );
}

export function Findings({ items, shown = 3, title = 'Key findings' }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const list = open ? items : items.slice(0, shown);
  return (
    <Section title={title}>
      <ul className="sda-findings">
        {list.map((f) => (
          <li key={f.id || f.text}>
            {f.title ? <b>{f.title}</b> : null}
            <span>{f.text}</span>
            {f.comparison ? <span>{f.comparison}</span> : null}
            {f.implication ? (
              <span>
                <b>Why it matters:</b> {f.implication}
              </span>
            ) : null}
            {f.caveat ? <span className="sda-caveat">{f.caveat}</span> : null}
          </li>
        ))}
      </ul>
      <More
        open={open}
        onToggle={() => setOpen((v) => !v)}
        total={items.length}
        shown={shown}
        noun="findings"
      />
    </Section>
  );
}

/**
 * The eligible follow-ups as rows. A click goes through the same submission as the composer; the
 * rows close while one is being sent, so a second click cannot ask twice.
 */
export function ResearchActions({ actions, onAsk, title = 'Explore this research' }) {
  const [sent, setSent] = useState(null);
  if (!onAsk || !actions.length) return null;
  const go = (a) => {
    if (sent) return;
    setSent(a.id);
    const r = onAsk(a.question);
    /* Refused (a run is in progress, or the plan does not cover it): offer the rows again. */
    if (r && r.ok === false) setSent(null);
  };
  return (
    <Section title={title}>
      <ul className="sda-actions">
        {actions.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              data-native-button
              disabled={Boolean(sent)}
              title={a.question}
              onClick={() => go(a)}
            >
              <span className="sda-act-i">
                <i className={`bi ${a.icon}`} aria-hidden="true" />
              </span>
              <span className="sda-act-t">
                <b>{a.title}</b>
                {a.text ? <small>{a.text}</small> : null}
              </span>
              <i className="bi bi-arrow-up-right sda-act-go" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Disclosure({
  title = 'Methodology, limitations and sources',
  icon = 'bi-journal-text',
  open = false,
  children,
}) {
  return (
    <details className="sda-disc" open={open || undefined}>
      <summary>
        <i className={`bi ${icon}`} aria-hidden="true" />
        <span>{title}</span>
        <i className="bi bi-chevron-down" aria-hidden="true" />
      </summary>
      <div className="sda-disc-body">{children}</div>
    </details>
  );
}

/** Missing, partial or unsupported: an icon and words, beside what it affects. */
export function StateNote({ kind = 'partial', children }) {
  const icon = { partial: 'bi-exclamation-triangle', unsupported: 'bi-slash-circle' }[kind];
  return (
    <p className={`sda-state is-${kind}`} role="note">
      <i className={`bi ${icon || 'bi-info-circle'}`} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/* ── the allowlist ─────────────────────────────────────────────────────── */

/* The research library's cards load only when an answer has one. */
const LibraryVisual = dynamic(() => import('./LibraryVisual'), { ssr: false });
const DRAW = {
  share: ShareCard,
  kpis: KpiGrid,
  bars: BarList,
  pairs: PairBars,
  columns: Columns,
  series: SeriesCard,
  technical: TechnicalCard,
  visual: LibraryVisual,
  records: RecordList,
  matrix: MatrixTable,
  links: LinkMap,
};

/** Draws one component, or nothing when its type is not one of ours. */
export function AnswerComponent({ c, ...rest }) {
  if (!drawable(c)) return null;
  const Draw = DRAW[c.type];
  if (!Draw) return null;
  return c.about?.method ? (
    <div className="sda-study">
      <Draw c={c} {...rest} />
      <About about={c.about} />
    </div>
  ) : (
    <Draw c={c} {...rest} />
  );
}

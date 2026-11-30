'use client';

/**
 * CorrelationDashboard (Sonar 6.7 final, benchmark 02): the analytical body of a co-movement
 * answer, drawn only from the computed correlation section (engine/correlation-panel.js,
 * quant/correlation.js):
 *
 *   Correlation matrix (lead, 7)  | Pairs, most and least alike (5)
 *   Rebased performance, 100 at the first shared session (12)
 *   Scope and method: universe, period, return basis, minimum observations, exclusions
 *
 * A pair below the minimum observation count shows no coefficient ("n/a"), never zero.
 */
import { divergingCell } from '@/lib/sonar/chart-system';
import { useMemo } from 'react';
import { scale } from '@/lib/sonar/dashboard/screen-charts';
import './screen-dashboard.css';
import './correlation-dashboard.css';

const r2 = (v) => (v == null ? 'n/a' : `${v > 0 ? '+' : ''}${v.toFixed(2).replace('-', '−')}`);
const pct = (v) => (v == null ? 'n/a' : `${(v * 100).toFixed(1)}%`.replace('-', '−'));
const LINE_CLASSES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];

function Card({ icon, title, sub, source, children, className = '' }) {
  return (
    <section className={`ssd-card ${className}`}>
      <header className="ssd-head">
        <i className={`bi ${icon} ssd-ico`} aria-hidden="true" />
        <div className="ssd-head-t">
          <h3 className="ssd-title">{title}</h3>
          {sub ? <p className="ssd-sub">{sub}</p> : null}
        </div>
      </header>
      <div className="ssd-body">{children}</div>
      {source ? <p className="ssd-source">{source}</p> : null}
    </section>
  );
}

function Matrix({ sec }) {
  return (
    <div className="scd-matrix-wrap">
      <table className="scd-matrix">
        <caption className="ssd-sr">Pairwise correlation of daily returns</caption>
        <thead>
          <tr>
            <th scope="col" aria-label="Ticker" />
            {sec.tickers.map((t) => (
              <th key={t} scope="col">
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sec.tickers.map((a, i) => (
            <tr key={a}>
              <th scope="row">{a}</th>
              {sec.tickers.map((b, j) => {
                const r = sec.matrix[i][j];
                const diag = i === j;
                const cell = divergingCell(r);
                return (
                  <td
                    key={b}
                    className={`${diag ? 'is-diag' : ''}${r == null ? ' is-na' : r < 0 ? ' is-neg' : ''}`}
                    style={r == null || diag ? undefined : { '--scd-a': `${cell.alpha}%` }}
                    title={diag ? a : `${a} and ${b}: ${r2(r)} over ${sec.counts[i][j]} sessions`}
                  >
                    {diag ? '' : r2(r)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="scd-scale" aria-hidden="true">
        <span>−1</span>
        <span className="scd-scale-ramp" />
        <span>+1</span>
        <span>blue negative, emerald positive, deeper is stronger</span>
      </p>
    </div>
  );
}

function Pairs({ sec }) {
  const top = sec.pairs.slice(0, 5);
  const low = sec.pairs.length > 5 ? sec.pairs.slice(-3).reverse() : [];
  const row = (p) => (
    <li key={`${p.a}-${p.b}`} className="scd-pair">
      <span className="scd-pair-k">
        {p.a} and {p.b}
      </span>
      <span className="scd-pair-track">
        <span
          className={`scd-pair-bar${p.r < 0 ? ' is-neg' : ''}`}
          style={{ width: `${Math.max(2, Math.abs(p.r) * 100)}%` }}
        />
      </span>
      <span className="scd-pair-v">{r2(p.r)}</span>
    </li>
  );
  return (
    <div className="scd-pairs">
      <p className="scd-pairs-h">Most alike</p>
      <ol>{top.map(row)}</ol>
      {low.length ? (
        <>
          <p className="scd-pairs-h">Least alike</p>
          <ol>{low.map(row)}</ol>
        </>
      ) : null}
    </div>
  );
}

function Rebased({ sec }) {
  const W = 900;
  const H = 260;
  const L = 44;
  const B = 26;
  const dates = sec.dates?.all || [];
  const all = sec.tickers.flatMap((t) => (sec.rebased?.[t] || []).filter((v) => v != null));
  if (dates.length < 2 || !all.length) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const X = (i) => L + scale(i, 0, dates.length - 1, W - L - 60);
  const Y = (v) => H - B - scale(v, lo, hi, H - B - 12);
  /* End labels: placed at each line's last value, then pushed apart to at least 12px so no
     two tickers overlap (the line itself still ends at its true value). */
  const ends = sec.tickers
    .map((t) => {
      const s = sec.rebased?.[t] || [];
      const last = s[s.length - 1];
      return last == null ? null : { t, y: Y(last) };
    })
    .filter(Boolean)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i += 1)
    if (ends[i].y - ends[i - 1].y < 12) ends[i].y = ends[i - 1].y + 12;
  const labelY = Object.fromEntries(ends.map((e) => [e.t, e.y]));
  return (
    <svg
      className="ssd-svg"
      viewBox={`0 0 ${W} ${Math.max(H, Math.ceil((ends[ends.length - 1]?.y || 0) + 8))}`}
      role="img"
      aria-label="Each stock's closing price rebased to 100 at the first shared session."
    >
      <line className="ssd-zero" x1={L} x2={W - 60} y1={Y(100)} y2={Y(100)} />
      <text className="ssd-axis" x={L - 6} y={Y(100) + 4} textAnchor="end">
        100
      </text>
      <text className="ssd-axis" x={L - 6} y={Y(hi) + 4} textAnchor="end">
        {Math.round(hi)}
      </text>
      <text className="ssd-axis" x={L - 6} y={Y(lo) + 4} textAnchor="end">
        {Math.round(lo)}
      </text>
      <text className="ssd-axis" x={L} y={H - 6}>
        {dates[0]}
      </text>
      <text className="ssd-axis" x={W - 60} y={H - 6} textAnchor="end">
        {dates[dates.length - 1]}
      </text>
      {sec.tickers.map((t, k) => {
        const s = sec.rebased[t] || [];
        const ly = labelY[t];
        const d = s
          .map((v, i) => (v == null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`))
          .filter(Boolean)
          .join(' ');
        return (
          <g key={t} className={`scd-line ${LINE_CLASSES[k % LINE_CLASSES.length]}`}>
            <polyline points={d} fill="none" />
            {ly != null ? (
              <text className="ssd-tk" x={W - 56} y={ly + 4}>
                {t}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

const PROVIDER_LABEL = { fmp: 'Financial Modeling Prep', alpaca: 'Alpaca (IEX)' };

export default function CorrelationDashboard({ section: sec }) {
  const ok = useMemo(() => Boolean(sec?.tickers?.length >= 2 && sec?.matrix), [sec]);
  if (!sec) return null;
  const cov = Object.entries(sec.provenance?.coverage || {});
  const ns = (sec.pairs || []).map((p) => p.n).filter(Number.isFinite);
  const overlap = ns.length
    ? Math.min(...ns) === Math.max(...ns)
      ? `${ns[0]} for every pair`
      : `${Math.min(...ns)} to ${Math.max(...ns)}`
    : null;
  if (sec.unavailable || !ok)
    return (
      <section className="ssd-card" role="status">
        <h3 className="ssd-title">Correlation not computed</h3>
        <p className="ssd-sub">
          {sec.reason || 'The daily prices needed for a return correlation are not available.'}
        </p>
        {sec.excluded?.length ? (
          <ul className="ssd-gaps">
            {sec.excluded.map((e) => (
              <li key={e.ticker}>
                {e.ticker}: {e.reason}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    );
  return (
    <div className="ssd" data-visual="correlation-dashboard">
      <div className="scd-row">
        <Card
          icon="bi-grid-3x3"
          title="Correlation matrix"
          sub={`Pearson correlation of daily returns, ${sec.period?.label}`}
          source={`${sec.basis} ${sec.observations} shared sessions, ${sec.dates?.from} to ${sec.dates?.to}.`}
        >
          <Matrix sec={sec} />
        </Card>
        <Card
          icon="bi-link-45deg"
          title="Which pairs moved most alike"
          sub="Ranked by correlation of daily returns"
          source={`A pair needs at least ${sec.minObservations} shared sessions for a coefficient.`}
        >
          <Pairs sec={sec} />
        </Card>
      </div>
      <Card
        icon="bi-graph-up"
        title="Performance, rebased to 100"
        sub={`Each close divided by the first shared session's, ${sec.period?.label}`}
        source="Same split-adjusted closes as the matrix; a path, not a return forecast."
      >
        <Rebased sec={sec} />
        <ul className="scd-returns">
          {sec.tickers.map((t, k) => (
            <li key={t} className={LINE_CLASSES[k % LINE_CLASSES.length]}>
              <i className="scd-key" /> {t} {pct(sec.stats?.[t]?.totalReturn)}
              <span className="scd-vol"> vol {pct(sec.stats?.[t]?.annualVol)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <section className="ssd-card" id="sa-correlation-scope" aria-labelledby="scd-scope-h">
        <h3 id="scd-scope-h" className="ssd-eyebrow">
          <i className="bi bi-sliders" aria-hidden="true" /> Scope and method
        </h3>
        <ul className="ssd-gaps">
          <li>
            Universe: {sec.universe?.label}. {sec.universe?.definition}
          </li>
          <li>
            Period: {sec.period?.label} ({sec.dates?.from} to {sec.dates?.to}), {sec.observations}{' '}
            shared daily returns; sessions are those every stock traded, nothing filled in.
          </li>
          <li>{sec.basis}</li>
          <li>
            Pearson correlation per pair; at least {sec.minObservations} shared sessions per
            coefficient. Annualized volatility is the daily standard deviation × √252.
          </li>
          {overlap ? (
            <li>
              Overlapping returns per pair: {overlap}. A session one stock lacks is left out for
              every pair that includes it; nothing is filled in.
            </li>
          ) : null}
          {sec.excluded?.length ? (
            <li>
              Not included: {sec.excluded.map((e) => `${e.ticker} (${e.reason})`).join('; ')}.
            </li>
          ) : null}
        </ul>
        {cov.length ? (
          <div className="scd-prov-wrap">
            <table className="scd-prov">
              <caption>Price data used</caption>
              <thead>
                <tr>
                  <th scope="col">Stock</th>
                  <th scope="col">Source</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Missing</th>
                  <th scope="col">First to last</th>
                </tr>
              </thead>
              <tbody>
                {cov.map(([t, c]) => (
                  <tr key={t}>
                    <th scope="row">{t}</th>
                    <td>{PROVIDER_LABEL[c.provider] || c.provider || 'n/a'}</td>
                    <td>{c.sessions}</td>
                    <td className={c.missing ? 'is-gap' : undefined}>{c.missing}</td>
                    <td>
                      {c.first} to {c.last}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}

/* Server-rendered SVG charts for the public politician profile: no client
   JavaScript, no hydration. Each chart carries a text equivalent (a hidden
   table) so the figures are readable without the picture. Colours come from
   tokens through CSS classes in politicians.css. */

const W = 520;

/** Disclosed transactions per year, purchases and sales side by side. */
export function ActivityByYear({ years }) {
  const list = (years || []).slice(-12);
  if (!list.length) return null;
  const H = 150;
  const pad = { t: 10, r: 0, b: 22, l: 28 };
  const max = Math.max(1, ...list.map((y) => Math.max(y.buys, y.sells)));
  const step = (W - pad.l - pad.r) / list.length;
  const bw = Math.max(3, Math.min(14, step / 2 - 3));
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <figure className="pol-chart">
      <figcaption className="pol-chart__title">Transactions by year</figcaption>
      <div className="pol-legend" aria-hidden="true">
        <span className="pol-legend__buy">Purchases</span>
        <span className="pol-legend__sell">Sales</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Disclosed purchases and sales per year">
        {ticks.map((t) => (
          <g key={t}>
            <line className="pol-grid" x1={pad.l} x2={W} y1={y(t)} y2={y(t)} />
            <text className="pol-axis" x={pad.l - 6} y={y(t) + 3} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {list.map((e, i) => {
          const cx = pad.l + step * i + step / 2;
          return (
            <g key={e.year}>
              <rect
                className="pol-bar--buy"
                x={cx - bw - 1}
                y={y(e.buys)}
                width={bw}
                height={y(0) - y(e.buys)}
              />
              <rect
                className="pol-bar--sell"
                x={cx + 1}
                y={y(e.sells)}
                width={bw}
                height={y(0) - y(e.sells)}
              />
              <text className="pol-axis" x={cx} y={H - 6} textAnchor="middle">
                {list.length > 8 ? `'${e.year.slice(2)}` : e.year}
              </text>
            </g>
          );
        })}
      </svg>
      <table className="pol-sr">
        <caption>Transactions by year</caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Purchases</th>
            <th scope="col">Sales</th>
          </tr>
        </thead>
        <tbody>
          {list.map((e) => (
            <tr key={e.year}>
              <th scope="row">{e.year}</th>
              <td>{e.buys}</td>
              <td>{e.sells}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** How many rows fall in each disclosed value range. */
export function RangeBars({ ranges, total }) {
  const list = (ranges || []).filter((r) => r.count > 0);
  if (!list.length) return null;
  const max = Math.max(...list.map((r) => r.count));
  return (
    <figure className="pol-chart">
      <figcaption className="pol-chart__title">Rows by disclosed value range</figcaption>
      <ul className="pol-ranges">
        {list.map((r) => (
          <li key={r.range}>
            <span className="pol-ranges__label pol-mono">{r.range}</span>
            <span className="pol-ranges__track" aria-hidden="true">
              <span className="pol-ranges__fill" style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="pol-ranges__n pol-mono">
              {r.count}
              <span className="pol-sr"> of {total} rows</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

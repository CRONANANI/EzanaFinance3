'use client';

/**
 * ScreenDashboard (P1, Nov 30 2026): the approved screening layout for a Composer financial
 * screen, drawn from the screen's own record (composer/screen-detail.js) through the
 * blueprint in lib/sonar/dashboard/screen-charts.js:
 *
 *   Operating margin, latest fiscal year | Who added and who left
 *   Margin against breadth               | How the screen narrowed
 *   Matches, key figures (sortable; near misses under it)
 *   Screen checks                        | Coverage and data gaps
 *
 * The KPI quartet above the Desk Summary comes from the same blueprint (ResearchBoard).
 * Nothing is hardcoded: every bar, dot and row is a computed value; a chart without its
 * inputs shows why in its own card instead of other data.
 */
import { useMemo, useState } from 'react';
import {
  screenBlueprint,
  quarterLabel,
  scale,
  nearMissLabel,
} from '@/lib/sonar/dashboard/screen-charts';
import SonarBubbleScatter from '@/components/sonar/charts/SonarBubbleScatter';
import './screen-dashboard.css';

const pct = (v, dp = 1) => (v == null ? 'N/A' : `${(v * 100).toFixed(dp)}%`);
const pts = (v) =>
  v == null ? 'N/A' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(1)} pts`;
const signed = (v) =>
  v == null
    ? 'N/A'
    : v > 0
      ? `+${v.toLocaleString()}`
      : v < 0
        ? `−${Math.abs(v).toLocaleString()}`
        : '0';
const int = (v) => (v == null ? 'N/A' : Number(v).toLocaleString());
function usd(v) {
  if (v == null || !Number.isFinite(Number(v))) return 'N/A';
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${Math.round(v).toLocaleString()}`;
}
function dateText(d) {
  const t = Date.parse(d || '');
  if (!Number.isFinite(t)) return d || 'N/A';
  return new Date(t).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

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

function Missing({ reason }) {
  return (
    <p className="ssd-missing" role="status">
      <i className="bi bi-info-circle" aria-hidden="true" /> Not drawn: {reason}
    </p>
  );
}

/* ── Operating margin bars ─────────────────────────────────────────────── */
function MarginChart({ m }) {
  const W = 560;
  const L = 64;
  const R = 56;
  const ROW = 26;
  const review = m.review || [];
  /* Nov 30 2026: verified rows first, then a labelled group for rows held for data review.
     The scale is set by the verified rows; an off-scale reading is capped at the axis end
     with a marker and its filed value. */
  const HEAD = review.length ? 26 : 0;
  const H = (m.rows.length + review.length) * ROW + HEAD + 34;
  const x = (v) => L + scale(Math.max(0, v), 0, m.max, W - L - R);
  const ticks = [];
  for (let t = 0; t <= m.max + 1e-9; t += 0.2) ticks.push(Number(t.toFixed(2)));
  const bar = (r, y) => (
    <g key={r.ticker} className="ssd-barrow">
      <text
        className={`ssd-tk${r.match && !r.review ? '' : ' is-off'}`}
        x={L - 8}
        y={y + 11}
        textAnchor="end"
      >
        {r.ticker}
      </text>
      <rect
        className={r.review ? 'ssd-fill-review' : r.match ? 'ssd-fill' : 'ssd-fill-off'}
        x={L}
        y={y}
        width={Math.max(1, x(r.value) - L)}
        height={14}
        rx={3}
      >
        <title>{`${r.ticker}: ${pct(r.filed ?? r.value)} operating margin${r.prior != null ? `, prior fiscal year ${pct(r.prior)}` : ''}${r.review ? ' (pending data review)' : ''}`}</title>
      </rect>
      {r.prior != null ? (
        <line className="ssd-prior" x1={x(r.prior)} x2={x(r.prior)} y1={y - 3} y2={y + 17} />
      ) : null}
      {r.offScale ? (
        <>
          <path
            className="ssd-offscale"
            d={`M${x(m.max) + 2},${y} l8,7 l-8,7 z`}
            aria-hidden="true"
          />
          <text className="ssd-val is-inside" x={x(m.max) - 6} y={y + 11} textAnchor="end">
            {`${pct(r.filed)} as filed`}
          </text>
        </>
      ) : (
        <text
          className={`ssd-val${r.match && !r.review ? '' : ' is-off'}`}
          x={x(Math.max(r.value, r.prior ?? 0)) + 6}
          y={y + 11}
        >
          {pct(r.value)}
        </text>
      )}
    </g>
  );
  const reviewTop = 16 + m.rows.length * ROW;
  return (
    <svg
      className="ssd-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Operating margin, latest fiscal year, for ${m.rows.length} companies with verified comparable figures; emerald bars are matches.${
        review.length
          ? ` ${review.length} held for data review: ${review.map((r) => `${r.ticker} ${pct(r.filed)} as filed`).join(', ')}.`
          : ''
      }`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line className="ssd-grid" x1={x(t)} x2={x(t)} y1={4} y2={H - 22} />
          <text className="ssd-axis" x={x(t)} y={H - 6} textAnchor="middle">
            {`${Math.round(t * 100)}%`}
          </text>
        </g>
      ))}
      {m.threshold != null ? (
        <g>
          <line
            className="ssd-bar-line"
            x1={x(m.threshold)}
            x2={x(m.threshold)}
            y1={0}
            y2={H - 22}
          />
          <text className="ssd-bar-label" x={x(m.threshold) + 4} y={10}>
            {`${Math.round(m.threshold * 100)}% bar`}
          </text>
        </g>
      ) : null}
      {m.rows.map((r, i) => bar(r, 16 + i * ROW))}
      {review.length ? (
        <text className="ssd-group-label" x={L} y={reviewTop + 14}>
          Pending data review (not ranked)
        </text>
      ) : null}
      {review.map((r, i) => bar(r, reviewTop + HEAD + i * ROW))}
    </svg>
  );
}

/* ── Who added and who left ────────────────────────────────────────────── */
/* Nov 30 2026: the chart takes the height its row needs (it sits beside the margin bars), so
   the card is filled by the chart, not by empty space, and carries a manager-count scale. */
function FlowsChart({ f, height = 250 }) {
  const W = 560;
  const H = Math.max(250, Math.round(height));
  const MID = Math.round((H - 40) / 2) + 4;
  const HALF = MID - 18;
  const step = (W - 52) / f.rows.length;
  const bw = Math.min(24, step * 0.5);
  /* A round scale (the benchmark's 0, 40, 80), never the raw maximum (92, 46). */
  const step10 = f.max > 50 ? 20 : f.max > 20 ? 10 : 5;
  const top = Math.max(step10, Math.ceil(f.max / step10) * step10);
  const h = (v) => (v / top) * HALF;
  return (
    <svg
      className="ssd-svg"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="13F managers that opened and closed positions among comparable filers, with the net change for each company."
    >
      {[1, 0.5, -0.5, -1].map((k) => (
        <g key={k}>
          <line className="ssd-grid" x1={36} x2={W - 12} y1={MID - k * HALF} y2={MID - k * HALF} />
          <text className="ssd-axis" x={30} y={MID - k * HALF + 4} textAnchor="end">
            {Math.round(Math.abs(k) * top)}
          </text>
        </g>
      ))}
      <line className="ssd-zero" x1={36} x2={W - 12} y1={MID} y2={MID} />
      {f.rows.map((r, i) => {
        const cx = 40 + step * i + step / 2;
        return (
          <g key={r.ticker} opacity={r.match ? 1 : 0.45}>
            <rect
              className="ssd-fill"
              x={cx - bw / 2}
              y={MID - h(r.opened) - 1}
              width={bw}
              height={h(r.opened)}
              rx={2}
            >
              <title>{`${r.ticker}: ${r.opened} opened`}</title>
            </rect>
            <rect
              className="ssd-closed"
              x={cx - bw / 2}
              y={MID + 1}
              width={bw}
              height={h(r.closed)}
              rx={2}
            >
              <title>{`${r.ticker}: ${r.closed} closed`}</title>
            </rect>
            <text
              className={`ssd-tk${r.match ? '' : ' is-off'}`}
              x={cx}
              y={H - 22}
              textAnchor="middle"
            >
              {r.ticker}
            </text>
            <text
              className={r.net > 0 ? 'ssd-up' : r.net < 0 ? 'ssd-down' : 'ssd-axis'}
              x={cx}
              y={H - 6}
              textAnchor="middle"
            >
              {signed(r.net)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Margin against breadth ────────────────────────────────────────────── */
/* Nov 30 2026: drawn by SonarBubbleScatter, the Echo bubble field's design (the benchmark for
   every Sonar bubble chart). Matches are emerald, near misses neutral; bubble area is revenue. */
function ScatterChart({ s }) {
  const pctTick = (v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(0)}%`;
  return (
    <SonarBubbleScatter
      points={s.points.map((p) => ({
        key: p.ticker,
        label: p.ticker,
        x: p.x,
        y: p.y,
        z: p.size,
        tone: p.match ? 'match' : 'muted',
        title: `${p.ticker}: ${pct(p.x)} margin, ${signed(p.change)} managers on ${int(p.base)}${p.match ? '' : ' (not a match)'}`,
      }))}
      xLabel="Operating margin, latest FY"
      yLabel="Change in 13F managers, %"
      zLabel="Revenue, latest FY"
      xFormat={(v) => `${(v * 100).toFixed(0)}%`}
      yFormat={pctTick}
      xThreshold={s.threshold}
      yThreshold={0}
      zoneLabel="Both conditions met"
      ariaLabel="Operating margin against the change in 13F managers as a share of prior holders; bubble area is revenue. Matches sit right of the margin bar and above zero."
    />
  );
}

/* ── Funnel ────────────────────────────────────────────────────────────── */
function FunnelList({ f }) {
  return (
    <ol className="ssd-funnel">
      {f.steps.map((s, i) => (
        <li key={`${s.label}-${i}`} className="ssd-fstep">
          <div className="ssd-fmain">
            <div className="ssd-frow">
              <span>{s.label}</span>
              {s.note ? <span className="ssd-fnote">{s.note}</span> : null}
            </div>
            <div className="ssd-ftrack">
              <span
                className="ssd-fbar"
                style={{ width: `${Math.max(1, s.share * 100)}%`, opacity: 1 - i * 0.12 }}
              />
            </div>
          </div>
          <span className="ssd-fcount">{int(s.count)}</span>
        </li>
      ))}
    </ol>
  );
}

/* ── Matches table ─────────────────────────────────────────────────────── */
const COLS = [
  { key: 'name', label: 'Company', text: true },
  { key: 'ticker', label: 'Ticker', text: true, mono: true },
  { key: 'operating_margin', label: 'Op. margin', fmt: pct },
  { key: 'operating_margin_prior', label: 'Prior FY', fmt: pct },
  { key: 'margin_change', label: 'Change', fmt: pts },
  { key: 'holders_now', label: '13F managers', fmt: int },
  { key: 'holders_change', label: 'Change QoQ', fmt: signed },
  { key: 'revenue', label: 'Revenue (FY)', fmt: usd },
  { key: 'fiscalYearEnd', label: 'Fiscal year end', fmt: dateText, date: true },
];

function MatchesTable({ detail }) {
  const [sort, setSort] = useState({ key: 'operating_margin', dir: -1 });
  const has = (k) =>
    [...detail.matches, ...(detail.reviewMatches || []), ...detail.nearMisses].some(
      (r) => r[k] != null && r[k] !== '',
    );
  const cols = COLS.filter((c) => c.key === 'ticker' || has(c.key));
  const order = (rows) =>
    [...rows].sort((a, b) => {
      const va = a[sort.key];
      const vb = b[sort.key];
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    });
  const head = (c) => (
    <th
      key={c.key}
      scope="col"
      className={c.text ? undefined : 'is-num'}
      aria-sort={sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        className="ssd-sort"
        onClick={() =>
          setSort((s) => ({ key: c.key, dir: s.key === c.key ? -s.dir : c.text ? 1 : -1 }))
        }
      >
        {c.label}
      </button>
    </th>
  );
  const row = (r, i, off) => (
    <tr key={r.ticker} className={off ? 'is-off' : undefined}>
      <td className="ssd-rank">{off ? '' : i + 1}</td>
      {cols.map((c) => (
        <td
          key={c.key}
          className={`${c.text ? '' : 'is-num'}${c.mono || !c.text ? ' ssd-mono' : ''}${
            c.key === 'operating_margin' && !off ? ' is-accent' : ''
          }${c.key === 'holders_change' && r.holders_change != null ? (r.holders_change > 0 ? ' is-up' : r.holders_change < 0 ? ' is-down' : '') : ''}`}
        >
          {c.key === 'name' ? r.name || r.ticker : c.fmt ? c.fmt(r[c.key]) : (r[c.key] ?? 'N/A')}
        </td>
      ))}
    </tr>
  );
  const nearLabel = nearMissLabel(detail);
  return (
    <div className="ssd-table-wrap">
      <table className="ssd-table">
        <caption className="ssd-sr">Matches and near misses, sortable</caption>
        <thead>
          <tr>
            <th scope="col" className="ssd-rank">
              #
            </th>
            {cols.map(head)}
          </tr>
        </thead>
        <tbody>{order(detail.matches).map((r, i) => row(r, i, false))}</tbody>
        {(detail.reviewMatches || []).length ? (
          <tbody>
            <tr className="ssd-near-h">
              <th colSpan={cols.length + 1} scope="rowgroup">
                Passed every condition as filed, pending data review (not ranked):{' '}
                {detail.reviewMatches
                  .map((r) => `${r.ticker}, ${(r.quality?.reasons || []).join('; ')}`)
                  .join(' | ')}
              </th>
            </tr>
            {detail.reviewMatches.map((r, i) => row(r, i, true))}
          </tbody>
        ) : null}
        {detail.nearMisses.length ? (
          <tbody>
            <tr className="ssd-near-h">
              <th colSpan={cols.length + 1} scope="rowgroup">
                {nearLabel
                  ? `Passed every other condition, failed ${nearLabel} (not matches)`
                  : 'Passed every other condition (not matches)'}
              </th>
            </tr>
            {order(detail.nearMisses).map((r, i) => row(r, i, true))}
          </tbody>
        ) : null}
      </table>
    </div>
  );
}

export default function ScreenDashboard({ analysis }) {
  const detail = analysis?.screenDetail || null;
  const bp = useMemo(() => screenBlueprint(detail), [detail]);
  if (!detail || !bp) return null;
  const q =
    detail.periods?.holdingsPrior && detail.periods?.holdings
      ? `${quarterLabel(detail.periods.holdingsPrior)} to ${quarterLabel(detail.periods.holdings)}`
      : null;
  const universe = detail.universeLabel || 'The screened universe';
  const marginCond = detail.conditions.find((c) => c.metric === 'margin');
  const gaps = [...new Set(analysis.limitations || [])].slice(0, 6);
  /* The margin chart's drawn height relative to its width, carried to the flows chart beside
     it (a 7 to 5 split), so the two cards in the row end together. */
  const marginRows = bp.margin.ok ? bp.margin.rows.length + (bp.margin.review?.length || 0) : 0;
  const marginH = marginRows * 26 + (bp.margin.review?.length ? 26 : 0) + 34;
  const flowsHeight = bp.margin.ok ? marginH * 1.25 : 250;
  return (
    <div className="ssd" data-visual="screen-dashboard">
      <div className="ssd-grid ssd-grid--paired">
        {bp.margin.ok ? (
          <Card
            className="ssd-span-7"
            icon="bi-percent"
            title="Operating margin, latest fiscal year"
            sub={`${detail.matches.length} verified ${detail.matches.length === 1 ? 'match' : 'matches'}${detail.nearMisses.length ? ` and ${detail.nearMisses.length} near ${detail.nearMisses.length === 1 ? 'miss' : 'misses'}` : ''}, bar at ${pct(marginCond?.value, 0)}, prior fiscal year marked. Scale: percent of revenue`}
            source="Source: SEC XBRL financial data, latest annual filing. Operating income ÷ revenue."
          >
            <MarginChart m={bp.margin} />
            <ul className="ssd-legend">
              <li>
                <i className="ssd-key is-fill" /> Match (every condition)
              </li>
              {detail.nearMisses.length ? (
                <li>
                  <i className="ssd-key is-off" />{' '}
                  {bp.margin.nearLabel ? `Not a match: failed ${bp.margin.nearLabel}` : 'Near miss'}
                </li>
              ) : null}
              <li>
                <i className="ssd-key is-tick" /> Prior fiscal year
              </li>
              {bp.margin.review?.length ? (
                <li>
                  <i className="ssd-key is-review" /> Pending data review, off the scale
                </li>
              ) : null}
            </ul>
          </Card>
        ) : null}
        {detail.conditions.some((c) => c.metric === 'institutional_breadth_change') ? (
          <Card
            className="ssd-span-5"
            icon="bi-people"
            title="Who added and who left"
            sub={`13F managers that opened or closed a position${q ? `, ${q}` : ''}`}
            source={
              detail.comparableFilers != null
                ? `Source: SEC Form 13F, ${int(detail.comparableFilers)} managers that filed both quarters. Matched by CUSIP.`
                : 'Source: SEC Form 13F, managers that filed both quarters. Matched by CUSIP.'
            }
          >
            {bp.flows.ok ? (
              <>
                <FlowsChart f={bp.flows} height={flowsHeight} />
                <ul className="ssd-legend">
                  <li>
                    <i className="ssd-key is-fill" /> Managers that opened a position (above)
                  </li>
                  <li>
                    <i className="ssd-key is-closed" /> Managers that closed it (below)
                  </li>
                  <li>Net change under each ticker</li>
                </ul>
              </>
            ) : (
              <Missing reason={bp.flows.reason} />
            )}
          </Card>
        ) : null}
        {bp.scatter.ok ? (
          <Card
            className="ssd-span-7"
            icon="bi-broadcast"
            title="Margin against breadth"
            sub="Each bubble is a company; area is revenue. Emerald: every condition met."
            source="Change in 13F managers as a share of the prior quarter's comparable holders."
          >
            <ScatterChart s={bp.scatter} />
          </Card>
        ) : null}
        {bp.funnel.ok ? (
          <Card
            icon="bi-funnel"
            title="How the screen narrowed"
            sub="Each step runs on the survivors of the one before"
            source={`Universe: ${universe}.`}
            className="ssd-card--funnel ssd-span-5"
          >
            <FunnelList f={bp.funnel} />
          </Card>
        ) : null}
      </div>
      {bp.missing.length ? (
        <div className="ssd-missing-list">
          {bp.missing.map((m) => (
            <Missing key={m.part} reason={m.reason} />
          ))}
        </div>
      ) : null}
      <Card
        icon="bi-table"
        title="Matches, key figures"
        sub="Sorted by operating margin. Click a column to sort."
        source="Sources: SEC XBRL financial data and SEC Form 13F. Revenue is the latest filed fiscal year."
        className="ssd-card--table"
      >
        {detail.matches.length || detail.nearMisses.length ? (
          <MatchesTable detail={detail} />
        ) : (
          <p className="ssd-empty" role="status">
            No company passed every condition. That is a computed result, not a missing one.
          </p>
        )}
      </Card>
      <div className="ssd-grid ssd-grid--paired">
        <section
          className="ssd-card ssd-span-6"
          id="sa-screen-checks"
          aria-labelledby="ssd-checks-h"
        >
          <h3 id="ssd-checks-h" className="ssd-eyebrow">
            <i className="bi bi-shield-check" aria-hidden="true" /> Screen checks
          </h3>
          <ul className="ssd-checks">
            {bp.checks.map((c) => (
              <li key={c.id}>
                <span>{c.label}</span>
                <span className={`ssd-check is-${c.status}`}>
                  <i
                    className={`bi ${c.status === 'pass' ? 'bi-check2' : 'bi-exclamation-circle'}`}
                    aria-hidden="true"
                  />
                  {c.detail}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="ssd-card ssd-span-6" aria-labelledby="ssd-gaps-h">
          <h3 id="ssd-gaps-h" className="ssd-eyebrow is-warn">
            <i className="bi bi-exclamation-circle" aria-hidden="true" /> Coverage and data gaps
          </h3>
          {gaps.length ? (
            <ul className="ssd-gaps">
              {gaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          ) : (
            <p className="ssd-sub">No coverage gap was reported for this screen.</p>
          )}
        </section>
      </div>
    </div>
  );
}

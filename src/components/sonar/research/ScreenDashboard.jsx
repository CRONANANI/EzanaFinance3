'use client';

/**
 * ScreenDashboard (P1, Nov 30 2026): the approved screening layout for a Composer financial
 * screen, drawn from the screen's own record (composer/screen-detail.js) through the
 * blueprint in lib/sonar/dashboard/screen-charts.js.
 *
 * Dec 1 2026 (Sonar card colour system and content-aware composition):
 *   - Every card carries its role on its header (sonar-card-colors.css): answer (emerald) for
 *     the ranking, the manager flows, the scatter and the table; method (slate) for the funnel
 *     and the screen checks; caveat (amber) for coverage and data gaps.
 *   - The rows come from screenLayout(): a wide primary chart beside the column of narrow
 *     cards whose natural heights best match it. Nothing is stretched to a neighbour's height.
 *     For the semiconductor screen: margin ranking | manager flows; bubble scatter | funnel
 *     over screen checks; the table; coverage and data gaps.
 *   - The bar and flow charts draw at their measured pixel width (11 to 12px text stays that
 *     size), one 24px row per company, so a chart's height follows its category count.
 *
 * The KPI quartet above the Desk Summary comes from the same blueprint (ResearchBoard).
 * Nothing is hardcoded: every bar, dot and row is a computed value; a chart without its
 * inputs shows why in its own card instead of other data.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  screenBlueprint,
  screenLayout,
  screenLayoutCards,
  quarterLabel,
  scale,
  nearMissLabel,
  LAYOUT_ROW,
} from '@/lib/sonar/dashboard/screen-charts';
import { STATUS_CHIP } from '@/lib/sonar/dashboard/screen-charts';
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

/* The width a chart is drawn at: its box's measured width (SSR and the first paint use the
   fallback, the 7-column width at 1440px). One SVG unit is one CSS pixel, so text and rows
   keep their real size at every width. */
function useBoxWidth(fallback = 600) {
  const ref = useRef(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => {
      const next = Math.round(e.contentRect.width);
      if (next > 0) setW(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

const STATUS_ICON = {
  pass: 'bi-check2',
  warn: 'bi-exclamation-circle',
  load: 'bi-hourglass-split',
  fail: 'bi-x-circle',
  nodata: 'bi-dash-circle',
};

function Card({ icon, title, sub, source, children, role = 'answer', className = '' }) {
  return (
    <section className={`ssd-card role-${role} ${className}`.trim()}>
      <header className="ssd-head">
        <span className="sonar-card__icon ssd-ico" aria-hidden="true">
          <i className={`bi ${icon}`} />
        </span>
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
/* Operating margin, one 24px row per company: matches emerald, near misses slate, rows held
   for data review an amber dashed outline capped at the axis end with the filed value. The
   threshold is the slate dashed line; the prior fiscal year a short tick. */
function MarginChart({ m }) {
  const [ref, width] = useBoxWidth(600);
  const W = Math.max(280, width);
  const L = 56;
  const R = 58;
  const ROW = LAYOUT_ROW;
  const BAR = 12;
  const review = m.review || [];
  const TOP = 22;
  const HEAD = review.length ? ROW : 0;
  const H = TOP + (m.rows.length + review.length) * ROW + HEAD + 24;
  const x = (v) => L + scale(Math.max(0, v), 0, m.max, W - L - R);
  const ticks = [];
  for (let t = 0; t <= m.max + 1e-9; t += 0.2) ticks.push(Number(t.toFixed(2)));
  const bar = (r, y) => (
    <g key={r.ticker} className="ssd-barrow">
      <text
        className={`ssd-tk${r.match && !r.review ? '' : ' is-off'}`}
        x={L - 8}
        y={y + BAR - 2}
        textAnchor="end"
      >
        {r.ticker}
      </text>
      <rect
        className={r.review ? 'ssd-fill-review' : r.match ? 'ssd-fill' : 'ssd-fill-off'}
        x={L}
        y={y}
        width={Math.max(1, x(r.value) - L)}
        height={BAR}
        rx={2}
      >
        <title>{`${r.ticker}: ${pct(r.filed ?? r.value)} operating margin${r.prior != null ? `, prior fiscal year ${pct(r.prior)}` : ''}${r.review ? ' (pending data review)' : ''}`}</title>
      </rect>
      {r.prior != null ? (
        <line className="ssd-prior" x1={x(r.prior)} x2={x(r.prior)} y1={y - 3} y2={y + BAR + 3} />
      ) : null}
      {r.offScale ? (
        <>
          <path
            className="ssd-offscale"
            d={`M${x(m.max) + 2},${y} l7,${BAR / 2} l-7,${BAR / 2} z`}
            aria-hidden="true"
          />
          <text className="ssd-val is-inside" x={x(m.max) - 6} y={y + BAR - 2} textAnchor="end">
            {`${pct(r.filed)} as filed`}
          </text>
        </>
      ) : (
        <text
          className={`ssd-val${r.match && !r.review ? '' : ' is-off'}`}
          x={x(Math.max(r.value, r.prior ?? 0)) + 6}
          y={y + BAR - 2}
        >
          {pct(r.value)}
        </text>
      )}
    </g>
  );
  const reviewTop = TOP + m.rows.length * ROW;
  return (
    <div ref={ref} className="ssd-plot">
      <svg
        className="ssd-svg"
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={`Operating margin, latest fiscal year, for ${m.rows.length} companies with verified comparable figures; emerald bars are matches.${
          review.length
            ? ` ${review.length} held for data review: ${review.map((r) => `${r.ticker} ${pct(r.filed)} as filed`).join(', ')}.`
            : ''
        }`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="ssd-grid" x1={x(t)} x2={x(t)} y1={TOP - 6} y2={H - 20} />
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
              y1={TOP - 8}
              y2={H - 20}
            />
            <text className="ssd-bar-label" x={x(m.threshold) + 4} y={TOP - 10}>
              {`${Math.round(m.threshold * 100)}% bar`}
            </text>
          </g>
        ) : null}
        {m.rows.map((r, i) => bar(r, TOP + i * ROW + (ROW - BAR) / 2))}
        {review.length ? (
          <text className="ssd-group-label" x={L} y={reviewTop + ROW - 8}>
            Pending data review (not ranked)
          </text>
        ) : null}
        {review.map((r, i) => bar(r, reviewTop + HEAD + i * ROW + (ROW - BAR) / 2))}
      </svg>
    </div>
  );
}

/* Who added and who left, as mirrored rows (one 24px row per company): managers that closed a
   position to the left of the centre line (slate), those that opened one to the right
   (emerald), the net change at the row's end. Gross flows stay visible; companies that are not
   matches are drawn at reduced weight. */
function FlowsChart({ f, growPx = 0 }) {
  const [ref, width] = useBoxWidth(440);
  const W = Math.max(260, width);
  const L = 50;
  const R = 42;
  /* Dec 1 2026: beside a taller primary chart the rows take up to 6px more each, so the card
     ends with its neighbour instead of leaving an empty band under it. */
  const ROW = LAYOUT_ROW + Math.min(6, Math.floor(growPx / Math.max(1, f.rows.length)));
  const BAR = 11;
  const TOP = 20;
  const H = TOP + f.rows.length * ROW + 8;
  const mid = L + (W - L - R) / 2;
  const half = (W - L - R) / 2 - 4;
  const step10 = f.max > 50 ? 20 : f.max > 20 ? 10 : 5;
  const top = Math.max(step10, Math.ceil(f.max / step10) * step10);
  const w = (v) => (v / top) * half;
  return (
    <div ref={ref} className="ssd-plot">
      <svg
        className="ssd-svg"
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label="13F managers that closed (left) and opened (right) positions among comparable filers, with the net change for each company."
      >
        {[-1, -0.5, 0.5, 1].map((k) => (
          <g key={k}>
            <line
              className="ssd-grid"
              x1={mid + k * half}
              x2={mid + k * half}
              y1={TOP - 4}
              y2={H - 4}
            />
            <text className="ssd-axis" x={mid + k * half} y={TOP - 8} textAnchor="middle">
              {Math.round(Math.abs(k) * top)}
            </text>
          </g>
        ))}
        <line className="ssd-zero" x1={mid} x2={mid} y1={TOP - 4} y2={H - 4} />
        {f.rows.map((r, i) => {
          const y = TOP + i * ROW + (ROW - BAR) / 2;
          return (
            <g key={r.ticker} className={`ssd-flowrow${r.match ? '' : ' is-off'}`}>
              <text
                className={`ssd-tk${r.match ? '' : ' is-off'}`}
                x={L - 8}
                y={y + BAR - 2}
                textAnchor="end"
              >
                {r.ticker}
              </text>
              <rect
                className="ssd-closed"
                x={mid - w(r.closed) - 1}
                y={y}
                width={w(r.closed)}
                height={BAR}
                rx={2}
              >
                <title>{`${r.ticker}: ${r.closed} managers closed a position`}</title>
              </rect>
              <rect className="ssd-fill" x={mid + 1} y={y} width={w(r.opened)} height={BAR} rx={2}>
                <title>{`${r.ticker}: ${r.opened} managers opened a position`}</title>
              </rect>
              <text
                className={r.net > 0 ? 'ssd-up' : r.net < 0 ? 'ssd-down' : 'ssd-axis'}
                x={W - 4}
                y={y + BAR - 2}
                textAnchor="end"
              >
                {signed(r.net)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* How the screen narrowed: one compact row per step (label, count, a slim bar). Every step is
   slate; the last, the verified result, is emerald. */
function FunnelList({ f }) {
  const last = f.steps.length - 1;
  return (
    <ol className="ssd-funnel">
      {f.steps.map((s, i) => (
        <li key={`${s.label}-${i}`} className={`ssd-fstep${i === last ? ' is-result' : ''}`}>
          <div className="ssd-frow">
            <span className="ssd-flabel">{s.label}</span>
            {s.note ? <span className="ssd-fnote">{s.note}</span> : null}
            <span className="ssd-fcount">{int(s.count)}</span>
          </div>
          <div className="ssd-ftrack">
            <span className="ssd-fbar" style={{ width: `${Math.max(1, s.share * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ── Margin against breadth ────────────────────────────────────────────── */
/* Drawn by SonarBubbleScatter (the Echo bubble field's design). Dec 1 2026: the card colour
   system's marks: qualifies emerald, missed one condition slate, held for review an amber
   dashed ring. Bubble area is revenue (the size key gives two reference sizes). A company held
   for data review sits off the scale, so it is named in the key and not drawn at a false
   position. */
function ScatterChart({ s, detail, growPx = 0 }) {
  const pctTick = (v) => `${v > 0 ? '+' : ''}${(v * 100).toFixed(0)}%`;
  const held = [...(detail?.reviewMatches || []), ...(detail?.unusual || [])]
    .map((r) => r.ticker)
    .filter((t, i, a) => t && a.indexOf(t) === i);
  return (
    <>
      <SonarBubbleScatter
        points={s.points.map((p) => ({
          key: p.ticker,
          label: p.ticker,
          x: p.x,
          y: p.y,
          z: p.size,
          tone: p.match ? 'match' : 'muted',
          title: `${p.ticker}: ${pct(p.x)} operating margin, ${signed(p.change)} 13F managers on ${int(p.base)} (${pctTick(p.y)}), revenue ${usd(p.size)}${p.match ? '' : ', missed a condition'}`,
        }))}
        xLabel="Operating margin, latest FY"
        yLabel="Change in 13F managers, %"
        zLabel="Revenue, latest FY"
        zFormat={(v) =>
          v >= 1e12
            ? `$${+(v / 1e12).toFixed(1)}T`
            : v >= 1e9
              ? `$${+(v / 1e9).toFixed(0)}B`
              : `$${+(v / 1e6).toFixed(0)}M`
        }
        xFormat={(v) => `${(v * 100).toFixed(0)}%`}
        yFormat={pctTick}
        xThreshold={s.threshold}
        yThreshold={0}
        zoneLabel="Both conditions met"
        growPx={growPx}
        ariaLabel="Operating margin against the change in 13F managers as a share of prior holders; bubble area is revenue. Matches sit right of the margin bar and above zero."
      />
      <ul className="ssd-legend">
        <li>
          <i className="ssd-key is-dot is-fill" /> Qualifies
        </li>
        <li>
          <i className="ssd-key is-dot is-off" /> Missed one condition
        </li>
        {held.length ? (
          <li>
            <i className="ssd-key is-dot is-review" /> Held for review, off the scale (not drawn):{' '}
            {held.join(', ')}
          </li>
        ) : null}
      </ul>
    </>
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
            <tr className="ssd-near-h is-held">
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
            <tr className="ssd-near-h is-missed">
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

/* A pair row: the primary card beside its column of narrow cards. When they sit side by side
   and the column is taller, a primary that can grow (the bubble scatter) is given the
   difference as plot height (growPx), so the row ends together without stretching any card's
   data; when they stack (narrow boards), nothing grows. Re-measured on every resize. */
function PairRow({ primary, renderColumn, renderPrimary, columnGrows = false }) {
  const primRef = useRef(null);
  const stackRef = useRef(null);
  /* g: extra height for the primary chart; k: for the first growable card in the column. */
  const [grow, setGrow] = useState({ g: 0, k: 0 });
  useEffect(() => {
    const prim = primRef.current;
    const stack = stackRef.current;
    if (!prim || !stack || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const a = prim.getBoundingClientRect();
      const b = stack.getBoundingClientRect();
      const side = b.left > a.left + 24;
      setGrow((cur) => {
        if (!side) return cur.g || cur.k ? { g: 0, k: 0 } : cur;
        /* Natural heights are the heights less the growth already given; either side grows by
           at most 35% of its natural height, so a chart never becomes a tall strip. */
        const pa = a.height - cur.g;
        const pb = b.height - cur.k;
        const g = Math.max(0, Math.min(Math.round(pb - pa), Math.round(pa * 0.35)));
        const k = columnGrows
          ? Math.max(0, Math.min(Math.round(pa - pb), Math.round(pb * 0.35)))
          : 0;
        return Math.abs(g - cur.g) > 4 || Math.abs(k - cur.k) > 4 ? { g, k } : cur;
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(prim);
    ro.observe(stack);
    return () => ro.disconnect();
  }, [columnGrows]);
  return (
    <div className="ssd-row" data-layout="pair" data-primary={primary}>
      <div className="ssd-col is-primary" ref={primRef}>
        {renderPrimary(grow.g)}
      </div>
      <div className="ssd-col is-stack" ref={stackRef}>
        {renderColumn(grow.k)}
      </div>
    </div>
  );
}

export default function ScreenDashboard({ analysis }) {
  const detail = analysis?.screenDetail || null;
  const bp = useMemo(() => screenBlueprint(detail), [detail]);
  const rows = useMemo(() => (bp ? screenLayout(screenLayoutCards(bp, detail)) : []), [bp, detail]);
  if (!detail || !bp) return null;
  const q =
    detail.periods?.holdingsPrior && detail.periods?.holdings
      ? `${quarterLabel(detail.periods.holdingsPrior)} to ${quarterLabel(detail.periods.holdings)}`
      : null;
  const universe = detail.universeLabel || 'The screened universe';
  const marginCond = detail.conditions.find((c) => c.metric === 'margin');
  const gaps = [...new Set(analysis.limitations || [])].slice(0, 6);

  /* Every card this screen can draw, by id; screenLayout() decides where each goes. */
  const cards = {
    margin: bp.margin.ok ? (
      <Card
        key="margin"
        role="answer"
        icon="bi-percent"
        title="Operating margin, latest fiscal year"
        sub={`${detail.matches.length} verified ${detail.matches.length === 1 ? 'match' : 'matches'}${detail.nearMisses.length ? ` and ${detail.nearMisses.length} near ${detail.nearMisses.length === 1 ? 'miss' : 'misses'}` : ''}, bar at ${pct(marginCond?.value, 0)}, prior fiscal year marked`}
        source="Source: SEC XBRL financial data, latest annual filing. Operating income ÷ revenue."
      >
        <MarginChart m={bp.margin} />
        <ul className="ssd-legend">
          <li>
            <i className="ssd-key is-fill" /> Qualifies (every condition)
          </li>
          {detail.nearMisses.length ? (
            <li>
              <i className="ssd-key is-off" />{' '}
              {bp.margin.nearLabel ? `Missed ${bp.margin.nearLabel}` : 'Missed one condition'}
            </li>
          ) : null}
          <li>
            <i className="ssd-key is-tick" /> Prior fiscal year
          </li>
          {bp.margin.review?.length ? (
            <li>
              <i className="ssd-key is-review" /> Held for data review, off the scale
            </li>
          ) : null}
        </ul>
      </Card>
    ) : null,
    flows: detail.conditions.some((c) => c.metric === 'institutional_breadth_change')
      ? (grow = 0) => (
          <Card
            key="flows"
            role="answer"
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
                <FlowsChart f={bp.flows} growPx={grow} />
                <ul className="ssd-legend">
                  <li>
                    <i className="ssd-key is-closed" /> Closed a position
                  </li>
                  <li>
                    <i className="ssd-key is-fill" /> Opened a position
                  </li>
                  <li>Net change at the end of each row</li>
                </ul>
              </>
            ) : (
              <Missing reason={bp.flows.reason} />
            )}
          </Card>
        )
      : null,
    scatter: bp.scatter.ok
      ? (grow = 0) => (
          <Card
            key="scatter"
            role="answer"
            icon="bi-bullseye"
            title="Margin against breadth"
            sub="Each bubble is a company; bubble area is revenue"
            source="Change in 13F managers as a share of the prior quarter's comparable holders."
          >
            <ScatterChart s={bp.scatter} detail={detail} growPx={grow} />
          </Card>
        )
      : null,
    funnel: bp.funnel.ok ? (
      <Card
        key="funnel"
        role="method"
        icon="bi-funnel"
        title="How the screen narrowed"
        sub="Each step runs on the survivors of the one before"
        source={`Universe: ${universe}.`}
        className="ssd-card--funnel"
      >
        <FunnelList f={bp.funnel} />
      </Card>
    ) : null,
    checks: bp.checks.length ? (
      <section
        key="checks"
        className="ssd-card role-method ssd-card--checks"
        id="sa-screen-checks"
        aria-labelledby="ssd-checks-h"
      >
        <h3 id="ssd-checks-h" className="ssd-eyebrow">
          <span className="sonar-card__icon" aria-hidden="true">
            <i className="bi bi-list-check" />
          </span>
          <span className="sonar-card__eyebrow">Screen checks</span>
        </h3>
        <ul className="ssd-checks">
          {bp.checks.map((c) => (
            <li key={c.id}>
              <span>{c.label}</span>
              <span className={`ssd-check status status--${STATUS_CHIP[c.status] || 'count'}`}>
                <i className={`bi ${STATUS_ICON[c.status] || 'bi-dot'}`} aria-hidden="true" />
                {c.detail}
              </span>
            </li>
          ))}
        </ul>
      </section>
    ) : null,
  };

  /* A card by id; a growable card (a function) is given its extra plot height. */
  const card = (id, grow = 0) => (typeof cards[id] === 'function' ? cards[id](grow) : cards[id]);

  return (
    <div className="ssd" data-visual="screen-dashboard">
      {rows.map((r) =>
        r.kind === 'pair' ? (
          <PairRow
            key={`pair-${r.primary}`}
            primary={r.primary}
            columnGrows={typeof cards[r.column[0]] === 'function'}
            renderColumn={(grow) => r.column.map((id, i) => card(id, i === 0 ? grow : 0))}
            renderPrimary={(grow) => card(r.primary, grow)}
          />
        ) : r.kind === 'split' ? (
          <div key={`split-${r.ids.join('-')}`} className="ssd-row is-split" data-layout="split">
            {r.ids.map((id) => (
              <div key={id} className="ssd-col">
                {card(id)}
              </div>
            ))}
          </div>
        ) : (
          <div key={`full-${r.id}`} className="ssd-row is-full" data-layout="full">
            {card(r.id)}
          </div>
        ),
      )}
      {bp.missing.length ? (
        <div className="ssd-missing-list">
          {bp.missing.map((m) => (
            <Missing key={m.part} reason={m.reason} />
          ))}
        </div>
      ) : null}
      <Card
        role="answer"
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
      <section className="ssd-card role-caveat ssd-card--gaps" aria-labelledby="ssd-gaps-h">
        <h3 id="ssd-gaps-h" className="ssd-eyebrow">
          <span className="sonar-card__icon" aria-hidden="true">
            <i className="bi bi-exclamation-triangle" />
          </span>
          <span className="sonar-card__eyebrow">Coverage and data gaps</span>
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
  );
}

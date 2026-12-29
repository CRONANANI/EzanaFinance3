'use client';

/**
 * Top Performing Politicians card for the Inside the Capitol page.
 *
 * Data source: /api/politicians/top-performers, which reads from the
 * precomputed `politician_annual_performance` table, rebuilt with the realized
 * returns job (lib/politicians/annual-realized.js).
 *
 * IMPORTANT — methodology disclosure:
 *   These numbers are *estimated* return on disclosed trades, not actual
 *   portfolio return. Congressional disclosures report amounts only as
 *   ranges and don't match buys to specific sells, so a purchase is matched to
 *   the next disclosed sale and sized at the middle of its range. Purchases
 *   not sold yet are left out.
 *   The Info button exposes this directly in the UI — do not remove it.
 */

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { CHART } from '@/lib/chart-theme';

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = (() => {
  const years = [];
  for (let y = CURRENT_YEAR; y >= 2016; y--) years.push(String(y));
  years.push('all');
  return years;
})();

const PARTY_COLORS = {
  R: 'var(--negative)',
  D: '#3b82f6',
  I: '#a855f7',
};

function slugify(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function shortName(fullName) {
  if (!fullName) return '';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName;
  return `${parts[0][0]}. ${parts[parts.length - 1]}`;
}

function formatCurrency(n) {
  const num = Number(n) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}k`;
  return `${sign}$${Math.round(abs)}`;
}

export function TopPerformingPoliticiansCard({ onOpenPolitician }) {
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [showMethodology, setShowMethodology] = useState(false);
  const [performers, setPerformers] = useState([]);
  const [leftOut, setLeftOut] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);

    const q = encodeURIComponent(year);
    fetch(`/api/politicians/top-performers?year=${q}&limit=10`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) {
          const base = d?.error || `Request failed (${r.status})`;
          const code = d?.code ? ` · ${d.code}` : '';
          throw new Error(`${base}${code}`);
        }
        if (d?.error) throw new Error(d.error);
        setPerformers(Array.isArray(d?.performers) ? d.performers : []);
        setLeftOut(Number(d?.leftOut) || 0);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || 'Unknown error');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [year, retryNonce]);

  const chartData = useMemo(
    () =>
      performers.map((p) => ({
        name: shortName(p.politician_name),
        fullName: p.politician_name,
        pnl: Math.round(Number(p.estimated_pnl) || 0),
        party: p.party,
        chamber: p.chamber,
        trades: p.num_trades,
        biggestWinner: p.biggest_winner_symbol,
        returnPct: p.estimated_return_pct != null ? Number(p.estimated_return_pct) : null,
      })),
    [performers],
  );

  const yearLabel = year === 'all' ? 'All-time (2016–present)' : year;
  const maxPnl = chartData.reduce((m, r) => Math.max(m, r.pnl), 0);

  return (
    <section className="itc-top-perf" data-capitol-card>
      <header className="itc-top-perf-hdr">
        <div className="itc-top-perf-hdr-main">
          <h3 className="itc-top-perf-title">Top Performing Politicians</h3>
          <p className="itc-top-perf-sub">
            Estimated gain on closed trades, by year of sale · {yearLabel}
          </p>
        </div>

        <div className="itc-top-perf-controls">
          <label className="itc-top-perf-year-lbl" htmlFor="itc-top-perf-year">
            Year
          </label>
          <select
            id="itc-top-perf-year"
            className="itc-top-perf-year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            {YEAR_OPTIONS.map((y) => (
              <option key={y} value={y}>
                {y === 'all' ? 'All-time' : y}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="itc-top-perf-info-btn"
            aria-label="About this data"
            aria-pressed={showMethodology}
            onClick={() => setShowMethodology((v) => !v)}
          >
            <i className="bi bi-info-circle" />
          </button>
        </div>
      </header>

      {showMethodology && (
        <div className="itc-top-perf-method" role="note">
          <strong>How this is calculated:</strong> Each disclosed purchase is matched to the
          member&apos;s next disclosed sale of the same stock, and counted in the year of the sale.
          Its gain is the price change times the middle of the disclosed range, before dividends,
          taxes and fees. Filings give ranges and not amounts, so these are <em>estimates</em>.
          Purchases not sold yet, options and private assets are missing, so it is not a portfolio
          return. Members with fewer than five closed trades, or with prices for under 60% of them,
          are left out
          {leftOut ? ` (${leftOut} here)` : ''}.
        </div>
      )}

      {isLoading ? (
        <div className="itc-top-perf-state">Loading performance data…</div>
      ) : error ? (
        <div className="itc-top-perf-state itc-top-perf-state--error">
          <p>Could not load performance data.</p>
          <p className="itc-top-perf-err-detail">{error}</p>
          <button
            type="button"
            className="itc-top-perf-retry"
            onClick={() => setRetryNonce((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      ) : chartData.length === 0 ? (
        <div className="itc-top-perf-state">
          No member has enough closed and priced trades for {yearLabel} yet.
        </div>
      ) : (
        <div className="itc-top-perf-body">
          <div className="itc-top-perf-chart w-full min-w-0 overflow-x-auto">
            <ResponsiveContainer
              width="100%"
              height={Math.max(220, chartData.length * 28)}
              minHeight={220}
            >
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <XAxis
                  tickMargin={CHART.xTickMargin}
                  type="number"
                  tick={CHART.tick}
                  tickFormatter={(v) => formatCurrency(v)}
                  domain={[0, maxPnl > 0 ? 'auto' : 1]}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickMargin={CHART.yTickMargin}
                  type="category"
                  dataKey="name"
                  tick={CHART.tick}
                  width={72}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(16,185,129,0.06)' }}
                  contentStyle={{
                    background: 'rgba(17, 24, 39, 0.95)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#f0f6fc',
                  }}
                  formatter={(v) => [formatCurrency(v), 'Estimated gain']}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName ?? label}
                />
                <Bar dataKey="pnl" radius={[0, 4, 4, 0]}>
                  {chartData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={
                        entry.pnl < 0 ? '#6b7280' : PARTY_COLORS[entry.party] || 'var(--emerald)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <ol className="itc-top-perf-list">
            {chartData.map((p, i) => {
              const pol = performers[i];
              const slug = slugify(pol?.politician_name);
              const pnlClass = p.pnl >= 0 ? 'pos' : 'neg';
              const partyLabel =
                p.party === 'D'
                  ? 'Democrat'
                  : p.party === 'R'
                    ? 'Republican'
                    : p.party === 'I'
                      ? 'Independent'
                      : null;

              return (
                <li key={pol?.politician_id ?? p.fullName} className="itc-top-perf-row">
                  <span className="itc-top-perf-rank">{i + 1}</span>
                  <div className="itc-top-perf-id">
                    {slug ? (
                      <Link
                        href={`/inside-the-capitol/${slug}`}
                        className="itc-top-perf-name"
                        onClick={() => onOpenPolitician?.()}
                      >
                        {p.fullName}
                      </Link>
                    ) : (
                      <span className="itc-top-perf-name">{p.fullName}</span>
                    )}
                    <span className="itc-top-perf-meta">
                      {p.chamber === 'senate' ? 'Senate' : 'House'}
                      {partyLabel ? ` · ${partyLabel}` : ''} · {p.trades} closed trades
                      {p.biggestWinner ? ` · top: $${p.biggestWinner}` : ''}
                    </span>
                  </div>
                  <div className={`itc-top-perf-pnl ${pnlClass}`}>
                    {p.pnl >= 0 ? '+' : ''}
                    {formatCurrency(p.pnl)}
                    {Number.isFinite(p.returnPct) && (
                      <span className="itc-top-perf-pct">
                        {p.returnPct >= 0 ? '+' : ''}
                        {p.returnPct.toFixed(1)}%
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <footer className="itc-top-perf-foot">
        Source: House and Senate disclosures. Closing prices adjusted for splits. Estimated gain on
        closed trades only.
      </footer>
    </section>
  );
}

export default TopPerformingPoliticiansCard;

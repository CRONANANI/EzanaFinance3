'use client';

/**
 * Dashboard sections (Dec 27 2026 redesign, docs/EZANA_BRANDING_GUIDE.md section 28). Every
 * section reads the one derived snapshot from src/lib/dashboard/derive.js, so the same number
 * never disagrees with itself across cards.
 */
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import s from '@/app/(dashboard)/home-dashboard/dashboard.module.css';
import {
  HOLDING_RANGES,
  HOLDINGS_PAGE,
  NA,
  SNAPSHOT_RANGES,
  TXN_ROWS,
  assetFilters,
  diversificationBadge,
  fmtCompactMoney,
  fmtDate,
  fmtMoney,
  fmtShares,
  fmtSignedMoney,
  fmtSignedPct,
  riskBadge,
  tone,
} from '@/lib/dashboard/derive';
import { BENCHMARKS, lastReading, rangesBeyond } from '@/lib/dashboard/performance';
import { formatTickByRange } from '@/lib/home/comparison-rows';
import { EzDonut } from '@/components/charts/EzDonut';
import { ContributionBars } from '@/components/charts/ContributionBars';
import { SeriesLegend } from '@/components/charts/SeriesLegend';
import { ActionButton, AssetLogo, Table, TBody, TD, TH, THead, TR } from '@/components/ds';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  InfoTip,
  Segmented,
  Signed,
  Skeleton,
  cx,
} from './primitives';

/* The Home page's chart, on its own chunk so the chart library stays out of first load. */
const PortfolioComparisonChart = dynamic(
  () =>
    import('@/components/home/PortfolioComparisonChart').then((m) => m.PortfolioComparisonChart),
  { ssr: false, loading: () => <div className={cx(s.skel, s.chartHold)} aria-hidden="true" /> },
);

const tradeHref = (t) => `/trading/mock?symbol=${encodeURIComponent(t)}`;

/* ── B · Greeting and actions ───────────────────────────────────────── */

export function Greeting({ firstName, greeting, longDate, data, mode, loading }) {
  const pct = data?.totals.totalReturnPct;
  let line;
  if (loading) {
    line = <span className={s.skel} style={{ display: 'inline-block', width: 360, height: 16 }} />;
  } else if (mode === 'none') {
    line = <>Connect a brokerage or start mock trading to see your portfolio here.</>;
  } else if (pct == null) {
    line = <>Your portfolio summary updates as your linked accounts sync.</>;
  } else {
    const subject = mode === 'mock' ? 'Your mock portfolio is' : 'Your portfolio is';
    const basis = mode === 'mock' ? 'since inception' : 'against cost basis';
    line = (
      <>
        {subject} {pct < 0 ? 'down' : 'up'}{' '}
        <strong>
          <Signed value={pct}>{fmtSignedPct(pct)}</Signed>
        </strong>{' '}
        {basis}
        {longDate ? ` as of ${longDate}` : ''}.
      </>
    );
  }
  return (
    <div className={s.greet}>
      <p className={s.eyebrow}>Portfolio</p>
      <h1 className={s.h1}>
        {greeting ? `Good ${greeting}, ${firstName}` : `Welcome back, ${firstName}`}
      </h1>
      <p className={s.sub}>{line}</p>
    </div>
  );
}

/** Trade, Deposit funds and Rebalance, under the metrics. */
export function DashboardActions() {
  return (
    <div className={s.actions}>
      <ActionButton variant="primary" icon="bi-arrow-left-right" href="/trading/mock">
        Trade
      </ActionButton>
      <ActionButton icon="bi-bank" href="/trading">
        Deposit funds
      </ActionButton>
      <ActionButton
        icon="bi-sliders"
        disabled
        title="Rebalancing is coming soon"
        aria-describedby="db-rebalance-note"
      >
        Rebalance
      </ActionButton>
      <span id="db-rebalance-note" className={s.srOnly}>
        Coming soon
      </span>
    </div>
  );
}

/* ── C · Metrics ────────────────────────────────────────────────────── */

const TIPS = {
  return:
    'Your total gain or loss since you started, as a share of what you started with. Linked accounts are measured against cost basis.',
  risk: 'How exposed and concentrated your portfolio is: the share you have invested and how much rides on your largest holdings and sectors. 0 is all cash, 10 is one stock. It does not measure price swings.',
  div: 'How evenly your money is spread across holdings and sectors. Ten or more similar-sized holdings across five or more sectors scores 100.',
};

function Metric({ icon, label, tip, children }) {
  return (
    <div className={s.metric}>
      <div className={s.metricHead}>
        <i className={`bi ${icon}`} aria-hidden="true" />
        <span>{label}</span>
        {tip ? <InfoTip label={label.toLowerCase()} text={tip} /> : null}
      </div>
      {children}
    </div>
  );
}

const Missing = () => <span className={cx(s.metricValue, s.muted)}>{NA}</span>;

function Score({ value, of, badge }) {
  if (value == null) return <Missing />;
  return (
    <>
      <span className={s.metricValue}>
        {value} <span className={s.metricOf}>/ {of}</span>
      </span>
      <span className={s.metricSub}>
        <Badge badge={badge} />
      </span>
    </>
  );
}

export function MetricRow({ data, loading }) {
  if (loading || !data) {
    return (
      <section className={s.metrics} aria-label="Key metrics" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={s.metric}>
            <div className={s.skel} style={{ height: 14, width: '80%' }} />
            <div className={s.skel} style={{ height: 24, width: '65%' }} />
            <div className={s.skel} style={{ height: 16, width: '75%' }} />
          </div>
        ))}
      </section>
    );
  }
  const { totals, scores, bestPerformer } = data;
  return (
    <section className={s.metrics} aria-label="Key metrics">
      <Metric icon="bi-graph-up-arrow" label="Portfolio return" tip={TIPS.return}>
        {totals.totalReturnPct == null ? (
          <Missing />
        ) : (
          <>
            <Signed value={totals.totalReturnPct} className={s.metricValue}>
              {fmtSignedPct(totals.totalReturnPct)}
            </Signed>
            <Signed value={totals.totalPnl} className={s.metricSub}>
              {fmtSignedMoney(totals.totalPnl)}
            </Signed>
          </>
        )}
      </Metric>
      <Metric icon="bi-trophy" label="Best performer">
        {bestPerformer ? (
          <>
            <span className={s.metricValue}>{bestPerformer.ticker}</span>
            <Signed value={bestPerformer.returnPct} className={s.metricSub}>
              {fmtSignedPct(bestPerformer.returnPct)}
            </Signed>
          </>
        ) : (
          <Missing />
        )}
      </Metric>
      <Metric icon="bi-shield" label="Risk score" tip={TIPS.risk}>
        <Score value={scores.risk?.toFixed(1)} of={10} badge={riskBadge(scores.risk)} />
      </Metric>
      <Metric icon="bi-layers" label="Diversification" tip={TIPS.div}>
        <Score
          value={scores.diversification}
          of={100}
          badge={diversificationBadge(scores.diversification)}
        />
      </Metric>
    </section>
  );
}

/* ── D · Portfolio performance ──────────────────────────────────────── */

const PORTFOLIO = { key: 'portfolio', label: 'Portfolio', color: 'var(--emerald)' };

export function rangeLabel(range, custom) {
  if (range !== 'CUSTOM') return range;
  if (!custom?.start || !custom?.end) return 'Custom';
  return `${fmtDate(+custom.start).replace(/, \d{4}$/, '')} to ${fmtDate(+custom.end)}`;
}

const TICKS = { prior: 'Prior close', latest: 'Latest' };

export function PerformanceCard({ perf, range, onRange, custom, onCustom, mode }) {
  const [hidden, setHidden] = useState(() => new Set());
  const { rows, loading, error, note } = perf;
  const items = [PORTFOLIO, ...BENCHMARKS]
    .filter((x) => x.key !== 'portfolio' || mode !== 'none')
    .map((x) => {
      const pct = lastReading(rows, x.key);
      return {
        ...x,
        pct,
        pctText: loading ? '' : fmtSignedPct(pct),
        on: pct != null && !hidden.has(x.key),
        disabled: pct == null,
      };
    });
  const lines = items.filter((x) => x.on);
  const formatTick = (at) => TICKS[at] || formatTickByRange(at, range);
  const label = rangeLabel(range, custom);
  const summary =
    !loading && lines.length
      ? `Returns over ${label}: ${lines.map((l) => `${l.label} ${l.pctText}`).join(', ')}.`
      : undefined;

  return (
    <Card
      title="Portfolio performance"
      className={s.perf}
      data-tour="db-snapshot"
      titleExtra={
        <InfoTip
          label="portfolio performance"
          text={
            mode === 'linked'
              ? 'Every line starts at 0% on the same day. Your line follows the recorded value of your linked accounts, so money you add or take out moves it too. It is a change in value, not a pure investment return.'
              : 'Every line starts at 0% on the same day, one point per trading session. Your line is your trade history replayed at each day’s closing prices, cash included.'
          }
        />
      }
      tools={
        <SeriesLegend
          items={items}
          onToggle={(key) =>
            setHidden((prev) => {
              const next = new Set(prev);
              if (!next.delete(key)) next.add(key);
              return next;
            })
          }
        />
      }
    >
      {error && !rows.length ? (
        <div className={s.chartHold}>
          <ErrorState message="Couldn't load performance history." onRetry={perf.reload} />
        </div>
      ) : (
        <PortfolioComparisonChart
          data={rows}
          series={lines.map((l) => ({
            key: l.key,
            label: l.label,
            color: l.color,
            lead: l.key === 'portfolio',
          }))}
          timeframe={range}
          ranges={SNAPSHOT_RANGES}
          disabledRanges={rangesBeyond(perf.startedAt)}
          onTimeframeChange={(r) => r !== 'CUSTOM' && onRange(r)}
          onCustomDateChange={onCustom}
          formatTick={formatTick}
          loading={loading}
          showChip={false}
          summary={summary}
          emptyText={
            lines.length || !rows.length
              ? 'No history for this range yet'
              : 'Pick a line above to draw it'
          }
          height={248}
        />
      )}
      {note && !loading ? (
        <p className={s.note} role="status">
          {note}
        </p>
      ) : null}
    </Card>
  );
}

/* ── E · My holdings ────────────────────────────────────────────────── */

function Pager({ page, count, onPage }) {
  if (count < 2) return null;
  const start = Math.max(0, Math.min(page - 2, count - 5));
  const pages = Array.from({ length: Math.min(5, count) }, (_, i) => start + i);
  return (
    <nav className={s.pager} aria-label="Holdings pages">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <i className="bi bi-chevron-left" aria-hidden="true" />
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          aria-label={`Page ${p + 1}`}
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onPage(p)}
        >
          {p + 1}
        </button>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= count - 1}
        onClick={() => onPage(page + 1)}
      >
        <i className="bi bi-chevron-right" aria-hidden="true" />
      </button>
    </nav>
  );
}

/** Money or a clear N/A: a missing figure never reads as zero. */
const Money = ({ value }) =>
  value == null || !Number.isFinite(value) ? (
    <span className={s.muted}>{NA}</span>
  ) : (
    fmtMoney(value)
  );

export function HoldingsCard({ data, loading, error, onRetry, range, onRange, mode }) {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('All');
  const all = useMemo(() => data?.holdings ?? [], [data]);
  const filters = assetFilters(all);
  const active = filters.includes(filter) ? filter : 'All';
  const holdings = active === 'All' ? all : all.filter((h) => h.assetClass === active);
  const count = Math.max(1, Math.ceil(holdings.length / HOLDINGS_PAGE));
  const current = Math.min(page, count - 1);
  const from = current * HOLDINGS_PAGE;
  const rows = holdings.slice(from, from + HOLDINGS_PAGE);
  const today = range === '1D';

  let body;
  if (loading) body = <Skeleton rows={11} height={36} gap={16} />;
  else if (error) body = <ErrorState onRetry={onRetry} />;
  else if (!all.length)
    body = (
      <EmptyState
        icon="bi-briefcase"
        message={
          mode === 'none'
            ? 'No holdings yet. Connect a brokerage or start mock trading.'
            : 'No open positions yet.'
        }
        action={<ActionButton href="/trading/mock">Start trading</ActionButton>}
      />
    );
  else
    body = (
      <>
        <div className={s.toolbar}>
          <Segmented
            options={filters}
            value={active}
            onChange={(f) => {
              setFilter(f);
              setPage(0);
            }}
            label="Asset type"
            words
          />
          <span className={s.toolbarEnd}>
            <span className={s.toolbarLabel}>Period</span>
            <Segmented
              options={HOLDING_RANGES}
              value={range}
              onChange={onRange}
              label="Performance period"
            />
          </span>
        </div>
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll area must be reachable by keyboard */}
        <div className={s.scrollX} role="region" aria-label="Holdings table" tabIndex={0}>
          <Table variant="finance" className={s.holdTable}>
            <caption className={s.srOnly}>Your holdings, largest first</caption>
            <THead>
              <TR>
                <TH scope="col">Ticker</TH>
                <TH scope="col">Company</TH>
                <TH scope="col" numeric>
                  Shares
                </TH>
                <TH scope="col" numeric>
                  Avg. cost
                </TH>
                <TH scope="col" numeric>
                  Price
                </TH>
                <TH scope="col" numeric>
                  Market value
                </TH>
                <TH
                  scope="col"
                  numeric
                  title={
                    today
                      ? "Today's price move"
                      : 'Return since you bought it, against average cost'
                  }
                >
                  {today ? 'Today' : 'P&L'}
                </TH>
                <TH scope="col" className={s.r}>
                  Action
                </TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((h) => {
                const pct = today ? h.dayChangePct : h.unrealizedPnlPct;
                const abs = today ? h.dayChangeAbs : h.unrealizedPnl;
                return (
                  <TR key={h.ticker}>
                    <TD>
                      <span className={s.asset}>
                        <AssetLogo ticker={h.ticker} size={28} />
                        <span className={s.ticker}>{h.ticker}</span>
                      </span>
                    </TD>
                    <TD className={s.company} title={h.company || undefined}>
                      {h.company || <span className={s.muted}>{NA}</span>}
                    </TD>
                    <TD numeric>{fmtShares(h.quantity)}</TD>
                    <TD numeric>
                      <Money value={h.avgCost} />
                    </TD>
                    <TD numeric>
                      <Money value={h.price} />
                    </TD>
                    <TD numeric className={s.strong}>
                      <Money value={h.value} />
                    </TD>
                    <TD numeric title={abs == null ? undefined : fmtSignedMoney(abs)}>
                      {pct == null ? (
                        <span className={s.muted}>{NA}</span>
                      ) : (
                        <Signed value={pct}>{fmtSignedPct(pct)}</Signed>
                      )}
                    </TD>
                    <TD className={s.r}>
                      <ActionButton
                        variant="row"
                        href={tradeHref(h.ticker)}
                        aria-label={`Trade ${h.ticker}`}
                      >
                        Trade
                      </ActionButton>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
        <div className={s.tableFoot}>
          <span>
            {today
              ? "Showing today's move for each holding."
              : "P&L is the return since you bought each holding. Pick 1D for today's move."}
          </span>
          <Pager page={current} count={count} onPage={setPage} />
        </div>
      </>
    );

  return (
    <Card
      title="My holdings"
      titleExtra={!loading && all.length ? <span className={s.count}>({all.length})</span> : null}
      className={s.holdings}
      tools={
        <ActionButton size="sm" href="/trading/mock" iconEnd="bi-box-arrow-up-right">
          View full portfolio
        </ActionButton>
      }
    >
      {body}
    </Card>
  );
}

/* ── F · Portfolio overview ─────────────────────────────────────────── */

export function OverviewCard({ data, loading, change, changeLoading, range, custom, mode }) {
  const t = data?.totals;
  const facts = [
    {
      icon: 'bi-cash-stack',
      label: 'Cash balance',
      title: mode === 'linked' ? 'Held at your institution' : undefined,
      value: <Money value={t?.cashBalance} />,
    },
    {
      icon: 'bi-bar-chart-line',
      label: 'Total P&L',
      value:
        t?.totalPnl == null ? (
          <span className={s.muted}>{NA}</span>
        ) : (
          <Signed value={t.totalPnl}>{fmtSignedMoney(t.totalPnl)}</Signed>
        ),
    },
    { icon: 'bi-briefcase', label: 'Open positions', value: t?.openPositions ?? NA },
  ];
  return (
    <Card title="Portfolio overview" className={s.overview}>
      {loading ? (
        <Skeleton rows={4} height={38} gap={20} />
      ) : (
        <>
          <div className={s.current}>
            <span className={s.factLabel}>
              <i className="bi bi-wallet2" aria-hidden="true" />
              Current value
            </span>
            <span className={s.currentValue}>
              <Money value={t?.currentValue} />
            </span>
            <span className={s.currentChange}>
              {change ? (
                <>
                  <Signed value={change.pct}>{fmtSignedPct(change.pct)}</Signed>
                  <Signed value={change.abs}>{fmtSignedMoney(change.abs)}</Signed>
                </>
              ) : (
                <span className={s.muted}>{changeLoading ? 'Loading' : NA}</span>
              )}
              <span className={s.muted}>{rangeLabel(range, custom)}</span>
            </span>
          </div>
          <dl className={s.facts}>
            {facts.map((f) => (
              <div key={f.label} title={f.title}>
                <dt className={s.factLabel}>
                  <i className={`bi ${f.icon}`} aria-hidden="true" />
                  {f.label}
                </dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Card>
  );
}

/* ── G · Total profits ──────────────────────────────────────────────── */

export function ProfitsCard({ data, loading }) {
  const totals = data?.totals;
  const profits = data?.profits;
  let body;
  if (loading) body = <Skeleton rows={8} height={22} gap={14} />;
  else if (!profits?.rows.length && totals?.totalPnl == null)
    body = <EmptyState icon="bi-bar-chart" message="No positions to show yet." />;
  else
    body = (
      <div className={s.profitBody}>
        <div className={s.profitSide}>
          <span className={s.factLabel}>Total profit or loss</span>
          <Signed value={totals?.totalPnl} className={s.profitBig}>
            {fmtSignedMoney(totals?.totalPnl)}
          </Signed>
          {totals?.totalReturnPct == null ? null : (
            <span className={s.sub}>
              <Signed value={totals.totalReturnPct}>{fmtSignedPct(totals.totalReturnPct)}</Signed>{' '}
              total return
            </span>
          )}
          <dl className={s.facts}>
            <div>
              <dt className={s.factLabel}>Unrealized, open</dt>
              <dd>
                <Signed value={profits.unrealized}>{fmtSignedMoney(profits.unrealized)}</Signed>
              </dd>
            </div>
            <div>
              <dt className={s.factLabel}>Realized, closed</dt>
              <dd>
                <Signed value={profits.realized}>{fmtSignedMoney(profits.realized)}</Signed>
              </dd>
            </div>
          </dl>
        </div>
        <div className={s.profitChart}>
          {profits.rows.length ? (
            <>
              <h3 className={s.subTitle}>
                Contribution by holding
                {profits.count > profits.rows.length
                  ? `, largest ${profits.rows.length} of ${profits.count}`
                  : ''}
              </h3>
              <ContributionBars
                label="Unrealized profit and loss by holding"
                rows={profits.rows.map((r) => ({
                  key: r.ticker,
                  label: r.ticker,
                  value: r.pnl,
                  valueText: fmtSignedMoney(r.pnl),
                  detail: `${r.company || r.ticker}: ${fmtSignedPct(r.returnPct)} since purchase, ${r.weightPct.toFixed(1)}% of your portfolio`,
                }))}
              />
            </>
          ) : (
            <p className={s.note}>Profit by position appears once you hold something.</p>
          )}
        </div>
      </div>
    );
  return (
    <Card title="Total profits" className={s.profits}>
      {body}
    </Card>
  );
}

/* ── H · Sector distribution ────────────────────────────────────────── */

function shadeClass(slice, i) {
  if (slice.isCash) return s.sCash;
  if (slice.name === 'Other') return s.sOther;
  return s[`s${Math.min(i, 4)}`];
}

export function SectorCard({ data, loading }) {
  const sectors = data?.sectors ?? [];
  const total = data?.totals.currentValue;
  /* Hovering a slice or a legend row lights both (Nov 19, 2026). */
  const [active, setActive] = useState(null);
  const arcs = sectors.map((x, i) => ({
    key: x.name,
    label: x.name,
    value: x.value,
    pct: x.pct,
    className: shadeClass(x, i),
  }));
  const label = sectors.map((x) => `${x.name} ${x.pct}%`).join(', ');

  let body;
  if (loading) body = <Skeleton rows={5} height={18} />;
  else if (!sectors.length)
    body = (
      <EmptyState
        icon="bi-pie-chart"
        message="Your sector breakdown appears once you hold something."
      />
    );
  else
    body = (
      <div className={s.sectorBody}>
        <EzDonut
          className={s.donut}
          segments={arcs}
          size={112}
          stroke={14}
          active={active}
          onActiveChange={setActive}
          ariaLabel={`Sector distribution: ${label}`}
          renderCenter={(seg) =>
            seg ? (
              <>
                <span className={s.donutLabel}>{seg.label}</span>
                <span className={s.donutTotal}>{fmtCompactMoney(seg.value)}</span>
                <span className={s.donutPct}>{seg.pct}%</span>
              </>
            ) : (
              <>
                <span className={s.donutLabel}>Total</span>
                <span className={s.donutTotal}>{fmtCompactMoney(total)}</span>
              </>
            )
          }
        />
        <ul className={s.legend}>
          {arcs.map((a) => (
            <li
              key={a.key}
              data-active={active === a.key ? 'true' : undefined}
              onMouseEnter={() => setActive(a.key)}
              onMouseLeave={() => setActive(null)}
            >
              <span className={cx(s.swatch, a.className)} aria-hidden="true" />
              <span className={s.legendName}>{a.label}</span>
              <span className={s.num} style={{ fontWeight: 600 }}>
                {a.pct}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <Card
      title="Sector distribution"
      titleExtra={
        <InfoTip
          label="sector distribution"
          text="The share of your portfolio value in each sector, with cash shown on its own. Shares are rounded so they add up to 100%."
        />
      }
      className={s.sectors}
      data-tour="db-sectors"
    >
      {body}
    </Card>
  );
}

/* ── I · Recent transactions ────────────────────────────────────────── */

export function TransactionsCard({ data, loading, mode }) {
  const rows = (data?.transactions ?? []).slice(0, TXN_ROWS);
  let body;
  if (loading) body = <Skeleton rows={6} height={36} gap={16} />;
  else if (!rows.length)
    body = (
      <EmptyState
        icon="bi-receipt"
        message={mode === 'linked' ? 'Linked account activity will appear here.' : 'No trades yet.'}
      />
    );
  else
    body = (
      <Table variant="finance" className={s.txTable}>
        <caption className={s.srOnly}>Most recent transactions, newest first</caption>
        <THead>
          <TR>
            <TH scope="col">Date</TH>
            <TH scope="col">Ticker</TH>
            <TH scope="col">Type</TH>
            <TH scope="col" numeric>
              Amount
            </TH>
          </TR>
        </THead>
        <TBody>
          {rows.map((t) => (
            <TR key={t.id}>
              <TD title={`Transaction ${t.ref}`}>{t.date}</TD>
              <TD className={s.ticker} title={t.company || undefined}>
                {t.ticker || NA}
              </TD>
              <TD>
                <Badge badge={t.type} />
              </TD>
              <TD numeric className={cx(s.strong, s[tone(t.amount)])}>
                {fmtSignedMoney(t.amount)}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    );
  return (
    <Card
      title="Recent transactions"
      className={s.txns}
      tools={
        rows.length ? (
          <Link href="/trading/mock" className={s.link}>
            View all
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
        ) : null
      }
    >
      {body}
    </Card>
  );
}

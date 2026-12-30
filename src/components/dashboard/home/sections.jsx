'use client';

/**
 * Dashboard sections (Dec 27 2026 redesign, docs/EZANA_BRANDING_GUIDE.md section 28). Every
 * section reads the one derived snapshot from src/lib/dashboard/derive.js, so the same number
 * never disagrees with itself across cards.
 */
import {
  SummaryMetric,
  SummaryMetrics,
  SummaryMetricsSkeleton,
} from '@/components/ds/SummaryMetric';
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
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
import { DonutLegend } from '@/components/charts/DonutLegend';
import { ContributionBars } from '@/components/charts/ContributionBars';
import { SeriesLegend } from '@/components/charts/SeriesLegend';
import { ActionButton, AssetLogo, Table, TBody, TD, TH, THead, TR } from '@/components/ds';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  InfoTip,
  Pager,
  Segmented,
  Signed,
  Skeleton,
  cx,
  k,
} from '@/components/dashboard/kit';
import own from '@/app/(dashboard)/home-dashboard/dashboard.module.css';

const s = { ...k, ...own };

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

/** Trade, Deposit funds, Rebalance and View full portfolio, on one line beside My holdings. */
export function DashboardActions() {
  return (
    <div className={s.actions}>
      <ActionButton size="sm" variant="primary" href="/trading/mock">
        Trade
      </ActionButton>
      <ActionButton size="sm" href="/trading">
        Deposit funds
      </ActionButton>
      <ActionButton
        size="sm"
        disabled
        title="Rebalancing is coming soon"
        aria-describedby="db-rebalance-note"
      >
        Rebalance
      </ActionButton>
      <span id="db-rebalance-note" className={s.srOnly}>
        Coming soon
      </span>
      <ActionButton size="sm" href="/trading/mock">
        View full portfolio
      </ActionButton>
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

export function MetricRow({ data, loading }) {
  if (loading || !data)
    return <SummaryMetricsSkeleton plain count={4} label="Loading key metrics" />;
  const { totals, scores, bestPerformer } = data;
  const risk = scores.risk == null ? null : riskBadge(scores.risk);
  const div = scores.diversification == null ? null : diversificationBadge(scores.diversification);
  const toneOf = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : undefined);
  return (
    <SummaryMetrics plain label="Key metrics">
      <SummaryMetric
        label="Portfolio return"
        info={<InfoTip label="portfolio return" text={TIPS.return} />}
        na={totals.totalReturnPct == null}
        tone={toneOf(totals.totalReturnPct)}
        context={totals.totalReturnPct == null ? null : fmtSignedMoney(totals.totalPnl)}
      >
        {totals.totalReturnPct == null ? NA : fmtSignedPct(totals.totalReturnPct)}
      </SummaryMetric>
      <SummaryMetric
        label="Best performer"
        na={!bestPerformer}
        context={
          bestPerformer ? (
            <Signed value={bestPerformer.returnPct}>{fmtSignedPct(bestPerformer.returnPct)}</Signed>
          ) : null
        }
      >
        {bestPerformer ? bestPerformer.ticker : NA}
      </SummaryMetric>
      <SummaryMetric
        label="Risk score"
        info={<InfoTip label="risk score" text={TIPS.risk} />}
        na={scores.risk == null}
        context={risk?.label}
      >
        {scores.risk == null ? (
          NA
        ) : (
          <>
            {scores.risk.toFixed(1)} <small>/ 10</small>
          </>
        )}
      </SummaryMetric>
      <SummaryMetric
        label="Diversification"
        info={<InfoTip label="diversification" text={TIPS.div} />}
        na={scores.diversification == null}
        context={div?.label}
      >
        {scores.diversification == null ? (
          NA
        ) : (
          <>
            {scores.diversification} <small>/ 100</small>
          </>
        )}
      </SummaryMetric>
    </SummaryMetrics>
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
      className={cx(s.chartHost, s.performance)}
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
          height={300}
          endTag={false}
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
          <Pager page={current} count={count} onPage={setPage} label="Holdings pages" />
        </div>
      </>
    );

  return (
    <Card
      title="My holdings"
      titleExtra={!loading && all.length ? <span className={s.count}>({all.length})</span> : null}
      className={s.holdings}
      tools={<DashboardActions />}
    >
      {body}
    </Card>
  );
}

/* ── F · Portfolio overview ─────────────────────────────────────────── */

/** The portfolio's own figures, on one line directly above its chart. */
export function OverviewCard({ data, loading, change, changeLoading, range, custom, mode }) {
  const t = data?.totals;
  const cashPct =
    t?.cashBalance != null && t?.currentValue > 0 ? (t.cashBalance / t.currentValue) * 100 : null;
  const sectors = (data?.sectors ?? []).filter((x) => !x.isCash).length;
  const pnlTone = t?.totalPnl > 0 ? 'pos' : t?.totalPnl < 0 ? 'neg' : undefined;
  return (
    <Card title="Portfolio overview">
      {loading ? (
        <SummaryMetricsSkeleton plain count={4} label="Loading portfolio overview" />
      ) : (
        <SummaryMetrics plain label="Portfolio overview" className={s.overview}>
          <SummaryMetric
            label="Current value"
            na={t?.currentValue == null}
            context={
              change ? (
                <>
                  {rangeLabel(range, custom)}:{' '}
                  <Signed value={change.pct}>{fmtSignedPct(change.pct)}</Signed>
                </>
              ) : changeLoading ? (
                'Loading'
              ) : (
                `${rangeLabel(range, custom)}: ${NA}`
              )
            }
          >
            <Money value={t?.currentValue} />
          </SummaryMetric>
          <SummaryMetric
            label="Cash balance"
            title={mode === 'linked' ? 'Held at your institution' : undefined}
            na={t?.cashBalance == null}
            context={cashPct == null ? null : `${cashPct.toFixed(1)}% of value`}
          >
            <Money value={t?.cashBalance} />
          </SummaryMetric>
          <SummaryMetric
            label="Total P&L"
            na={t?.totalPnl == null}
            tone={pnlTone}
            context={
              t?.totalReturnPct == null ? null : `${fmtSignedPct(t.totalReturnPct)} total return`
            }
          >
            {t?.totalPnl == null ? NA : fmtSignedMoney(t.totalPnl)}
          </SummaryMetric>
          <SummaryMetric
            label="Open positions"
            na={t?.openPositions == null}
            context={sectors ? `${sectors} ${sectors === 1 ? 'sector' : 'sectors'}` : null}
          >
            {t?.openPositions ?? NA}
          </SummaryMetric>
        </SummaryMetrics>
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
            <span className={cx(s.sub, s.profitSub)}>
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

export function SectorCard({ data, loading }) {
  const sectors = data?.sectors ?? [];
  const total = data?.totals.currentValue;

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
      <DonutLegend
        size={184}
        stroke={20}
        ariaLabel="Sector distribution"
        segments={sectors.map((x) => ({
          key: x.name,
          label: x.name,
          value: x.value,
          pct: x.pct,
          neutral: x.isCash ? 'cash' : x.name === 'Other' ? 'other' : undefined,
        }))}
        centerLabel="Total"
        centerValue={fmtCompactMoney(total)}
        segmentValue={(seg) => fmtCompactMoney(seg.value)}
      />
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

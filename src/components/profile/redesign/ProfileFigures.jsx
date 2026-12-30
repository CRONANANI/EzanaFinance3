'use client';

/**
 * The profile's six figures on one line. Every one is worked out from the member's own records:
 * there is no "against the average member" here, because no such average is collected.
 */
import {
  SummaryMetric,
  SummaryMetrics,
  SummaryMetricsSkeleton,
} from '@/components/ds/SummaryMetric';
import {
  NA,
  diversificationBadge,
  fmtSignedMoney,
  fmtSignedPct,
  riskBadge,
} from '@/lib/dashboard/derive';
import { lastReading } from '@/lib/dashboard/performance';
import { computeContributionStreak } from '@/lib/profile-metrics';

const toneOf = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : undefined);
const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;

export function OwnFigures({ data, perf, rangeText, loading }) {
  if (loading || !data) return <SummaryMetricsSkeleton plain count={6} label="Loading figures" />;
  const { totals, scores, bestPerformer, transactions } = data;
  const mine = lastReading(perf.rows, 'portfolio');
  const index = lastReading(perf.rows, 'spx');
  const gap = mine == null || index == null ? null : mine - index;
  const streak = computeContributionStreak(
    (transactions || []).map((t) => ({ side: t.type.label, openDate: t.ts })),
  );
  return (
    <SummaryMetrics plain label="Your figures">
      <SummaryMetric
        label="Total return"
        na={totals.totalReturnPct == null}
        tone={toneOf(totals.totalReturnPct)}
        context={totals.totalReturnPct == null ? null : fmtSignedMoney(totals.totalPnl)}
      >
        {totals.totalReturnPct == null ? NA : fmtSignedPct(totals.totalReturnPct)}
      </SummaryMetric>
      <SummaryMetric
        label="Against S&P 500"
        na={gap == null}
        tone={toneOf(gap)}
        context={gap == null ? null : `${rangeText}, in points`}
      >
        {gap == null ? NA : fmtSignedPct(gap)}
      </SummaryMetric>
      <SummaryMetric
        label="Best holding"
        na={!bestPerformer}
        context={bestPerformer ? fmtSignedPct(bestPerformer.returnPct) : null}
      >
        {bestPerformer ? bestPerformer.ticker : NA}
      </SummaryMetric>
      <SummaryMetric
        label="Diversification"
        na={scores.diversification == null}
        context={
          scores.diversification == null ? null : diversificationBadge(scores.diversification).label
        }
      >
        {scores.diversification == null ? (
          NA
        ) : (
          <>
            {scores.diversification} <small>/ 100</small>
          </>
        )}
      </SummaryMetric>
      <SummaryMetric
        label="Risk score"
        na={scores.risk == null}
        context={scores.risk == null ? null : riskBadge(scores.risk).label}
      >
        {scores.risk == null ? (
          NA
        ) : (
          <>
            {scores.risk.toFixed(1)} <small>/ 10</small>
          </>
        )}
      </SummaryMetric>
      <SummaryMetric label="Investing streak" context="Months in a row with a buy">
        {plural(streak, 'month')}
      </SummaryMetric>
    </SummaryMetrics>
  );
}

/** Someone else's profile: only what they share, from the trades they logged. */
export function MemberFigures({ user, trades, hidden, posts }) {
  const closed = trades.filter(
    (t) => ['closed', 'partial_exit'].includes(t.status) && t.pnl_percent != null,
  );
  const avg = closed.length
    ? closed.reduce((sum, t) => sum + Number(t.pnl_percent), 0) / closed.length
    : null;
  const wins = closed.filter((t) => Number(t.pnl_percent) > 0).length;
  const why = hidden ? 'Not shared' : 'No closed trades';
  return (
    <SummaryMetrics plain label={`${user.name}'s figures`}>
      <SummaryMetric label="ELO rating" context={`Peak ${Number(user.peak || 0).toLocaleString()}`}>
        {Number(user.rating || 0).toLocaleString()}
      </SummaryMetric>
      <SummaryMetric label="Followers">{Number(user.followerCount).toLocaleString()}</SummaryMetric>
      <SummaryMetric label="Posts" na={posts == null}>
        {posts == null ? NA : posts.toLocaleString()}
      </SummaryMetric>
      <SummaryMetric label="Trades logged" na={hidden} context={hidden ? 'Not shared' : null}>
        {hidden ? NA : trades.length.toLocaleString()}
      </SummaryMetric>
      <SummaryMetric
        label="Average trade"
        na={avg == null}
        tone={toneOf(avg)}
        context={avg == null ? why : plural(closed.length, 'closed trade')}
      >
        {avg == null ? NA : fmtSignedPct(avg)}
      </SummaryMetric>
      <SummaryMetric
        label="Trades in profit"
        na={!closed.length}
        context={closed.length ? null : why}
      >
        {closed.length ? `${Math.round((wins / closed.length) * 100)}%` : NA}
      </SummaryMetric>
    </SummaryMetrics>
  );
}

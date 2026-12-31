'use client';

/**
 * The six figures on another member's profile, on one line, worked out from what they share. Your
 * own profile has none (Dec 31 2026): the Dashboard carries them.
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { NA, fmtSignedPct } from '@/lib/dashboard/derive';

const toneOf = (v) => (v > 0 ? 'pos' : v < 0 ? 'neg' : undefined);
const plural = (n, word) => `${n} ${n === 1 ? word : `${word}s`}`;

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
    <SummaryMetrics label={`${user.name}'s figures`}>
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

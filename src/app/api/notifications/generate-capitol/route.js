import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import {
  CAPITOL_LIMITS,
  capitolDelivery,
  fingerprintOf,
  freshDisclosures,
  kindOf,
  memberName,
  readersOf,
} from '@/lib/notifications/capitol-trades';
import {
  claimDeliveries,
  releaseDelivery,
  mapLimit,
  pairKey,
} from '@/lib/notifications/delivery-claim';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;
export const runtime = 'nodejs';

/**
 * Notifications about newly disclosed trades by members of Congress, for people who follow the ticker.
 *
 * Phase VII (Dec 29 2026): reads congress_trades. Nothing is sent while CAPITOL_NOTIFICATIONS is not "on": the
 * run reports what it would have sent, and claims nothing, so turning it on later sends only what is new then.
 */
async function run() {
  const admin = getAdminClient();
  const now = new Date();
  const since = (days) => new Date(now.getTime() - days * 864e5).toISOString();
  const { data, error } = await admin
    .from('congress_trades')
    .select('bioguide_id, ticker, type, transaction_date, disclosure_date, amount_max, created_at')
    .gte('disclosure_date', since(CAPITOL_LIMITS.disclosedDays).slice(0, 10))
    .gte('created_at', since(CAPITOL_LIMITS.storedDays))
    .not('ticker', 'is', null)
    .order('disclosure_date', { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  const ids = [...new Set((data || []).map((r) => r.bioguide_id))];
  const { data: people } = ids.length
    ? await admin.from('congress_members').select('bioguide_id, full_name').in('bioguide_id', ids)
    : { data: [] };
  const nameOf = new Map((people || []).map((p) => [p.bioguide_id, p.full_name]));
  const fresh = freshDisclosures(
    (data || []).map((r) => ({ ...r, member: nameOf.get(r.bioguide_id) || null })),
    { now },
  );
  if (!fresh.length) return NextResponse.json({ ok: true, sent: 0, fresh: 0 });

  const { data: profiles, error: pe } = await admin
    .from('user_interest_profiles')
    .select('user_id, notification_prefs, ticker_scores')
    .limit(500);
  if (pe) return NextResponse.json({ ok: false, error: pe.message }, { status: 500 });
  const plan = fresh.map((trade) => ({ trade, readers: readersOf(profiles, trade.ticker) }));
  if (!capitolDelivery())
    return NextResponse.json({
      ok: true,
      sent: 0,
      delivery: 'off',
      fresh: fresh.length,
      would_send: plan.reduce((s, p) => s + p.readers.length, 0),
    });

  let sent = 0;
  for (const { trade, readers } of plan) {
    if (!readers.length) continue;
    const fingerprint = fingerprintOf(trade);
    const symbol = String(trade.ticker).toUpperCase();
    // eslint-disable-next-line no-await-in-loop
    const claimed = await claimDeliveries(
      admin,
      readers.map((p) => ({ user_id: p.user_id, event_fingerprint: fingerprint })),
    );
    const due = readers.filter((p) => claimed.has(pairKey(p.user_id, fingerprint)));
    // eslint-disable-next-line no-await-in-loop
    await mapLimit(due, 5, async (profile) => {
      const { error: insErr } = await insertNotificationAndPush(admin, {
        user_id: profile.user_id,
        type: 'inside-the-capitol',
        title: `${memberName(trade)} · ${kindOf(trade)} ($${symbol})`,
        content: `Trade of ${trade.transaction_date} in $${symbol}, disclosed ${trade.disclosure_date}. See Inside the Capitol for details.`,
        tickers: [symbol],
      });
      if (insErr) {
        await releaseDelivery(admin, profile.user_id, fingerprint);
        return;
      }
      sent += 1;
    });
  }
  return NextResponse.json({ ok: true, sent, delivery: 'on', fresh: fresh.length });
}

export const GET = cronRoute('notifications-generate-capitol', run, { ttlSeconds: 180 });

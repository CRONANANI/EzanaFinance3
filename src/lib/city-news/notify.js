/**
 * City news notifications (Dec 4 2026). Reuses the existing pipeline end to end:
 *   - user_notifications rows (the nav bell), with a "↳ /market-analysis?city=<id>" line so the
 *     tray opens the city drawer, not the generic page;
 *   - notification_delivery_log claims (claimDeliveries) for deduplication. The breaking
 *     fingerprint is per article, not per city, so one story relevant to two followed cities, a
 *     re-ingested story, or the same story from two providers alerts a user once;
 *   - the persona daily caps the main generator uses; the global "City news" switch in
 *     notification_prefs (city_news: false turns all of it off);
 *   - push only when the subscription's channels include push: native devices through
 *     insertNotificationAndPush (its own 20-a-day cap) and browsers through
 *     sendPushNotification. No permission is ever requested from here.
 * Digests are assembled deterministically from stored matches. No text-generation model.
 */
import { claimDeliveries, releaseDelivery, pairKey } from '@/lib/notifications/delivery-claim';
import { insertNotificationAndPush } from '@/lib/push/fanout';
import { sendPushNotification } from '@/lib/notifications';
import { PERSONA_NOTIFICATION_CAPS } from '@/lib/ml/persona-assignment';
import { TOPIC_LABELS, RELATIONSHIP_LABELS } from './classify.js';
import { cityLabel, wantsTopic } from './subscriptions.js';
import { shapeForClient, sortForDigest } from './store.js';

export const BREAKING_MIN_SCORE = 55;
export const BREAKING_MAX_AGE_H = 6;
export const BREAKING_PER_USER_PER_RUN = 3;
export const DIGEST_SIZE = 5;

const clip = (s, n) => {
  const t = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
const utcStamp = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  const mon = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${mon} ${d.getUTCDate()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
};

/** Is a fresh match worth an immediate alert? City-specific and strong, or an official release. */
export function breakingEligible(m, now = Date.now()) {
  const a = m.article || {};
  const at = a.publishedAt || a.seenAt || m.article_time;
  if (!at || now - new Date(at).getTime() > BREAKING_MAX_AGE_H * 3600000) return false;
  if (m.relationship === 'city' && m.score >= BREAKING_MIN_SCORE) return true;
  return m.relationship === 'regional' && !!a.official && m.topic === 'central-banks';
}

export const breakingFingerprint = (articleId) => `city-news:${articleId}`;

/** Monday-start ISO week key, e.g. 2026-W49. */
export function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t - y0) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

export function digestFingerprint(cityId, frequency, now = new Date()) {
  const period = frequency === 'weekly' ? isoWeek(now) : now.toISOString().slice(0, 10);
  return `city-digest:${frequency}:${cityId}:${period}`;
}

/** Is a digest due for this subscription now? Daily: once per ~day. Weekly: Mondays, once a week. */
export function digestDue(sub, now = new Date()) {
  if (!sub?.enabled) return false;
  const last = sub.last_digest_at ? new Date(sub.last_digest_at).getTime() : 0;
  const since = now.getTime() - last;
  if (sub.frequency === 'daily') return since >= 20 * 3600000;
  if (sub.frequency === 'weekly') return now.getUTCDay() === 1 && since >= 6 * 86400000;
  return false;
}

export function digestWindowMs(frequency) {
  return frequency === 'weekly' ? 7 * 86400000 : 24 * 3600000;
}

/** Pick the stories for a digest: topic filter, then city > company > regional, score, recency. */
export function selectDigestArticles(rows, sub, limit = DIGEST_SIZE) {
  return sortForDigest(rows.filter((r) => wantsTopic(sub, r.topic))).slice(0, limit);
}

export function buildBreakingRow(userId, m) {
  const a = m.article;
  const city = cityLabel(m.city_id);
  const when = a.publishedAt
    ? `published ${utcStamp(a.publishedAt)}`
    : a.seenAt
      ? `first seen ${utcStamp(a.seenAt)}`
      : null;
  const meta = [a.publisher, TOPIC_LABELS[m.topic], RELATIONSHIP_LABELS[m.relationship], when]
    .filter(Boolean)
    .join(' · ');
  return {
    user_id: userId,
    type: 'city_news',
    title: `${city}: ${TOPIC_LABELS[m.topic] || 'Market news'}`,
    content: `${clip(a.title, 160)}\n${meta}\n↳ /market-analysis?city=${m.city_id}`,
    read: false,
    tickers: [],
  };
}

export function buildDigestRow(userId, sub, items) {
  const city = cityLabel(sub.city_id);
  const label = sub.frequency === 'weekly' ? 'weekly' : 'daily';
  const lead = items[0];
  const more = items.length - 1;
  const lines = [
    `${clip(lead.title, 140)}${lead.publisher ? ` (${lead.publisher})` : ''}`,
    more > 0 ? `Plus ${more} more ${more === 1 ? 'story' : 'stories'} for ${city}.` : null,
    `↳ /market-analysis?city=${sub.city_id}`,
  ].filter(Boolean);
  return {
    user_id: userId,
    type: 'city_news',
    title: `${city} ${label} digest · ${items.length} ${items.length === 1 ? 'story' : 'stories'}`,
    content: lines.join('\n'),
    read: false,
    tickers: [],
  };
}

/* ── delivery ──────────────────────────────────────────────────────────── */

async function loadCaps(admin, userIds) {
  const [{ data: profiles }, { data: segs }, { data: today }] = await Promise.all([
    admin
      .from('user_interest_profiles')
      .select('user_id, notification_prefs')
      .in('user_id', userIds),
    admin.from('user_segments').select('user_id, persona').in('user_id', userIds),
    admin
      .from('user_notifications')
      .select('user_id')
      .in('user_id', userIds)
      .gte('created_at', new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString()),
  ]);
  const prefs = Object.fromEntries(
    (profiles || []).map((p) => [p.user_id, p.notification_prefs || {}]),
  );
  const persona = Object.fromEntries((segs || []).map((s) => [s.user_id, s.persona]));
  const counts = {};
  for (const r of today || []) counts[r.user_id] = (counts[r.user_id] || 0) + 1;
  const cap = (uid) => PERSONA_NOTIFICATION_CAPS[persona[uid] || 'casual_tracker'] ?? 8;
  return { prefs, counts, cap };
}

async function send(admin, row, sub) {
  const url = `/market-analysis?city=${sub.city_id}`;
  if (!(sub.channels || []).includes('push')) {
    const { error } = await admin.from('user_notifications').insert(row);
    return error;
  }
  const { error } = await insertNotificationAndPush(admin, row, { url });
  if (!error) {
    await sendPushNotification(row.user_id, {
      title: row.title,
      body: row.content.split('\n')[0],
      url,
      tag: `city-news-${sub.city_id}`,
    }).catch(() => {});
  }
  return error;
}

/** Breaking alerts for matches stored for the first time in this run. */
export async function deliverBreaking(admin, newMatches, { now = Date.now() } = {}) {
  const eligible = newMatches.filter((m) => breakingEligible(m, now));
  if (!eligible.length) return { sent: 0, eligible: 0 };
  const cityIds = [...new Set(eligible.map((m) => m.city_id))];
  const { data: subs, error } = await admin
    .from('market_city_subscriptions')
    .select('user_id, city_id, topics, channels, frequency, enabled')
    .in('city_id', cityIds)
    .eq('enabled', true)
    .eq('frequency', 'breaking');
  if (error || !subs?.length) return { sent: 0, eligible: eligible.length };

  const userIds = [...new Set(subs.map((s) => s.user_id))];
  const { prefs, counts, cap } = await loadCaps(admin, userIds);

  /* One candidate per (user, article): the strongest city match for that user. */
  const cand = new Map();
  for (const m of eligible) {
    for (const s of subs) {
      if (s.city_id !== m.city_id || !wantsTopic(s, m.topic)) continue;
      if (prefs[s.user_id]?.city_news === false) continue;
      const k = pairKey(s.user_id, breakingFingerprint(m.article_id));
      const prev = cand.get(k);
      if (!prev || m.score > prev.m.score) cand.set(k, { s, m });
    }
  }
  const perUser = {};
  const pairs = [];
  for (const { s, m } of [...cand.values()].sort((x, y) => y.m.score - x.m.score)) {
    perUser[s.user_id] = (perUser[s.user_id] || 0) + 1;
    if (perUser[s.user_id] > BREAKING_PER_USER_PER_RUN) continue;
    if ((counts[s.user_id] || 0) + perUser[s.user_id] > cap(s.user_id)) continue;
    pairs.push({ user_id: s.user_id, event_fingerprint: breakingFingerprint(m.article_id), s, m });
  }
  if (!pairs.length) return { sent: 0, eligible: eligible.length };
  const claimed = await claimDeliveries(admin, pairs);
  let sent = 0;
  for (const p of pairs) {
    if (!claimed.has(pairKey(p.user_id, p.event_fingerprint))) continue;
    // eslint-disable-next-line no-await-in-loop
    const err = await send(admin, buildBreakingRow(p.user_id, p.m), p.s);
    if (err) {
      // eslint-disable-next-line no-await-in-loop
      await releaseDelivery(admin, p.user_id, p.event_fingerprint);
      continue;
    }
    sent += 1;
  }
  return { sent, eligible: eligible.length };
}

/** Daily and weekly digests for every due subscription. */
export async function deliverDigests(admin, { now = new Date() } = {}) {
  const { data: subs, error } = await admin
    .from('market_city_subscriptions')
    .select('id, user_id, city_id, topics, channels, frequency, enabled, last_digest_at')
    .eq('enabled', true)
    .in('frequency', ['daily', 'weekly'])
    .limit(5000);
  if (error) return { sent: 0, error: error.message };
  const due = (subs || []).filter((s) => digestDue(s, now));
  if (!due.length) return { sent: 0, due: 0 };

  const userIds = [...new Set(due.map((s) => s.user_id))];
  const { prefs, counts, cap } = await loadCaps(admin, userIds);

  /* One read per (city, window) shared by every subscriber of that city. */
  const cache = new Map();
  const rowsFor = async (cityId, frequency) => {
    const k = `${cityId}|${frequency}`;
    if (cache.has(k)) return cache.get(k);
    const since = new Date(now.getTime() - digestWindowMs(frequency)).toISOString();
    const { data } = await admin
      .from('market_city_news_matches')
      .select(
        'relationship, topic, topics, score, reason, article_time, market_city_news_articles!inner(id, canonical_url, title, description, publisher, publisher_url, published_at, seen_at, source_provider, official, tickers)',
      )
      .eq('city_id', cityId)
      .gte('article_time', since)
      .order('score', { ascending: false })
      .limit(60);
    const rows = (data || []).map((r) => shapeForClient(r, r.market_city_news_articles));
    cache.set(k, rows);
    return rows;
  };

  let sent = 0;
  for (const s of due) {
    if (prefs[s.user_id]?.city_news === false) continue;
    // eslint-disable-next-line no-await-in-loop
    const items = selectDigestArticles(await rowsFor(s.city_id, s.frequency), s);
    /* The period has passed either way; an empty digest is not sent. */
    // eslint-disable-next-line no-await-in-loop
    await admin
      .from('market_city_subscriptions')
      .update({ last_digest_at: now.toISOString() })
      .eq('id', s.id);
    if (!items.length) continue;
    if ((counts[s.user_id] || 0) >= cap(s.user_id)) continue;
    const fp = digestFingerprint(s.city_id, s.frequency, now);
    // eslint-disable-next-line no-await-in-loop
    const claimed = await claimDeliveries(admin, [{ user_id: s.user_id, event_fingerprint: fp }]);
    if (!claimed.has(pairKey(s.user_id, fp))) continue;
    // eslint-disable-next-line no-await-in-loop
    const err = await send(admin, buildDigestRow(s.user_id, s, items), s);
    if (err) {
      // eslint-disable-next-line no-await-in-loop
      await releaseDelivery(admin, s.user_id, fp);
      continue;
    }
    counts[s.user_id] = (counts[s.user_id] || 0) + 1;
    sent += 1;
  }
  return { sent, due: due.length };
}

/**
 * Wikipedia attention reads for /datasets/alternative (Consumer Whispers,
 * Dec 3 2026). Server only. Verified, enabled topics and their observed daily
 * page views (last 180 days, all-access / user). A topic with no observations
 * is left out; nothing is filled in. Before the migration is applied the
 * tables do not exist, which reads as "nothing ingested yet", not an error.
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';

const SOURCE = 'Wikimedia Analytics API';
const EMPTY = { topics: [], through: null, source: SOURCE, project: 'en.wikipedia.org' };
const missingTable = (e) =>
  e?.code === '42P01' || /does not exist|schema cache/i.test(e?.message || '');

async function load() {
  const db = getAdminClient();
  const { data: topics, error: e1 } = await db
    .from('whispers_wiki_topics')
    .select('id,label,category,article_title,project,ticker,company_name,verified_mapping')
    .eq('enabled', true)
    .eq('verified_mapping', true)
    .order('label')
    .limit(25);
  if (e1) {
    if (missingTable(e1)) return EMPTY;
    throw e1;
  }
  if (!topics?.length) return EMPTY;
  const since = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
  const { data: points, error: e2 } = await db
    .from('whispers_wiki_pageviews')
    .select('topic_id,observation_date,views')
    .in(
      'topic_id',
      topics.map((t) => t.id),
    )
    .gte('observation_date', since)
    .eq('access', 'all-access')
    .eq('agent', 'user')
    .order('observation_date', { ascending: true })
    .limit(5000);
  if (e2) {
    if (missingTable(e2)) return EMPTY;
    throw e2;
  }
  const byId = new Map(topics.map((t) => [t.id, []]));
  for (const p of points || []) {
    byId.get(p.topic_id)?.push({ date: p.observation_date, views: Number(p.views) });
  }
  const mapped = topics
    .map((t) => ({ ...t, points: byId.get(t.id) || [] }))
    .filter((t) => t.points.length);
  const through =
    mapped
      .flatMap((t) => t.points.map((p) => p.date))
      .sort()
      .at(-1) || null;
  return { ...EMPTY, topics: mapped, through };
}

export const getWikiAttention = unstable_cache(load, ['whispers-wikipedia-v1'], {
  revalidate: 3600,
  tags: ['whispers-wikipedia'],
});

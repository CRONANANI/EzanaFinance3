/** Bounded sequential ingestion; never user-triggered. */
import 'server-only';
import { fetchArticleDaily, utcDay } from './wikimedia';
import { loadActiveTopics } from './topics';

export async function ingestWikiAttention(admin) {
  // Up to 25 company topics and up to 25 brand topics (see ./topics.js).
  const { data: topics, error } = await loadActiveTopics(
    admin,
    'id,label,article_title,project,verified_mapping',
  );
  if (error) {
    // Migration not applied yet: nothing to ingest, not a failure.
    if (error.code === '42P01' || /does not exist|schema cache/i.test(error.message || '')) {
      return {
        topics: 0,
        insertedOrUpdated: 0,
        errors: [],
        missing: [],
        through: null,
        partial: false,
        pending: 'migration',
      };
    }
    throw error;
  }
  const out = {
    topics: topics?.length || 0,
    companies: (topics || []).filter((t) => t.attention_type === 'company').length,
    brands: (topics || []).filter((t) => t.attention_type === 'brand').length,
    insertedOrUpdated: 0,
    errors: [],
    missing: [],
  };
  // Do not request today's unfinished day; fetch recent history again for corrections.
  const start = utcDay(-119),
    end = utcDay(-1);
  for (const topic of topics || []) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const response = await fetchArticleDaily(topic, start, end);
      if (response.status === 'not-found') {
        out.missing.push(topic.label);
        continue;
      }
      for (let i = 0; i < response.rows.length; i += 100) {
        // eslint-disable-next-line no-await-in-loop
        const { error: writeError } = await admin
          .from('whispers_wiki_pageviews')
          .upsert(response.rows.slice(i, i + 100), {
            onConflict: 'topic_id,observation_date,access,agent',
          });
        if (writeError) throw writeError;
        out.insertedOrUpdated += Math.min(100, response.rows.length - i);
      }
    } catch (e) {
      out.errors.push({ topic: topic.label, reason: e.message });
    }
  }
  return { ...out, through: end, partial: out.errors.length > 0 || out.missing.length > 0 };
}

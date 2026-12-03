/**
 * Server-only Wikimedia Analytics client (Consumer Whispers, Dec 3 2026). No
 * user-supplied URL or article is fetched: titles come only from curated,
 * verified rows in whispers_wiki_topics.
 *
 * Wikimedia's User-Agent policy asks for contact information. It comes from
 * WIKIMEDIA_CONTACT_URL (an HTTPS URL), falling back to the public site.
 */
import 'server-only';

const HOST = 'https://wikimedia.org/api/rest_v1/metrics';
const PROJECTS = new Set(['en.wikipedia.org']);

export function utcDay(offset = 0) {
  const now = new Date();
  now.setUTCHours(0, 0, 0, 0);
  now.setUTCDate(now.getUTCDate() + offset);
  return now.toISOString().slice(0, 10);
}
const datePart = (d) => d.replaceAll('-', '') + '00';

export async function fetchArticleDaily(topic, start, end) {
  if (!PROJECTS.has(topic.project)) throw new Error('Unapproved Wikimedia project');
  if (typeof topic.article_title !== 'string' || !topic.article_title.trim())
    throw new Error('Missing article title');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end))
    throw new Error('Invalid period');
  const contact = process.env.WIKIMEDIA_CONTACT_URL || 'https://ezana.world';
  if (!contact.startsWith('https://'))
    throw new Error('WIKIMEDIA_CONTACT_URL must be an HTTPS contact URL');
  const encoded = encodeURIComponent(topic.article_title.replaceAll(' ', '_'));
  const url = `${HOST}/pageviews/per-article/${topic.project}/all-access/user/${encoded}/daily/${datePart(start)}/${datePart(end)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let response;
    try {
      response = await fetch(url, {
        headers: {
          'User-Agent': `EzanaFinance-WikimediaAttention/1.0 (${contact})`,
          Accept: 'application/json',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 404) return { status: 'not-found', rows: [] };
    if (response.status === 429 || response.status === 503) {
      const seconds = Number(response.headers.get('retry-after'));
      const delay =
        Number.isFinite(seconds) && seconds > 0
          ? Math.min(seconds * 1000, 30000)
          : (attempt + 1) * 1500;
      if (attempt === 2) throw new Error(`Wikimedia throttled (${response.status})`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    if (!response.ok) throw new Error(`Wikimedia HTTP ${response.status}`);
    const payload = await response.json();
    if (!Array.isArray(payload.items)) throw new Error('Wikimedia response missing items');
    const rows = payload.items
      .map((x) => ({
        topic_id: topic.id,
        observation_date: `${x.timestamp.slice(0, 4)}-${x.timestamp.slice(4, 6)}-${x.timestamp.slice(6, 8)}`,
        views: Number(x.views),
        project: topic.project,
        access: 'all-access',
        agent: 'user',
        granularity: 'daily',
        fetched_at: new Date().toISOString(),
      }))
      .filter(
        (x) =>
          /^\d{4}-\d{2}-\d{2}$/.test(x.observation_date) &&
          Number.isSafeInteger(x.views) &&
          x.views >= 0,
      );
    return { status: 'ok', rows };
  }
  throw new Error('Unreachable retry state');
}

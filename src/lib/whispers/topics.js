/**
 * Which Wikipedia attention topics are active (Consumer Whispers, Dec 3 2026).
 * Shared by the ingest and the page so both apply the same limits.
 *
 * Entity model. Every topic has an attention_type:
 *   - company: the company's own article ("Netflix, Inc.", "Roblox Corporation").
 *     The tracked public-company universe, at most 25.
 *   - brand: a product or service article owned by a tracked company ("Netflix",
 *     the streaming service). At most 25, counted separately.
 * The two are separate series and are never merged, even when they share a
 * ticker. A topic that stops being active (enabled = false, e.g. a company taken
 * private) keeps its stored observations; it is only left out of reads and runs.
 *
 * Before the attention_type column exists every topic reads as a company,
 * capped at 25, which is the original behaviour.
 */
import 'server-only';

export const MAX_COMPANY_TOPICS = 25;
export const MAX_BRAND_TOPICS = 25;
export const ATTENTION_TYPES = ['company', 'brand'];

const missingColumn = (e) => e?.code === '42703' || /attention_type/i.test(e?.message || '');

function base(db, columns) {
  return db
    .from('whispers_wiki_topics')
    .select(columns)
    .eq('enabled', true)
    .eq('verified_mapping', true)
    .order('id');
}

/**
 * Active, verified topics: up to 25 companies and up to 25 brands.
 * -> { data, error } (error passed through for the caller to classify)
 */
export async function loadActiveTopics(db, columns) {
  const cols = `${columns},attention_type`;
  const [companies, brands] = await Promise.all([
    base(db, cols).eq('attention_type', 'company').limit(MAX_COMPANY_TOPICS),
    base(db, cols).eq('attention_type', 'brand').limit(MAX_BRAND_TOPICS),
  ]);
  const error = companies.error || brands.error;
  if (!error) return { data: [...(companies.data || []), ...(brands.data || [])], error: null };
  if (!missingColumn(error)) return { data: null, error };
  const legacy = await base(db, columns).limit(MAX_COMPANY_TOPICS);
  if (legacy.error) return { data: null, error: legacy.error };
  return {
    data: (legacy.data || []).map((t) => ({ ...t, attention_type: 'company' })),
    error: null,
  };
}

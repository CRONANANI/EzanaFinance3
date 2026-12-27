/**
 * Reads the widget's events for the question counts (Dec 27 2026). SERVER ONLY. The activity
 * log keeps 30 days; at most ROWS are read, newest first. The caller caches.
 */
import 'server-only';
import { getAdminClient } from '@/lib/supabase';
import { QUESTION_EVENTS, RULES } from './question-usefulness';

const PAGE = 1000;
const ROWS = 20000;

export async function readQuestionEvents() {
  const admin = getAdminClient();
  const since = new Date(Date.now() - RULES.days * 86400000).toISOString();
  const rows = [];
  for (let from = 0; from < ROWS; from += PAGE) {
    // eslint-disable-next-line no-await-in-loop -- pages are read in order until one is short
    const { data, error } = await admin
      .from('activity_breadcrumbs')
      .select('user_id, event_type, event_data')
      .in('event_type', QUESTION_EVENTS)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`question events: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/**
 * Bills and committee meetings as Sonar reads them (Dec 31 2026). SERVER ONLY.
 *
 * Only bills whose own page was read (they have an introduction date) and meetings with a title: the
 * lists of Congress.gov name both without saying what they are about. Cached for an hour.
 */
import { unstable_cache } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';

const rows = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data || [];
};
async function load() {
  const db = getAdminClient();
  const [bills, meetings] = await Promise.all([
    db
      .from('congress_bills')
      .select(
        'congress, type, number, title, policy_area, introduced_date, latest_action_date, latest_action_text, stage',
      )
      .not('introduced_date', 'is', null)
      .order('latest_action_date', { ascending: false })
      .limit(600)
      .then(rows),
    db
      .from('congress_meetings')
      .select('event_id, chamber, committee, meeting_date, title')
      .not('title', 'is', null)
      .order('meeting_date', { ascending: false })
      .limit(300)
      .then(rows),
  ]);
  return { bills, meetings };
}
export const getLegislation = unstable_cache(load, ['sonar-legislation-v1'], { revalidate: 3600 });

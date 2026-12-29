import { getUserClient } from '@/lib/supabase';
import { isShareToken, publicSnapshot, shareIsLive } from '@/lib/sonar/workspace';
import { SharedResearchView } from '@/components/sonar/workspace-pages/SharedResearchView';

/**
 * A shared Sonar answer (Sonar research workspace, Nov 13 2026). Public: no account needed,
 * outside the dashboard shell (the site's own navigation). A malformed token is refused
 * before any query; a valid one is read only through sonar_shared_research() and trimmed to
 * the public whitelist (publicSnapshot). Never indexed.
 */
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Shared research | Ezana Sonar',
  robots: { index: false, follow: false },
  /* A source opened from this page is not told the link. */
  referrer: 'no-referrer',
};

async function load(token) {
  if (!isShareToken(token)) return null;
  try {
    const { data, error } = await getUserClient().rpc('sonar_shared_research', { p_token: token });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.verified !== true || !shareIsLive(row.shared_at)) return null;
    return publicSnapshot(row.snapshot);
  } catch {
    return null;
  }
}

export default async function SharedResearchPage(props) {
  const params = await props.params;
  const data = await load(String(params?.token || ''));
  return <SharedResearchView data={data} />;
}

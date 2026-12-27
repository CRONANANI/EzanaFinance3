import { CommandCenter } from '@/components/org/command-center/CommandCenter';
import { getUserClient } from '@/lib/supabase';
import { isCommunityDemoViewer } from '@/lib/community/demo-page';

export const dynamic = 'force-dynamic';

/**
 * /org-team-hub: the Command Center, the Team Hub home. Membership is checked
 * on the server in layout.js, which also provides the shared sidebar
 * (TeamHubShell). The page body lives in components/org/command-center.
 *
 * `sampleViewer` only tells the canvas whether the Fund Analytics, Assignments
 * and Org Chart cards should ask for sample content (master admin and demo
 * accounts); each sample route checks again.
 */
export default async function OrgTeamHubPage() {
  let sampleViewer = false;
  try {
    const supabase = getUserClient();
    const { data } = await supabase.auth.getUser();
    sampleViewer = await isCommunityDemoViewer(data?.user || null);
  } catch {
    sampleViewer = false;
  }
  return <CommandCenter sampleViewer={sampleViewer} />;
}

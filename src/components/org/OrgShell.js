import { hasCouncilSidebar, readWorkspace } from '@/lib/org-workspace/server';
import { TeamHubShell } from './TeamHubShell';

/**
 * The council sidebar around a page that others can open too. A server component: without a
 * verified membership the page is sent alone (hasCouncilSidebar). It decides what is drawn, never
 * what may be read.
 */
export async function OrgShell({ children, own = false }) {
  if (!(await hasCouncilSidebar({ own }))) return children;
  return (
    <TeamHubShell fade={false} workspace={readWorkspace()}>
      {children}
    </TeamHubShell>
  );
}

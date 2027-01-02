import '../org-team-hub/org-design-system.css';
import { OrgShell } from '@/components/org/OrgShell';

/** Open to everyone; a council member also keeps the council sidebar (TeamHubShell). */
export default function CouncilRankingsLayout({ children }) {
  return <OrgShell>{children}</OrgShell>;
}

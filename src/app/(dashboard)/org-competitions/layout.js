import '../org-team-hub/org-design-system.css';
import { OrgShell } from '@/components/org/OrgShell';

/** Competitions, in the shared council sidebar (TeamHubShell). */
export default function OrgCompetitionsLayout({ children }) {
  return <OrgShell>{children}</OrgShell>;
}

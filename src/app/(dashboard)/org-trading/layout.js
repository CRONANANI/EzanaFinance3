import '../org-team-hub/org-design-system.css';
import { OrgShell } from '@/components/org/OrgShell';

/** Trading Desk, in the shared council sidebar (TeamHubShell). */
export default function OrgTradingLayout({ children }) {
  return <OrgShell>{children}</OrgShell>;
}

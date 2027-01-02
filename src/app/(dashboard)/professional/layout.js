import { OrgShell } from '@/components/org/OrgShell';

/** Free for every account. Someone using their council keeps its sidebar here. */
export default function ProfessionalLayout({ children }) {
  return <OrgShell own>{children}</OrgShell>;
}

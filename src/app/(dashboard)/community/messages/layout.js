import { OrgShell } from '@/components/org/OrgShell';

/** Messages are for every account. Someone using their council keeps its sidebar here. */
export default function MessagesLayout({ children }) {
  return <OrgShell own>{children}</OrgShell>;
}

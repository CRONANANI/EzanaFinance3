import Link from 'next/link';
import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { HostConsole } from '@/components/competitions/retail/HostConsole';

export const metadata = { title: 'Manage a competition | Ezana Partners' };

export default function HostConsolePage({ params }) {
  return (
    <PartnerCanvas>
      <Link href="/partner-dashboard/competitions" className="hc-back">
        <i className="bi bi-arrow-left" aria-hidden="true" /> Competitions
      </Link>
      <HostConsole gameId={params.id} />
    </PartnerCanvas>
  );
}

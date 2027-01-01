import Link from 'next/link';
import { VisuallyHidden } from '@/components/ds';
import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { Studio } from '@/components/competitions/retail/Studio';

export const metadata = { title: 'Edit a competition | Ezana Partners' };

export default function EditCompetitionPage({ params }) {
  return (
    <PartnerCanvas>
      <VisuallyHidden>
        <h1>Edit a competition</h1>
      </VisuallyHidden>
      <Link href="/partner-dashboard/competitions" className="hc-back">
        <i className="bi bi-arrow-left" aria-hidden="true" /> Competitions
      </Link>
      <Studio gameId={params.id} />
    </PartnerCanvas>
  );
}

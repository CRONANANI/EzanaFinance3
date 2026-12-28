import Link from 'next/link';
import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { Studio } from '@/components/competitions/retail/Studio';

export const metadata = { title: 'Edit competition | Ezana Partners' };

export default async function EditCompetitionPage(props) {
  const params = await props.params;
  return (
    <PartnerCanvas>
      <div className="hc-head">
        <div>
          <Link href={`/partner-dashboard/competitions/${params.id}`} className="hc-link">
            Back to the host console
          </Link>
          <h1 className="hc-title">Edit competition</h1>
        </div>
      </div>
      <Studio gameId={params.id} />
    </PartnerCanvas>
  );
}

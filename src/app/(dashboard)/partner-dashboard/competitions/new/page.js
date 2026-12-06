import Link from 'next/link';
import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { Studio } from '@/components/competitions/retail/Studio';

export const metadata = { title: 'Create a competition | Ezana Partners' };

export default function NewCompetitionPage() {
  return (
    <PartnerCanvas>
      <div className="hc-head">
        <div>
          <Link href="/partner-dashboard/competitions" className="hc-link">
            Competitions
          </Link>
          <h1 className="hc-title">Create a competition</h1>
          <p className="hc-sub">Six short steps. You can save a draft and come back.</p>
        </div>
      </div>
      <Studio />
    </PartnerCanvas>
  );
}

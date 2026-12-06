import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { HostedCompetitionsList } from '@/components/competitions/retail/HostedCompetitionsList';

export const metadata = { title: 'Competitions | Ezana Partners' };

export default function PartnerCompetitionsPage() {
  return (
    <PartnerCanvas>
      <HostedCompetitionsList />
    </PartnerCanvas>
  );
}

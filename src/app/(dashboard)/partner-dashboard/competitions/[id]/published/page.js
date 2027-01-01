import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { Published } from '@/components/competitions/retail/Published';

export const metadata = { title: 'Your competition is ready | Ezana Partners' };

export default function CompetitionPublishedPage({ params }) {
  return (
    <PartnerCanvas>
      <Published gameId={params.id} />
    </PartnerCanvas>
  );
}

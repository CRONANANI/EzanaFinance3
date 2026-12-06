import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { PartnerWelcome } from '@/components/competitions/retail/PartnerWelcome';

export const metadata = { title: 'Welcome | Ezana Partners' };

export default function PartnerWelcomePage() {
  return (
    <PartnerCanvas>
      <PartnerWelcome />
    </PartnerCanvas>
  );
}

/* Partner Launch styles load before PartnerCanvas so home-canvas.css stays last (branding guide). */
import '@/styles/partner-welcome.css';
import { PartnerCanvas } from '@/components/competitions/retail/PartnerCanvas';
import { PartnerWelcome } from '@/components/competitions/retail/PartnerWelcome';

export const metadata = { title: 'Ezana Partner Launch | Ezana Partners' };

export default function PartnerWelcomePage() {
  return (
    <PartnerCanvas>
      <PartnerWelcome />
    </PartnerCanvas>
  );
}

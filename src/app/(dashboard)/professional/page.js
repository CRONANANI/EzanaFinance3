import { Suspense } from 'react';
import { ProfessionalDesk } from '@/components/professional/ProfessionalDesk';

export const metadata = { title: 'Professional profile | Ezana' };

export default function ProfessionalDeskPage() {
  return (
    <Suspense>
      <ProfessionalDesk />
    </Suspense>
  );
}

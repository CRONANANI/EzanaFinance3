'use client';

import { k } from '@/components/dashboard/kit';

export function AmPageFooter() {
  return (
    <footer className={`am2-page-footer ${k.note}`}>
      <span>Ezana Alternative Markets research</span>
      <span>Illustrative figures, not market data. For informational purposes only.</span>
    </footer>
  );
}

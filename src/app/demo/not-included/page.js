import Link from 'next/link';
import { Heading } from '@/components/ds';
import '@/components/demo/demo.css';

export const metadata = { title: 'Not in the demo | Ezana', robots: { index: false } };

export default function DemoNotIncludedPage() {
  return (
    <main id="main-content" className="dmo-page">
      <div className="dmo-body">
        <Heading level="page">This page is not in the demo</Heading>
        <p>Everything in the menu is open to you. This page needs a full account.</p>
        <div className="dmo-actions">
          <Link href="/home" className="ds-btn ds-btn--primary">
            Back to Home
          </Link>
          <Link href="/sonar" className="ds-btn ds-btn--secondary">
            Ask Sonar
          </Link>
        </div>
      </div>
    </main>
  );
}

import Link from 'next/link';
import { Heading } from '@/components/ds';
import '@/components/demo/demo.css';

export const metadata = { title: 'This demo has ended | Ezana', robots: { index: false } };

export default function DemoEndedPage() {
  return (
    <main id="main-content" className="dmo-page">
      <div className="dmo-body">
        <Heading level="page">This demo has ended</Heading>
        <p>
          Thank you for trying Ezana. To open it again, ask the person who sent you the link for a
          new one.
        </p>
        <div className="dmo-actions">
          <Link href="/" className="ds-btn ds-btn--primary">
            About Ezana
          </Link>
          <a href="mailto:support@ezana.world" className="ds-btn ds-btn--secondary">
            Write to us
          </a>
        </div>
      </div>
    </main>
  );
}

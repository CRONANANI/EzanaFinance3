import { ActionButton } from '@/components/ds';

export const metadata = { title: 'Your competition account | Ezana' };

/**
 * Where the server sends a competition-only account that tries to open the
 * rest of Ezana. The redirect is done by middleware; this page only explains.
 */
export default function FullAccessPage() {
  return (
    <div className="hc-stack-lg hc-narrow">
      <h1 className="hc-page-title">This page is not part of your competition account</h1>
      <p className="hc-body">
        You joined Ezana through a competition, so your account opens your competitions: your
        portfolio, trading, standings and results.
      </p>
      <p className="hc-body">
        You are also on the waitlist for the rest of Ezana, with company research, market data and
        the AI analyst. When your place comes up, the same sign-in opens everything, and your
        competition history stays.
      </p>
      <div className="hc-actions">
        <ActionButton variant="primary" href="/c">
          Back to competitions
        </ActionButton>
        <ActionButton href="/pricing">What Ezana offers</ActionButton>
      </div>
    </div>
  );
}

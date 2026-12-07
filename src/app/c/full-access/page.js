import Link from 'next/link';

export const metadata = { title: 'Your competition account | Ezana' };

/**
 * Where the server sends a competition-only account that tries to open the
 * rest of Ezana. The redirect is done by middleware; this page only explains.
 */
export default function FullAccessPage() {
  return (
    <div className="hc-walk">
      <div className="hc-head">
        <div>
          <span className="hc-label">Competition account</span>
          <h1 className="hc-title">This account is for stock market games</h1>
        </div>
      </div>
      <section className="hc-section">
        <p className="hc-body">
          You joined Ezana through a hosted game, so your account opens your games: the trading desk, quotes for the stocks you trade, your
          history and the standings. The rest of Ezana, including research, Sonar, Echo and the full trading tools, is not part of it yet.
        </p>
        <p className="hc-body">
          Your email is on the Ezana waitlist. When your full account is approved, the same sign-in opens everything and your game history stays.
        </p>
        <div className="hc-actions" style={{ marginTop: 16 }}>
          <Link href="/c" data-native-button className="hc-btn">
            Back to games
          </Link>
          <Link href="/pricing" data-native-button className="hc-btn hc-btn--text">
            See Ezana plans
          </Link>
        </div>
      </section>
    </div>
  );
}

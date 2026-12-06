import Link from 'next/link';
import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

export const metadata = {
  title: 'Stock market games | Ezana',
  description: 'Join a hosted stock market game on Ezana: virtual cash, real US market prices, live standings.',
};

/** Public shell for hosted games. Competition-only accounts live entirely here. */
export default function CompetitionLayout({ children }) {
  return (
    <div className="ez-canvas hc-page hc-standalone">
      <header className="hc-topbar">
        <Link href="/c" className="hc-brand">
          <i className="bi bi-trophy" aria-hidden />
          Ezana Games
        </Link>
        <nav className="hc-actions" aria-label="Games">
          <Link href="/c" className="hc-link">
            All games
          </Link>
          <Link href="/c/full-access" className="hc-link">
            About Ezana
          </Link>
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}

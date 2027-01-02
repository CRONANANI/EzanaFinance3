import Link from 'next/link';
import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

export const metadata = {
  title: 'Investment competitions | Ezana',
  description:
    'Join an investment competition on Ezana: virtual cash, US market prices, live standings.',
};

/** Public shell for hosted competitions. Competition-only accounts live entirely here. */
export default function CompetitionLayout({ children }) {
  return (
    <div className="ez-canvas hc-page hc-standalone">
      <nav className="hc-topbar" aria-label="Competitions">
        <Link href="/c" className="hc-brand">
          <i className="bi bi-trophy" aria-hidden="true" />
          Ezana Competitions
        </Link>
        <Link href="/c" className="hc-link">
          All competitions
        </Link>
      </nav>
      <main>{children}</main>
    </div>
  );
}

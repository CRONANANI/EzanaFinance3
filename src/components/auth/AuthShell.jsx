import Link from 'next/link';
import { EzanaNavLogo } from '@/components/brand/EzanaNavLogo';
import AuthRings from './AuthRings';
import './auth-shell.css';

/* The landing hero's dotted continents, as the same cacheable static asset
   (HeroDottedMap.jsx), without the hero's route lines or pulsing dots. */
const MAP_SRC = '/images/landing/hero-dotted-map-sparse.svg';

/**
 * The frame every sign-in page shares (Nov 2026): a quiet ground with the
 * landing page's dotted world map, faded so the card stays the focus, the
 * Ezana mark centred at the top, and the page's card centred beneath it.
 * Auth pages render light whatever the visitor's theme, so the palette is
 * set here and not read from the theme tokens that flip.
 */
/* tone: 'user' (emerald), 'partner' (emerald with gold accents and gold
   map dots) or 'org' (emerald with purple accents). Nov 29, 2026: the three
   sign-in pages share one form and differ only in accent. */
const TONES = { partner: ' as-shell--partner', org: ' as-shell--org' };

export default function AuthShell({ children, tone = 'user' }) {
  return (
    <div className={`signin-dark-lock as-scope as-shell${TONES[tone] || ''}`}>
      <div className="as-vignette" aria-hidden="true" />
      <div className="as-map" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MAP_SRC} alt="" width={337} height={170} draggable={false} decoding="async" />
      </div>
      <AuthRings />

      <header className="as-header">
        <Link href="/" className="as-brand" aria-label="Ezana Finance home">
          <EzanaNavLogo width={40} height={46} className="as-brand-mark" />
        </Link>
      </header>

      <main className="as-main">{children}</main>
    </div>
  );
}

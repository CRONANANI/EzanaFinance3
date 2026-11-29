'use client';

/* Meta Pixel loader (Nov 29, 2026). Mounted once in the root layout.
   Loads Meta's script only when the visitor has accepted marketing cookies
   (cookie banner), and again the moment they accept; withdrawing consent stops
   further events. Sends PageView on load and on every client-side route
   change, which the pasted base code alone would miss in a Next.js app. The
   script host is allowed in the CSP (src/middleware.js). */

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { readConsent } from '@/components/landing/CookieConsentBanner';
import { META_PIXEL_ID, flushMetaQueue } from '@/lib/analytics/meta-pixel';

function installPixel() {
  if (typeof window.fbq === 'function') return;
  /* Meta's standard stub: queue calls until fbevents.js arrives. */
  const n = function fbq(...args) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue.push(args);
  };
  window.fbq = n;
  if (!window._fbq) window._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
  window.fbq('init', META_PIXEL_ID);
}

export function MetaPixel() {
  const pathname = usePathname();
  const active = useRef(false);
  const lastPath = useRef(null);

  useEffect(() => {
    const sync = () => {
      const allowed = Boolean(readConsent()?.marketing);
      if (allowed && !active.current) {
        installPixel();
        window.fbq('consent', 'grant');
        active.current = true;
        lastPath.current = window.location.pathname;
        window.fbq('track', 'PageView');
        flushMetaQueue();
      } else if (!allowed && active.current) {
        window.fbq('consent', 'revoke');
        active.current = false;
      }
    };
    sync();
    window.addEventListener('ezana:cookie-consent-changed', sync);
    return () => window.removeEventListener('ezana:cookie-consent-changed', sync);
  }, []);

  useEffect(() => {
    if (!active.current || !pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    window.fbq('track', 'PageView');
  }, [pathname]);

  return null;
}

export default MetaPixel;

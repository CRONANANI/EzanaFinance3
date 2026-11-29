'use client';

import { useEffect } from 'react';
import { readConsent } from './CookieConsentBanner';

export function AnalyticsGate() {
  useEffect(() => {
    const load = () => {
      const consent = readConsent();
      if (!consent?.analytics) return;
      // The Meta Pixel is loaded site-wide by components/analytics/MetaPixel.jsx
      // on the same consent (marketing). Initialize other analytics here.
    };
    load();
    window.addEventListener('ezana:cookie-consent-changed', load);
    return () => window.removeEventListener('ezana:cookie-consent-changed', load);
  }, []);
  return null;
}

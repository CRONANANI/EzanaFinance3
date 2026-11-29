/**
 * Meta Pixel (Nov 29, 2026). Client only.
 *
 * The pixel is loaded by <MetaPixel /> (root layout) and only after the visitor
 * accepts marketing cookies in the cookie banner (ezana.cookieConsent.v1,
 * `marketing: true`); Quebec's Law 25 asks for opt-in before tracking. Until then
 * window.fbq does not exist and trackMeta() does nothing.
 *
 * Conversion events (Meta standard events):
 *   Lead                  joined the waitlist           (auth/signup)
 *   StartTrial            saved a card for the trial or finished Stripe checkout
 *   CompleteRegistration  created the account from an invite (auth/signup)
 */

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '2413285396173492';

/**
 * Send a standard Meta event if the pixel is loaded (consent given).
 * `once`: a key; the event is sent at most once per browser tab for it (a page
 * reload on a success URL does not count twice).
 */
const CONSENT_KEY = 'ezana.cookieConsent.v1';

function marketingAllowed() {
  try {
    return Boolean(JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null')?.marketing);
  } catch {
    return false;
  }
}

export function trackMeta(event, params, { once } = {}) {
  if (typeof window === 'undefined') return false;
  const loaded = typeof window.fbq === 'function';
  /* Consent given but the loader has not run yet (an event fired on first
     render): queue it; <MetaPixel /> sends the queue once it installs. */
  if (!loaded && !marketingAllowed()) return false;
  if (once) {
    const key = `ezana:meta-once:${once}`;
    try {
      if (window.sessionStorage.getItem(key)) return false;
      window.sessionStorage.setItem(key, '1');
    } catch {
      /* storage blocked: send anyway */
    }
  }
  if (!loaded) {
    (window.__ezMetaQueue = window.__ezMetaQueue || []).push([event, params]);
    return true;
  }
  if (params) window.fbq('track', event, params);
  else window.fbq('track', event);
  return true;
}

/** Called by <MetaPixel /> right after it installs the pixel. */
export function flushMetaQueue() {
  const q = window.__ezMetaQueue || [];
  window.__ezMetaQueue = [];
  for (const [event, params] of q) {
    if (params) window.fbq('track', event, params);
    else window.fbq('track', event);
  }
}

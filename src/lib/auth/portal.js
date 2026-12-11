'use client';

/**
 * Which version of the app this session shows (Dec 10 2026): the sign-in door decides.
 *
 *   member  - signed in at /auth/signin (the regular portal): the member app.
 *   partner - signed in at /auth/partner/signin: the partner app.
 *   org     - signed in at /auth/org-login: the university organization app.
 *
 * An account can hold several (a super admin is a member, a partner and an org member at
 * once); before this, partner status always won and the regular portal opened the partner
 * app. The choice lives in a first-party cookie so a reload keeps it, and walking into a
 * portal's own routes (/partner-*, /org-*) switches to that portal.
 *
 * This is presentation only, never authorization: partner and org routes stay gated on the
 * server by real partner status and org membership, whatever this cookie says. With no
 * cookie (sessions from before this shipped) the app behaves as it did.
 */
import { useSyncExternalStore } from 'react';

export const PORTAL_COOKIE = 'ez_portal';
export const PORTALS = ['member', 'partner', 'org'];
const MAX_AGE = 60 * 60 * 24 * 30;

const listeners = new Set();

export function readPortal() {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(/(?:^|;\s*)ez_portal=([a-z]+)/);
  return m && PORTALS.includes(m[1]) ? m[1] : null;
}

export function setPortal(portal) {
  if (typeof document === 'undefined' || !PORTALS.includes(portal)) return;
  if (readPortal() === portal) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${PORTAL_COOKIE}=${portal}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
  listeners.forEach((l) => l());
}

/** The portal a path belongs to, or null for routes every version shares. */
export function portalForPath(pathname) {
  if (!pathname) return null;
  if (pathname.startsWith('/partner-')) return 'partner';
  if (pathname.startsWith('/org-')) return 'org';
  return null;
}

/** Portal for a post-sign-in destination: the door, then the destination. */
export function portalForSignIn(variant, destination) {
  if (variant === 'partner') return 'partner';
  if (variant === 'org') return 'org';
  return portalForPath(destination) || 'member';
}

function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The current portal, live (null when none was chosen). */
export function usePortal() {
  return useSyncExternalStore(subscribe, readPortal, () => null);
}

/** Partner chrome on shared routes: a partner, unless the session chose another door. */
export const partnerModeFor = (isPartner, portal) => Boolean(isPartner && portal !== 'member' && portal !== 'org');

/** Org chrome (Team Hub in the member navigation): an org member, unless another door was chosen. */
export const orgModeFor = (isOrgUser, portal) => Boolean(isOrgUser && portal !== 'member' && portal !== 'partner');

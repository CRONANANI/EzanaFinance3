/**
 * The active application context: which version of Ezana this session is using (Dec 27 2026).
 *
 *   member   Personal      /home, and every shared page
 *   partner  Partner       /partner-*
 *   org      Organization  /org-*
 *
 * It is a choice, not a role. What an account MAY open (its environments) is decided from
 * partner status and organization membership; what it IS using is decided only by, in order:
 *   1. the door used to sign in,
 *   2. an explicit switch,
 *   3. the choice already made in this session,
 *   4. with no choice yet, an environment's own page, if the account is allowed there,
 *   5. otherwise Personal.
 * Partner status, membership and admin rights never pick it, and it never grants access:
 * every page and API still checks partner status, membership or admin rights itself.
 *
 * Pure: shared by the middleware (edge), the server and the browser. The record is a signed,
 * httpOnly cookie bound to the user and the sign-in session (token.js).
 */
export const CONTEXTS = ['member', 'partner', 'org'];
export const DEFAULT_CONTEXT = 'member';
export const CONTEXT_COOKIE = 'ez_ctx';
/** Set by the middleware only; a client's own copy is stripped. */
export const CONTEXT_HEADER = 'x-ez-context';
/** Sent by the browser: the version the page was drawn in. Compared, never trusted: a page left
    open in one version must not quietly act in another. */
export const PAGE_CONTEXT_HEADER = 'x-ez-page-context';
export const SWITCH_PAGE = '/auth/switch';

export const CONTEXT_META = {
  member: { label: 'Personal', icon: 'bi-person', home: '/home', signIn: '/auth/signin' },
  partner: {
    label: 'Partner',
    icon: 'bi-patch-check',
    home: '/partner-home',
    signIn: '/auth/partner/signin',
  },
  org: {
    label: 'Organization',
    icon: 'bi-building',
    home: '/org-team-hub',
    signIn: '/auth/org-login',
  },
};

export const isContext = (c) => CONTEXTS.includes(c);
export const homeFor = (c) => CONTEXT_META[isContext(c) ? c : DEFAULT_CONTEXT].home;

/** The environment that owns a path, or null for the pages every environment shares. */
export function contextForPath(pathname) {
  if (!pathname) return null;
  if (pathname.startsWith('/partner-')) return 'partner';
  if (pathname.startsWith('/org-')) return 'org';
  return null;
}

/** The environment a sign-in door opens. The destination never changes it. */
export function contextForDoor(variant) {
  if (variant === 'partner') return 'partner';
  if (variant === 'org') return 'org';
  return 'member';
}

export function switchHref(to, next) {
  const p = new URLSearchParams({ to });
  if (next) p.set('next', next);
  return `${SWITCH_PAGE}?${p}`;
}

/**
 * What a page request does under the active context. `/home` and `/home-dashboard` mean this
 * environment's own; another environment's page asks before switching, so a link never changes
 * the environment by itself.
 * @returns {{ redirect: string } | null}
 */
export function pageDecision(pathname, context, search = '') {
  const owner = contextForPath(pathname);
  if (owner && context && owner !== context)
    return { redirect: switchHref(owner, `${pathname}${search}`) };
  if (context && context !== 'member') {
    if (pathname === '/home') return { redirect: homeFor(context) };
    /* The Personal dashboard is about the reader's own portfolio; the others have their own. */
    if (pathname === '/home-dashboard')
      return { redirect: context === 'partner' ? '/partner-dashboard' : homeFor(context) };
  }
  return null;
}

/** Where a switch may land: the target's own page or a shared one, never another's. */
export function landingFor(context, next) {
  if (!next || next === '/home') return homeFor(context);
  const owner = contextForPath(next);
  return !owner || owner === context ? next : homeFor(context);
}

/** Where a sign-in lands: the page asked for, or this door's home. A page of another
    environment then asks before switching (pageDecision). */
export const signInLanding = (context, next) =>
  next && next !== '/home' ? next : homeFor(context);

/**
 * The environment to use given what was asked for and what the account may open now.
 * @param {{ requested?: string|null, allowed: { partner?: boolean, org?: boolean } }} input
 */
export function resolveContext({ requested, allowed = {} }) {
  if (requested === 'partner' && allowed.partner) return 'partner';
  if (requested === 'org' && allowed.org) return 'org';
  return DEFAULT_CONTEXT;
}

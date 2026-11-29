/**
 * Public (marketing) navigation: one data source for the desktop header, the
 * Platform mega menu, the mobile sheet and their tests (Nov 29, 2026).
 *
 * Every entry has `href`, the destination for a signed-out visitor, and an
 * optional `authedHref` for a signed-in one. Where the product page is behind
 * sign-in and a public landing section exists for it (Sonar, Quant Lab,
 * Community), signed-out visitors go to that section; everything else links to
 * the real route and the middleware keeps its sign-in redirect. Nothing here
 * changes who can open a page.
 *
 * `match` lists the path prefixes that make an entry (and so its top-level
 * item) read as current.
 */

export const PLATFORM_GROUPS = [
  {
    id: 'investment-intelligence',
    heading: 'Investment intelligence',
    items: [
      {
        id: 'portfolio',
        title: 'Portfolio Intelligence',
        description: 'Track investments, performance and portfolio insights.',
        icon: 'bi-briefcase',
        href: '/home-dashboard',
        match: ['/home-dashboard'],
      },
      {
        id: 'market',
        title: 'Market Intelligence',
        description: 'Explore market trends, institutions and alternative signals.',
        icon: 'bi-activity',
        href: '/market-analysis',
        match: ['/market-analysis'],
      },
      {
        id: 'datasets',
        title: 'Datasets',
        description: 'Explore congressional trades, government contracts, lobbying and more.',
        icon: 'bi-database',
        href: '/datasets',
        match: ['/datasets'],
      },
      {
        id: 'api',
        title: 'API & AI Tools',
        description: 'Access Ezana APIs, documentation and developer integrations.',
        icon: 'bi-code-slash',
        /* The existing public API documentation (src/app/ezana-api). */
        href: '/ezana-api',
        match: ['/ezana-api'],
      },
    ],
  },
  {
    id: 'community-resources',
    heading: 'Community & resources',
    items: [
      {
        id: 'community',
        title: 'Community',
        description: 'Connect with investors and share research ideas.',
        icon: 'bi-people',
        /* Was "Social" (/#social) in the old header. */
        href: '/#social',
        authedHref: '/community',
        match: ['/community'],
      },
      {
        id: 'learning',
        title: 'Learning Center',
        description: 'Build financial knowledge with courses and educational resources.',
        icon: 'bi-mortarboard',
        href: '/learning-center',
        match: ['/learning-center'],
      },
      {
        id: 'echo',
        title: 'Ezana Echo',
        description: 'Read financial stories, market analysis and original perspectives.',
        icon: 'bi-newspaper',
        href: '/ezana-echo',
        match: ['/ezana-echo'],
      },
    ],
  },
];

export const PLATFORM_ITEMS = PLATFORM_GROUPS.flatMap((g) => g.items);

/* The five top-level destinations, in order. Platform is the menu. */
export const PRIMARY_NAV = [
  {
    id: 'platform',
    title: 'Platform',
    menu: true,
    match: PLATFORM_ITEMS.flatMap((i) => i.match),
  },
  {
    id: 'sonar',
    title: 'Sonar',
    href: '/#sonar',
    authedHref: '/sonar',
    match: ['/sonar'],
  },
  {
    id: 'quant',
    title: 'Quant Lab',
    href: '/#quant',
    authedHref: '/for-the-quants',
    match: ['/for-the-quants'],
  },
  {
    id: 'organizations',
    title: 'Organizations',
    href: '/organizations',
    match: ['/organizations'],
  },
  {
    id: 'pricing',
    title: 'Pricing',
    href: '/pricing',
    match: ['/pricing'],
  },
];

/* Account actions. Both go through /auth/continue, the one door every
   marketing Log in and Sign up uses: signed out it opens sign-in or sign-up,
   signed in it offers to continue as that account. */
export const NAV_ACTIONS = {
  login: { title: 'Log in', href: '/auth/continue' },
  start: { title: 'Get started', href: '/auth/continue?intent=signup' },
};

export function navHref(entry, isAuthenticated) {
  return isAuthenticated && entry.authedHref ? entry.authedHref : entry.href;
}

export function matchesPath(pathname, prefixes = []) {
  if (!pathname) return false;
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** The id of the top-level item that reads as current for a path, or null. */
export function activePrimaryId(pathname) {
  const hit = PRIMARY_NAV.find((e) => matchesPath(pathname, e.match));
  return hit ? hit.id : null;
}

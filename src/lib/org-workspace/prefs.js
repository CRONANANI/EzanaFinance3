/**
 * Council workspace preferences (January 2, 2027): how much of the screen the Team Hub
 * sidebar takes, and which pages have their key figures folded away.
 *
 * Two display choices and nothing else. They never decide what a member may see or do, and
 * no council, member or figure is ever written here. They travel in a cookie, like the theme
 * (ThemeProvider), so the server draws the page the way the reader left it and nothing moves
 * when the page wakes up. Pure: the cookie string comes in and goes out as an argument.
 */
export const WORKSPACE_COOKIE = 'ezana.org-workspace';
export const WORKSPACE_MAX_AGE = 60 * 60 * 24 * 365;

/** expanded: icons and names. compact: icons. hidden: no column at all. */
export const NAV_STATES = ['expanded', 'compact', 'hidden'];

/** Every page (or event view) with a strip of key figures. A key that is not here is dropped. */
export const KPI_PAGES = [
  'assignments',
  'cohorts',
  'command-center',
  'community',
  'competitions',
  'competition-event',
  'compliance',
  'council-rankings',
  'fund-analytics',
  'grades',
  'meetings',
  'org-chart',
  'permissions',
  'pitches',
  'recognition',
  'reports',
  'research-library',
  'research-ticker',
  'sonar',
  'trading-desk',
];

export const DEFAULT_WORKSPACE = Object.freeze({ nav: 'expanded', hidden: Object.freeze([]) });

/** A clean preference from anything. Unknown states and pages are dropped. */
export function sanitizeWorkspace(raw) {
  const nav = NAV_STATES.includes(raw?.nav) ? raw.nav : DEFAULT_WORKSPACE.nav;
  const asked = Array.isArray(raw?.hidden) ? raw.hidden : [];
  const hidden = KPI_PAGES.filter((p) => asked.includes(p));
  return { nav, hidden };
}

/** "compact~fund-analytics.trading-desk": short, and safe in a cookie as it is. */
export function encodeWorkspace(prefs) {
  const p = sanitizeWorkspace(prefs);
  return `${p.nav}~${p.hidden.join('.')}`;
}

export function decodeWorkspace(value) {
  if (typeof value !== 'string' || !value) return { ...DEFAULT_WORKSPACE };
  const [nav, hidden = ''] = value.split('~');
  return sanitizeWorkspace({ nav, hidden: hidden.split('.') });
}

/** The preference inside a whole `document.cookie` string. */
export function workspaceFromCookies(cookieString) {
  const found = String(cookieString || '')
    .split(/;\s*/)
    .find((c) => c.startsWith(`${WORKSPACE_COOKIE}=`));
  return decodeWorkspace(found ? found.slice(WORKSPACE_COOKIE.length + 1) : '');
}

export const kpisShown = (prefs, page) => !(prefs?.hidden || []).includes(page);

export function withNav(prefs, nav) {
  return sanitizeWorkspace({ ...prefs, nav });
}

export function withKpis(prefs, page, shown) {
  const rest = (prefs?.hidden || []).filter((p) => p !== page);
  return sanitizeWorkspace({ ...prefs, hidden: shown ? rest : [...rest, page] });
}

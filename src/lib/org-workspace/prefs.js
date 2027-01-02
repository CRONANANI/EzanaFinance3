/**
 * Council workspace preferences (January 2, 2027): how much of the screen the Team Hub
 * sidebar takes, and which pages have their key figures folded away.
 *
 * Display choices and nothing else. They never decide what a member may see or do, and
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
  'pitch-archive',
  'pitches',
  'recognition',
  'reports',
  'research-library',
  'research-ticker',
  'sonar',
  'trading-desk',
];

export const DEFAULT_WORKSPACE = Object.freeze({ nav: 'expanded', hidden: Object.freeze([]) });

const known = (list) => KPI_PAGES.filter((p) => Array.isArray(list) && list.includes(p));

/**
 * A clean preference from anything. Unknown states and pages are dropped.
 *
 * Figures are shown unless the reader said "hide on every page". Then the record carries `open` (the pages
 * opened since) in place of `hidden`, so one choice holds for a page the reader has not seen yet.
 */
export function sanitizeWorkspace(raw) {
  const nav = NAV_STATES.includes(raw?.nav) ? raw.nav : DEFAULT_WORKSPACE.nav;
  if (Array.isArray(raw?.open)) return { nav, hidden: [], open: known(raw.open) };
  return { nav, hidden: known(raw?.hidden) };
}

/** "compact~fund-analytics.trading-desk", or "compact~~open.grades" when figures start hidden. Short, and safe
 *  in a cookie as it is. */
export function encodeWorkspace(prefs) {
  const p = sanitizeWorkspace(prefs);
  return p.open ? `${p.nav}~~${['open', ...p.open].join('.')}` : `${p.nav}~${p.hidden.join('.')}`;
}

export function decodeWorkspace(value) {
  if (typeof value !== 'string' || !value) return { ...DEFAULT_WORKSPACE };
  const [nav, hidden = '', open = ''] = value.split('~');
  const [mark, ...opened] = open.split('.');
  return sanitizeWorkspace({
    nav,
    hidden: hidden.split('.'),
    ...(mark === 'open' ? { open: opened } : {}),
  });
}

/** The preference inside a whole `document.cookie` string. */
export function workspaceFromCookies(cookieString) {
  const found = String(cookieString || '')
    .split(/;\s*/)
    .find((c) => c.startsWith(`${WORKSPACE_COOKIE}=`));
  return decodeWorkspace(found ? found.slice(WORKSPACE_COOKIE.length + 1) : '');
}

/** Whether figures start shown on a page the reader has not decided about. */
export const kpisByDefault = (prefs) => !Array.isArray(prefs?.open);
export const kpisShown = (prefs, page) =>
  kpisByDefault(prefs) ? !(prefs?.hidden || []).includes(page) : prefs.open.includes(page);

export function withNav(prefs, nav) {
  return sanitizeWorkspace({ ...prefs, nav });
}

export function withKpis(prefs, page, shown) {
  if (!kpisByDefault(prefs)) {
    const rest = prefs.open.filter((p) => p !== page);
    return sanitizeWorkspace({ ...prefs, open: shown ? [...rest, page] : rest });
  }
  const rest = (prefs?.hidden || []).filter((p) => p !== page);
  return sanitizeWorkspace({ ...prefs, hidden: shown ? rest : [...rest, page] });
}

/** One choice for every page. What was chosen for single pages before it is cleared. */
export function withKpisEverywhere(prefs, shown) {
  return sanitizeWorkspace({ nav: prefs?.nav, hidden: [], ...(shown ? {} : { open: [] }) });
}

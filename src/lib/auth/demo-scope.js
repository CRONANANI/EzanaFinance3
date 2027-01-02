/**
 * Demo accounts for prospects (January 2, 2027).
 *
 * A demo account is made by the server when a prospect opens a private demo link (src/lib/demo).
 * Its app_metadata, which only the service role can write, says
 *   access_scope: 'demo'      what kind of account this is
 *   demo_until:   ISO date    when it ends, whatever else happens
 * The middleware enforces both on every page and API request. The account is the Personal version
 * of Ezana and nothing else: never a partner, a council member or an administrator.
 *
 * Everything is closed unless it is on a list here. A new page, or a new group of APIs, is therefore
 * closed to demo accounts until someone adds it on purpose (npm run test:middleware). A new route
 * inside a group that is open follows the group: close it here if it reaches another person.
 *
 * Pure: imported by the middleware (edge runtime), the server and the browser.
 */
export const DEMO_SCOPE = 'demo';
export const DEMO_ENDED_PAGE = '/demo/ended';
export const DEMO_CLOSED_PAGE = '/demo/not-included';

export const isDemoScoped = (appMetadata) => appMetadata?.access_scope === DEMO_SCOPE;

/** A date that is missing or cannot be read counts as ended. */
export function demoEnded(appMetadata, now = Date.now()) {
  const until = Date.parse(appMetadata?.demo_until || '');
  return !(until > now);
}

const under = (path, prefix) =>
  prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`);
const any = (path, list) => list.some((p) => under(path, p));
/* The router decodes an address before it chooses the route, so the rules read it decoded too.
   One that cannot be read plainly is closed. */
function plain(pathname) {
  try {
    const p = decodeURIComponent(pathname);
    return /[%\\]|\/\/|\/\.{1,2}(\/|$)/.test(p) ? null : p;
  } catch {
    return null;
  }
}

/** Left out of the demo by the owner (January 2, 2027), with the APIs that serve only them. */
export const DEMO_LEFT_OUT = Object.freeze([
  '/inside-the-capitol',
  '/for-the-quants',
  '/betting-markets',
  '/kairos-signal',
  '/centaur-intelligence',
  '/real-estate',
]);

/** Pages of the app a demo account opens. */
const APP_PAGES = [
  '/home',
  '/home-dashboard',
  '/company-research',
  '/market-analysis',
  '/alternative-markets',
  '/ezana-echo',
  '/sonar',
  '/watchlist',
  '/community',
  '/learning-center',
  '/trading',
  '/professional',
  '/changelog',
];
/** Inside those: applications for a real account, and other people's messages and profiles. */
const APP_PAGES_CLOSED = [
  '/trading/open-account',
  '/trading/dashboard',
  '/community/messages',
  '/community/profile',
];
/** Public pages, which anyone may read without an account. */
const PUBLIC_PAGES = [
  '/datasets',
  '/politicians',
  '/help-center',
  '/ezana-api',
  '/organizations',
  '/about',
  '/pricing',
  '/newsletter',
  '/brokerages-integrations',
  '/privacy-policy',
  '/terms-of-service',
  '/copyright',
  '/accessibility',
  '/auth',
  '/signin',
  '/account-locked',
  '/demo',
];

/** A demo account reads its own profile page and nobody else's. */
export function demoPageAllowed(address, userId = null) {
  const pathname = plain(address);
  if (!pathname) return false;
  if (pathname === '/') return true;
  if (any(pathname, ['/profile', '/community/profile']))
    return (
      Boolean(userId) && /^\/(?:community\/)?profile\/([^/]+)\/?$/.exec(pathname)?.[1] === userId
    );
  if (any(pathname, DEMO_LEFT_OUT) || any(pathname, APP_PAGES_CLOSED)) return false;
  return any(pathname, APP_PAGES) || any(pathname, PUBLIC_PAGES);
}

/* ── APIs ─────────────────────────────────────────────────────────────────── */

/** Refused first, whatever a list below says. */
const API_CLOSED = [
  /* Only for the pages left out. */
  '/api/fmp/congress-latest',
  '/api/fmp/politician-profile',
  '/api/fmp/house',
  '/api/fmp/senate',
  '/api/politicians/top-performers',
  /* Files to take away. */
  '/api/datasets/sanctions/export',
  '/api/ezanaql/export',
  /* Operators, other members, and work made public. */
  '/api/echo/admin',
  '/api/echo/writer-application',
  '/api/lobbying/diag',
  '/api/sonar/health',
  '/api/sonar/semantic-calibration',
  '/api/learning/friends-activity',
  '/api/learning/leaderboard',
  '/api/professional/people',
  '/api/professional/links',
  '/api/professional/visibility',
  '/api/professional/recommendations',
  '/api/watchlist/holders',
];
/** GET only. */
const API_READ = [
  '/api/activity-density',
  '/api/alpha/',
  '/api/auth/is-admin',
  '/api/badges/quick-step',
  '/api/billing/entitlements',
  '/api/campaign-finance/',
  '/api/changelog',
  '/api/commodities/',
  '/api/committees',
  '/api/comps/',
  '/api/congress/',
  '/api/contracts/',
  '/api/datasets/',
  '/api/disclosures/',
  '/api/earnings/',
  '/api/echo/',
  '/api/elo/me',
  '/api/empire/',
  '/api/eyes/',
  '/api/fec/',
  '/api/finnhub/',
  '/api/fmp/',
  '/api/health',
  '/api/healthz',
  '/api/readyz',
  '/api/help-center/changelog',
  '/api/help-center/trending',
  '/api/house-disclosures/',
  '/api/institutions/list',
  '/api/isr/',
  '/api/landing/',
  '/api/leaderboard/me',
  '/api/leaderboard/stats',
  '/api/legal/',
  '/api/lobbying/',
  '/api/market/',
  '/api/market-analysis/city-subscriptions',
  '/api/market-data',
  '/api/news/',
  '/api/org/status',
  '/api/partner/status',
  '/api/plaid/holdings',
  '/api/politicians/',
  '/api/portfolio',
  '/api/prediction-markets/',
  '/api/professional/view',
  '/api/profile/',
  '/api/quants/portfolio-risk',
  '/api/quiver/congress-trades',
  '/api/research/analyst-accuracy',
  '/api/research/company/',
  '/api/titans/',
  '/api/trading/portfolio',
  '/api/usaspending/',
  '/api/watchlist/',
  '/api/community/contributors',
  '/api/community/discussions',
  '/api/community/featured',
  '/api/community/feed',
  '/api/community/insights',
  '/api/community/me',
  '/api/community/members',
  '/api/community/overview',
  '/api/community/people',
  '/api/community/search/all',
  '/api/community/sessions',
  '/api/community/thread',
  '/api/community/topics',
];
/** Any method: the account's own practice portfolio, lists, lessons, drafts and questions. */
const API_OWN = [
  '/api/app-context',
  '/api/auth/signout',
  '/api/debrief-items',
  '/api/demo/',
  '/api/echo/saved-articles',
  '/api/ezanaql/',
  '/api/learning/',
  '/api/mock-portfolio',
  '/api/mock-theses',
  '/api/mock-trades',
  '/api/onboarding/',
  '/api/professional/profile',
  '/api/professional/works',
  '/api/profile/main-track',
  '/api/profile/tour-seen',
  '/api/quests/',
  '/api/rewards/checklist-task',
  '/api/sonar/',
  '/api/user/',
  '/api/watchlists',
];
/** POSTs that only ask a question. Each costs money, so they are counted (isPaidQuestion). */
const API_ASK = [
  '/api/ai-stock-analysis',
  '/api/gov-contracts/award-analysis',
  '/api/help-center/ask',
  '/api/market-data/analyze-event',
  '/api/market-data/event-context',
  '/api/market-data/related-markets',
];
/** Steps inside an open API that publish something, ask another person or upload a video. */
const publishes = (method, path) =>
  /^\/api\/sonar\/saved\/[^/]+\/publication\/?$/.test(path) ||
  /^\/api\/learning\/videos(\/|$)/.test(path) ||
  (method === 'POST' && /^\/api\/professional\/works\/[^/]+\/?$/.test(path));

export function demoApiAllowed(method, address, userId = null) {
  const pathname = plain(address);
  if (!pathname) return false;
  const read = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
  if (any(pathname, API_CLOSED)) return false;
  if (userId && pathname === `/api/elo/user/${userId}`) return read;
  if (any(pathname, API_OWN)) return read || !publishes(method, pathname);
  return read ? any(pathname, API_READ) : method === 'POST' && any(pathname, API_ASK);
}

/** Per demo account and for all of them together, in 24 hours. Sonar has its own daily number too. */
export const DEMO_LIMITS = Object.freeze({
  requestsPerMinute: 150,
  questionsPerDay: 40,
  questionsPerDayAll: 150,
  sonarPerDay: 15,
  sonarDeepPerDay: 2,
});

const PAID = [
  ...API_ASK.filter((p) => p !== '/api/market-data/related-markets'),
  '/api/ezanaql/generate',
  '/api/sonar/attachment',
  '/api/sonar/landing-query',
  '/api/sonar/ping',
  '/api/sonar/query',
  '/api/sonar/research',
  '/api/sonar/v2',
];
/** Requests that run a model. */
export function isPaidQuestion(method, address) {
  const pathname = plain(address) || '';
  if (method === 'GET') return under(pathname, '/api/earnings/analysis');
  return (
    method === 'POST' &&
    any(pathname, PAID) &&
    !/^\/api\/sonar\/research\/(feedback|refund)\/?$/.test(pathname)
  );
}

/** The day it ends, for the notice and the account menu: "January 16". */
export function demoEndDate(user) {
  const at = Date.parse(user?.app_metadata?.demo_until || '');
  return Number.isNaN(at)
    ? 'soon'
    : new Date(at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/** Menu entries for this account: what it cannot open is not offered. Display only. */
export function demoMenu(items, user) {
  if (!isDemoScoped(user?.app_metadata)) return items;
  return items
    .filter((i) => !i.href?.startsWith?.('/') || demoPageAllowed(i.href.split('?')[0], user.id))
    .filter((i) => !i.url?.startsWith?.('/') || demoPageAllowed(i.url.split('?')[0], user.id))
    .map((i) => (i.items ? { ...i, items: demoMenu(i.items, user) } : i))
    .filter((i) => !i.items || i.items.length > 0);
}

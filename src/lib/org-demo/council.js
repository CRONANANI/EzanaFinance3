/**
 * The one fictional demonstration council every org sample describes.
 *
 * Every org page's sample bundle (src/lib/org-*-sample.js) speaks about this
 * council: the same people (./people.js), the same fund, the same pitches and
 * the same calendar. Nothing here is a real university, a real student or a
 * real result, and nothing here is ever written to the database: the bundles
 * are built per request, on the server, and only for viewers the server has
 * verified as master admins or configured demo accounts
 * (isCommunityDemoViewer in src/lib/community/demo-page.js).
 *
 * Pure constants: safe to import from client components.
 */

/** Bumped whenever the canonical cast or council identity changes, so a
 *  screenshot or report can say which edition of the demo it shows. */
export const DEMO_VERSION = '2026.12-1';

/** The label every org page shows while the demonstration council is on. */
export const DEMO_COUNCIL_LABEL = 'Demo Council · Fictional Data';

/** Sample rows carry this org id. It is not a uuid, so it can never match a
 *  real organizations row or pass a foreign key. */
export const DEMO_ORG_ID = 'sample';

export const DEMO_COUNCIL = Object.freeze({
  orgId: DEMO_ORG_ID,
  name: 'Ezana Demonstration Investment Council',
  shortName: 'Demo Council',
  university: 'Northbridge University (fictional)',
  fundName: 'Ezana Demonstration Fund',
  benchmark: 'SPY',
  /* The four sector sleeves (sample team numbers 1 to 4). */
  teams: Object.freeze({
    1: 'Financials',
    2: 'Health Care',
    3: 'Technology',
    4: 'Industrials',
  }),
  version: DEMO_VERSION,
});

/** True for any id the sample bundles mint (`sample-<kind>-<nnn>`, `sample-member-me`), or the
 *  sample org id itself. Real ids are uuids and never match. */
export function isDemoId(value) {
  const v = String(value ?? '');
  return v === DEMO_ORG_ID || /^sample-[a-z][a-z0-9-]*$/.test(v);
}

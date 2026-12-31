/**
 * Community page redesign (Nov 2026): the pure helpers in
 * src/lib/community/redesign.js and the wiring rules from the handoff
 * (user-session reads, title + topic on new posts, tokens only, no em dashes).
 *   node --no-warnings --test scripts/check-community-redesign.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  LEADERBOARD_PERIOD,
  normalizeTab,
  normalizeTopic,
  stripMarkdown,
  excerpt,
  validateTitle,
  groupNumber,
  compactNumber,
  signedPct,
  relativeTime,
  initials,
} from '../src/lib/community/redesign.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ROUTES = [
  'feed',
  'stats',
  'insights',
  'discussions',
  'leaderboard/top',
  'people',
  'topics',
  'search/all',
  'thread',
  'me',
];
const COMPONENTS = [
  'CommunityPage',
  'CommunityHeader',
  'CommunityHub',
  'CommunityRail',
  'CommunityPanels',
  'PostExtras',
  'CommunityFeed',
  'FeedPostCard',
  'DiscussionThread',
];

test('numbers read like the spec', () => {
  assert.equal(groupNumber(48392), '48,392');
  assert.equal(compactNumber(8400), '8.4K');
  assert.equal(compactNumber(12000), '12K');
  assert.equal(compactNumber(2_500_000), '2.5M');
  assert.equal(signedPct(3.4), '+3.40%');
  assert.equal(signedPct(-1.1), '-1.10%');
  assert.equal(signedPct(0), '0.00%');
  assert.equal(signedPct(null), null);
});

test('relative times', () => {
  const now = Date.parse('2026-11-09T15:00:00Z');
  const ago = (ms) => new Date(now - ms).toISOString();
  assert.equal(relativeTime(ago(30e3), now), 'Now');
  assert.equal(relativeTime(ago(6 * 3600e3), now), '6h ago');
  assert.equal(relativeTime(ago(30 * 3600e3), now), 'Yesterday');
  assert.equal(relativeTime(ago(3 * 86400e3), now), '3d ago');
  assert.equal(relativeTime('nope', now), '');
});

test('tabs, topics and titles are validated', () => {
  assert.equal(normalizeTab('Trending'), 'trending');
  assert.equal(normalizeTab('Saved'), 'saved');
  assert.equal(normalizeTab('popular'), null);
  assert.equal(normalizeTopic('macro-policy'), 'macro-policy');
  assert.equal(normalizeTopic('all'), null);
  assert.equal(normalizeTopic("x'; drop"), null);
  assert.equal(validateTitle('  ok ').ok, false);
  assert.equal(validateTitle('A fine title').value, 'A fine title');
  assert.equal(validateTitle('x'.repeat(161)).ok, false);
  assert.equal(LEADERBOARD_PERIOD, 'yearly');
});

test('excerpts drop markdown and the repeated title', () => {
  assert.equal(stripMarkdown('**Bold** and [a link](https://x.y) `code`'), 'Bold and a link code');
  assert.equal(excerpt('Title line\nThe body text.', 'Title line'), 'The body text.');
  assert.ok(excerpt('word '.repeat(200), '', 60).endsWith('…'));
  assert.equal(initials('Mira Chen'), 'MC');
});

test('every community route reads as the signed-in user, never the service role', () => {
  for (const r of ROUTES) {
    const src = read(`src/app/api/community/${r}/route.js`);
    assert.match(src, /withSession\(/, `${r} uses the user session`);
    assert.doesNotMatch(
      src,
      /getAdminClient|getLazyAdminClient|SERVICE_ROLE/,
      `${r} has no service role`,
    );
  }
  assert.match(read('src/app/api/community/feed/route.js'), /rpc\('community_feed'/);
  assert.match(read('src/app/api/community/stats/route.js'), /rpc\('community_page_stats'/);
  assert.match(read('src/app/api/community/insights/route.js'), /FmpAPI\.getBatchQuote/);
});

test('new top-level posts need a title and a topic (server side)', () => {
  const src = read('src/app/api/community/posts/route.js');
  assert.match(src, /validateTitle\(/);
  assert.match(src, /Choose a topic for your post\./);
  assert.match(read('src/components/community/redesign_v2/EvoComposer.jsx'), /topic_slug: topic/);
  assert.match(read('src/app/(dashboard)/partner-community/page.js'), /topic_slug: newTopic/);
});

test('page: tokens only, no em dashes, no emoji, Bootstrap Icons', () => {
  const css = read('src/app/(dashboard)/community/community.module.css').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i, 'no raw colours');
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const c of COMPONENTS) {
    const src = read(`src/components/community/${c}.jsx`);
    assert.ok(!src.includes('—'), `${c}: no em dash`);
    assert.doesNotMatch(src, /lucide-react/, `${c}: Bootstrap Icons`);
    assert.doesNotMatch(src, /[\u{1F300}-\u{1FAFF}]/u, `${c}: no emoji`);
  }
  const page = read('src/app/(dashboard)/community/page.js');
  assert.match(page, /CommunityPage/);
  assert.match(read('src/components/community/CommunityPage.jsx'), /className="ez-canvas"/);
});

/* ── Community v3 (Nov 23 2026) ─────────────────────────────────────── */
const v3 = await import('../src/lib/community/v3.js');

test('v3: filters, sorts and sections normalise to known keys', () => {
  assert.equal(v3.normalizeFilter('ideas'), 'ideas');
  assert.equal(v3.normalizeFilter('nope'), 'all');
  assert.equal(v3.normalizeSort('discussed'), 'discussed');
  assert.equal(v3.normalizeSort('x'), 'relevant');
  assert.equal(v3.normalizeHubTab('events'), 'events');
  assert.deepEqual(v3.kindsForFilter('research'), ['research', 'sonar_share']);
  assert.equal(v3.kindsForFilter('all'), null);
});

test('v3: partner and admin post types are gated', () => {
  assert.ok(v3.canUseType('discussion', {}));
  assert.ok(!v3.canUseType('analyst_take', {}));
  assert.ok(v3.canUseType('analyst_take', { partner: true }));
  assert.ok(!v3.canUseType('announcement', { partner: true }));
  assert.ok(v3.canUseType('announcement', { admin: true }));
});

test('v3: new routes read as the signed-in user; the chart uses real closes', () => {
  for (const r of ['overview', 'contributors', 'sessions', 'featured', 'members']) {
    const src = read(`src/app/api/community/${r}/route.js`);
    assert.match(src, /withSession\(/, `${r} uses the user session`);
  }
  const extras = read('src/components/community/PostExtras.jsx');
  assert.match(extras, /stock-candles/);
  assert.doesNotMatch(extras, /MiniChart/);
  const page = read('src/components/community/CommunityPage.jsx');
  assert.match(page, /Research Builds/);
});

/* ── Three-column layout (Dec 27 2026) ──────────────────────────────── */
test('layout: no visible title, search from the left margin, sections in the left column', () => {
  const page = read('src/components/community/CommunityPage.jsx');
  const hub = read('src/components/community/CommunityHub.jsx');
  const css = read('src/app/(dashboard)/community/community.module.css');
  assert.match(page, /<h1 className=\{k\.srOnly\}>Ezana Community<\/h1>/);
  assert.doesNotMatch(page + hub, /Build Together|A community for market intelligence/);
  assert.match(css, /'search search actions'/, 'the header shares the columns under it');
  assert.match(css, /'side main rail'/);
  assert.match(hub, /key: 'saved'/, 'Saved lives in the navigation');
  assert.match(hub, /aria-current=/);
  assert.match(hub, /mine \? 'My topics' : 'Browse topics'/, 'never claims a follow');
  const order = ['Overview', 'Trending', 'Events', 'Builds', 'Contributors'].map((n) =>
    page.indexOf(`<${n}Card`),
  );
  assert.ok(
    order.every((n, i) => n > 0 && (!i || n > order[i - 1])),
    'right column order',
  );
});

test('honest figures: unknown is not zero, samples are labelled, scoring stays explained', () => {
  assert.match(read('src/app/api/community/overview/route.js'), /builds\.error \? null/);
  const rail = read('src/components/community/CommunityRail.jsx');
  assert.match(rail, /No upcoming events scheduled\./);
  assert.match(rail, /No research builds published yet\./);
  assert.match(
    rail,
    /api\/community\/feed\?sort=recent&builds=1/,
    'builds come from the feed itself',
  );
  assert.match(rail, /3 per post \(up to 5 a day\).*Self-engagement is excluded/);
  const post = read('src/components/community/FeedPostCard.jsx');
  assert.match(post, /isDemo \? \(\s*<span className=\{s\.sampleTag\}/);
  assert.match(post, /not a forecast/);
  assert.match(
    read('src/components/community/PostExtras.jsx'),
    /charts\/Sparkline/,
    'shared chart style',
  );
});

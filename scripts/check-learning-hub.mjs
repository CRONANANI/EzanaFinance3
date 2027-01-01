/**
 * Learning Center hub (Nov 2026): the pure model (src/lib/learning/hub-model.js)
 * and the page wiring and token rules. Includes the source mock's data bugs
 * as regression cases (tier from rating, series ends at the rating, quest
 * never suggests a finished course, active tracks counted).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-learning-hub.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  LEVELS,
  RATING_TIERS,
  activeTrackCount,
  courseCode,
  currentLevel,
  evaluateQuest,
  fmtCountdown,
  fmtRatio,
  fmtSigned,
  foldRating,
  networkTopPct,
  nextCourse,
  nextTier,
  nextUtcMidnight,
  orderedCourses,
  pathRows,
  questEarned,
  questTasks,
  ratingChange,
  ratingSeries,
  recommendations,
  resumeTarget,
  searchCatalogue,
  streaksFromDays,
  tierFor,
  tierRows,
  trackStats,
  utcWeekday,
  validTrack,
  yTicks,
  COURSE_REWARD,
  catalogueRows,
  levelName,
  tierName,
} from '../src/lib/learning/hub-model.js';
import { buildLearningSample } from '../src/lib/learning/demo-hub.js';
import { buildProgressMap } from '../src/lib/learning-progress-logic.js';

const read = (p) => fs.readFileSync(p, 'utf8');
const NOW = Date.parse('2026-11-09T15:00:00Z');
const done = (id, extra = {}) => ({
  course_id: id,
  status: 'completed',
  quiz_passed: true,
  quiz_score: 80,
  started_at: '2026-11-01T10:00:00Z',
  completed_at: '2026-11-01T10:30:00Z',
  ...extra,
});
const byId = (rows) => Object.fromEntries(rows.map((r) => [r.course_id, r]));

/* Stocks Bronze 1 to 6 done, Crypto Bronze 1 to 2 done (the mock's user). */
const ROWS = [
  ...[1, 2, 3, 4, 5, 6].map((n) => done(`stocks-basic-${n}`)),
  done('crypto-basic-1'),
  done('crypto-basic-2'),
];
const MAP = byId(ROWS);

test('tiers: one config; tier comes from the rating (562 is Silver, not Gold)', () => {
  assert.deepEqual(
    RATING_TIERS.map((t) => [t.key, t.min]),
    [
      ['bronze', 0],
      ['silver', 500],
      ['gold', 1500],
      ['platinum', 2520],
    ],
  );
  assert.equal(tierFor(562).key, 'silver');
  assert.equal(tierFor(499).key, 'bronze');
  assert.equal(tierFor(2520).key, 'platinum');
  assert.deepEqual(nextTier(562), { tier: RATING_TIERS[2], needed: 938 });
  assert.equal(nextTier(3000), null, 'no footer at the top tier');
  assert.deepEqual(
    tierRows().map((r) => r.range),
    ['2,520+', '1,500 to 2,519', '500 to 1,499', '0 to 499'],
  );
});

test('levels, codes and the path', () => {
  assert.deepEqual(
    LEVELS.map((l) => l.code),
    ['B', 'S', 'G', 'P'],
  );
  const first = orderedCourses('stocks')[0];
  assert.equal(courseCode(first), 'B1');
  assert.equal(currentLevel('stocks', MAP), 'basic');
  const rows = pathRows('stocks', 'basic', MAP, new Set(['stocks-basic-8']));
  assert.equal(rows.filter((r) => r.state === 'completed').length, 6);
  assert.equal(rows.filter((r) => r.state === 'next').length, 1, 'exactly one next course');
  assert.equal(rows.find((r) => r.state === 'next').code, 'B7');
  assert.equal(rows.find((r) => r.id === 'stocks-basic-8').bookmarked, true);
  assert.equal(
    pathRows('stocks', 'intermediate', MAP).some((r) => r.state === 'next'),
    false,
  );
});

test('the next course is never a completed one (the mock suggested B4)', () => {
  const n = nextCourse('stocks', MAP);
  assert.equal(n.id, 'stocks-basic-7');
  assert.ok(!MAP[n.id]);
  const all = byId(orderedCourses('risk').map((c) => done(c.id)));
  assert.equal(nextCourse('risk', all), null);
});

test('resume: in-progress first, else the next course; new users start at the first Bronze course', () => {
  const rows = [
    ...ROWS,
    { course_id: 'crypto-basic-3', status: 'in_progress', started_at: '2026-11-08T09:00:00Z' },
  ];
  assert.equal(resumeTarget('stocks', rows, byId(rows)).course.id, 'crypto-basic-3');
  assert.equal(resumeTarget('stocks', ROWS, MAP).course.id, 'stocks-basic-7');
  const fresh = resumeTarget('crypto', [], {});
  assert.equal(fresh.isNew, true);
  assert.equal(fresh.course.id, orderedCourses('stocks')[0].id);
});

test('active tracks counts every track with a completion (2 / 5, not 1 / 5)', () => {
  assert.equal(activeTrackCount(MAP), 2);
  assert.equal(fmtRatio(activeTrackCount(MAP), 5), '2 / 5');
});

test('track stats: quizzes, accuracy, hours this month, next badge', () => {
  const rows = [
    ...ROWS.slice(0, 5),
    done('stocks-basic-6', { quiz_score: 100, completed_at: '2026-11-08T10:00:00Z' }),
  ];
  const s = trackStats('stocks', rows, byId(rows), NOW);
  assert.equal(s.done, 6);
  assert.equal(s.total, 31);
  assert.equal(s.quizzesPassed, 6);
  assert.equal(s.accuracy, 83);
  assert.ok(s.minutesThisMonth > 0);
  assert.deepEqual(s.nextBadge, { level: 'basic', left: 2, done: 6, total: 8 });
});

test('recommendations are open courses the user has not done, never the next one twice', () => {
  const recs = recommendations('stocks', MAP);
  assert.equal(recs.length, 3);
  assert.equal(recs[0].id, 'stocks-basic-8');
  assert.ok(recs.every((c) => !MAP[c.id]));
  assert.ok(!recs.some((c) => c.id === 'stocks-basic-7'));
});

test('rating: folded from learning events, per track, history ends at the current rating', () => {
  const ev = (d, delta, metadata, reason = 'x') => ({
    created_at: `${d}T12:00:00Z`,
    delta,
    metadata,
    reason,
  });
  const events = [
    ev('2026-08-01', 10, { course_id: 'stocks-basic-1' }),
    ev('2026-10-20', 20, { course_id: 'crypto-intermediate-1' }),
    ev('2026-11-05', 10, { source: 'daily_quest', track: 'stocks' }, 'Daily quest'),
    ev('2026-11-05', 10, { course_id: 'stocks-basic-2' }, 'Completed B2'),
  ];
  const f = foldRating(events);
  assert.equal(f.rating, 50);
  assert.equal(f.byTrack.stocks, 30);
  assert.equal(f.byTrack.crypto, 20);
  assert.equal(f.history.at(-1).rating, 50);
  assert.equal(f.history.at(-1).delta, 20);
  assert.deepEqual(ratingChange(f.history, f.rating, 7, NOW), {
    delta: 20,
    pct: (20 / 30) * 100,
    since: '2026-11-02',
  });

  const pts = ratingSeries(f.history, f.rating, '1M', NOW);
  assert.equal(pts[0].rating, 10, 'carries in the rating at the window start');
  assert.equal(pts.at(-1).date, '2026-11-09');
  assert.equal(pts.at(-1).rating, 50, 'the series ends at the headline rating');
  assert.equal(ratingSeries([], 0, '1M', NOW).length, 0, 'no history, empty state');
  const t = yTicks(pts);
  assert.equal(t.length, 5);
  assert.ok(t[0] <= 10 && t[4] >= 50);
  assert.ok([25, 50, 100].includes(t[1] - t[0]));
});

test('network percentile and streaks', () => {
  assert.equal(networkTopPct(500, []), null);
  assert.equal(networkTopPct(500, [100, 200, 600]), 50);
  assert.equal(networkTopPct(900, [100, 200, 600]), 25);
  const s = streaksFromDays(
    ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-07', '2026-11-08'],
    NOW,
  );
  assert.deepEqual(s, { current: 2, best: 3, lastActive: '2026-11-08' }, 'alive until midnight');
  assert.equal(streaksFromDays(['2026-11-05'], NOW).current, 0);
});

test('daily quest: server-evaluated tasks, rewards counted, countdown', () => {
  const tasks = questTasks({ hasNetwork: true });
  assert.equal(tasks.length, 3);
  assert.ok(tasks.every((t) => t.done === false && t.rewarded === false));
  assert.equal(questTasks({ hasNetwork: false })[1].type, 'ace_quiz');
  const today = '2026-11-09';
  const rows = [
    done('stocks-basic-7', { completed_at: `${today}T09:00:00Z` }),
    done('stocks-basic-8', { completed_at: `${today}T10:00:00Z`, quiz_score: 95 }),
    { course_id: 'crypto-basic-3', status: 'in_progress', started_at: `${today}T11:00:00Z` },
  ];
  const out = evaluateQuest(tasks, {
    date: today,
    progressRows: rows,
    mainTrack: 'stocks',
    ratingAtStart: 100,
    ratingNow: 140,
    friendRatings: [120, 300],
  });
  assert.deepEqual(
    out.map((t) => [t.id, t.done]),
    [
      ['q1', true],
      ['q2', true],
      ['q3', true],
    ],
  );
  assert.equal(questEarned(out), 35);
  const none = evaluateQuest(tasks, {
    date: today,
    progressRows: [],
    mainTrack: 'stocks',
    ratingAtStart: 0,
    ratingNow: 0,
    friendRatings: [5],
  });
  assert.ok(none.every((t) => !t.done));
  assert.equal(nextUtcMidnight(NOW), '2026-11-10T00:00:00.000Z');
  assert.equal(fmtCountdown('2026-11-10T00:00:00Z', NOW), '9h 0m');
  assert.equal(fmtSigned(21), '+21');
  assert.equal(validTrack('nope'), null);
});

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

const PAGE = 'src/app/(dashboard)/learning-center/page.js';
const HUB = 'src/components/learning/hub/LearningHub.jsx';
const CARDS = 'src/components/learning/hub/HubCards.jsx';
const CSS = 'src/components/learning/hub/learning-hub.css';

test('page: hub on the flat canvas, real endpoints, no synthesized history', () => {
  const page = read(PAGE);
  assert.match(page, /LearningHub/);
  assert.match(page, /<Suspense/);
  const hook = read('src/components/learning/hub/useLearningHub.js');
  for (const u of [
    '/api/learning/rating',
    '/api/learning/quests/daily',
    '/api/learning/streak',
    '/api/learning/bookmarks',
  ]) {
    assert.ok(hook.includes(u), u);
  }
  assert.doesNotMatch(read(HUB) + read(CARDS), /Math\.sin|Math\.random|lcMappers/);
});

test('quests: tasks are status marks, not inputs; rewards only on the server', () => {
  const cards = read(CARDS);
  /* Status icons, so there is nothing a member could tick. */
  assert.doesNotMatch(cards, /type="checkbox"|onChange=\{[^}]*task/i);
  assert.match(cards, /bi-check-circle-fill/);
  assert.doesNotMatch(cards, /awardELO|quests\/daily['"`],\s*\{\s*method: 'POST'/);
  const server = read('src/lib/learning/hub-server.js');
  assert.match(server, /awardELO\(/);
  assert.match(server, /key: `quest:\$\{userId\}:\$\{date\}:\$\{t\.id\}`/);
  const sql = read('supabase/migrations/20261115090000_learning_center_hub.sql');
  assert.match(sql, /drop policy if exists "users manage own quests"/);
  assert.match(sql, /drop policy if exists "users manage own streak"/);
});

test('styles and copy: tokens only, tier tokens, no root cap, no em dashes, Bootstrap Icons', () => {
  const css = read(CSS).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(/i);
  assert.doesNotMatch(css, /\.lh-page\s*\{[^}]*max-width/);
  for (const t of ['--tier-bronze', '--tier-silver', '--tier-gold', '--tier-platinum'])
    assert.ok(css.includes(t), t);
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const f of [PAGE, HUB, CARDS, 'src/lib/learning/hub-model.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /—/, `${f} has an em dash`);
    assert.doesNotMatch(src, /from 'lucide-react'/, f);
  }
});

/* ------------------------------------------------------------------ */
/* Flat-canvas redesign (Nov 2026)                                     */
/* ------------------------------------------------------------------ */

test('course reward mirrors the server rule; levels say "level", tiers say "tier"', () => {
  const elo = read('src/lib/elo.js');
  for (const [level, pts] of Object.entries(COURSE_REWARD))
    assert.match(elo, new RegExp(`${level}: ${pts},`), `${level} pays ${pts}`);
  assert.deepEqual(COURSE_REWARD, { basic: 10, intermediate: 20, advanced: 35, expert: 55 });
  assert.equal(pathRows('stocks', 'basic', MAP)[0].reward, 10);
  assert.equal(levelName('basic'), 'Bronze level');
  assert.equal(tierName(tierFor(562)), 'Silver tier');
});

test('course filter: the whole catalogue, one next course per track', () => {
  const all = catalogueRows({}, MAP, new Set());
  assert.equal(all.length, 121);
  assert.equal(all.filter((r) => r.state === 'next').length, 5);
  const hits = catalogueRows({ query: 'STOCK market' }, MAP, new Set());
  assert.ok(hits.length > 0 && hits.length < 121);
  assert.ok(
    hits.every((r) => `${r.title} ${r.description}`.toLowerCase().includes('stock market')),
  );
  const saved = catalogueRows(
    { savedOnly: true },
    MAP,
    new Set(['risk-basic-1', 'stocks-basic-8']),
  );
  assert.deepEqual(saved.map((r) => r.id).sort(), ['risk-basic-1', 'stocks-basic-8']);
  assert.equal(catalogueRows({ query: 'zzzz-no-such-course' }, MAP, new Set()).length, 0);
});

test('sample content obeys the real rules and agrees with itself', () => {
  const s = buildLearningSample(NOW);
  assert.equal(s.is_sample, true);
  const rows = s.courses.progress;
  const map = buildProgressMap(rows);
  assert.ok(rows.every((r) => r.is_sample));
  /* The chart ends at the headline rating and the tier follows from it. */
  assert.equal(s.rating.history.at(-1).rating, s.rating.rating);
  assert.equal(
    ratingSeries(s.rating.history, s.rating.rating, '3M', NOW).at(-1).rating,
    s.rating.rating,
  );
  assert.equal(tierFor(s.rating.rating).key, 'silver');
  /* Per-track ratings are exactly the course rewards plus quest rewards. */
  const paid = (t) =>
    orderedCourses(t)
      .filter((c) => map[c.id]?.quiz_passed)
      .reduce((sum, c) => sum + COURSE_REWARD[c.level], 0);
  assert.equal(s.rating.byTrack.crypto, paid('crypto'));
  assert.equal(s.rating.byTrack.risk, paid('risk'));
  assert.ok(s.rating.byTrack.stocks > paid('stocks'), 'stocks also carries the quest rewards');
  assert.equal(activeTrackCount(map), 3);
  assert.equal(
    pathRows('stocks', currentLevel('stocks', map), map).filter((r) => r.state === 'next').length,
    1,
  );
  assert.equal(resumeTarget('stocks', rows, map).resume, true);
  assert.deepEqual([s.streak.current_streak, s.streak.longest_streak], [6, 14]);
  assert.equal(s.streak.days_this_week.length, 7);
  assert.equal(s.quest.bonus.length, 3);
  assert.ok(s.bookmarks.length > 0 && s.bookmarks.every((b) => b.is_sample));
});

test('sample content is gated on the server and never saved', () => {
  const route = read('src/app/api/learning/sample/route.js');
  assert.match(route, /\(await isCommunityDemoViewer\(user\)\) \? buildLearningSample\(\) : null/);
  assert.match(route, /requireAuth: true/);
  assert.doesNotMatch(route, /getAdminClient|getUserClient|\.from\(/);
  assert.doesNotMatch(read('src/lib/learning/demo-hub.js'), /supabase|fetch\(/);
  const hook = read('src/components/learning/hub/useLearningHub.js');
  assert.match(hook, /\/api\/learning\/sample/);
  /* Both writes return before any request while sample content is showing. */
  assert.equal((hook.match(/if \(sampleOn\) \{/g) || []).length, 2);
  /* Jan 1 2027 (owner): the page carries no label or switch for it. */
  assert.doesNotMatch(read(CARDS), /Sample content|sample content/);
});

test('layout: controls share the workspace grid; per-section errors with Retry; no title block', () => {
  const cards = read(CARDS);
  const hub = read(HUB);
  assert.doesNotMatch(cards + hub, /Welcome back|lh-eyebrow/);
  assert.match(
    hub,
    /<VisuallyHidden>\s*<h1>Learning Center<\/h1>/,
    'the title is for screen readers',
  );
  assert.match(cards, /function SectionError/);
  assert.ok((cards.match(/<SectionError/g) || []).length >= 7);
  for (const k of ['rating', 'quest', 'streak', 'courses', 'bookmarks'])
    assert.match(hub, new RegExp(`retry\\('${k}'\\)`), k);
  const css = read(CSS).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(
    css,
    /\.lh-search \{\s*grid-column: 1 \/ span 2;/,
    'search runs from the left margin',
  );
  assert.match(css, /\.lh-actions \{[^}]*grid-column: 3;/, 'actions sit on the right column');
  assert.match(
    css,
    /\.lh-rating \{\s*grid-column: 1;\s*grid-row: span 2;/,
    'the chart is far left',
  );
  assert.match(css, /\.lh-strip \{\s*grid-column: 2 \/ -1;/, 'figures run to the right margin');
  assert.doesNotMatch(cards, /type="search"/, 'one search on the page');
  /* Dec 31 2026: no blank above or below the tracks and the quest, and both sides end together. */
  assert.match(css, /grid-template-rows: auto auto minmax\(178px, auto\) 1fr auto;/);
  assert.match(css, /> \.lh-centre \{\s*grid-row: 4 \/ span 2;/);
  assert.match(css, /> \.lh-quest \{\s*grid-row: 3 \/ span 2;/);
  assert.match(
    cards,
    /className="lh-go">\s*<i className="bi bi-play-fill"/,
    'the arrow stands left of Resume',
  );
  assert.doesNotMatch(css, /inset 2px|border-left: [23]px/);
  const order = [
    'LearningSearch',
    'PageActions',
    'RatingHistory',
    'KpiStrip',
    'TracksCard',
    'DailyQuest',
    'ActivePath',
    'ProgressCard',
    'RecommendedCard',
  ].map((n) => (hub.indexOf(`<${n}\n`) >= 0 ? hub.indexOf(`<${n}\n`) : hub.indexOf(`<${n} `)));
  assert.ok(
    order.every((n, i) => n > 0 && (!i || n > order[i - 1])),
    'document order is the phone order',
  );
});

test('rating chart: shared styles, a stepped line, real points only', () => {
  const cards = read(CARDS);
  assert.match(cards, /type="stepAfter"/);
  assert.match(cards, /<DateSelector/);
  assert.match(cards, /CHART\.gradientFromOpacity/);
  assert.match(cards, /bs-chart-tooltip/);
  assert.match(cards, /tierRows\(\)/, 'the full tier ladder stays available');
});

test('search covers the catalogue', () => {
  const gold = searchCatalogue('crypto gold', 3);
  assert.equal(gold.courses.length, 3);
  assert.ok(gold.total > 3);
  assert.ok(gold.courses.every((c) => c.track === 'crypto' && c.level === 'advanced'));
  assert.deepEqual(searchCatalogue('betting').tracks, ['betting']);
  assert.match(searchCatalogue('short selling').courses[0].title, /Short Selling/, 'title first');
  assert.deepEqual(searchCatalogue('  '), { tracks: [], courses: [], total: 0 });
  assert.equal(utcWeekday(Date.parse('2026-12-28T00:30:00Z')), 0, 'Monday');
  assert.equal(utcWeekday(Date.parse('2026-12-27T23:30:00Z')), 6, 'Sunday');
});

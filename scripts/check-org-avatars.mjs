/**
 * Org avatar system (Dec 6 2026): the identity rules (src/lib/avatar-identity.js), the
 * shared component's contract (src/components/ds/Avatar.jsx, avatar.css) and the privacy
 * boundaries of every org surface that uses it.
 * Run: npm run test:org-avatars
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AVATAR_SIZES,
  TONES,
  initialsOf,
  hashKey,
  toneOf,
  agentPattern,
  safeImage,
  memberIdentity,
  orgIdentity,
  groupSummary,
} from '../src/lib/avatar-identity.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const STORAGE =
  'https://jhdzpadfzrhiekcfgtai.supabase.co/storage/v1/object/public/avatars/u1/avatar.png';

test('initials: first and last word, single words, suffixes, marks', () => {
  assert.equal(initialsOf('Mara Lindqvist'), 'ML');
  assert.equal(initialsOf('Cher'), 'C');
  assert.equal(initialsOf('Christopher Montgomery III'), 'CM');
  assert.equal(initialsOf('Jane Doe, CFA'.replace(',', '')), 'JD');
  assert.equal(initialsOf('(Ana) Ruiz'), 'AR');
  assert.equal(initialsOf('  ada   lovelace  '), 'AL');
});

test('initials: Unicode names stay whole characters', () => {
  assert.equal(initialsOf('Élodie Ørsted'), 'ÉØ');
  assert.equal(initialsOf('张 伟'), '张伟');
  assert.equal(initialsOf('Ngozi Okonjo-Iweala'), 'NO');
});

test('initials: missing or unusable names give nothing (the person icon shows)', () => {
  assert.equal(initialsOf(''), '');
  assert.equal(initialsOf(null), '');
  assert.equal(initialsOf(undefined), '');
  assert.equal(initialsOf('🦊'), '', 'no emoji initials (Bootstrap Icons only)');
  assert.equal(initialsOf('--'), '');
});

test('tones are stable, spread and never from an empty key', () => {
  assert.equal(toneOf('m:abc'), toneOf('m:abc'));
  assert.equal(toneOf(''), null);
  assert.equal(toneOf(null), null);
  const seen = new Set(Array.from({ length: 200 }, (_, i) => toneOf(`m:${i}`)));
  assert.equal(seen.size, TONES, 'all eight tones are used');
  for (const t of seen) assert.ok(t >= 0 && t < TONES);
});

test('agent pattern: deterministic, mirrored, at least five squares', () => {
  for (const id of ['sonar', 'research-worker', 'a', '']) {
    const p = agentPattern(id);
    assert.deepEqual(p, agentPattern(id));
    assert.equal(p.length, 9);
    assert.ok(p.filter(Boolean).length >= 5);
    for (const r of [0, 3, 6]) assert.equal(p[r], p[r + 2], 'mirrored left to right');
  }
});

test('pictures: only Ezana Storage over https; anything else falls back to initials', () => {
  assert.equal(safeImage(STORAGE), STORAGE);
  assert.equal(safeImage('http://jhdzpadfzrhiekcfgtai.supabase.co/storage/v1/object/x'), null);
  assert.equal(safeImage('https://gravatar.com/avatar/abc'), null);
  assert.equal(safeImage('https://evil.example/storage/v1/object/public/avatars/x.png'), null);
  assert.equal(safeImage('javascript:alert(1)'), null);
  assert.equal(safeImage(''), null);
  assert.equal(safeImage(null), null);
});

test('member identity: member ids and user ids are namespaced, never mixed', () => {
  assert.deepEqual(memberIdentity({ id: 'm1', display_name: 'Ana Ruiz', user_id: 'u1' }), {
    key: 'm:m1',
    name: 'Ana Ruiz',
    src: null,
  });
  assert.equal(memberIdentity({ member_id: 'm2', name: 'Bo Li' }).key, 'm:m2');
  assert.equal(memberIdentity({ author_id: 'u9', author_name: 'Cy' }).key, 'u:u9');
  assert.equal(memberIdentity({ recipient_member_id: 'm3', name: 'D' }).key, 'm:m3');
  assert.notEqual(memberIdentity({ member_id: 'x' }).key, memberIdentity({ author_id: 'x' }).key);
  assert.equal(memberIdentity({ id: 'p1', title: 'A pitch' }), null, 'a bare id is not a member');
});

test('member identity: never invents a name or a picture', () => {
  const m = memberIdentity({ member_id: 'm1' });
  assert.equal(m.name, null);
  assert.equal(m.src, null);
  assert.equal(memberIdentity({ member_id: 'm1', avatar_url: 'https://x.com/a.png' }).src, null);
  assert.equal(memberIdentity({ member_id: 'm1', avatar_url: STORAGE }).src, STORAGE);
  assert.equal(memberIdentity(null), null);
  assert.equal(memberIdentity({}), null);
});

test('organization isolation: a row from another council resolves to nothing', () => {
  assert.equal(
    memberIdentity({ id: 'm1', display_name: 'A', org_id: 'orgB' }, { orgId: 'orgA' }),
    null,
  );
  assert.ok(memberIdentity({ id: 'm1', display_name: 'A', org_id: 'orgA' }, { orgId: 'orgA' }));
  assert.ok(memberIdentity({ id: 'm1', display_name: 'A' }, { orgId: 'orgA' }));
});

test('organization identity: rounded-square identity from id and name', () => {
  assert.deepEqual(orgIdentity({ id: 'o1', university_name: 'McGill', logo_url: null }), {
    key: 'o:o1',
    name: 'McGill',
    src: null,
  });
  assert.equal(orgIdentity(null), null);
});

test('groups: exact counts, overflow, empty groups', () => {
  assert.deepEqual(groupSummary({ shown: 3, total: 3, names: ['A', 'B', 'C'] }), {
    all: 3,
    more: 0,
    moreText: '',
    label: '3 members: A, B, C',
  });
  const g = groupSummary({ shown: 4, total: 9, names: ['A', 'B', 'C', 'D'], noun: 'assignee' });
  assert.equal(g.more, 5);
  assert.equal(g.moreText, '+5');
  assert.equal(g.label, '9 assignees: A, B, C, D and 5 more');
  assert.equal(groupSummary({ shown: 1, total: 150 }).moreText, '99+');
  assert.equal(groupSummary({ shown: 0, total: 0 }).label, 'No members');
  assert.equal(groupSummary({ shown: 1, total: 1, names: ['A'] }).label, '1 member: A');
});

test('component contract: sizes, shapes, labels, no injected styles, no presence', () => {
  assert.deepEqual(AVATAR_SIZES, [20, 24, 32, 40]);
  const src = read('src/components/ds/Avatar.jsx');
  assert.doesNotMatch(src, /<style/, 'one stylesheet, never a style tag per avatar');
  assert.match(src, /import '\.\/avatar\.css'/);
  assert.match(src, /bi bi-person/, 'Bootstrap Icons fallback');
  assert.match(
    src,
    /decorative\s*\?\s*undefined/,
    'decorative avatars are hidden from screen readers',
  );
  assert.match(src, /aria-hidden=\{label \? undefined : true\}/);
  assert.match(src, /loading="lazy"/);
  assert.match(src, /onError=\{\(\) => setFailed\(picture\)\}/, 'a failed picture falls back');
  assert.doesNotMatch(src, /onClick/, 'an avatar never acts on its own');
  const css = read('src/components/ds/avatar.css');
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*animation: none/);
  assert.match(
    css,
    /data-working\] \.ds-avatar__px \{\s*animation/,
    'only a working agent animates',
  );
  assert.match(css, /body\.light-mode \.ds-avatar/, 'tuned for the light theme too');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'tokens only');
  assert.doesNotMatch(css, /box-shadow:[^;]*rgba/, 'no decorative shadows');
  for (const p of fs.readdirSync(new URL('../src/components/org', import.meta.url), {
    recursive: true,
  }))
    if (/\.jsx$/.test(p))
      assert.doesNotMatch(
        read(`src/components/org/${p}`),
        /status="(online|away|busy)"/,
        `${p}: no fabricated presence`,
      );
});

/* ---------- Integrations ---------- */

const uses = (file, re = /<MemberAvatar\b/) => assert.match(read(file), re, file);

test('Team Hub sidebar: shared avatar at 32px, own photo only, skeleton kept', () => {
  const s = read('src/components/org/TeamHubSidebar.jsx');
  assert.match(s, /<MemberAvatar[\s\S]{0,160}size=\{32\}/);
  assert.match(s, /thub-skel--avatar/, 'loading skeleton kept');
  assert.doesNotMatch(s, /thub-avatar/);
  const status = read('src/app/api/org/status/route.js');
  assert.match(
    status,
    /\.from\('profiles'\)[\s\S]{0,120}\.eq\('id', user\.id\)/,
    'own row, own client',
  );
  assert.doesNotMatch(status, /getAdminClient|service/i, 'no service-role read of profiles');
});

test('Org Chart: members use the shared avatar; vacant roles never show a person', () => {
  const s = read('src/components/org/org-chart/Sections.jsx');
  assert.match(s, /AVATAR_SIZE = \{ lg: 40, md: 32, sm: 24 \}/);
  assert.match(s, /onClick=\{\(\) => onOpen\(member\.id\)\}/, 'click-to-open kept');
  assert.match(s, /ooc-avatar--vacant[\s\S]{0,80}bi-dash/, 'vacant role keeps its non-person mark');
  assert.doesNotMatch(s, /initialsOf\(/);
  uses(
    'src/components/org/org-chart/MemberPanel.jsx',
    /<MemberAvatar member=\{member\} size=\{40\}/,
  );
});

test('Assignments: one avatar, a group for several, the group icon for team targets', () => {
  const s = read('src/components/org/assignments/AssignmentList.jsx');
  assert.match(s, /export function AssigneeMark/);
  assert.match(s, /toGroup \|\| people\.length === 0/);
  assert.match(s, /<AvatarGroup size=\{size\} max=\{max\} decorative>/);
  assert.match(s, /onClick=\{\(\) => onOpen\(a\)\}/, 'the row still opens from its title button');
  uses(
    'src/components/org/assignments/AssignmentDetail.jsx',
    /<AssigneeMark a=\{a\} who=\{who\} size=\{32\}/,
  );
});

test('Pitch Pipeline: analysts and named reviewers; blind votes untouched', () => {
  uses(
    'src/components/org/pitches/PitchPipelinePage.jsx',
    /p\.analyst_member_id \? \(\s*<MemberAvatar/,
  );
  uses('src/components/org/pitches/PitchDialog.jsx');
  const tabs = read('src/components/org/pitches/PitchTabs.jsx');
  for (const line of tabs.split('\n'))
    if (/voter_name|voter_member_id|ballot/i.test(line))
      assert.doesNotMatch(line, /Avatar/, `no avatar on a vote line: ${line.trim()}`);
  assert.doesNotMatch(tabs, /<AvatarGroup/, 'no group of identifiable voters');
});

test('Meetings: attendee rows and a summary group; RSVP and attendance stay text', () => {
  const s = read('src/components/org/meetings/MeetingDetail.jsx');
  assert.match(s, /<MemberAvatar member=\{a\} size=\{24\} \/>/);
  assert.match(s, /<AvatarGroup size=\{24\} max=\{5\} decorative>/);
  assert.doesNotMatch(s, /status=\{/, 'RSVP or attendance is never an avatar status');
  assert.match(s, /\{attendees\.length\} invited/, 'invited count kept');
});

test('Research Library: authors from the note itself, manager-only column respected', () => {
  const s = read('src/components/org/research-library/LibraryView.jsx');
  assert.match(s, /isManager \? \(\s*<span className="orl-author">/);
  assert.match(s, /author_id: note\.author_id, author_name: note\.author_name/);
  uses(
    'src/components/org/research-library/DocumentPanel.jsx',
    /<AuthorAvatar note=\{c\} size=\{24\}/,
  );
});

test('Cohorts: roster sizes 24, 32, 40; recruitment stays anonymous; alumni untouched', () => {
  const s = read('src/components/org/cohorts/RosterTab.jsx');
  for (const n of [24, 32, 40])
    assert.match(s, new RegExp(`<MemberAvatar member=\\{\\w+\\} size=\\{${n}\\}`));
  assert.doesNotMatch(
    read('src/components/org/cohorts/RecruitmentTab.jsx'),
    /Avatar/,
    'blind screening',
  );
  assert.doesNotMatch(
    read('src/components/org/cohorts/AlumniTab.jsx'),
    /Avatar/,
    'alumni ids are not member ids',
  );
});

test('Recognition, Community, Permissions use the shared avatar', () => {
  uses('src/components/org/recognition/RecognitionPage.jsx');
  uses('src/components/org/recognition/Scorecard.jsx', /<MemberAvatar[\s\S]{0,140}size=\{40\}/);
  const c = read('src/components/org/community/OrgCommunityPage.jsx');
  assert.match(c, /<MemberAvatar member=\{authorOf\(post\)\} size=\{32\} \/>/);
  assert.match(c, /<MemberAvatar member=\{authorOf\(r\)\} size=\{24\} \/>/);
  assert.match(c, /member_id: m\.sender_member_id/, 'messages keyed by sender member id');
  assert.match(c, /author_id: m\.author_id/, 'mentions keyed by author user id');
  const p = read('src/components/org/permissions/TeamPermissionsPage.jsx');
  assert.match(p, /<MemberAvatar\s+member=\{\{ member_id: m\.id[^}]*\}\}\s+size=\{20\}\s*\/>/);
  for (const line of p.split('\n'))
    if (/<Checkbox|<Toggle|onGrant|onRevoke/.test(line)) assert.doesNotMatch(line, /Avatar/);
});

test('Grades: avatars only inside executive-gated views', () => {
  const g = read('src/components/org/grades/GradesPage.jsx');
  assert.match(
    g,
    /\{!member && \(\s*<td className="ogr-c-name">/,
    'student column is executive-only',
  );
  assert.match(g, /canGrade \? cohortSummary/);
  assert.match(g, /canGrade \? membersWithoutGrades/);
  assert.equal((g.match(/<MemberAvatar/g) || []).length, 3);
});

test('Competitions: team marks only; judges stay counts', () => {
  const s = read('src/components/org/competitions/ScoreboardClient.jsx');
  assert.match(s, /<OrganizationAvatar/);
  assert.doesNotMatch(s, /<MemberAvatar|judge_name|judgeName/, 'no judge identity');
});

test('Old custom initials elements are gone from the org app', () => {
  const dir = new URL('../src/components/org', import.meta.url);
  for (const p of fs.readdirSync(dir, { recursive: true })) {
    if (!/\.(jsx|css)$/.test(p)) continue;
    const src = read(`src/components/org/${p}`);
    assert.doesNotMatch(
      src,
      /thub-avatar|coh-initials|ocm-post__initials|ocm-replyrow__initials|ocm-initials|orc-avatar|osp-avatar|ooc-avatar--xl|AvatarCircle/,
      p,
    );
  }
});

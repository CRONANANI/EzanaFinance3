/**
 * Shared OrgTaskBoard and its workflow adapters (Dec 6 2026).
 *   node --no-warnings --test scripts/check-org-task-board.mjs
 * Adapter rules run directly; the board renders server-side from an esbuild bundle.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const req = createRequire(path.join(ROOT, 'package.json'));

/* Load the real modules through sucrase (a dependency): JSX and ESM to CommonJS on
   require, the @/ alias resolved to src/, stylesheets ignored. */
const Module = req('module');
const { addHook } = req('pirates');
const { transform } = req('sucrase');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, parent, ...rest) {
  if (request.startsWith('@/')) request = path.join(ROOT, 'src', request.slice(2));
  return origResolve.call(this, request, parent, ...rest);
};
Module._extensions['.css'] = () => {};
addHook(
  (code, filename) =>
    transform(code, {
      transforms: ['jsx', 'imports'],
      jsxRuntime: 'automatic',
      production: true,
      filePath: filename,
    }).code,
  {
    exts: ['.js', '.jsx'],
    ignoreNodeModules: true,
    matcher: (f) => f.startsWith(path.join(ROOT, 'src')),
  },
);
const B = {
  ...req(path.join(ROOT, 'src/components/org/shared/OrgTaskBoard.jsx')),
  ...req(path.join(ROOT, 'src/lib/org-assignments-board.js')),
  Model: req(path.join(ROOT, 'src/lib/org-assignments-model.js')),
};
const React = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
const h = React.createElement;

const A = (status, extra = {}) => ({
  id: `a-${status}`,
  title: `Work ${status}`,
  status,
  ...extra,
});
const ids = (moves) => moves.map((m) => m.id).sort();

/* ── Assignments adapter ──────────────────────────────────────────── */
test('columns group the canonical statuses without changing them', () => {
  assert.deepEqual(B.ASSIGNMENT_COLUMNS.flatMap((c) => c.statuses).sort(), [
    'assigned',
    'complete',
    'graded',
    'in_progress',
    'returned',
    'submitted',
    'under_review',
  ]);
  assert.equal(B.columnOf('returned'), 'doing');
  assert.equal(B.columnOf('under_review'), 'review');
  assert.equal(B.columnOf('graded'), 'done');
  const c = B.assignmentCard(A('returned'));
  assert.equal(c.columnId, 'doing');
  assert.equal(c.status.key, 'returned', 'the card keeps the precise status');
  assert.equal(c.status.label, 'Returned');
  assert.equal(c.status.tone, 'warn');
});

test('assignee moves: start and submit only, never review steps', () => {
  const me = { canAssign: false };
  assert.deepEqual(ids(B.assignmentMoves(A('assigned', { mine: true }), me)), ['start']);
  assert.deepEqual(ids(B.assignmentMoves(A('in_progress', { mine: true }), me)), ['submit']);
  assert.deepEqual(ids(B.assignmentMoves(A('returned', { mine: true }), me)), ['start', 'submit']);
  assert.deepEqual(ids(B.assignmentMoves(A('submitted', { mine: true }), me)), []);
  assert.deepEqual(
    ids(B.assignmentMoves(A('assigned', { mine: false }), me)),
    [],
    'not mine, not a reviewer',
  );
  const submit = B.assignmentMoves(A('in_progress', { mine: true }), me)[0];
  assert.equal(submit.open, 'overview', 'submission opens the existing form');
  assert.equal(submit.run, undefined);
});

test('reviewer moves follow ALLOWED_FROM; return and grade open the forms', () => {
  const mgr = { canAssign: true };
  assert.deepEqual(ids(B.assignmentMoves(A('submitted'), mgr)), [
    'approve',
    'grade',
    'return',
    'review',
  ]);
  assert.deepEqual(ids(B.assignmentMoves(A('under_review'), mgr)), ['approve', 'grade', 'return']);
  assert.deepEqual(ids(B.assignmentMoves(A('complete'), mgr)), ['grade']);
  assert.deepEqual(
    ids(B.assignmentMoves(A('complete', { rubric_score: 8, rubric_max: 10 }), mgr)),
    [],
    'already graded',
  );
  assert.deepEqual(ids(B.assignmentMoves(A('graded'), mgr)), []);
  assert.deepEqual(ids(B.assignmentMoves(A('assigned'), mgr)), []);
  const moves = B.assignmentMoves(A('submitted'), mgr);
  const ret = moves.find((m) => m.id === 'return');
  const grade = moves.find((m) => m.id === 'grade');
  assert.equal(ret.open, 'grade');
  assert.equal(ret.needs, 'a comment');
  assert.equal(grade.open, 'grade');
  assert.equal(grade.needs, 'a rubric score');
  for (const m of moves) {
    const target = {
      review: 'under_review',
      approve: 'complete',
      return: 'returned',
      grade: 'graded',
    }[m.id];
    assert.ok(B.Model.canMove('submitted', target), `${m.id} is allowed by the server table`);
  }
  for (const s of B.Model.ASSIGNEE_STATUSES)
    assert.ok(!['under_review', 'returned', 'complete', 'graded'].includes(s));
});

test('a drop picks a direct step first, else the form; nothing for invalid columns', () => {
  const moves = B.assignmentMoves(A('submitted'), { canAssign: true });
  assert.equal(B.moveForColumn(moves, 'done').id, 'approve');
  assert.equal(B.moveForColumn(moves, 'doing').id, 'return');
  assert.equal(B.moveForColumn(moves, 'todo'), null);
  assert.equal(B.moveForColumn([], 'done'), null);
});

/* ── Board rendering ─────────────────────────────────────────────── */
const COLS = [
  { id: 'todo', label: 'Not started' },
  { id: 'doing', label: 'In progress' },
  { id: 'done', label: 'Completed' },
];
const ITEMS = [
  { id: 1, title: 'Valuation model', col: 'todo' },
  { id: 2, title: 'Read the 10-K', col: 'doing' },
];
const card = (i) => ({
  id: i.id,
  columnId: i.col,
  title: i.title,
  identifier: i.id === 1 ? 'NVDA' : null,
  status: { label: 'Status word', icon: 'bi-circle' },
});
const render = (props) =>
  renderToStaticMarkup(h(B.OrgTaskBoard, { columns: COLS, card, items: ITEMS, ...props }));

test('board renders columns, counts, cards and empty columns', () => {
  const html = render({});
  for (const c of COLS) assert.match(html, new RegExp(`>${c.label}</h3>`));
  assert.match(html, /aria-label="1 items">1</);
  assert.match(html, />Valuation model</);
  assert.match(html, />NVDA</);
  assert.match(html, />Nothing here</, 'empty column treatment');
  assert.match(html, />2 items</);
  assert.match(html, /Status word/, 'status in words, not colour alone');
});

test('board states: loading, error with retry, empty board', () => {
  assert.match(render({ status: 'loading' }), /Loading the board/);
  const err = render({ status: 'error', onRetry: () => {} });
  assert.match(err, /role="alert"/);
  assert.match(err, />Retry</);
  assert.match(render({ items: [] }), /No items yet/);
});

test('cards are draggable only when the viewer has a move; menus exist for keyboard and touch', () => {
  const noMoves = render({});
  assert.doesNotMatch(noMoves, /draggable="true"/);
  const withMoves = render({
    moves: (i) =>
      i.id === 1 ? [{ id: 'start', label: 'Start', columnId: 'doing', run: 'start' }] : [],
    onMove: async () => ({ ok: true }),
  });
  assert.equal((withMoves.match(/draggable="true"/g) || []).length, 1);
  assert.match(withMoves, /aria-label="Actions for Valuation model"/, 'visible action button');
  assert.match(withMoves, /type="search"/);
  assert.match(withMoves, /aria-pressed="false"[^>]*>.*Compact/s);
});

test('filters render as pressed toggles with All first', () => {
  const html = render({ filters: [{ id: 'mine', label: 'Mine', test: () => true }] });
  assert.match(html, /aria-pressed="true"[^>]*>All</);
  assert.match(html, />Mine</);
});

test('board source: server-confirmed moves only, no fabricated state', () => {
  const src = read('src/components/org/shared/OrgTaskBoard.jsx');
  assert.doesNotMatch(src, /fetch\(/, 'the board never calls the network');
  assert.match(src, /res = await onMove\(item, move\)/);
  assert.match(src, /did not go through/);
  assert.match(src, /if \(!drag \|\| !target\) return;/, 'invalid columns refuse the drop');
  assert.match(src, /if \(move\.open \|\| !onMove\)/, 'forms open instead of moving');
  assert.doesNotMatch(src, /setItems|useState\(items/, 'cards move only when the host data does');
  const css = read('src/components/org/shared/org-task-board.css');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|@font-face|linear-gradient/i);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\.otb-scroll \{[^}]*overflow-x: auto/);
});

/* ── Integrations ────────────────────────────────────────────────── */
test('assignments: Board beside List and Calendar, same data, existing detail', () => {
  const page = read('src/components/org/assignments/AssignmentsPage.jsx');
  assert.match(page, /pressed=\{view === 'list'\}/);
  assert.match(page, /pressed=\{view === 'board'\}/);
  assert.match(page, /pressed=\{view === 'calendar'\}/);
  assert.match(
    page,
    /<AssignmentBoard[\s\S]*?items=\{all\}[\s\S]*?act=\{act\}/,
    'one data source and the existing act()',
  );
  assert.match(page, /layout=\{view === 'board' \? 'drawer' : 'dialog'\}/);
  assert.match(page, /v === 'calendar' \|\| v === 'board'/, 'view kept in the address');
  const board = read('src/components/org/assignments/AssignmentBoard.jsx');
  assert.match(board, /if \(move\.open\) \{\s*onOpen\(a, move\.open\)/);
  assert.match(board, /await act\(\{ type: move\.run, id: a\.id \}\)/);
  assert.match(
    board,
    /if \(!res\.ok && !sample\) onRetry\?\.\(\)/,
    'refusal reloads authoritative data',
  );
  assert.match(board, /<AssigneeMark/, 'group assignments stay one card with the shared avatars');
  const detail = read('src/components/org/assignments/AssignmentDetail.jsx');
  assert.match(detail, /placement=\{layout === 'drawer' \? 'side' : 'center'\}/);
});

test('pitch board is read-only: no drag, no stage move, opens the existing dialog', () => {
  const s = read('src/components/org/pitches/PitchBoard.jsx');
  assert.match(s, /const moves = useCallback\(\(\) => NO_MOVES/);
  assert.doesNotMatch(s, /onMove=/);
  assert.doesNotMatch(s, /fetch\(|stage-transition|advance/i);
  assert.match(s, /WORKING_STAGES/, 'the existing stage taxonomy');
  assert.doesNotMatch(
    s.replace(/\/\*[\s\S]*?\*\//g, ''),
    /voter|votes_cast/,
    'no ballot identities in code',
  );
});

test('recruitment board keeps blind screening', () => {
  const s = read('src/components/org/cohorts/RecruitmentBoard.jsx');
  assert.match(s, /title: label/);
  assert.match(s, /applicantLabel\(a\)/);
  assert.match(
    s,
    /searchText: a\.blinded\s*\?\s*`\$\{label\} \$\{a\.source \|\| ''\}`/,
    'search never includes a blinded program',
  );
  assert.doesNotMatch(s, /full_name|email|initials|Avatar/);
  assert.match(s, /const moves = useCallback\(\(\) => NO_MOVES/);
});

/* ── Command Center work summary ──────────────────────────────────── */

test('work summary: member scope is their own open work; counts match the records', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const list = [
    A('assigned', { id: 'm1', mine: true, due_date: '2026-12-01' }), // overdue
    A('in_progress', { id: 'm2', mine: true, due_date: '2026-12-09' }), // upcoming
    A('submitted', { id: 'm3', mine: true, due_date: '2026-12-30' }), // awaiting review
    A('graded', { id: 'm4', mine: true, due_date: '2026-11-01', archived: true }),
    A('assigned', { id: 'o1', mine: false, due_date: '2026-12-02' }), // someone else's
    A('under_review', { id: 'o2', mine: false, due_date: '2026-12-07' }),
  ];
  const s = B.workSummary(list, { canAssign: false }, { now });
  assert.equal(s.reviewer, false);
  assert.deepEqual(
    s.assigned.map((a) => a.id),
    ['m1', 'm2', 'm3'],
  );
  assert.deepEqual(
    s.review.map((a) => a.id),
    ['m3'],
  );
  assert.deepEqual(
    s.overdue.map((a) => a.id),
    ['m1'],
  );
  assert.deepEqual(
    s.upcoming.map((a) => a.id),
    ['m2'],
  );
  assert.deepEqual(
    s.next.map((a) => a.id),
    ['m1', 'm2'],
  );
});

test('work summary: reviewers see the council queue; terminal work never counts', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const list = [
    A('submitted', { id: 'r2', due_date: '2026-12-20' }),
    A('under_review', { id: 'r1', due_date: '2026-12-08' }),
    A('assigned', { id: 'late', due_date: '2026-12-03' }),
    A('complete', { id: 'done', due_date: '2026-12-01' }),
    A('graded', { id: 'g', due_date: '2026-12-07' }),
  ];
  const s = B.workSummary(list, { canAssign: true }, { now, limit: 2 });
  assert.deepEqual(
    s.review.map((a) => a.id),
    ['r1', 'r2'],
  );
  assert.deepEqual(
    s.overdue.map((a) => a.id),
    ['late'],
  );
  assert.deepEqual(
    s.upcoming.map((a) => a.id),
    ['r1'],
  );
  assert.equal(s.next.length, 2);
  assert.equal(B.workSummary(null, null).assigned.length, 0);
});

test('command center: My work card reads the assignments source and links into the Board', () => {
  const src = read('src/components/org/command-center/canvas/cards.jsx');
  assert.match(src, /id: 'as-work-summary'[\s\S]*?source: 'assignments'[\s\S]*?allow: everyone/);
  assert.match(src, /workSummary\(board\?\.assignments/);
  assert.match(src, /'\/org-team-hub\/assignments\?view=board'/);
  assert.match(src, /Open Task Board/);
  assert.doesNotMatch(src.slice(src.indexOf('function AssignmentsWorkSummary')), /fetch\(/);
});

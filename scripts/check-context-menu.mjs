/**
 * Shared context menu: pure core and resource action definitions (Dec 6 2026).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-context-menu.mjs
 * Real-browser behaviour lives in scripts/check-context-menu-browser.mjs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = await import('../src/lib/ui/context-menu-core.js');
const A = await import('../src/lib/ui/resource-actions.js');
const { noteRights } = await import('../src/lib/org-research-library-model.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ids = (items) => C.normalizeItems(items).map((i) => i.id);

/* ------------------------------------------------------------------ core */

test('normalizeItems drops hidden, falsy and empty-submenu items and folds dividers', () => {
  const out = C.normalizeItems([
    null,
    false,
    { divider: true },
    { id: 'a', label: 'A', divider: true },
    { id: 'h', label: 'Hidden', hidden: true },
    { divider: true },
    { divider: true },
    { id: 'b', label: 'B' },
    { id: 's', label: 'Sub', submenu: [{ id: 'x', label: 'X', hidden: true }] },
    { divider: true },
  ]);
  assert.deepEqual(
    out.map((i) => i.id),
    ['a', 'b'],
  );
  assert.equal(out[0].divider, false, 'no line above the first item');
  assert.equal(out[1].divider, true, 'separator rows fold into the next item');
});

test('keyboard helpers skip disabled items and wrap', () => {
  const items = [
    { label: 'Open' },
    { label: 'Dis', disabled: true },
    { label: 'Move' },
    { label: 'Remove' },
  ];
  assert.equal(C.nextEnabled(items, 0, 1), 2);
  assert.equal(C.nextEnabled(items, 3, 1), 0);
  assert.equal(C.nextEnabled(items, 2, -1), 0);
  assert.equal(C.firstEnabled(items), 0);
  assert.equal(C.lastEnabled(items), 3);
  assert.equal(C.firstEnabled([{ label: 'x', disabled: true }]), -1);
  assert.ok(C.isMenuKey({ key: 'ContextMenu' }));
  assert.ok(C.isMenuKey({ key: 'F10', shiftKey: true }));
  assert.ok(!C.isMenuKey({ key: 'F10' }));
});

test('type-ahead: single letters cycle, runs match prefixes, disabled items are skipped', () => {
  const items = [
    { label: 'Open' },
    { label: 'Old', disabled: true },
    { label: 'Owner' },
    { label: 'Remove' },
  ];
  assert.equal(C.typeaheadMatch(items, 'o', 0), 2);
  assert.equal(C.typeaheadMatch(items, 'o', 2), 0);
  assert.equal(C.typeaheadMatch(items, 'ow', 0), 2);
  assert.equal(C.typeaheadMatch(items, 'z', 0), -1);
});

test('shortcut hints follow the platform', () => {
  assert.equal(C.formatShortcut('mod+shift+c', 'MacIntel'), '⌘⇧C');
  assert.equal(C.formatShortcut('mod+shift+c', 'Win32'), 'Ctrl+Shift+C');
  assert.equal(C.formatShortcut('', 'Win32'), '');
});

test('placement keeps the panel inside the viewport and flips at edges', () => {
  const vw = 1280;
  const vh = 800;
  const at = (x, y) => ({ top: y, bottom: y, left: x, right: x });
  const mid = C.computePlacement({ rect: at(400, 300), w: 200, h: 180, vw, vh });
  assert.deepEqual([mid.left, mid.top, mid.side, mid.align], [400, 300, 'bottom', 'start']);
  const right = C.computePlacement({ rect: at(1270, 300), w: 200, h: 180, vw, vh });
  assert.ok(right.left + 200 <= vw - 8);
  assert.equal(right.align, 'end');
  const bottom = C.computePlacement({ rect: at(400, 780), w: 200, h: 180, vw, vh });
  assert.equal(bottom.side, 'top');
  assert.ok(bottom.top >= 8 && bottom.top + 180 <= vh);
  const tall = C.computePlacement({ rect: at(400, 400), w: 200, h: 2000, vw, vh });
  assert.ok(tall.maxHeight && tall.maxHeight < vh);
  const sub = C.computePlacement({
    rect: { top: 100, bottom: 136, left: 1100, right: 1270 },
    w: 200,
    h: 100,
    vw,
    vh,
    side: 'right',
    gap: 4,
  });
  assert.equal(sub.side, 'left', 'a submenu with no room on the right opens on the left');
  const narrow = C.computePlacement({
    rect: { top: 100, bottom: 136, left: 10, right: 310 },
    w: 200,
    h: 100,
    vw: 320,
    vh: 640,
    side: 'right',
    gap: 4,
  });
  assert.equal(narrow.side, 'bottom', 'no room either side: it drops under the row');
  assert.ok(narrow.left + 200 <= 312);
});

test('long press slop', () => {
  assert.equal(C.movedTooFar(0, 0, 6, 6), false);
  assert.equal(C.movedTooFar(0, 0, 0, 30), true);
});

/* ------------------------------------------------------------------ saved research */

test('saved research: copy link only for research already shared; removal is a confirmed danger item', () => {
  const calls = [];
  const h = {
    folders: [{ id: 'f1', name: 'Semis' }],
    onOpen: () => calls.push('open'),
    onMove: (s, f) => calls.push(`move:${f}`),
    onCopyShareLink: () => calls.push('copy'),
    onRemove: () => calls.push('confirm-remove'),
  };
  const priv = C.normalizeItems(A.savedResearchActions({ id: '1', title: 'T', shared: false }, h));
  assert.deepEqual(
    priv.map((i) => i.id),
    ['open', 'move', 'remove'],
  );
  const shared = C.normalizeItems(
    A.savedResearchActions({ id: '1', title: 'T', shared: true, collection_id: 'f1' }, h),
  );
  assert.deepEqual(
    shared.map((i) => i.id),
    ['open', 'move', 'copy-link', 'remove'],
  );
  const move = shared.find((i) => i.id === 'move');
  assert.deepEqual(
    move.submenu.map((x) => [x.label, x.checked]),
    [
      ['No folder', false],
      ['Semis', true],
    ],
  );
  const remove = shared.find((i) => i.id === 'remove');
  assert.equal(remove.danger, true);
  assert.match(remove.label, /…$/, 'the label says a confirmation follows');
  remove.onSelect();
  assert.deepEqual(calls, ['confirm-remove'], 'selection asks; it does not delete');
  // Library view passes only onMove: no remove, no copy.
  assert.deepEqual(ids(A.savedResearchActions({ id: '1', shared: true }, { onMove: () => {} })), [
    'move',
  ]);
});

/* ------------------------------------------------------------------ watchlist */

test('watchlist: research only for stocks, mock trading only where supported, move only with another list', () => {
  const noop = () => {};
  const h = {
    lists: [{ id: 'a', label: 'Core' }],
    activeListId: 'a',
    canPaperTrade: (it) => it.type === 'stock' || it.type === 'bond_etf',
    onOpenResearch: noop,
    onPingSonar: noop,
    onMockTrade: noop,
    onStar: noop,
    onMove: noop,
    onRemove: noop,
  };
  assert.deepEqual(ids(A.watchlistItemActions({ type: 'stock', ticker: 'AAPL' }, h)), [
    'research',
    'sonar',
    'mock-trade',
    'star',
    'remove',
  ]);
  assert.deepEqual(ids(A.watchlistItemActions({ type: 'crypto', ticker: 'BTC' }, h)), [
    'sonar',
    'star',
    'remove',
  ]);
  const two = { ...h, lists: [...h.lists, { id: 'b', label: 'Ideas' }] };
  const items = C.normalizeItems(
    A.watchlistItemActions({ type: 'stock', ticker: 'AAPL', starredAt: '2026' }, two),
  );
  assert.equal(items.find((i) => i.id === 'star').label, 'Unstar');
  assert.deepEqual(
    items.find((i) => i.id === 'move').submenu.map((s) => s.label),
    ['Ideas'],
  );
  assert.match(items.find((i) => i.id === 'mock-trade').description, /nothing is placed/i);
  assert.equal(items.find((i) => i.id === 'remove').label, 'Remove from this list');
});

/* ------------------------------------------------------------------ research library */

test('research library: pin only for the author or a manager; no delete, publish or edit in the list menu', () => {
  const note = {
    id: 'n1',
    title: 'Q3 thesis',
    author_id: 'u1',
    status: 'draft',
    file_count: 2,
    pinned: false,
  };
  const h = { onOpen: () => {}, onPin: () => {} };
  const author = { userId: 'u1', role: 'analyst' };
  const other = { userId: 'u2', role: 'analyst' };
  const manager = { userId: 'u3', role: 'executive' };
  assert.deepEqual(
    ids(A.libraryDocumentActions(note, { ...h, rights: noteRights(note, author) })),
    ['open', 'files', 'versions', 'review', 'pin'],
  );
  assert.deepEqual(ids(A.libraryDocumentActions(note, { ...h, rights: noteRights(note, other) })), [
    'open',
    'files',
    'versions',
    'review',
  ]);
  assert.ok(
    ids(
      A.libraryDocumentActions(note, { ...h, rights: noteRights(note, manager), isManager: true }),
    ).includes('pin'),
  );
  assert.ok(
    !ids(
      A.libraryDocumentActions(
        { ...note, file_count: 0 },
        { ...h, rights: noteRights(note, author) },
      ),
    ).includes('files'),
  );
  const all = A.libraryDocumentActions(note, {
    ...h,
    rights: noteRights(note, manager),
    isManager: true,
  }).filter(Boolean);
  assert.ok(!all.some((i) => /delete|archive|publish|edit/i.test(i.label)));
  // No viewer known: read-only.
  assert.ok(
    !ids(A.libraryDocumentActions(note, { ...h, rights: noteRights(note, null) })).includes('pin'),
  );
});

/* ------------------------------------------------------------------ assignments */

test('assignments: the step comes from nextAction; grading only for reviewers; forms open in the detail', () => {
  const opened = [];
  const h = {
    onOpen: (a, tab) => opened.push(tab || 'overview'),
    onNext: () => opened.push('next'),
  };
  const a = { id: 'a1', title: 'Model', attachment_count: 1, comment_count: 0 };
  const member = C.normalizeItems(
    A.assignmentActions(a, { ...h, next: { key: 'submit', label: 'Submit', open: 'overview' } }),
  );
  assert.deepEqual(
    member.map((i) => i.id),
    ['open', 'next:submit', 'files', 'comments'],
  );
  assert.equal(member.find((i) => i.id === 'files').label, 'Files (1)');
  const reviewer = ids(A.assignmentActions(a, { ...h, canGrade: true }));
  assert.ok(reviewer.includes('grade'));
  assert.ok(
    !ids(
      A.assignmentActions(a, { ...h, canGrade: true, next: { key: 'grade', label: 'Grade' } }),
    ).includes('grade'),
    'no duplicate grade item',
  );
  member.find((i) => i.id === 'comments').onSelect();
  assert.deepEqual(opened, ['comments']);
});

/* ------------------------------------------------------------------ dossiers */

test('dossier deliverables: precise remove label, caps-gated edits, no review marks on a personal dossier', () => {
  const noop = () => {};
  const h = {
    onOpen: noop,
    onMove: noop,
    onMarkComplete: noop,
    onNewVersion: noop,
    onReviewed: noop,
    onNeedsRevision: noop,
    onRemove: noop,
  };
  const x = {
    id: 'd1',
    title: 'Quarterly Thesis.pdf',
    source_kind: 'file',
    completion_status: 'draft',
  };
  const viewer = ids(A.dossierDeliverableActions(x, { ...h, caps: {} }));
  assert.deepEqual(viewer, ['open']);
  const editor = C.normalizeItems(
    A.dossierDeliverableActions(x, {
      ...h,
      index: 0,
      count: 3,
      caps: { canEdit: true, canUpload: true, canReview: true },
    }),
  );
  assert.deepEqual(
    editor.map((i) => i.id),
    ['open', 'up', 'down', 'complete', 'new-version', 'reviewed', 'needs-revision', 'remove'],
  );
  assert.equal(editor.find((i) => i.id === 'up').disabled, true, 'first row cannot move up');
  const remove = editor.find((i) => i.id === 'remove');
  assert.equal(remove.label, 'Remove from dossier…');
  assert.match(remove.description, /file is not deleted/);
  assert.ok(!editor.some((i) => /^delete/i.test(i.label)), 'never an ambiguous Delete');
  const personal = ids(
    A.dossierDeliverableActions(x, {
      ...h,
      caps: { canEdit: true, canReview: true },
      personal: true,
    }),
  );
  assert.ok(!personal.includes('reviewed'));
  const busy = C.normalizeItems(
    A.dossierDeliverableActions(x, {
      ...h,
      busy: true,
      count: 3,
      index: 1,
      caps: { canEdit: true },
    }),
  );
  assert.ok(busy.filter((i) => i.id !== 'open').every((i) => i.disabled));
});

/* ------------------------------------------------------------------ wiring */

test('the menu never owns permissions or data access', () => {
  for (const f of [
    'src/components/ui/context-menu.jsx',
    'src/lib/ui/context-menu-core.js',
    'src/lib/ui/resource-actions.js',
  ]) {
    const src = read(f);
    assert.ok(
      !/supabase|fetch\(/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')),
      `${f} must not fetch or touch the database`,
    );
  }
});

test('no global right-click hijack; styles scoped; Bootstrap Icons only; no fonts declared', () => {
  const comp = read('src/components/ui/context-menu.jsx').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/document\.addEventListener\(\s*['"]contextmenu/.test(comp));
  assert.ok(!/hugeicons/i.test(comp));
  const css = read('src/styles/context-menu.css');
  const selectors = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .match(/[^{}]+(?=\{)/g)
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith('@') && !/^(from|to|\d+%)$/.test(x));
  assert.ok(selectors.length > 10);
  for (const sel of selectors) {
    for (const part of sel.split(',')) assert.match(part, /\.ezcm/, `unscoped selector: ${part.trim()}`);
  }
  assert.ok(
    !/@font-face|font-family:\s*['"a-z]/i.test(
      css.replace(/font-family:\s*var\(--font-(sans|mono)\)/g, ''),
    ),
  );
  assert.match(read('src/app/layout.js'), /@\/styles\/context-menu\.css/);
});

test('stage 2 surfaces use the shared menu and the same action list for the overflow button', () => {
  const surfaces = {
    'src/components/sonar/workspace-pages/SavedClient.jsx': 'savedResearchActions',
    'src/components/watchlist/monitor/SecuritiesTable.jsx': 'watchlistItemActions',
    'src/components/org/research-library/LibraryView.jsx': 'libraryDocumentActions',
    'src/components/org/assignments/AssignmentList.jsx': 'assignmentActions',
    'src/components/org/dossiers/DossierWorkspace.jsx': 'dossierDeliverableActions',
  };
  for (const [f, builder] of Object.entries(surfaces)) {
    const src = read(f);
    assert.match(src, /<ContextMenu/, `${f} has a context menu`);
    assert.match(src, /<ActionMenuButton/, `${f} has a visible overflow route`);
    assert.match(src, new RegExp(builder), `${f} uses ${builder}`);
  }
});

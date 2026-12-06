/**
 * Ezana loading and task progress system (Dec 6 2026).
 *   node --no-warnings --test scripts/check-loading-system.mjs
 *
 * Unit tests run the pure task-progress model; render tests compile Spinner, TaskProgress
 * and Button with sucrase (already a dependency) and render them with react-dom/server;
 * integration tests read the integrated surfaces' source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function compile() {
  const { transform } = require('sucrase');
  const out = path.join(ROOT, 'node_modules/.cache/ez-loading-test');
  fs.mkdirSync(out, { recursive: true });
  for (const [src, dst] of [
    ['src/lib/task-progress.js', 'task-progress.js'],
    ['src/components/ds/tokens.js', 'tokens.js'],
    ['src/components/ds/Spinner.jsx', 'Spinner.js'],
    ['src/components/ds/TaskProgress.jsx', 'TaskProgress.js'],
    ['src/components/ds/Button.jsx', 'Button.js'],
  ]) {
    const code = transform(read(src).replace("'@/lib/task-progress'", "'./task-progress'"), {
      transforms: ['jsx', 'imports'],
      jsxRuntime: 'automatic',
      production: true,
    }).code;
    fs.writeFileSync(path.join(out, dst), code);
  }
  const req = createRequire(path.join(out, 'x.js'));
  return {
    M: req('./task-progress.js'),
    ...req('./Spinner.js'),
    ...req('./TaskProgress.js'),
    ...req('./Button.js'),
    React: req('react'),
  };
}
const C = compile();
const { M } = C;
const { renderToStaticMarkup } = createRequire(path.join(ROOT, 'package.json'))('react-dom/server');
const h = C.React.createElement;
const html = (el) => renderToStaticMarkup(el);

const steps = (...statuses) =>
  statuses.map((status, i) => ({ id: `s${i}`, label: `Step ${i}`, status }));

/* ── Spinner ──────────────────────────────────────────────────────── */
test('spinner: default 14px, pixel sizes, legacy names, class', () => {
  assert.match(html(h(C.Spinner)), /width="14" height="14"/);
  assert.match(html(h(C.Spinner, { size: 20 })), /width="20" height="20"/);
  assert.match(html(h(C.Spinner, { size: 'sm' })), /width="14"/);
  assert.match(html(h(C.Spinner, { size: 'md' })), /width="18"/);
  assert.match(html(h(C.Spinner, { size: 'lg' })), /width="26"/);
  assert.match(html(h(C.Spinner, { size: 'nope' })), /width="14"/);
  assert.match(html(h(C.Spinner, { className: 'x-y' })), /class="ds-spinner x-y"/);
});

test('spinner: 16x16 arc on a faint ring in currentColor', () => {
  const s = html(h(C.Spinner));
  assert.match(s, /viewBox="0 0 16 16"/);
  assert.match(s, /<circle[^>]*stroke="currentColor"[^>]*stroke-opacity="0.18"/);
  assert.match(s, /<path d="M8 2a6 6 0 0 1 6 6"[^>]*stroke="currentColor"/);
});

test('spinner: decorative by default, announced with a label', () => {
  const quiet = html(h(C.Spinner));
  assert.match(quiet, /aria-hidden="true"/);
  assert.doesNotMatch(quiet, /role="status"/);
  const loud = html(h(C.Spinner, { label: 'Loading data' }));
  assert.match(loud, /role="status"/);
  assert.match(loud, /aria-label="Loading data"/);
});

test('spinner styles: CSS only, slower under reduced motion, no colours', () => {
  const css = read('src/components/ds/ds.css');
  const block = css.slice(
    css.indexOf('/* Spinner (ds/Spinner.jsx'),
    css.indexOf('/* TaskProgress'),
  );
  assert.ok(block.length > 50);
  assert.match(block, /--ds-spinner-speed: 800ms/);
  assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|box-shadow/i);
  assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*--ds-spinner-speed: 2400ms/);
  assert.doesNotMatch(read('src/components/ds/Spinner.jsx'), /<style/);
  assert.doesNotMatch(css, /\.ds-btn-spinner/);
});

test('button loading uses the shared spinner once, silent, with aria-busy', () => {
  const b = html(h(C.Button, { loading: true, icon: 'bi-save' }, 'Save'));
  assert.equal((b.match(/ds-spinner/g) || []).length, 1);
  assert.match(b, /aria-busy="true"/);
  assert.match(b, /disabled=""/);
  assert.doesNotMatch(b, /bi-save/, 'the icon gives its slot to the spinner');
  assert.match(b, />Save</);
  assert.doesNotMatch(html(h(C.Button, {}, 'Save')), /ds-spinner/);
  assert.match(read('src/components/ui/button-clean.jsx'), /<DsSpinner size=\{14\}/);
});

/* ── task progress model ──────────────────────────────────────────── */
test('model: counts come from step states', () => {
  assert.deepEqual(
    (({ done, total, status }) => ({ done, total, status }))(M.summarize(M.normalizeSteps([]))),
    { done: 0, total: 0, status: 'pending' },
  );
  const s = M.summarize(M.normalizeSteps(steps('completed', 'completed', 'running', 'pending')));
  assert.equal(s.done, 2);
  assert.equal(s.total, 4);
  assert.equal(s.status, 'running');
  assert.equal(s.active.id, 's2');
  assert.equal(M.summarize(M.normalizeSteps(steps('completed', 'skipped'))).done, 2);
  assert.equal(M.summarize(M.normalizeSteps(steps('pending', 'pending'))).status, 'pending');
});

test('model: failure, cancellation and the authoritative status win', () => {
  assert.equal(
    M.summarize(M.normalizeSteps(steps('completed', 'failed', 'pending'))).status,
    'failed',
  );
  assert.equal(M.summarize(M.normalizeSteps(steps('completed', 'cancelled'))).status, 'cancelled');
  const all = M.normalizeSteps(steps('completed', 'completed'));
  assert.equal(
    M.summarize(all, 'running').status,
    'running',
    'no 2/2 complete before the task says so',
  );
  assert.equal(M.summarize(all, 'timed_out').status, 'timed_out');
  assert.equal(M.summarize(all, 'unauthorized').status, 'unauthorized');
  assert.equal(M.summarize(all, 'bogus').status, 'completed');
});

test('model: unknown statuses never read as done; bad steps dropped', () => {
  const s = M.normalizeSteps([{ id: 'a', status: 'done' }, { label: 'no id' }, null]);
  assert.equal(s.length, 1);
  assert.equal(s[0].status, 'pending');
  assert.equal(s[0].label, 'a');
});

test('model: durations only from two real, ordered timestamps', () => {
  const ok = M.normalizeStep({
    id: 'a',
    status: 'completed',
    startedAt: '2026-12-06T10:00:00Z',
    completedAt: '2026-12-06T10:00:12Z',
  });
  assert.equal(M.durationOf(ok), 12000);
  assert.equal(M.formatDuration(12000), '12s');
  assert.equal(M.formatDuration(400), '0.4s');
  assert.equal(M.formatDuration(125000), '2m 05s');
  assert.equal(M.durationOf({ ...ok, startedAt: null }), null);
  assert.equal(M.durationOf({ ...ok, completedAt: ok.startedAt - 5 }), null);
  assert.equal(M.durationOf({ ...ok, status: 'running' }), null, 'no elapsed time while running');
  assert.equal(M.formatDuration(null), null);
});

test('model: duplicate and out-of-order events are safe', () => {
  let s = M.normalizeSteps([
    { id: 'fetch', label: 'Fetch', status: 'pending' },
    { id: 'calc', label: 'Calculate', status: 'pending' },
  ]);
  s = M.applyEvent(s, { stepId: 'fetch', status: 'running', at: 1000 });
  s = M.applyEvent(s, { stepId: 'fetch', status: 'completed', at: 3000 });
  const once = s;
  s = M.applyEvent(s, { stepId: 'fetch', status: 'completed', at: 3000 });
  assert.deepEqual(s, once, 'duplicate is a no-op');
  s = M.applyEvent(s, { stepId: 'fetch', status: 'running', at: 2000 });
  assert.equal(s[0].status, 'completed', 'a late running cannot undo completed');
  assert.equal(M.durationOf(s[0]), 2000);
  s = M.applyEvent(s, { stepId: 'calc', status: 'failed', at: 4000, error: 'No data' });
  assert.equal(s[1].error, 'No data');
  s = M.applyEvent(s, { stepId: 'calc', status: 'completed', at: 5000 });
  assert.equal(s[1].status, 'failed', 'terminal states stay until a retry replaces the steps');
  s = M.applyEvent(s, { stepId: 'save', status: 'pending', label: 'Save' });
  assert.equal(s.length, 3);
  assert.equal(M.applyEvent(s, { stepId: 'x', status: 'nonsense' }), s);
  const dup = M.normalizeSteps([
    { id: 'a', status: 'pending' },
    { id: 'b', status: 'pending' },
    { id: 'a', status: 'running' },
  ]);
  assert.deepEqual(
    dup.map((d) => [d.id, d.status]),
    [
      ['a', 'running'],
      ['b', 'pending'],
    ],
  );
});

test('model: the announcement changes only with the state', () => {
  const a = M.summarize(M.normalizeSteps(steps('completed', 'running')));
  assert.equal(M.announcement('Checks', a), 'Checks: 1 of 2 complete. Running: Step 1.');
  const f = M.summarize(
    M.normalizeSteps([{ id: 'a', label: 'Upload', status: 'failed', error: 'Upload failed' }]),
  );
  assert.equal(
    M.announcement('Video', f),
    'Video: 0 of 1 complete. Failed: Upload, Upload failed.',
  );
  assert.equal(
    M.announcement('Checks', M.summarize(M.normalizeSteps(steps('completed')), 'completed')),
    'Checks: 1 of 1 complete. Completed.',
  );
});

/* ── TaskProgress rendering ───────────────────────────────────────── */
test('TaskProgress: header count, state, one spinner on the running step', () => {
  const out = html(
    h(C.TaskProgress, {
      title: 'Checks',
      steps: steps('completed', 'completed', 'running', 'pending'),
    }),
  );
  assert.match(out, />Checks<span class="ds-taskp__count">2\/4</);
  assert.match(out, /aria-busy="true"/);
  assert.match(out, /role="status" aria-live="polite"/);
  assert.equal((out.match(/class="ds-spinner/g) || []).length, 2, 'header and active step');
  assert.match(out, /is-running/);
  assert.match(out, /bi-check-circle-fill/);
  assert.match(out, /, Pending</, 'state in words, not only colour');
});

test('TaskProgress: empty, failed with retry, cancelled, skipped', () => {
  assert.match(html(h(C.TaskProgress, { title: 'X', steps: [] })), /No steps reported yet/);
  const failed = html(
    h(C.TaskProgress, {
      title: 'X',
      steps: [{ id: 'a', label: 'A', status: 'failed', error: 'Disk full' }],
      onRetry: () => {},
    }),
  );
  assert.match(failed, /ds-taskp__error">Disk full/);
  assert.match(failed, />Retry</);
  assert.doesNotMatch(failed, /class="ds-spinner/);
  assert.doesNotMatch(
    html(h(C.TaskProgress, { title: 'X', steps: steps('running'), onRetry: () => {} })),
    />Retry</,
  );
  assert.match(
    html(h(C.TaskProgress, { title: 'X', steps: steps('cancelled') })),
    /bi-slash-circle/,
  );
  assert.match(html(h(C.TaskProgress, { title: 'X', steps: steps('skipped') })), /bi-dash-circle/);
});

test('TaskProgress: timeout stops the indicator and is not complete', () => {
  const out = html(
    h(C.TaskProgress, {
      title: 'Video upload',
      steps: steps('completed', 'completed', 'running', 'pending'),
      status: 'timed_out',
      note: 'Still processing.',
    }),
  );
  assert.doesNotMatch(out, /class="ds-spinner/);
  assert.match(out, /bi-hourglass-split/);
  assert.match(out, /Still working/);
  assert.match(out, /2\/4/);
  assert.match(out, /ds-taskp__state">Still working</);
  assert.doesNotMatch(out, /ds-taskp__state">Completed/);
});

test('TaskProgress: completion only when reported; observed durations only', () => {
  const t0 = Date.parse('2026-12-06T10:00:00Z');
  const done = html(
    h(C.TaskProgress, {
      title: 'Checks',
      status: 'completed',
      steps: [
        { id: 'a', label: 'A', status: 'completed', startedAt: t0, completedAt: t0 + 1500 },
        { id: 'b', label: 'B', status: 'completed' },
      ],
    }),
  );
  assert.match(done, /2\/2/);
  assert.match(done, /Completed/);
  assert.equal((done.match(/ds-taskp__time/g) || []).length, 1, 'no duration without timestamps');
  assert.match(done, /ds-taskp__time">1.5s</);
});

test('TaskProgress: unauthorized shows no step details', () => {
  const out = html(
    h(C.TaskProgress, {
      title: 'Report',
      steps: steps('completed', 'running'),
      status: 'unauthorized',
    }),
  );
  assert.match(out, /You do not have access to this task/);
  assert.doesNotMatch(out, /Step 0|Step 1|\d\/\d/);
});

/* ── integrations ─────────────────────────────────────────────────── */
test('Creator Video Studio: real steps, byte progress, honest processing', () => {
  const v = read('src/components/learning/video/VideoUploader.jsx');
  assert.match(v, /<TaskProgress/);
  assert.match(v, /xhr\.upload\.onprogress/);
  assert.match(v, /% uploaded/);
  assert.doesNotMatch(v, /phase === 'processing' \? 100/, 'no fake 100% while processing');
  assert.match(v, /setTask\('timed_out'\)/);
  assert.match(v, /Still processing/);
  assert.match(v, /res\.status === 401 \|\| res\.status === 403/);
  assert.doesNotMatch(v, /style=\{\{/);
  // Complete only after the status route reports ready.
  assert.match(v, /if \(video\.status === 'ready'\) \{\s*mark\('process', \{ status: 'completed'/);
});

test('ad hoc spinning icons are unified on the shared spinner', () => {
  const files = [
    'src/components/org/research-library/DocumentPanel.jsx',
    'src/components/org/research-library/LibraryView.jsx',
    'src/components/org/research-library/TickerView.jsx',
    'src/components/org/competitions/ConfigClient.jsx',
    'src/components/org/competitions/DeliverablesClient.jsx',
    'src/components/sonar/SonarAnswerQueryBar.jsx',
    'src/components/sonar/SonarFollowUp.jsx',
    'src/components/sonar/SonarComposerRows.jsx',
    'src/components/help-center/SupportCenter.jsx',
    'src/components/help-center/PlatformChangelog.jsx',
  ];
  for (const f of files) {
    const s = read(f);
    assert.match(s, /<Spinner size=\{14\} \/>/, f);
    assert.doesNotMatch(s, /bi-arrow-repeat [a-z]+-spin/, f);
  }
});

test('specialized Sonar loading is preserved', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'src/components/ui/ThinkingLoader.jsx')));
  assert.ok(fs.existsSync(path.join(ROOT, 'src/components/sonar/loading/SonarLoadingState.jsx')));
  assert.match(read('src/components/sonar/companion/SonarCompanionRenderer.jsx'), /ThinkingLoader/);
  assert.doesNotMatch(read('src/components/sonar/loading/SonarLoadingState.jsx'), /TaskProgress/);
});

test('the live query bar keeps the shared spinner turning', () => {
  assert.match(
    read('src/components/sonar/sonar-answer-query-bar.css'),
    /\.sqb \.ds-spinner \{[^}]*animation-play-state: running !important/,
  );
});

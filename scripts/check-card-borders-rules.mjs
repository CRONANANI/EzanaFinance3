/**
 * The borderless card guard catches what it should (docs/EZANA_DESIGN_SYSTEM.md, section 4).
 *   node --no-warnings --test scripts/check-card-borders-rules.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxedContainers, loadedStylesheets } from './check-card-borders.mjs';

const n = (css) => boxedContainers(css).length;

test('an outlined or shadowed container is caught', () => {
  assert.equal(n('.my-card { border: 1px solid var(--border-primary); }'), 1);
  assert.equal(n('.page .stat-panel { border: 1px dashed red; }'), 1);
  assert.equal(n('body.light-mode .my-card { box-shadow: var(--shadow-sm); }'), 1);
});
test('controls, rows, overlays and separators are left alone', () => {
  assert.equal(n('.search-input { border: 1px solid var(--border-input); }'), 0);
  assert.equal(n('.save-btn { border: 1px solid var(--border-primary); }'), 0);
  assert.equal(n('.asset-row { border-bottom: 1px solid var(--border-primary); }'), 0);
  assert.equal(n('.report-modal { box-shadow: var(--shadow-lg); }'), 0);
  assert.equal(n('.my-card { border: 1px solid transparent; box-shadow: none; }'), 0);
});
test('it reads the stylesheets the app loads', () => {
  const sheets = loadedStylesheets();
  assert.ok(sheets.length > 300);
  assert.ok(sheets.includes('src/components/dashboard/kit/kit.module.css'));
});

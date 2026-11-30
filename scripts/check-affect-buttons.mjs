/**
 * Every Ezana button in the affectUI clean style (Nov 30 2026): look only, never size or font.
 *   node --no-warnings --test scripts/check-affect-buttons.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync('src/styles/affect-buttons.css', 'utf8');
const decls = [...css.matchAll(/^\s*([a-z-]+)\s*:/gm)]
  .map((m) => m[1])
  .filter((p) => !p.startsWith('-'));

test('the button layer never sets size or font', () => {
  const banned =
    /^(width|height|min-width|min-height|max-width|max-height|padding|padding-[a-z]+|margin|margin-[a-z]+|font|font-size|font-weight|font-family|line-height|letter-spacing|border-width|border)$/;
  const hits = decls.filter((p) => banned.test(p));
  assert.deepEqual(hits, []);
});

test('it covers every variant and is loaded globally', () => {
  for (const s of [
    "[class*='btn']",
    'primary',
    'ghost',
    'danger',
    "aria-pressed='true'",
    'scale(0.97)',
    'focus-visible',
  ])
    assert.ok(css.includes(s), s);
  assert.match(
    fs.readFileSync('src/app/layout.js', 'utf8'),
    /import '@\/styles\/affect-buttons\.css';/,
  );
  /* affectUI components, switches and tabs keep their own styles. */
  assert.ok(
    css.includes("[class*='ui-']") &&
      css.includes("[role='switch']") &&
      css.includes("[role='tab']"),
  );
});

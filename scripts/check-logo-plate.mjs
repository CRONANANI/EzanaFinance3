/**
 * A logo drawn in white is recognised, so it can be set on a dark plate (Nike's).
 *   node --no-warnings --test scripts/check-logo-plate.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { companyLogoUrl, isWhiteMark } from '../src/lib/logo-plate.js';

const px = (n, rgba) => Array.from({ length: n }, () => rgba).flat();
const CLEAR = [0, 0, 0, 0];
const WHITE = [255, 255, 255, 255];

test('white on clear needs a plate; anything readable on white does not', () => {
  assert.equal(isWhiteMark([...px(70, CLEAR), ...px(30, WHITE)]), true);
  assert.equal(isWhiteMark([...px(70, CLEAR), ...px(30, [10, 10, 10, 255])]), false);
  assert.equal(
    isWhiteMark([...px(70, CLEAR), ...px(20, WHITE), ...px(10, [200, 0, 0, 255])]),
    false,
  );
  assert.equal(isWhiteMark(px(100, WHITE)), false, 'a solid white square is not a mark');
  assert.equal(isWhiteMark([]), false);
});

test('one address for every logo; the route takes a symbol and nothing else', () => {
  assert.equal(companyLogoUrl('nke'), '/logo/NKE.png');
  assert.equal(companyLogoUrl('a/b?c'), '/logo/A%2FB%3FC.png');
  assert.equal(companyLogoUrl(''), null);
  const route = fs.readFileSync('src/app/logo/[file]/route.js', 'utf8');
  assert.doesNotMatch(route, /searchParams/);
  assert.match(route, /SYMBOL\.test\(symbol\)/);
  assert.match(route, /https:\/\/financialmodelingprep\.com\/image-stock\//);
  /* No list of special companies: the picture itself decides. */
  assert.doesNotMatch(fs.readFileSync('src/lib/logo-plate.js', 'utf8'), /new Set|'NKE'/);
});

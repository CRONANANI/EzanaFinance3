/**
 * A logo drawn in white is recognised, so it can be set on a dark plate (Nike's).
 *   node --no-warnings --test scripts/check-logo-plate.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isWhiteMark, needsPlate, platedLogoUrl } from '../src/lib/logo-plate.js';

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

test('the route takes a symbol and nothing else from the caller', () => {
  assert.equal(needsPlate('nke'), true);
  assert.equal(needsPlate('AAPL'), false);
  assert.equal(platedLogoUrl('a/b?c'), '/api/fmp/logo?symbol=A%2FB%3FC');
  const route = fs.readFileSync('src/app/api/fmp/logo/route.js', 'utf8');
  assert.equal((route.match(/searchParams\.get\(/g) || []).length, 1);
  assert.match(route, /SYMBOL\.test\(symbol\)/);
  assert.match(route, /https:\/\/financialmodelingprep\.com\/image-stock\//);
});

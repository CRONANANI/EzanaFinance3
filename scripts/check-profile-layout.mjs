#!/usr/bin/env node
/**
 * My Profile (Dec 30 2026 redesign): what is on the page, and that every figure is the member's own.
 *   node --no-warnings --test scripts/check-profile-layout.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const R = 'src/components/profile/redesign/';
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const page = read(`${R}ProfilePageStripe.jsx`);
const css = read(`${R}profile.module.css`);

test('page canvas: the page root sets no width or side padding, and no rule across the top', () => {
  const root = css.match(/\.page \{([^}]*)\}/)?.[1] || '';
  assert.doesNotMatch(root, /max-width|padding-(left|right|inline)|border/);
  assert.doesNotMatch(page, /ProfileNav/);
});

test('cards: no outline or shadow', () => {
  assert.doesNotMatch(css, /box-shadow/);
  for (const f of ['ProfileCards', 'ProfileFigures', 'ProfileHeader', 'Achievements'])
    assert.doesNotMatch(read(`${R}${f}.jsx`), /boxShadow|border: `1px/, f);
});

test('order: the member and achievements first, then six figures on one line', () => {
  const own = page.slice(page.indexOf('function OwnProfile'));
  assert.ok(own.indexOf('{header}') < own.indexOf('<OwnFigures'), 'header above the figures');
  const figures = read(`${R}ProfileFigures.jsx`);
  const body = figures.slice(
    figures.indexOf('export function OwnFigures'),
    figures.indexOf('export function MemberFigures'),
  );
  assert.equal((body.match(/<SummaryMetric\b(?!s)/g) || []).length, 6);
  assert.match(body, /<SummaryMetrics plain/);
});

test('figures come from the member, never from a fixed average or a drawn curve', () => {
  const all = [page, read(`${R}ProfileFigures.jsx`), read(`${R}mappers.js`)].join('\n');
  assert.doesNotMatch(all, /platform\/aggregates|useProfileActivity|Math\.(sin|random)|Top \$\{/);
});

test('achievements: Bootstrap Icons, progress on a 0..1 scale', () => {
  assert.match(read(`${R}Achievements.jsx`), /className=\{`bi /);
  const mappers = read(`${R}mappers.js`);
  const body = mappers.slice(mappers.indexOf('export function achievementProgress'));
  const fn = new Function(
    `${body.slice(0, body.indexOf('\n}\n') + 2).replace('export ', '')}; return achievementProgress;`,
  )();
  assert.equal(fn(93), 0.93);
  assert.equal(fn(100), 1);
  assert.equal(fn(0.5), 0.5);
  assert.equal(fn(9300), 1);
  assert.equal(fn(undefined), 0);
});

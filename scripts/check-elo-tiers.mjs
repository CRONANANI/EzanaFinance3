/**
 * One Elo ladder (Dec 27 2026): the rating code, the database function, the colours, the
 * landing demo and Sonar's experience levels all agree, and no file keeps its own copy.
 *   npm run test:elo-tiers
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  ELO_CAP,
  ELO_LADDER,
  ELO_TIERS,
  TIER_ORDER,
  eloTier,
  experienceForTier,
  nextEloTier,
  tierNameForRating,
} from '../src/lib/elo-tiers.js';
import { TIERS, TIER_LIST, TIER_LABELS, tierForRating } from '../src/lib/elo-tier-colors.js';
import { LADDER_TIERS } from '../src/components/landing/social-rating.js';
import { resolveLevel } from '../src/lib/sonar/companion/question-engine.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the ladder is contiguous from 0 to the cap', () => {
  assert.equal(ELO_LADDER[0].minRating, 0);
  ELO_LADDER.forEach((t, i) => {
    const next = ELO_LADDER[i + 1];
    assert.equal(t.maxRating, next ? next.minRating - 1 : ELO_CAP);
    assert.equal(tierNameForRating(t.minRating), t.name);
    assert.equal(tierNameForRating(t.maxRating), t.name);
  });
  assert.equal(nextEloTier('master').name, 'grandmaster');
  assert.equal(nextEloTier('grandmaster'), null);
  assert.equal(eloTier('nobody').name, 'novice');
  assert.equal(experienceForTier('nobody'), null);
});

test('the database function assigns the same tiers', () => {
  const sql = read('supabase/migrations/20261025150200_reliability_p1_points.sql');
  const body = sql.slice(sql.indexOf('function public.ezana_elo_tier'));
  const rows = [...body.slice(0, 700).matchAll(/p_rating >= (\d+) then '(\w+)'/g)].map((m) => ({
    name: m[2],
    minRating: Number(m[1]),
  }));
  assert.deepEqual(rows, ELO_TIERS.slice(0, -1));
});

test('a rating shows the same tier everywhere, and Sonar reads it the same way', () => {
  for (let r = 0; r <= ELO_CAP; r += 50) {
    const name = tierNameForRating(r);
    const shown = tierForRating(r);
    assert.equal(shown.key, name);
    assert.ok(r >= shown.min && r <= shown.max, `${r}`);
    if (r)
      assert.equal(
        resolveLevel({ elo: { user_id: 'u', current_rating: r, tier: name } }).level,
        eloTier(name).experience,
      );
  }
  assert.deepEqual(
    TIER_LIST.map((t) => t.key),
    TIER_ORDER,
  );
  assert.deepEqual(
    LADDER_TIERS.map((t) => t.min),
    ELO_LADDER.map((t) => t.minRating),
  );
  for (const t of ELO_LADDER) {
    assert.equal(TIER_LABELS[t.name], t.label);
    for (const c of ['ink', 'base', 'soft', 'ring']) assert.match(TIERS[t.name][c], /^#/);
  }
});

test('no other file defines the ladder', () => {
  const bad = readdirSync(new URL('../src', import.meta.url), { recursive: true })
    .map(String)
    .filter((f) => /\.jsx?$/.test(f) && !/elo-tiers\.js$/.test(f))
    .filter((f) => {
      const s = read(`src/${f}`).replace(/\/\*[\s\S]*?\*\//g, '');
      return (
        /strategist['"]?\s*:?[^\n]{0,60}\b(1200|2500)\b/i.test(s) &&
        !/echo-article|codefall/.test(f)
      );
    });
  assert.deepEqual(bad, []);
});

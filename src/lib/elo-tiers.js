/**
 * The Elo tier ladder: the ONE definition of tier ids, names, thresholds, order and the
 * experience classification (Dec 27 2026).
 *
 * The thresholds are the rating system's own (lib/elo.js awards with them, and
 * public.ezana_elo_tier in the database assigns user_elo.tier with the same numbers;
 * scripts/check-elo-tiers.mjs fails if any of them disagree). Colours are in
 * elo-tier-colors.js, which reads its ranges from here.
 *
 * Pure, no imports, safe in the browser and on the server. Other ladders in the app are
 * different systems and stay separate: council Elo (council-elo/model.js), the pitch rating
 * (org-rating-engine.js), Learning Center levels (learning/hub-model.js) and XP (rewards.js).
 */
export const ELO_CAP = 10000;
export const ELO_FLOOR = 0;

/** Lowest first. `experience` is how the tier reads for explanations, not risk tolerance. */
export const ELO_LADDER = [
  { name: 'novice', label: 'Novice', minRating: 0, experience: 'foundational' },
  { name: 'apprentice', label: 'Apprentice', minRating: 1000, experience: 'foundational' },
  { name: 'strategist', label: 'Strategist', minRating: 2500, experience: 'intermediate' },
  { name: 'tactician', label: 'Tactician', minRating: 5000, experience: 'intermediate' },
  { name: 'master', label: 'Master', minRating: 7000, experience: 'advanced' },
  { name: 'grandmaster', label: 'Grandmaster', minRating: 8500, experience: 'advanced' },
].map((t, i, all) => ({ ...t, maxRating: all[i + 1] ? all[i + 1].minRating - 1 : ELO_CAP }));

export const TIER_ORDER = ELO_LADDER.map((t) => t.name);

/** Highest first, the shape the rating code looks tiers up in. */
export const ELO_TIERS = [...ELO_LADDER]
  .reverse()
  .map(({ name, minRating }) => ({ name, minRating }));

const byName = new Map(ELO_LADDER.map((t) => [t.name, t]));

/** The tier with this id, or Novice for an unknown one. */
export const eloTier = (name) => byName.get(String(name || '').toLowerCase()) || ELO_LADDER[0];

/** The tier id for a rating. */
export function tierNameForRating(rating) {
  const r = Math.max(ELO_FLOOR, Math.min(ELO_CAP, Math.round(Number(rating) || 0)));
  return ELO_TIERS.find((t) => r >= t.minRating).name;
}

/** The next tier up, or null at the top. */
export function nextEloTier(name) {
  return ELO_LADDER[TIER_ORDER.indexOf(eloTier(name).name) + 1] || null;
}

/** 'foundational' | 'intermediate' | 'advanced', or null for an id that is not a tier. */
export const experienceForTier = (name) =>
  byName.get(String(name || '').toLowerCase())?.experience || null;

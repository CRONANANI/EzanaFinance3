/**
 * ELO tier palette + helpers for the entire platform.
 *
 * Each tier provides four colors:
 *   - ink:   body text on light bg, also chip border tone
 *   - base:  primary brand color for the tier (dots, avatars, accents)
 *   - soft:  tinted background (chips, highlighted rows)
 *   - ring:  mid-tone for borders and outer ring on avatars
 *
 * Plus the ELO range that maps to this tier.
 *
 * Sourced from the design package handoff at /handoff/design-tokens.ts.
 */

import { ELO_LADDER, tierNameForRating } from './elo-tiers.js';

/**
 * @typedef {Object} Tier
 * @property {string} key
 * @property {string} label
 * @property {string} ink
 * @property {string} base
 * @property {string} soft
 * @property {string} ring
 * @property {number} min
 * @property {number} max
 */

/** @type {Record<string, Tier>} */
const PALETTE = {
  novice: {
    key: 'novice',
    ink: '#0f7d4e',
    base: '#16a34a',
    soft: '#dcfce7',
    ring: '#86efac',
  },
  apprentice: {
    key: 'apprentice',
    ink: '#075985',
    base: '#0284c7',
    soft: '#e0f2fe',
    ring: '#7dd3fc',
  },
  strategist: {
    key: 'strategist',
    ink: '#5b21b6',
    base: '#7c3aed',
    soft: '#ede9fe',
    ring: '#c4b5fd',
  },
  tactician: {
    key: 'tactician',
    ink: '#9a3412',
    base: '#ea580c',
    soft: '#ffedd5',
    ring: '#fdba74',
  },
  master: {
    key: 'master',
    ink: '#9d174d',
    base: '#db2777',
    soft: '#fce7f3',
    ring: '#f9a8d4',
  },
  grandmaster: {
    key: 'grandmaster',
    ink: '#78350f',
    base: '#0f172a',
    soft: '#fef3c7',
    ring: '#fcd34d',
  },
};

/* Names, ranges and order come from the one ladder (lib/elo-tiers.js); this file owns only
   the colours. Until Dec 27 2026 it carried its own ranges (Strategist from 1,200), so
   profiles and the leaderboard showed progress against thresholds nobody is rated on. */
export const TIERS = Object.fromEntries(
  ELO_LADDER.map((t) => [
    t.name,
    { ...PALETTE[t.name], label: t.label, min: t.minRating, max: t.maxRating },
  ]),
);

export const TIER_LIST = ELO_LADDER.map((t) => TIERS[t.name]);

export const TIER_COLORS = Object.fromEntries(TIER_LIST.map((t) => [t.key, t.base]));

export const TIER_LABELS = {
  all: 'All Tiers',
  ...Object.fromEntries(TIER_LIST.map((t) => [t.key, t.label])),
};

export function getTier(tierKey) {
  return TIERS[tierKey] || TIERS.novice;
}

export function getTierColor(tierKey) {
  return TIERS[tierKey]?.base || TIERS.novice.base;
}

export function getTierLabel(tierKey) {
  return TIER_LABELS[tierKey] || 'Novice';
}

export function tierForRating(rating) {
  return TIERS[tierNameForRating(rating)];
}

export function getTierColorTint(tierKey) {
  const hex = getTierColor(tierKey);
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, 0.15)`;
}

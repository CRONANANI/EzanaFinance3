/** Profile data in the shape its components read. */

import { tierForRating } from '@/lib/elo-tier-colors';

function initialsFromName(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

const ELO_CAT_MAP = {
  learning: 'LEARNING',
  portfolio: 'TRADING',
  competition: 'TRADING',
  activity: 'COMMUNITY',
  social: 'COMMUNITY',
};

export function mapProfileUser({ profile, followerCount, eloState, meData, totalTraders = 0 }) {
  const name = profile.full_name || profile.username || 'Member';
  const rating = eloState?.elo?.current_rating ?? meData?.rating ?? 0;
  const tier = eloState?.elo?.tier ?? meData?.tier ?? tierForRating(rating).key;
  const peak = eloState?.elo?.peak_rating ?? meData?.peak ?? rating;

  const txs = eloState?.transactions ?? [];
  const ratingHistory = [...txs].reverse().map((e) => Number(e.rating_after) || 0);

  const earnedByCategory = { LEARNING: 0, TRADING: 0, COMMUNITY: 0 };
  for (const tx of txs) {
    if (tx.category === 'decay' || tx.category === 'admin') continue;
    const bucket = ELO_CAT_MAP[tx.category] || 'TRADING';
    earnedByCategory[bucket] += Number(tx.delta) || 0;
  }

  const globalRank = meData?.globalRank ?? meData?.rank ?? 0;
  let rankPercentile = null;
  if (globalRank > 0 && totalTraders > 0) {
    rankPercentile = Math.max(1, Math.min(99, Math.ceil((globalRank / totalTraders) * 100)));
  }

  return {
    id: profile.id,
    name,
    initials: initialsFromName(name),
    username: profile.username || null,
    avatarUrl: profile.avatar_url,
    joinedAt: profile.created_at,
    followerCount,
    isPartner: profile.is_partner === true,
    partnerType: profile.partner_type || null,
    creatorTier: profile.creator_tier || (profile.is_partner === true ? 'creator' : null),
    rank: globalRank,
    totalTraders,
    rankPercentile,
    tier,
    rating,
    peak,
    streakDays: meData?.streakDays ?? 0,
    weeklyDelta: meData?.delta7d ?? 0,
    ratingHistory,
    earnedByCategory,
  };
}

/* Bootstrap Icons per category, for achievements that don't name their own. */
const ACH_ICONS = {
  trading: 'bi-graph-up-arrow',
  learning: 'bi-mortarboard',
  community: 'bi-people',
};

/**
 * Achievement progress as 0..1. useAchievements reports 0..100 (so a 93%
 * badge used to render as "9300% progress"); a 0..1 value passes through.
 */
export function achievementProgress(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(1, n > 1 ? n / 100 : n);
}

export function mapAchievements(achievementsState) {
  const list = achievementsState?.list ?? achievementsState?.achievements ?? [];
  return list.map((a) => ({
    key: a.id || a.key || a.slug,
    name: a.name || a.title || 'Achievement',
    description: a.description || a.criteria || '',
    category: (a.category || 'TRADING').toUpperCase(),
    icon:
      typeof a.icon === 'string' && a.icon.startsWith('bi-')
        ? a.icon
        : ACH_ICONS[(a.category || 'trading').toLowerCase()] || 'bi-award',
    earned: Boolean(a.earned ?? a.earnedAt ?? a.earned_at),
    earnedAt: a.earnedAt ?? a.earned_at ?? null,
    progress: achievementProgress(a.progress),
  }));
}

/**
 * Next steps, from what the member's own records show. No reward is promised here that the rating
 * system does not give for exactly that step.
 */
export function nextSteps({ hasHoldings, diversification, earned, hasBio }) {
  return [
    !hasBio && {
      key: 'bio',
      title: 'Add a bio',
      description: 'Members who follow you see how you invest.',
      ctaHref: '/settings',
    },
    !hasHoldings && {
      key: 'portfolio',
      title: 'Start a portfolio',
      description: 'Connect a brokerage or start mock trading to fill this page.',
      ctaHref: '/trading/mock',
    },
    diversification != null &&
      diversification < 50 && {
        key: 'diversify',
        title: 'Spread across more sectors',
        description: `Your diversification score is ${diversification} of 100.`,
        ctaHref: '/home-dashboard',
      },
    earned < 3 && {
      key: 'learn',
      title: 'Complete a course',
      description: 'Passing a course quiz earns learning achievements.',
      ctaHref: '/learning-center',
    },
    {
      key: 'post',
      title: 'Share an idea',
      description: 'Write a post about a company you follow.',
      ctaHref: '/community',
    },
  ]
    .filter(Boolean)
    .slice(0, 4);
}

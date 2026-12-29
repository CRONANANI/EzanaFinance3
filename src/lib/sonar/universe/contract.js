/**
 * A research universe: which companies an answer is about, and how that was decided (Phase VII-B, Dec 29 2026).
 *
 * An answer about "chip companies" is about the ones that were read. The universe keeps the rule for being in it,
 * where membership comes from, the day it was read, who may see it and how many were left out. Membership is
 * today's: a company that stopped trading is not in it, so nothing here supports a claim about the past market.
 *
 * Pure. Tested in scripts/check-sonar-universe.mjs.
 */
export const UNIVERSE_VERSION = 'universe-v1';
export const UNIVERSE_KINDS = {
  named: 'Companies in the question',
  watchlist: 'Your watchlists',
  council_positions: 'Your council’s holdings',
  council_coverage: 'Sectors your council covers',
  contractors: 'Listed federal contractors',
  industry: 'Industry',
  sector: 'Sector',
};
/* Whose list it is. A private one is never cached for others or shown to them. */
const SCOPE = {
  watchlist: 'user_private',
  council_positions: 'organization_private',
  council_coverage: 'organization_private',
};
/** How many companies one answer reads, by depth. Named ones are few, because each has its own column. */
export const UNIVERSE_MOST = {
  quick: { named: 0, group: 0 },
  standard: { named: 6, group: 120 },
  deep: { named: 10, group: 240 },
};

/**
 * @param {{ kind, label, members: Array<{ ticker, cik?, name?, revenue? }>, criteria, source, observedOn,
 *   depth?, limits?, basis? }} q
 *   members in the order they matter: the question's own order, or the largest first. `basis` says which.
 */
export function universeOf({
  kind,
  label = null,
  members = [],
  criteria,
  source,
  observedOn,
  depth = 'standard',
  basis = null,
  limits = [],
}) {
  if (!UNIVERSE_KINDS[kind]) throw new Error(`Unknown universe ${kind}`);
  const seen = new Set();
  let same = 0;
  /* Two share classes of one company are one company. */
  const own = members.filter((m) => {
    const k = m.cik ? `c${String(m.cik).replace(/^0+/, '')}` : m.ticker;
    if (!m.ticker || seen.has(k)) {
      if (m.ticker) same += 1;
      return false;
    }
    seen.add(k);
    return true;
  });
  const most = (UNIVERSE_MOST[depth] || UNIVERSE_MOST.standard)[
    kind === 'named' ? 'named' : 'group'
  ];
  const kept = own.slice(0, most);
  const cut = own.length - kept.length;
  return {
    version: UNIVERSE_VERSION,
    kind,
    label: label || UNIVERSE_KINDS[kind],
    criteria,
    source,
    observedOn,
    scope: SCOPE[kind] || 'public',
    historical: false,
    members: kept,
    eligible: own.length,
    cut,
    left: own.slice(most).map((m) => m.ticker),
    limits: [
      ...(cut
        ? [
            `${kept.length} of ${own.length} companies were read${basis ? `, ${basis}` : ''}. The rest are not in these figures.`,
          ]
        : []),
      ...(same
        ? [`${same} second share ${same === 1 ? 'class is' : 'classes are'} counted once.`]
        : []),
      ...(kind === 'named'
        ? []
        : ['Companies listed today. Ones that stopped trading are missing.']),
      ...limits,
    ],
  };
}

/** @returns {string[]} what a universe does not say about itself */
export function checkUniverse(u) {
  const out = [];
  for (const k of ['kind', 'label', 'criteria', 'source', 'observedOn', 'scope'])
    if (!u?.[k]) out.push(`no ${k}`);
  if (u?.historical !== false) out.push('claims membership in the past');
  if (u && u.eligible - u.cut !== u.members.length) out.push('members do not add up');
  if (u?.cut && !u.limits.some((l) => l.includes(`of ${u.eligible}`)))
    out.push('a cut is not said');
  return out;
}
export const isPrivateUniverse = (u) => u?.scope !== 'public';

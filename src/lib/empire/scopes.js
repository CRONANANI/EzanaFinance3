/**
 * Ranking populations for the Global Power Rankings (pure; tested).
 *
 * A scope only decides WHO is ranked against whom. Normalized dimension scores
 * are computed once per snapshot across every reporting entity and are the
 * same in every scope; only the displayed rank changes with the comparison
 * population. Regional aggregates are never in any scope.
 *
 * Labels are neutral statistical classifications. Being in or out of the
 * sovereign scope says nothing about political recognition: it follows the
 * registry's entity_type (UN M49 membership and observer status), and the
 * "Other economies" scope exists so separately reported economies such as
 * Taiwan, Hong Kong, Macao and Kosovo can be compared like any other.
 *
 * Scope ids (URL- and API-safe):
 *   all                every registered economy (the default)
 *   sovereign          UN member states and observer states
 *   other              separately reported economies, territories and
 *                      special-status entities
 *   region:<UN region> e.g. region:Africa, region:Asia
 *   bloc:<bloc>        e.g. bloc:G20, bloc:EU, bloc:OECD
 *   custom:<A,B,C>     an explicit list of registry codes (max 40)
 */

/* Approved Dec 19, 2026: the composite ranks every eligible economy by
   default (separately reported economies included); the sovereign, regional,
   bloc and other-economy populations stay one click away. */
export const DEFAULT_SCOPE = 'all';
export const UN_REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];
export const BLOCS = ['G7', 'G20', 'BRICS', 'EU', 'NATO', 'OECD'];
const MAX_CUSTOM = 40;

export const SCOPE_LABEL = {
  all: 'All economies',
  sovereign: 'Sovereign states',
  other: 'Other economies',
};

export const SCOPE_NOTE = {
  all: 'Every registered economy, including separately reported economies and territories.',
  sovereign: 'UN member states and the two UN observer states.',
  other:
    'Economies reported separately in international statistics (for example Taiwan, Hong Kong, Macao, Kosovo) and territories.',
};

/** Parse a scope string; unknown input falls back to the default. */
export function parseScope(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { id: DEFAULT_SCOPE, kind: DEFAULT_SCOPE };
  if (s === 'all' || s === 'sovereign' || s === 'other') return { id: s, kind: s };
  const [kind, rest = ''] = s.split(':');
  if (kind === 'region') {
    const region = UN_REGIONS.find((r) => r.toLowerCase() === rest.toLowerCase());
    return region ? { id: `region:${region}`, kind, value: region } : null;
  }
  if (kind === 'bloc') {
    const bloc = BLOCS.find((b) => b.toLowerCase() === rest.toLowerCase());
    return bloc ? { id: `bloc:${bloc}`, kind, value: bloc } : null;
  }
  if (kind === 'custom') {
    const codes = [
      ...new Set(
        rest
          .split(',')
          .map((c) => c.trim().toUpperCase())
          .filter((c) => /^[A-Z]{3}$/.test(c)),
      ),
    ].slice(0, MAX_CUSTOM);
    return codes.length ? { id: `custom:${codes.join(',')}`, kind, codes } : null;
  }
  return null;
}

export function scopeLabel(scope) {
  const s = typeof scope === 'string' ? parseScope(scope) : scope;
  if (!s) return SCOPE_LABEL[DEFAULT_SCOPE];
  if (SCOPE_LABEL[s.kind]) return SCOPE_LABEL[s.kind];
  if (s.kind === 'region') return s.value;
  if (s.kind === 'bloc') return s.value;
  if (s.kind === 'custom') return `Custom comparison (${s.codes.length})`;
  return SCOPE_LABEL[DEFAULT_SCOPE];
}

/**
 * Does a registry entry belong to the scope?
 * meta: { entityType, sovereignRanking, region, blocs }
 */
export function inScope(scope, code, meta) {
  const s = typeof scope === 'string' ? parseScope(scope) : scope;
  if (!s || !meta) return false;
  if (meta.entityType === 'regional_aggregate') return false;
  switch (s.kind) {
    case 'all':
      return true;
    case 'sovereign':
      return meta.sovereignRanking === true;
    case 'other':
      return meta.sovereignRanking !== true;
    case 'region':
      return meta.region === s.value;
    case 'bloc':
      return Array.isArray(meta.blocs) && meta.blocs.includes(s.value);
    case 'custom':
      return s.codes.includes(code);
    default:
      return false;
  }
}

/** Every scope a page can offer, with member counts from the registry. */
export function scopeOptions(metaByCode) {
  const count = (scope) => {
    let n = 0;
    for (const [code, meta] of metaByCode) if (inScope(scope, code, meta)) n += 1;
    return n;
  };
  const base = ['all', 'sovereign', 'other'].map((id) => ({
    id,
    label: SCOPE_LABEL[id],
    group: 'Population',
    count: count(id),
  }));
  const regions = UN_REGIONS.map((r) => ({
    id: `region:${r}`,
    label: r,
    group: 'Region',
    count: count(`region:${r}`),
  }));
  const blocs = BLOCS.map((b) => ({
    id: `bloc:${b}`,
    label: b,
    group: 'Bloc',
    count: count(`bloc:${b}`),
  }));
  return [...base, ...regions, ...blocs].filter((o) => o.count > 0);
}

/**
 * The population a per-DIMENSION rank is measured in, for a composite scope.
 * The sovereign default ranks dimensions across every reporting economy (a
 * dimension score exists for territories and separately reported economies
 * too); every other scope ranks dimensions within itself. One rule for the
 * page tables, the country panel, the Sonar dossier and the Ezana API.
 */
export function dimensionScopeFor(scope) {
  const s = typeof scope === 'string' ? parseScope(scope) : scope;
  if (!s || s.kind === 'sovereign') return 'all';
  return s.id;
}

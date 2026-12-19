/**
 * Is the Global Empire Rankings backbone usable? (pure; tested)
 *   unseeded: the seed migration or the first sync has not run (too few
 *             dimensions / mapped metrics / countries, or the materialized
 *             view is missing, unpopulated or empty);
 *   stale:    scores exist but the latest scoring year is more than three
 *             years old (the weekly World Bank sync has stopped landing);
 *   ok.
 * An empty backbone used to surface only as silent "No matches" in Sonar.
 */
export const EMPIRE_MIN = { dims: 18, metricMap: 1, countries: 50 };
export const EMPIRE_STALE_YEARS = 3;

export function empireStatus(
  { dims, metricMap, countries, populated, latestYear },
  now = new Date(),
) {
  if (
    !(dims >= EMPIRE_MIN.dims) ||
    !(metricMap >= EMPIRE_MIN.metricMap) ||
    !(countries >= EMPIRE_MIN.countries) ||
    populated !== true ||
    !Number.isFinite(latestYear)
  ) {
    return 'unseeded';
  }
  return now.getUTCFullYear() - latestYear > EMPIRE_STALE_YEARS ? 'stale' : 'ok';
}

/* Coverage floors for the warnings below. The registry is 219 entities once
   the 20261219100000 migration is applied; the composite floor is set from
   the last verified production state (60 eligible of 60 in 2023, 59 in 2024)
   and is meant to be raised as the worldwide sync fills in. */
export const EMPIRE_COVERAGE = {
  registry: 219,
  eligibleFloor: 50,
  syncMaxAgeDays: 14,
};

/**
 * Operational warnings (pure; tested). Each is a short sentence naming what to
 * look at. Input (all optional):
 *   classified       registry rows with an entity type (null before migration)
 *   eligible         composite-eligible entities in the snapshot year
 *   snapshotYear     the year the pages report
 *   newestYear       the newest year with any score
 *   lastSync         { status, at } from ingest_runs ('empire-sync')
 *   lastComplete     ISO time of the last 'ok' sync
 */
export function empireWarnings(
  { classified, eligible, snapshotYear, newestYear, lastSync, lastComplete, published } = {},
  now = new Date(),
) {
  const out = [];
  if (classified == null || classified < EMPIRE_COVERAGE.registry)
    out.push(
      `Worldwide registry not applied (${classified ?? 'no'} classified entities; expected ${EMPIRE_COVERAGE.registry}). Apply 20261219100000_empire_worldwide_registry.sql.`,
    );
  if (Number.isFinite(eligible) && eligible < EMPIRE_COVERAGE.eligibleFloor)
    out.push(
      `Composite coverage dropped: ${eligible} eligible entities in ${snapshotYear ?? 'the snapshot year'} (floor ${EMPIRE_COVERAGE.eligibleFloor}).`,
    );
  if (Number.isFinite(snapshotYear) && Number.isFinite(newestYear) && newestYear - snapshotYear > 3)
    out.push(
      `Reporting year ${snapshotYear} trails the newest scored year ${newestYear} by more than three years.`,
    );
  if (lastSync && lastSync.status !== 'ok')
    out.push(`Last Empire sync was ${lastSync.status} (${lastSync.at || 'unknown time'}).`);
  if (published === null)
    out.push(
      'No published Empire snapshot: pages read the staging scores. Apply 20261219150000_empire_snapshots_and_indicators.sql.',
    );
  if (published && Number.isFinite(newestYear) && newestYear - published.year > 3)
    out.push(`Published snapshot year ${published.year} trails the newest scored year ${newestYear} by more than three years.`);
  const age = lastComplete ? (now - new Date(lastComplete)) / 86400_000 : Infinity;
  if (!(age <= EMPIRE_COVERAGE.syncMaxAgeDays))
    out.push(
      lastComplete
        ? `No complete Empire sync for ${Math.floor(age)} days.`
        : 'No complete Empire sync recorded in ingest_runs.',
    );
  return out;
}

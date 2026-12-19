/**
 * The publication boundary for Global Power Rankings snapshots.
 *
 * The score matview is only a staging area. After a complete ingestion run the
 * sync refreshes it, then:
 *   1. measures year coverage against the fixed dimension set
 *      (empire_year_coverage) and chooses the observation year (coverage-v2);
 *   2. stages a snapshot: a copy of every score row, with integrity counts
 *      (empire_stage_snapshot);
 *   3. validates it against the gates below (pure: validateSnapshot);
 *   4. publishes it in one transaction (empire_publish_snapshot), or marks it
 *      rejected and leaves the published snapshot untouched.
 * Readers resolve the published snapshot id once and read its rows, so they
 * never mix two snapshots and never see a staged or rejected one.
 */
import { chooseSnapshotYear } from './snapshot-year.js';
import {
  DIMENSION_SET,
  DIMENSION_SET_VERSION,
  MIN_DIMENSIONS,
} from './dimension-set.js';

export const METHODOLOGY_VERSION = 'empire-v1.2';

export const PUBLISH_GATES = Object.freeze({
  /** A worldwide snapshot ranks at least this many sovereign states. */
  minSovereignEligible: 50,
  /** ...and never fewer than 90% of the snapshot it replaces. */
  maxEligibleDrop: 0.1,
});

/**
 * Pure. Every check must pass to publish.
 * @param {{
 *   integrity: { score_rows:number, out_of_range:number, null_scores:number },
 *   chosen: { year:number, candidates:object[] } | null,
 *   previous: { eligibleSovereign:number|null, observationYear:number|null } | null,
 *   methodologyVersion?: string,
 *   complete?: boolean,
 * }} input
 */
export function validateSnapshot({ integrity, chosen, previous, methodologyVersion, complete = true }) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: Boolean(ok), detail });

  add('ingestion_complete', complete, complete ? 'every indicator completed' : 'ingestion run was not complete');
  add(
    'integrity',
    integrity && integrity.score_rows > 0 && integrity.out_of_range === 0 && integrity.null_scores === 0,
    integrity
      ? `${integrity.score_rows} rows, ${integrity.out_of_range} out of range, ${integrity.null_scores} null`
      : 'no integrity counts',
  );
  add('year_chosen', Boolean(chosen?.year), chosen ? `observation year ${chosen.year} (${chosen.reason})` : 'no year');

  const row = chosen?.candidates?.find((c) => c.year === chosen.year) || null;
  const eligible = row ? row.eligibleSovereign : 0;
  add(
    'full_dimension_set',
    row && row.liveDims >= DIMENSION_SET.length,
    row ? `${row.liveDims} of ${DIMENSION_SET.length} set dimensions live in ${chosen.year}` : 'no coverage row',
  );
  add(
    'min_sovereign_eligible',
    eligible >= PUBLISH_GATES.minSovereignEligible,
    `${eligible} sovereign states eligible (floor ${PUBLISH_GATES.minSovereignEligible})`,
  );
  const prev = previous?.eligibleSovereign;
  const prevFloor = prev ? Math.ceil(prev * (1 - PUBLISH_GATES.maxEligibleDrop)) : 0;
  add(
    'no_coverage_regression',
    !prev || eligible >= prevFloor,
    prev ? `${eligible} eligible vs ${prev} in the published snapshot (floor ${prevFloor})` : 'no previous snapshot',
  );
  add(
    'year_not_older',
    !previous?.observationYear || !chosen?.year || chosen.year >= previous.observationYear,
    previous?.observationYear
      ? `year ${chosen?.year} vs published ${previous.observationYear}`
      : 'no previous snapshot',
  );
  add('methodology', methodologyVersion === METHODOLOGY_VERSION, `methodology ${methodologyVersion}`);

  return {
    ok: checks.every((c) => c.ok),
    checks,
    eligibleSovereign: eligible,
    eligibleAll: row?.eligibleAll ?? null,
    observationYear: chosen?.year ?? null,
  };
}

/** The published snapshot row, or null (none yet / migration not applied). */
export async function readPublishedSnapshot(supabase) {
  const { data, error } = await supabase
    .from('empire_snapshots')
    .select('*')
    .eq('status', 'published')
    .limit(1);
  if (error) return { snapshot: null, available: false, error: error.message };
  return { snapshot: data?.[0] ?? null, available: true, error: null };
}

/** Coverage rows for the matview (snapshotId null) or a snapshot. */
export async function yearCoverage(supabase, snapshotId = null) {
  const { data, error } = await supabase.rpc('empire_year_coverage', {
    p_dims: [...DIMENSION_SET],
    p_min_dims: MIN_DIMENSIONS,
    p_snapshot: snapshotId,
    p_years: 15,
  });
  if (error) throw new Error(`year coverage: ${error.message}`);
  return data ?? [];
}

/**
 * Stage the refreshed matview, validate, publish or reject. Never throws;
 * returns { published, snapshotId, validation, error }.
 */
export async function stageAndPublish(
  supabase,
  { sourceVintage = {}, universe = {}, notes = null, complete = true } = {},
) {
  try {
    const coverage = await yearCoverage(supabase, null);
    const chosen = chooseSnapshotYear(coverage);
    if (!chosen) return { published: false, error: 'no scores to stage' };

    const { snapshot: prev } = await readPublishedSnapshot(supabase);
    let previous = null;
    if (prev) {
      let eligibleSovereign = prev.validation?.eligibleSovereign ?? null;
      if (eligibleSovereign == null) {
        const prevCov = await yearCoverage(supabase, prev.id);
        eligibleSovereign =
          prevCov.find((c) => Number(c.year) === Number(prev.observation_year))?.eligible_sovereign ??
          null;
      }
      previous = { eligibleSovereign, observationYear: prev.observation_year };
    }

    const { data: staged, error: stageErr } = await supabase.rpc('empire_stage_snapshot', {
      p_observation_year: chosen.year,
      p_methodology_version: METHODOLOGY_VERSION,
      p_year_policy: chosen.policy,
      p_dimension_set: [...DIMENSION_SET],
      p_dimension_set_version: DIMENSION_SET_VERSION,
      p_source_vintage: sourceVintage,
      p_universe: universe,
      p_notes: notes,
    });
    if (stageErr) return { published: false, error: `stage: ${stageErr.message}` };

    const validation = validateSnapshot({
      integrity: staged,
      chosen,
      previous,
      methodologyVersion: METHODOLOGY_VERSION,
      complete,
    });
    const record = {
      ...validation,
      yearPolicy: { policy: chosen.policy, reason: chosen.reason, newestYear: chosen.newestYear, skipped: chosen.skipped },
      candidates: chosen.candidates,
    };
    if (!validation.ok) {
      await supabase.rpc('empire_reject_snapshot', { p_id: staged.id, p_validation: record });
      return { published: false, snapshotId: staged.id, validation: record, error: null };
    }
    const { error: pubErr } = await supabase.rpc('empire_publish_snapshot', {
      p_id: staged.id,
      p_validation: record,
    });
    if (pubErr) return { published: false, snapshotId: staged.id, validation: record, error: `publish: ${pubErr.message}` };
    return { published: true, snapshotId: staged.id, validation: record, error: null };
  } catch (err) {
    return { published: false, error: String(err?.message || err).slice(0, 300) };
  }
}

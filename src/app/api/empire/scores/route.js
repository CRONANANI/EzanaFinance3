/**
 * @fileoverview
 * Read endpoint for the Empire Rankings dimension-scoring backbone.
 *
 * GET /api/empire/scores?year=2023&dimension=economic_output&countries=USA,CHN
 *
 * Query params (all optional):
 *   year        – integer; defaults to the coverage-policy snapshot year
 *                 (src/lib/empire/snapshot-year.js), the same year every
 *                 Empire surface reports
 *   dimension   – empire_dimensions.id; omit to return all 18
 *   countries   – comma-separated codes; omit to return every registered entity
 *   limit       – int, at most 20000 (scores are read completely, then cut;
 *                 `truncated` says so)
 *
 * Response shape:
 *   {
 *     year: 2023,
 *     scores: [
 *       { country_iso3, dimension_id, year, score, contributing_metrics }
 *     ],
 *     dimensions: [
 *       { id, name, description, higher_is_better, category, display_order,
 *         has_data: boolean }
 *     ],
 *     countries: [
 *       { code, name, flag, region, iso2, economic_rank }
 *     ]
 *   }
 *
 * Since Dec 19, 2026 the scores come from the PUBLISHED SNAPSHOT (the same one
 * every Empire surface resolves), and the response names it: `snapshot`
 * { id, observation_year, methodology_version, dimension_set_version,
 *   source_vintage, published_at }. A `year` the snapshot does not hold
 * returns no rows. Before the snapshot migration is applied the staging
 * matview is read, and `snapshot.id` is null.
 *
 * `dimensions[].has_data` is `true` iff at least one country has a score
 * for that dimension in the returned year — this is what the UI uses to
 * render a "data source pending" state for placeholder-only dimensions.
 */

import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getServerSupabase } from '@/lib/supabase/server';
import { readAllRows } from '@/lib/empire/paged-read';
import { dimensionLabel } from '@/lib/empire/dimension-labels';
import {
  resolveEmpireYear,
  resolvePublishedSnapshot,
  readEmpireRegistry,
  snapshotMeta,
} from '@/lib/empire-public-store';

export const dynamic = 'force-dynamic';

/* Hard bound on rows returned (scores for one year across the registry are
   ~4,000; the old cap of 20,000 was silently cut to 1,000 by PostgREST). */
const MAX_ROWS = 20000;

function parseInteger(value, fallback) {
  if (value == null) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function parseIso3List(value) {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]{3}$/.test(s))
    .slice(0, 300);
}

export const GET = withApiGuard(
  async (request) => {
    const supabase = getServerSupabase();
    const sp = new URL(request.url).searchParams;

    const requestedYear = parseInteger(sp.get('year'), null);
    const dimensionRaw = sp.get('dimension');
    const dimensionId = dimensionRaw && /^[a-z_]{2,40}$/.test(dimensionRaw) ? dimensionRaw : null;
    const countries = parseIso3List(sp.get('countries'));
    const limit = Math.max(1, Math.min(parseInteger(sp.get('limit'), MAX_ROWS), MAX_ROWS));

    try {
      // ─── 1. Resolve year: the same coverage policy every Empire surface uses ──
      const published = await resolvePublishedSnapshot(supabase);
      const snapshotId = published?.row?.id ?? null;
      const policy =
        requestedYear != null
          ? { year: requestedYear, policy: 'requested', reason: 'year requested by the caller' }
          : published
            ? published.policy
            : await resolveEmpireYear(supabase, null);
      if (!policy) {
        return NextResponse.json(
          {
            error: 'The Empire rankings have not been synced yet.',
            scores: [],
            dimensions: [],
            countries: [],
          },
          { status: 503 },
        );
      }
      const { year } = policy;

      // ─── 2. Scores for the year: complete, counted, paged ─────────────────────
      const scoreRows = await readAllRows(
        supabase,
        snapshotId != null ? 'empire_snapshot_scores' : 'country_dimension_scores_mat',
        'country_iso3, dimension_id, year, score, contributing_metrics',
        (q) => {
          let x =
            snapshotId != null
              ? q.eq('snapshot_id', snapshotId).eq('year', year)
              : q.eq('year', year);
          if (dimensionId) x = x.eq('dimension_id', dimensionId);
          if (countries.length) x = x.in('country_iso3', countries);
          return x.order('country_iso3').order('dimension_id');
        },
        { maxRows: MAX_ROWS },
      );

      // ─── 3. Catalogs ──────────────────────────────────────────────────────────
      const [{ data: dimRows, error: dimErr }, registry] = await Promise.all([
        supabase
          .from('empire_dimensions')
          .select('id, name, description, higher_is_better, category, display_order')
          .order('display_order', { ascending: true }),
        readEmpireRegistry(supabase),
      ]);
      if (dimErr) throw new Error(dimErr.message);

      // ─── 4. Mark which dimensions have real data for this year ────────────────
      const dimensionsWithData = new Set(scoreRows.map((r) => r.dimension_id));
      const dimensions = (dimRows ?? []).map((d) => ({
        ...d,
        name: dimensionLabel(d.id, d.name),
        has_data: dimensionsWithData.has(d.id),
      }));

      return NextResponse.json(
        {
          year,
          year_policy: {
            policy: policy.policy,
            reason: policy.reason,
            newest_year: policy.newestYear ?? year,
          },
          score_direction: 'strength',
          snapshot: published
            ? (() => {
                const m = snapshotMeta(published.row);
                return {
                  id: m.id,
                  observation_year: m.observationYear,
                  methodology_version: m.methodologyVersion,
                  dimension_set_version: m.dimensionSetVersion,
                  source_vintage: m.sourceVintage,
                  published_at: m.publishedAt,
                };
              })()
            : { id: null, observation_year: year, methodology_version: null },
          scores: scoreRows.slice(0, limit),
          truncated: scoreRows.length > limit,
          dimensions,
          countries: registry.map((c) => ({
            code: c.code,
            name: c.name,
            flag: c.flag,
            region: c.region,
            iso2: c.iso2,
            economic_rank: c.economicRank,
            entity_type: c.entityType,
            sovereign_ranking: c.sovereignRanking,
          })),
        },
        {
          headers: {
            // Aggregates refresh weekly: a few minutes of CDN caching is fine.
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          },
        },
      );
    } catch (err) {
      console.error('[api/empire/scores] failed:', err?.message || err);
      return NextResponse.json(
        { error: 'The Empire rankings could not be read.' },
        { status: 500 },
      );
    }
  },
  { requireAuth: false },
);

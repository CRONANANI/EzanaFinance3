import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { contextOrgMember, runInScope } from '@/lib/app-context/server';
import { getUserClient } from '@/lib/supabase';
import { currentPlanFor } from '@/lib/sonar/engine/access';
import { SOURCE_DATASET } from '@/lib/sonar/engine/planner';
import { SONAR_DATASETS } from '@/lib/sonar/entitlements';
import { limitStoredRun } from '@/lib/sonar/presentation/stored-dashboard';
import { HISTORY_PAGE, isUuid } from '@/lib/sonar/saved';
import { json } from '@/lib/sonar/saved-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/sonar/history?cursor=<ISO created_at>
 * GET /api/sonar/history?id=<uuid>   one run with its stored report ({ run })
 *
 * Research history (Sonar research workspace, Nov 13 2026): the caller's own standard and
 * deep research runs, newest first, 30 a page. RLS on sonar_research_runs returns own rows
 * only, and a council's runs are listed and opened only while the reader is using that council.
 * A stored answer comes with its dashboard, limited to the datasets of the reader's plan today
 * (presentation/stored-dashboard.js); opening one reads no source and counts no usage.
 * Quick pings are not stored on the server; the page reads those from this device.
 *
 * 200 { items: [{ id, question, subject, depth, status, created_at }], nextCursor }
 */
export const GET = withApiGuard(async (request, user) => {
  try {
    const { searchParams } = new URL(request.url);
    const cursor = String(searchParams.get('cursor') || '');
    const supabase = getUserClient();
    const orgId = (await contextOrgMember(supabase))?.org_id || null;
    /* ?id=<uuid>: one of the caller's runs with its stored report, to open it again. */
    const id = String(searchParams.get('id') || '');
    if (id) {
      if (!isUuid(id)) return json({ error: 'Not found.' }, 404);
      const { data: run, error: runError } = await supabase
        .from('sonar_research_runs')
        .select(
          'id, question, subject, depth, status, created_at, duration_ms, plan, report, org_id',
        )
        .eq('id', id)
        .eq('user_id', user.id)
        .maybeSingle();
      if (runError) throw runError;
      if (!run || !runInScope(run.org_id, orgId)) return json({ error: 'Not found.' }, 404);
      const { org_id: _org, ...own } = run;
      /* A stored answer is limited by the plan the reader has now, by the rule a live run uses: a
         deep run reads every dataset while the plan still includes deep runs. */
      const plan = await currentPlanFor(request, user.id);
      const { report, withheld } = limitStoredRun(
        own.report,
        own.depth === 'deep' && plan.deepRunsPerDay > 0 ? null : plan.datasets,
        { sourceDataset: SOURCE_DATASET },
      );
      return json({
        run: {
          ...own,
          report,
          withheld: withheld.map((d) => SONAR_DATASETS[d]?.label).filter(Boolean),
        },
      });
    }
    let q = supabase
      .from('sonar_research_runs')
      .select('id, question, subject, depth, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(HISTORY_PAGE + 1);
    q = orgId ? q.eq('org_id', orgId) : q.is('org_id', null);
    if (cursor && !Number.isNaN(Date.parse(cursor))) q = q.lt('created_at', cursor);
    const { data, error } = await q;
    if (error) throw error;
    const rows = data || [];
    const items = rows.slice(0, HISTORY_PAGE).map((r) => ({
      id: r.id,
      question: r.question,
      subject:
        typeof r.subject === 'string' ? r.subject : r.subject?.label || r.subject?.name || null,
      depth: r.depth,
      status: r.status,
      created_at: r.created_at,
    }));
    return json({
      items,
      nextCursor: rows.length > HISTORY_PAGE ? items[items.length - 1].created_at : null,
    });
  } catch (err) {
    return safeErrorResponse(err, {
      message: 'Research history is not available right now.',
      context: 'sonar/history',
    });
  }
});

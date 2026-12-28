import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { getUserClient } from '@/lib/supabase';
import { cleanSavedPatch, isUuid, notMigrated, shareHref } from '@/lib/sonar/saved';
import { requestContext } from '@/lib/app-context/server';
import {
  json,
  mayPublishRun,
  NOT_READY,
  newShareToken,
  limitForReader,
  savedInScope,
} from '@/lib/sonar/saved-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLUMNS =
  'id, kind, run_id, parent_id, collection_id, question, title, subject, ticker, depth, note, share_token, shared_at, created_at, updated_at';

const view = (r) => {
  const { share_token: token, ...rest } = r;
  return { ...rest, shared: Boolean(token), shareUrl: token ? shareHref(token) : null };
};

/**
 * /api/sonar/saved/[id] (Sonar research workspace, Nov 13 2026). The caller's own saved item
 * only (RLS and an explicit user filter).
 *
 * GET     the item with its snapshot, limited to the reader's plan today (stored-access.js).
 * PATCH   { title?, note?, collectionId? (the caller's folder or null), share?: boolean }.
 *         share: true makes a new random link on the server (never from the client) and
 *         share: false clears it, which kills the link. A link publishes Personal research and is
 *         made while using Personal. Council and partner research goes through their own workflow.
 *         What else the account may open does not matter.
 * DELETE  removes the item.
 */
export const GET = withApiGuard(async (request, user, context) => {
  try {
    const id = String(context?.params?.id || '');
    if (!isUuid(id)) return json({ error: 'Not found.' }, 404);
    const supabase = getUserClient();
    const { data, error } = await supabase
      .from('sonar_saved_research')
      .select(`${COLUMNS}, snapshot`)
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) {
      if (notMigrated(error)) return json(NOT_READY, 503);
      throw error;
    }
    if (!data || !(await savedInScope(supabase, user.id, [data])).length)
      return json({ error: 'Not found.' }, 404);
    /* The copy is the reader's; what it shows follows the plan they have now. */
    const { snapshot, withheld } = await limitForReader(request, user.id, data);
    return json({ item: { ...view(data), snapshot, withheld } });
  } catch (err) {
    return safeErrorResponse(err, {
      message: 'That saved answer is not available right now.',
      context: 'sonar/saved/id',
    });
  }
});

export const PATCH = withApiGuard(
  async (request, user, context) => {
    try {
      const id = String(context?.params?.id || '');
      if (!isUuid(id)) return json({ error: 'Not found.' }, 404);
      const clean = cleanSavedPatch(await request.json().catch(() => null));
      if (!clean.ok) return json({ error: clean.error }, 400);
      const supabase = getUserClient();
      const patch = { ...clean.patch };
      if (patch.collection_id) {
        const { data: folder } = await supabase
          .from('sonar_research_collections')
          .select('id')
          .eq('id', patch.collection_id)
          .eq('user_id', user.id)
          .maybeSingle();
        if (!folder) return json({ error: 'Unknown folder.' }, 404);
      }
      if (clean.share === true) {
        const using = requestContext();
        if (using !== 'member') {
          return json(
            {
              error:
                using === 'org'
                  ? "Council research is shared through your organization's reports. Switch to Personal to share research you made there."
                  : 'Partner research is published through your partner pages. Switch to Personal to share research you made there.',
            },
            403,
          );
        }
        /* The database sets shared_at, so nobody can extend a link. */
        patch.share_token = newShareToken();
      } else if (clean.share === false) {
        patch.share_token = null;
        patch.shared_at = null;
      }
      /* A council's research is changed, and above all published, only by someone who may still
         read it. Turning a link off is always allowed. */
      if (clean.share !== false) {
        const { data: own, error: readError } = await supabase
          .from('sonar_saved_research')
          .select(clean.share === true ? 'id, kind, run_id, depth, snapshot' : 'id, kind, run_id')
          .eq('id', id)
          .eq('user_id', user.id)
          .maybeSingle();
        if (readError && !notMigrated(readError)) throw readError;
        if (!own || !(await savedInScope(supabase, user.id, [own])).length)
          return json({ error: 'Not found.' }, 404);
        if (clean.share === true) {
          const { may, run } = await mayPublishRun(supabase, user.id, own.run_id);
          if (may === 'not_ready')
            return json({ error: 'Sharing by link is being updated. Please try again soon.' }, 503);
          if (may !== 'yes')
            return json(
              {
                error:
                  'Only research made in Personal from public data can be shared by link. This one uses private data, or was made before Sonar recorded that. Ask it again in Personal to share it.',
              },
              403,
            );
          /* The page shows the stored answer, so that is what the plan is checked against. */
          Object.assign(own, {
            depth: run.depth,
            snapshot: { report: run.report, run: run.report },
          });
        }
        /* A link shows its text to anyone, so it is made only from what the owner may read now. */
        if (clean.share === true && (await limitForReader(request, user.id, own)).withheld.length)
          return json(
            {
              error:
                'This answer uses data your plan no longer includes, so it cannot be shared by link.',
            },
            403,
          );
      }
      patch.updated_at = new Date().toISOString();
      const { data, error } = await supabase
        .from('sonar_saved_research')
        .update(patch)
        .eq('id', id)
        .eq('user_id', user.id)
        .select(COLUMNS)
        .maybeSingle();
      if (error) {
        if (notMigrated(error)) return json(NOT_READY, 503);
        if (error.code === '42501') return json({ error: 'That change is not allowed.' }, 403);
        throw error;
      }
      if (!data) return json({ error: 'Not found.' }, 404);
      return json({ item: view(data) });
    } catch (err) {
      return safeErrorResponse(err, {
        message: 'That change could not be saved.',
        context: 'sonar/saved/id',
      });
    }
  },
  { strict: true },
);

export const DELETE = withApiGuard(
  async (request, user, context) => {
    try {
      const id = String(context?.params?.id || '');
      if (!isUuid(id)) return json({ error: 'Not found.' }, 404);
      const { data, error } = await getUserClient()
        .from('sonar_saved_research')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id');
      if (error) {
        if (notMigrated(error)) return json(NOT_READY, 503);
        throw error;
      }
      if (!data?.length) return json({ error: 'Not found.' }, 404);
      return json({ ok: true });
    } catch (err) {
      return safeErrorResponse(err, {
        message: 'That saved answer could not be removed.',
        context: 'sonar/saved/id',
      });
    }
  },
  { strict: true },
);

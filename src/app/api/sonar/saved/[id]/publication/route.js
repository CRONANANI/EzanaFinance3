import { withApiGuard, safeErrorResponse } from '@/lib/api-guard';
import { getAdminClient, getUserClient } from '@/lib/supabase';
import { requestContext } from '@/lib/app-context/server';
import { isUuid, notMigrated, shareHref } from '@/lib/sonar/saved';
import { preparePublication } from '@/lib/sonar/publication';
import { SHARE_DAYS } from '@/lib/sonar/workspace';
import {
  json,
  mayPublishRun,
  NOT_READY,
  newShareToken,
  notForPublic,
  savedInScope,
} from '@/lib/sonar/saved-server';
import { logSecurityEvent } from '@/lib/security-audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const refuse = (error, status = 403, more = {}) => json({ error, ...more }, status);

/**
 * The reader's own names, accounts and councils, so none of them ends up on a public page. Read
 * with the reader's own client. Throws when any of it cannot be read: then nothing is published.
 */
async function knownPrivate(db, user) {
  const [profile, accounts, partner, seats] = await Promise.all([
    db.from('profiles').select('full_name, display_name, username, phone').eq('id', user.id),
    db.from('unified_accounts').select('account_name').eq('user_id', user.id),
    db.from('partners').select('display_name, payout_email').eq('user_id', user.id),
    db
      .from('org_members')
      .select('title, organizations (name, fund_display_name)')
      .eq('user_id', user.id),
  ]);
  for (const r of [profile, accounts, partner, seats]) if (r.error) throw r.error;
  const p = profile.data?.[0] || {};
  const out = [];
  const add = (kind, label, ...texts) =>
    texts.filter(Boolean).forEach((text) => out.push({ kind, label, text }));
  add('name', 'your name', p.full_name, p.display_name, p.username);
  add('contact', 'your contact details', user.email, p.phone);
  /* A one-word name ("Individual", "Cash") is every broker's, not this reader's. */
  for (const a of accounts.data || [])
    if (/\S\s+\S/.test(a.account_name || ''))
      add('own_account', 'one of your connected accounts', a.account_name);
  for (const x of partner.data || []) {
    add('name', 'your name', x.display_name);
    add('contact', 'your contact details', x.payout_email);
  }
  for (const m of seats.data || [])
    add('council', 'your organization', m.organizations?.name, m.organizations?.fund_display_name);
  return out;
}

/** The saved item and its run, when the caller may publish it from here; else { refusal }. */
async function publishable(user, id) {
  const using = await requestContext();
  if (using !== 'member')
    return {
      refusal: refuse(
        using === 'org'
          ? "Council research is shared through your organization's reports. Switch to Personal to share research you made there."
          : 'Partner research is published through your partner pages. Switch to Personal to share research you made there.',
      ),
    };
  if (!isUuid(id)) return { refusal: refuse('Not found.', 404) };
  const db = getUserClient();
  const { data: own, error } = await db
    .from('sonar_saved_research')
    .select('id, kind, run_id')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    if (notMigrated(error)) return { refusal: json(NOT_READY, 503) };
    throw error;
  }
  if (!own || !(await savedInScope(db, user.id, [own])).length)
    return { refusal: refuse('Not found.', 404) };
  const { may, run } = await mayPublishRun(db, user.id, own.run_id);
  if (may === 'not_ready')
    return { refusal: refuse('Sharing by link is being updated. Please try again soon.', 503) };
  if (may !== 'yes')
    return {
      refusal: refuse(
        'Only research made in Personal from public data can be shared by link. This one uses private data, or was made before Sonar recorded that. Ask it again in Personal to share it.',
      ),
    };
  /* Anyone can open a link, so nothing in it may rest on data a visitor could not read. */
  const closed = notForPublic(run);
  if (closed.length)
    return {
      refusal: refuse(
        `This answer rests on ${closed.join(' and ')}, which is not public in Ezana, so it cannot be shared by link.`,
      ),
    };
  return { db, run };
}

/**
 * /api/sonar/saved/[id]/publication: publishing one saved answer by link.
 *
 * POST { publicQuestion?, omit? }                          what would be public, and what stands in
 *                                                          the way. Nothing is published.
 * POST { publicQuestion?, omit?, confirm: true, digest }   publishes exactly the content whose digest
 *                                                          was shown, if nothing private was found
 *
 * The content comes from the stored run. The reader may write another question for the public page and
 * leave the summary or the takeaways out; they cannot change Sonar's words. The page is kept as it was
 * approved: later changes to the research never reach it. The link itself is made by the database, which
 * accepts it only from the server and only for a page that belongs to this run, owner and screening. Turning a
 * link off is PATCH { share: false } on the item.
 */
export const POST = withApiGuard(
  async (request, user, context) => {
    try {
      const id = String(context?.params?.id || '');
      const body = await request.json().catch(() => ({}));
      const { refusal, db, run } = await publishable(user, id);
      if (refusal) return refusal;
      const p = preparePublication(run, body, await knownPrivate(db, user));
      const shown = {
        content: p.content,
        digest: p.digest,
        findings: p.findings,
        ready: p.ready,
        days: SHARE_DAYS,
      };
      if (body?.confirm !== true) return json(shown);
      if (!p.ready)
        return refuse('Take out what looks private first. Nothing was published.', 422, shown);
      if (body.digest !== p.digest)
        return refuse('What would be published has changed. Look at it again.', 409, shown);
      const { data, error } = await getAdminClient()
        .from('sonar_saved_research')
        .update({
          public_page: p.page,
          public_digest: p.digest,
          share_token: newShareToken(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id, share_token, shared_at')
        .maybeSingle();
      if (error) {
        if (notMigrated(error)) return json(NOT_READY, 503);
        /* The database said no to a page this route had allowed, or could not answer: counted, without the words. */
        await logSecurityEvent('sonar_publication_failed', {
          actorId: user.id,
          details: { code: String(error.code || 'unknown').slice(0, 12) },
        });
        if (error.code === '42501') return refuse('That cannot be shared by link.');
        throw error;
      }
      if (!data) return refuse('Not found.', 404);
      return json({
        item: { shared: true, shared_at: data.shared_at, shareUrl: shareHref(data.share_token) },
      });
    } catch (err) {
      return safeErrorResponse(err, {
        message: 'That could not be checked, so nothing was published. Please try again.',
        context: 'sonar/saved/publication',
      });
    }
  },
  { strict: true },
);

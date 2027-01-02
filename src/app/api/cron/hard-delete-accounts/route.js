import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

async function run(request) {
  let admin;
  try {
    admin = getAdminClient();
  } catch {
    return NextResponse.json({ error: 'Service unavailable' }, { status: 500 });
  }
  const now = new Date().toISOString();

  const { data: dueAccounts, error: readErr } = await admin
    .from('profiles')
    .select('id')
    .not('deleted_at', 'is', null)
    .lt('deletion_scheduled_for', now);

  if (readErr) {
    console.error('[cron/hard-delete] read error:', readErr);
    return NextResponse.json({ error: readErr.message }, { status: 500 });
  }

  const results = { processed: 0, succeeded: 0, failed: 0, errors: [] };

  for (const acct of dueAccounts || []) {
    results.processed++;
    try {
      await admin.from('account_deletion_log').insert({
        user_id: acct.id,
        event: 'hard_deleted',
        metadata: { deleted_at: now },
      });

      /* Sonar's own records are not tied to the account, so they would outlive it. What was made in
         a council stays the council's. Before the account, so a failure is tried again. */
      const [runs, asked] = await Promise.all([
        admin.from('sonar_research_runs').delete().eq('user_id', acct.id).is('org_id', null),
        admin.from('sonar_mode_events').delete().eq('user_id', acct.id),
      ]);
      if (runs.error || asked.error) throw runs.error || asked.error;

      /* Competition trades cannot be erased, so the person is taken off them first. */
      const forgotten = await admin.rpc('hosted_competition_forget_user', { p_user: acct.id });
      if (forgotten.error) throw forgotten.error;

      const { error: authErr } = await admin.auth.admin.deleteUser(acct.id);
      if (authErr) {
        throw authErr;
      }

      results.succeeded++;
    } catch (err) {
      results.failed++;
      results.errors.push({ user_id: acct.id, error: err?.message || String(err) });
      console.error('[cron/hard-delete] failed for', acct.id, err);
    }
  }

  return NextResponse.json(results);
}

export const GET = cronRoute('hard-delete-accounts', run, { ttlSeconds: 360 });
export const POST = GET;

import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { cleanControl } from '@/lib/sonar/model-controls';
import { ledgerRequired } from '@/lib/sonar/model-ledger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/* Every setting the installed version has, without who changed it (that is in the audit log). */
const shown = ({ updated_by: _, ...row }) => row;
const missing = (e) =>
  ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(e?.code) ||
  /does not exist|schema cache/i.test(e?.message || '');
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Sonar's model calls: limits, switches and one day's totals (docs/security/sql/9_SONAR_MODEL_USAGE.md).
 *
 *   GET  ?day=YYYY-MM-DD   { ready, settings, controls, usage }. A UTC day; totals by purpose, no person
 *   POST { purpose, enabled?, daily_requests?, user_daily?, org_daily?, daily_cost_micros?,
 *          max_in_flight?, max_attempts?, unpriced_cost_micros?, confirm? }   changes one purpose. Works on the next call
 */
export const GET = withAdmin('sonar.models.read', async (request) => {
  const day = new URL(request.url).searchParams.get('day') || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    return NextResponse.json({ error: 'A day is YYYY-MM-DD.' }, { status: 400 });
  const admin = getAdminClient();
  const settings = {
    calls: process.env.SONAR_MODEL_CALLS === 'off' ? 'off' : 'on',
    ledger: ledgerRequired() ? 'required' : 'optional',
    intent: process.env.SONAR_MODEL_INTENT || 'off',
  };
  const [controls, usage] = await Promise.all([
    admin.from('sonar_model_controls').select('*').order('purpose'),
    admin.rpc('sonar_model_usage', { p_day: day }),
  ]);
  if (missing(controls.error) || missing(usage.error))
    return NextResponse.json({ ready: false, day, settings, controls: [], usage: [] });
  if (controls.error || usage.error)
    return NextResponse.json({ error: 'The count could not be read.' }, { status: 503 });
  return NextResponse.json({
    ready: true,
    day,
    settings,
    controls: (controls.data || []).map(shown),
    usage: usage.data || [],
  });
});

export const POST = withAdmin('sonar.models.set', async (request, { user, audit }) => {
  const c = cleanControl(await request.json().catch(() => null));
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  audit.target(c.purpose, c.patch);
  const { data, error } = await getAdminClient()
    .from('sonar_model_controls')
    .update({ ...c.patch, updated_at: new Date().toISOString(), updated_by: user.id })
    .eq('purpose', c.purpose)
    .select('*')
    .maybeSingle();
  if (missing(error))
    return NextResponse.json({ error: 'The count is not set up yet (SQL 9).' }, { status: 503 });
  if (error || !data)
    return NextResponse.json({ error: 'The limit was not changed.' }, { status: 503 });
  return NextResponse.json({ control: shown(data) });
});

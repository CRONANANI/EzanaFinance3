import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase';
import { isMissingTable } from '@/lib/city-news/store';
import {
  MAX_SUBSCRIPTIONS,
  resolveCityId,
  validateSubscription,
} from '@/lib/city-news/subscriptions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * City news subscriptions for the signed-in user (Dec 4 2026).
 *
 *   GET                      the user's followed cities
 *   PUT    { cityId, topics, frequency, channels, enabled }   follow, edit, pause or resume
 *   DELETE ?city=<id>        unfollow
 *
 * Every query runs on the user-scoped client, so RLS (user_id = auth.uid()) is the guard as
 * well as the explicit user_id filter. Push is only a stored preference here: the browser or
 * phone permission is asked for on the client, after the user turns push on.
 */
const COLS =
  'id, city_id, enabled, topics, frequency, channels, last_digest_at, created_at, updated_at';

const unavailable = () =>
  NextResponse.json(
    { error: 'City subscriptions are not available yet.', code: 'not_provisioned' },
    { status: 503 },
  );

async function auth(request) {
  try {
    return await requireUser(request);
  } catch (e) {
    return {
      error: NextResponse.json(
        { error: 'Sign in to follow cities.' },
        { status: e?.status || 401 },
      ),
    };
  }
}

export async function GET(request) {
  const a = await auth(request);
  if (a.error) return a.error;
  const { data, error } = await a.client
    .from('market_city_subscriptions')
    .select(COLS)
    .eq('user_id', a.user.id)
    .order('created_at', { ascending: true });
  if (error)
    return isMissingTable(error)
      ? unavailable()
      : NextResponse.json({ error: 'Could not load subscriptions.' }, { status: 500 });
  return NextResponse.json(
    { subscriptions: data || [], max: MAX_SUBSCRIPTIONS },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export async function PUT(request) {
  const a = await auth(request);
  if (a.error) return a.error;
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const v = validateSubscription(body);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { cityId, topics, frequency, channels, enabled } = v.value;

  const { data: mine, error: listErr } = await a.client
    .from('market_city_subscriptions')
    .select('city_id')
    .eq('user_id', a.user.id);
  if (listErr)
    return isMissingTable(listErr)
      ? unavailable()
      : NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  const others = (mine || []).filter((r) => r.city_id !== cityId).length;
  if (others >= MAX_SUBSCRIPTIONS) {
    return NextResponse.json(
      { error: `You can follow up to ${MAX_SUBSCRIPTIONS} cities.` },
      { status: 409 },
    );
  }

  const { data, error } = await a.client
    .from('market_city_subscriptions')
    .upsert(
      {
        user_id: a.user.id,
        city_id: cityId,
        topics,
        frequency,
        channels,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,city_id' },
    )
    .select(COLS)
    .single();
  if (error)
    return isMissingTable(error)
      ? unavailable()
      : NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  return NextResponse.json({ subscription: data });
}

export async function DELETE(request) {
  const a = await auth(request);
  if (a.error) return a.error;
  const cityId = resolveCityId(new URL(request.url).searchParams.get('city'));
  if (!cityId) return NextResponse.json({ error: 'Unknown city.' }, { status: 400 });
  const { error } = await a.client
    .from('market_city_subscriptions')
    .delete()
    .eq('user_id', a.user.id)
    .eq('city_id', cityId);
  if (error)
    return isMissingTable(error)
      ? unavailable()
      : NextResponse.json({ error: 'Could not unfollow.' }, { status: 500 });
  return NextResponse.json({ ok: true, cityId });
}

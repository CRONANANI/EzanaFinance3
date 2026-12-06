import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabase';
import { safeImage } from '@/lib/avatar-identity';

export const dynamic = 'force-dynamic';

/**
 * GET /api/profile/me (Dec 6 2026): the signed-in user's own name and photo for the account
 * card in the top navigation (components/Layout/ProfileMenu.jsx). Read with the caller's own
 * client, so profiles RLS (own row only) governs it. Returns { name, avatarUrl }; the photo is
 * passed only when it is on Ezana's own Storage.
 */
export async function GET(request) {
  try {
    const { user, client } = await requireUser(request);
    const { data } = await client
      .from('profiles')
      .select('full_name, display_name, username, avatar_url')
      .eq('id', user.id)
      .maybeSingle();
    const name =
      [data?.display_name, data?.full_name, user.user_metadata?.full_name, data?.username]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find(Boolean) || null;
    return NextResponse.json(
      { name, avatarUrl: safeImage(data?.avatar_url) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

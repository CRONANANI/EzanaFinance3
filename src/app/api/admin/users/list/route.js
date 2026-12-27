import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { sanitizeFilterValue } from '@/lib/sanitize';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * GET /api/admin/users/list?q=<search>&limit=20
 */
export const GET = withAdmin('users.list', async (request) => {
  try {
    const supabaseAdmin = getAdminClient();

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const limit = Math.min(50, Math.max(5, parseInt(searchParams.get('limit') || '20', 10)));

    let query = supabaseAdmin
      .from('profiles')
      .select('id, username, full_name, is_partner, creator_tier, created_at')
      .order('is_partner', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (q) {
      const safe = sanitizeFilterValue(q, 100);
      if (safe) {
        query = query.or(`full_name.ilike.%${safe}%,username.ilike.%${safe}%`);
      }
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ users: data || [] });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
});

export const OPTIONS = withAdmin('users.list.probe', async () => {
  try {
    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
});

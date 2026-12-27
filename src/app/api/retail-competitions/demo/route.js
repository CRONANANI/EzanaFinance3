/**
 * GET /api/retail-competitions/demo
 * The fictional demo game, built per request and never stored. Shown only to
 * viewers the server verifies: configured demo accounts and master admins
 * (isCommunityDemoViewer), or partners with hosting on (the onboarding
 * walkthrough previews the host console on it). Never decided by an email
 * string in this route.
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { isCommunityDemoViewer } from '@/lib/community/demo-page';
import { hostStanding } from '@/lib/competitions/retail/access';
import { buildDemoGame } from '@/lib/competitions/retail/demo';
import { PRIVATE } from '@/lib/competitions/retail/http';

export const dynamic = 'force-dynamic';

export const GET = withApiGuard(
  async (_request, user) => {
    let allowed = await isCommunityDemoViewer(user);
    if (!allowed) {
      try {
        allowed = (await hostStanding(getAdminClient(), user)).canHost;
      } catch {
        allowed = false;
      }
    }
    if (!allowed) return NextResponse.json({ demo: null }, { headers: PRIVATE });
    return NextResponse.json({ demo: buildDemoGame() }, { headers: PRIVATE });
  },
  { requireAuth: true },
);

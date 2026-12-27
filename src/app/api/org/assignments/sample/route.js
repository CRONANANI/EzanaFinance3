/**
 * GET /api/org/assignments/sample   sample content for Assignments
 *
 * { sample: null } for every council member. Master admin and demo accounts
 * (the same check the Community page, the Command Center, the Trading Desk
 * and Fund Analytics use, on the verified session) get the sample bundle from
 * src/lib/org-assignments-sample.js, so the page can be presented from a
 * council with little activity. Nothing is read from or written to council
 * records here beyond resolving the caller's own membership, which also keeps
 * non-members out.
 */
import { NextResponse } from 'next/server';
import { withApiGuard } from '@/lib/api-guard';
import { getUserClient } from '@/lib/supabase';
import { getCurrentOrgMember } from '@/lib/org-trading-server';
import { isCommunityDemoViewer } from '@/lib/community/demo-page';
import { buildAssignmentsSample } from '@/lib/org-assignments-sample';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE = { 'Cache-Control': 'private, no-store' };

export const GET = withApiGuard(
  async (request, user) => {
    const supabase = getUserClient();
    const member = await getCurrentOrgMember(supabase);
    if (!member) return NextResponse.json({ error: 'Not an org member' }, { status: 403 });
    if (!(await isCommunityDemoViewer(user))) {
      return NextResponse.json({ sample: null }, { headers: PRIVATE });
    }
    return NextResponse.json(
      {
        sample: buildAssignmentsSample({
          userId: member.user_id,
          memberId: member.id,
          role: member.role,
          displayName: member.display_name,
          title: member.title || member.sub_role || null,
          subRole: member.sub_role || null,
        }),
      },
      { headers: PRIVATE },
    );
  },
  { requireAuth: true },
);

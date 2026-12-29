import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { withAdmin } from '@/lib/admin/guard';
import { inventory } from '@/lib/sonar/readiness/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The state of every dataset, what each can be used for now, and what would stop a study. No person's data. */
export const GET = withAdmin('sonar.readiness.read', async () =>
  NextResponse.json(await inventory(getAdminClient())),
);

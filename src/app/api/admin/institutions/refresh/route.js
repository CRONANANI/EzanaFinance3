import { NextResponse } from 'next/server';
import { refreshInstitutionRegistry } from '@/lib/portfolio/institution-registry';
import { withAdmin } from '@/lib/admin/guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withAdmin('institutions.refresh', async () => {
  try {
    const stats = await refreshInstitutionRegistry();
    return NextResponse.json({ ok: true, stats });
  } catch (err) {
    console.error('[admin/institutions/refresh] failed', err);
    return NextResponse.json({ error: err.message }, { status: 502 });
  }
});

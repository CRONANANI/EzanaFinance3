/**
 * GET /api/datasets/agency-rulings/:id
 * One Federal Register document's source abstract and classification reasons,
 * for the Government Agency Rulings & Decisions detail panel. Read from the
 * same 30-minute server cache as the page (no upstream request per call).
 * Public data, no account needed; rate-limited per address. The id must be a
 * Federal Register document number.
 */
import { NextResponse } from 'next/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { validationResponse } from '@/lib/api-errors';
import { getFederalRegisterDocument } from '@/lib/federal-register/source';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ID_RE = /^[A-Z0-9-]{4,40}$/i;

export async function GET(request, { params }) {
  const rl = await checkRateLimit(`agency-rulings-doc:${getClientIp(request)}`, {
    limit: 120,
    window: '60 s',
  });
  if (!rl.success) return rateLimitResponse(rl);

  const { id } = await params;
  if (!ID_RE.test(id || '')) return validationResponse('Invalid document number.');

  try {
    const doc = await getFederalRegisterDocument(id);
    if (!doc) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    return NextResponse.json(
      { id: doc.id, abstract: doc.abstract, relevanceReason: doc.relevanceReason },
      { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=1800' } },
    );
  } catch (e) {
    console.error('[agency-rulings] document:', e?.message || e);
    return NextResponse.json({ error: 'Federal Register data is unavailable.' }, { status: 503 });
  }
}

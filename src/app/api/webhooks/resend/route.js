/**
 * Delivery reports from the email provider, for competition emails. The only source of
 * "delivered" and "bounced". Signed with RESEND_WEBHOOK_SECRET; without that setting the route
 * refuses everything, and emails stay at "sent".
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { settledAs, verifyWebhook } from '@/lib/competitions/retail/resend-webhook';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  const body = await request.text();
  const ok = verifyWebhook({
    body,
    id: request.headers.get('svix-id'),
    timestamp: request.headers.get('svix-timestamp'),
    signature: request.headers.get('svix-signature'),
    secret,
  });
  if (!ok) return NextResponse.json({ error: 'Bad signature' }, { status: 401 });
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Bad body' }, { status: 400 });
  }
  const status = settledAs(event?.type);
  const providerId = event?.data?.email_id;
  if (!status || typeof providerId !== 'string') return NextResponse.json({ ok: true });
  const { error } = await getAdminClient().rpc('hosted_competition_settle_message', {
    p_provider_id: providerId,
    p_status: status,
  });
  /* An error answer makes the provider try again later. */
  if (error) return NextResponse.json({ error: 'Try again' }, { status: 503 });
  return NextResponse.json({ ok: true });
}

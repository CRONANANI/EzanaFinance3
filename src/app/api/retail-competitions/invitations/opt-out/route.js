/**
 * "Do not send me competition invitations", from an invitation email. No account needed:
 * the signed link names the address.
 *   GET   a page with one button. Mail scanners open links, so opening changes nothing.
 *   POST  the button, or the one-click request a mail app sends (RFC 8058).
 */
import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { escapeHtml } from '@/lib/sanitize';
import { emailFromOptOutToken } from '@/lib/competitions/retail/messages';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const page = (title, body, status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex" /><title>${escapeHtml(title)}</title></head><body style="margin:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111827;"><main style="max-width:480px;margin:72px auto;padding:0 20px;"><p style="color:#047857;font-weight:700;margin:0 0 16px;">Ezana Finance</p><h1 style="font-size:20px;margin:0 0 12px;">${escapeHtml(title)}</h1>${body}</main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
const text = (t) =>
  `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0;">${escapeHtml(t)}</p>`;
const bad = () =>
  page(
    'This link is not valid',
    text(
      'It may have been cut off. Open it again from the email, or write to support@ezana.world.',
    ),
    400,
  );

export async function GET(request) {
  const token = new URL(request.url).searchParams.get('token') || '';
  if (!emailFromOptOutToken(token)) return bad();
  return page(
    'Stop competition invitations?',
    `${text('Hosts on Ezana will no longer be able to email you an invitation. Competitions you already joined are not affected.')}<form method="post" action="?token=${encodeURIComponent(token)}" style="margin-top:20px;"><button type="submit" style="background:#047857;color:#fff;border:0;border-radius:8px;padding:12px 20px;font-size:15px;font-weight:600;cursor:pointer;">Stop invitations</button></form>`,
  );
}

export async function POST(request) {
  const rl = await checkRateLimit(`competition-opt-out:${getClientIp(request)}`, { limit: 30 });
  if (!rl.success) return rateLimitResponse(rl);
  const email = emailFromOptOutToken(new URL(request.url).searchParams.get('token'));
  if (!email) return bad();
  const { error } = await getAdminClient()
    .from('email_suppressions')
    .upsert({ email, reason: 'unsubscribed' }, { onConflict: 'email', ignoreDuplicates: true });
  if (error) return page('That did not work', text('Try again in a moment.'), 503);
  return page('Done', text('You will not receive competition invitations any more.'));
}

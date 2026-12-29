import { NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { Resend } from 'resend';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { readChecks, runWatch } from '@/lib/security/watch';
import { senderAddress } from '@/lib/waitlist/invite';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/* Sentry always; a mailbox as well when SECURITY_ALERT_EMAIL is set. Kinds and counts only. */
const report = (a) =>
  Sentry.captureMessage(`security: ${a.text}`, {
    level: a.level,
    tags: { security_alert: a.kind },
    extra: { count: a.count, look: a.look },
    fingerprint: ['security-watch', a.kind],
  });

async function mail(alerts) {
  // email-category: transactional (always sent: an operational alert to the owner's own address)
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: senderAddress(),
    to: process.env.SECURITY_ALERT_EMAIL,
    subject: `Ezana security: ${alerts.length} to look at`,
    text: alerts
      .map(
        (a) => `${a.level === 'error' ? 'Now' : 'Today'}: ${a.count} ${a.text}. Look in: ${a.look}`,
      )
      .join('\n'),
  });
  if (error) throw new Error(error.name || 'mail');
}

async function run() {
  const out = await runWatch({
    admin: getAdminClient(),
    report,
    checks: readChecks,
    mail: process.env.SECURITY_ALERT_EMAIL && process.env.RESEND_API_KEY ? mail : null,
  });
  if (out.unanswered.length)
    console.error('[security-watch] no answer:', out.unanswered.join(', '));
  if (out.alerts.length) await Sentry.flush(2000);
  return NextResponse.json({ ok: true, ...out });
}

export const GET = cronRoute('security-watch', run, { ttlSeconds: 120 });

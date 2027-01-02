/**
 * Delivery reports from Resend, signed the Svix way. Pure.
 * https://docs.svix.com/receiving/verifying-payloads/how-manual
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_S = 5 * 60;

export function verifyWebhook({ body, id, timestamp, signature, secret, now = Date.now() }) {
  if (!body || !id || !timestamp || !signature || !secret) return false;
  const t = Number(timestamp);
  if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > TOLERANCE_S) return false;
  const key = Buffer.from(String(secret).replace(/^whsec_/, ''), 'base64');
  const want = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest();
  return String(signature)
    .split(' ')
    .some((part) => {
      const [version, sig] = part.split(',');
      if (version !== 'v1' || !sig) return false;
      const got = Buffer.from(sig, 'base64');
      return got.length === want.length && timingSafeEqual(got, want);
    });
}

/** What a report means for a message, or null when it changes nothing (opened, clicked, delayed). */
export const settledAs = (type) =>
  ({
    'email.delivered': 'delivered',
    'email.bounced': 'bounced',
    'email.complained': 'complained',
    'email.failed': 'failed',
  })[type] || null;

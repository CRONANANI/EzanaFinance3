/**
 * Email sign-in codes: the server half (Node runtime). Issues, emails and checks codes.
 *
 * Codes live in `public.auth_login_codes` (RLS on, no policies: service role only), hashed
 * with the user id and the server secret, never stored in clear. Ten minutes to use, five
 * tries per code, five codes per account per fifteen minutes. See login-otp.js for the gate.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import {
  LOGIN_OTP_LENGTH,
  LOGIN_OTP_MAX_ATTEMPTS,
  LOGIN_OTP_TTL_MIN,
  loginOtpSecret,
} from './login-otp.js';

const SEND_WINDOW_MIN = 15;
const SEND_MAX = 5;

export function hashLoginCode(userId, code, secret = loginOtpSecret()) {
  return createHash('sha256').update(`${userId}:${code}:${secret}`).digest('hex');
}

export function newLoginCode() {
  return String(randomInt(0, 10 ** LOGIN_OTP_LENGTH)).padStart(LOGIN_OTP_LENGTH, '0');
}

/** -> { ok:true, code } | { ok:false, status, error } ; the caller emails the code. */
export async function issueLoginCode(admin, userId, { ip = null, now = new Date() } = {}) {
  const since = new Date(now.getTime() - SEND_WINDOW_MIN * 60_000).toISOString();
  const { count, error: countErr } = await admin
    .from('auth_login_codes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if (countErr)
    return { ok: false, status: 503, error: 'Sign-in codes are not available right now.' };
  if ((count ?? 0) >= SEND_MAX)
    return {
      ok: false,
      status: 429,
      error: 'Too many codes requested. Wait a few minutes and try again.',
    };

  const code = newLoginCode();
  /* One live code at a time: older unused codes stop working. */
  await admin
    .from('auth_login_codes')
    .update({ consumed_at: now.toISOString() })
    .eq('user_id', userId)
    .is('consumed_at', null);
  /* Old codes, with the address they were asked from, are not kept. */
  await admin
    .from('auth_login_codes')
    .delete()
    .eq('user_id', userId)
    .lt('created_at', new Date(now.getTime() - 86_400_000).toISOString());
  const { error } = await admin.from('auth_login_codes').insert({
    user_id: userId,
    code_hash: hashLoginCode(userId, code),
    expires_at: new Date(now.getTime() + LOGIN_OTP_TTL_MIN * 60_000).toISOString(),
    ip,
  });
  if (error) return { ok: false, status: 503, error: 'Sign-in codes are not available right now.' };
  return { ok: true, code };
}

/** -> { ok:true } | { ok:false, status, error, retry? } */
export async function checkLoginCode(admin, userId, code, { now = new Date() } = {}) {
  const clean = String(code || '').replace(/\D/g, '');
  if (clean.length !== LOGIN_OTP_LENGTH)
    return { ok: false, status: 400, error: 'Enter the 6-digit code.' };
  const { data: row, error } = await admin
    .from('auth_login_codes')
    .select('id, code_hash, expires_at, attempts')
    .eq('user_id', userId)
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return { ok: false, status: 503, error: 'Sign-in codes are not available right now.' };
  if (!row || new Date(row.expires_at) < now)
    return { ok: false, status: 410, error: 'That code has expired. Request a new one.' };
  if ((row.attempts ?? 0) >= LOGIN_OTP_MAX_ATTEMPTS)
    return { ok: false, status: 429, error: 'Too many tries. Request a new code.' };

  const want = Buffer.from(row.code_hash, 'hex');
  const got = Buffer.from(hashLoginCode(userId, clean), 'hex');
  const match = want.length === got.length && timingSafeEqual(want, got);
  if (!match) {
    await admin
      .from('auth_login_codes')
      .update({ attempts: (row.attempts ?? 0) + 1 })
      .eq('id', row.id);
    const left = LOGIN_OTP_MAX_ATTEMPTS - (row.attempts ?? 0) - 1;
    return {
      ok: false,
      status: 401,
      error: left > 0 ? "That code didn't work. Try again." : 'Too many tries. Request a new code.',
      retry: left > 0,
    };
  }
  await admin.from('auth_login_codes').update({ consumed_at: now.toISOString() }).eq('id', row.id);
  await admin
    .from('profiles')
    .update({ login_otp_first_verified_at: now.toISOString() })
    .eq('id', userId)
    .is('login_otp_first_verified_at', null);
  return { ok: true };
}

/** The email. Plain, transactional, no tracking. */
export function loginCodeEmail(code, { siteUrl = 'https://ezana.world' } = {}) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  return {
    subject: `${spaced} is your Ezana sign-in code`,
    text: `Your Ezana sign-in code is ${spaced}. It expires in ${LOGIN_OTP_TTL_MIN} minutes. If you did not try to sign in, change your password at ${siteUrl}/auth/forgot-password.`,
    html: `<div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; color: #0f172a;">
  <p>Your Ezana sign-in code is:</p>
  <p style="margin: 24px 0; font-size: 32px; font-weight: 700; letter-spacing: 6px; font-family: 'Courier New', monospace;">${spaced}</p>
  <p>It expires in ${LOGIN_OTP_TTL_MIN} minutes. Never share it with anyone, including Ezana staff.</p>
  <p style="color: #64748b; font-size: 13px;">If you did not try to sign in, <a href="${siteUrl}/auth/forgot-password">change your password</a>.</p>
</div>`,
  };
}

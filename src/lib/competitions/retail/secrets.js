/**
 * Server-only secrets for hosted competitions: invite tokens (stored as
 * SHA-256 hashes only, same pattern as waitlist invites) and game passwords
 * (scrypt with a per-password salt, compared in constant time).
 */
import crypto from 'node:crypto';

export function newToken() {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function looksLikeToken(token) {
  return typeof token === 'string' && token.length >= 20 && token.length <= 100 && /^[A-Za-z0-9_-]+$/.test(token);
}

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

/** `scrypt$N$r$p$salt$hash`, all base64url. */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT.keylen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
  });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), hash.toString('base64url')].join('$');
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, N, r, p, saltB64, hashB64] = stored.split('$');
  const expected = Buffer.from(hashB64, 'base64url');
  let actual;
  try {
    actual = crypto.scryptSync(String(password), Buffer.from(saltB64, 'base64url'), expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
    });
  } catch {
    return false;
  }
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function siteOrigin() {
  return process.env.NEXT_PUBLIC_SITE_URL || 'https://ezana.world';
}

export function gameInviteUrl(slug, token) {
  return `${siteOrigin()}/c/${encodeURIComponent(slug)}?invite=${encodeURIComponent(token)}`;
}

export function partnerInviteUrl(token) {
  return `${siteOrigin()}/partner/join?invite=${encodeURIComponent(token)}`;
}

/** URL-safe slug from a name, with a short random suffix so it is unique. */
export function makeSlug(name) {
  const base = String(name || 'game')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 48)
    .replace(/^-+|-+$/g, '');
  return `${base || 'game'}-${crypto.randomBytes(3).toString('hex')}`;
}

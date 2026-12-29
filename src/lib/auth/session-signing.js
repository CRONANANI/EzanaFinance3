/**
 * Small tools for a value signed for one session: the Supabase session id, an HMAC and a comparison that
 * takes the same time either way. Web Crypto only, so the middleware can use them too.
 */

/**
 * The key that stands in until APP_CONTEXT_SECRET is set (src/lib/app-context/token.js). LOGIN_OTP_SECRET
 * is the name it has in deployments made while there was an emailed sign-in code; it signs nothing else now.
 */
export function sharedSigningSecret(env = process.env) {
  return env.LOGIN_OTP_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function b64urlDecode(s) {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const b = (s + pad).replace(/-/g, '+').replace(/_/g, '/');
  if (typeof atob === 'function') return atob(b);
  return Buffer.from(b, 'base64').toString('binary');
}

/** The Supabase session id inside an access token (no verification: Supabase did that). */
export function sessionIdFromAccessToken(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    const json = JSON.parse(b64urlDecode(part));
    return typeof json.session_id === 'string' ? json.session_id : null;
  } catch {
    return null;
  }
}

/** HMAC-SHA256 as hex. Also signs the application context (src/lib/app-context/token.js). */
export async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  let out = '';
  for (const b of sig) out += b.toString(16).padStart(2, '0');
  return out;
}

export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

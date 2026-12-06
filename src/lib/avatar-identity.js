/**
 * Avatar identity (Dec 6 2026): the pure rules behind the shared Avatar
 * (src/components/ds/Avatar.jsx). No React, no network, deterministic on the
 * server and the client, so hydration is stable and the rules are testable
 * (scripts/check-org-avatars.mjs).
 *
 *   initialsOf      "Mara Lindqvist" -> "ML", Unicode-aware, suffixes skipped
 *   toneOf          one of eight identity tones, stable for the same key
 *   agentPattern    an agent's mirrored 3x3 pixel mark, never fewer than five squares
 *   safeImage       only Ezana's own Supabase Storage pictures, never another host
 *   memberIdentity  a raw org member row (any of the org payload shapes) -> { key, name, src }
 *
 * Identity rules: the colour comes from a stable id, never from the name when an
 * id exists and never from a personal characteristic; member ids and user ids are
 * namespaced (m:, u:) and never treated as the same thing; a row from another
 * organization than the active one resolves to nothing.
 */

export const AVATAR_SIZES = [20, 24, 32, 40];
export const TONES = 8;

let segmenter;
/** Whole characters ("é", flags, joined emoji stay one), with Intl.Segmenter where it exists. */
function graphemes(text) {
  if (segmenter === undefined) {
    const S = typeof Intl !== 'undefined' ? Intl.Segmenter : undefined;
    segmenter = S ? new S(undefined, { granularity: 'grapheme' }) : null;
  }
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}
const LETTER = /[\p{L}\p{N}]/u;
/* "III", "Jr." and the like close a name but do not make an initial. */
const SUFFIX = /^(jr|sr|ii|iii|iv|vi|phd|md|esq|cfa)\.?$/i;

/**
 * Initials from the first and last word, each word's first letter or digit
 * (quotes and brackets in front skipped). Emoji never become initials (the
 * branding guide allows no emoji). "" when there is nothing to use.
 */
export function initialsOf(name) {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '';
  const firsts = words
    .filter((w, i, all) => !(i > 0 && i === all.length - 1 && SUFFIX.test(w)))
    .map((w) => graphemes(w).find((g) => LETTER.test(g)))
    .filter(Boolean);
  if (!firsts.length) return '';
  const pair = firsts.length > 1 ? firsts[0] + firsts[firsts.length - 1] : firsts[0];
  return pair.toLocaleUpperCase();
}

/** FNV-1a over UTF-16 code units: the same key gives the same number everywhere. */
export function hashKey(key) {
  let h = 0x811c9dc5;
  const s = String(key ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The identity tone (0 to 7) for a key, or null when there is no key. */
export function toneOf(key) {
  const k = String(key ?? '').trim();
  return k ? hashKey(k) % TONES : null;
}

/** An agent's own mirrored 3x3 mark from its id, at least five squares lit. */
export function agentPattern(id) {
  let h = hashKey(id || 'agent');
  for (let k = 0; k < 64; k += 1) {
    const bits = (h >>> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1;
      const b = (bits >> (r * 2 + 1)) & 1;
      return [a, b, a];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/**
 * A picture URL the avatar may load: https on Supabase Storage (the avatars
 * bucket and the organization branding uploads use it). Anything else is
 * dropped, so no arbitrary host or outside avatar provider is ever requested.
 */
export function safeImage(url) {
  const s = typeof url === 'string' ? url.trim() : '';
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:') return null;
    if (!/\.supabase\.(co|in)$/i.test(u.hostname)) return null;
    if (!u.pathname.startsWith('/storage/v1/object/')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/**
 * A member as the avatar needs it, from whichever shape the payload uses:
 * { key, name, src } or null.
 *   key   m:<member id> when there is one (the identity within the active
 *         organization), else u:<user id>; never a guess from the name
 *   name  the display name as given, or null (the avatar then shows a person icon)
 *   src   a safe profile picture, or null (initials)
 * opts.orgId: the active organization. A row that names another organization
 * resolves to null, so one council's member never appears in another's view.
 */
export function memberIdentity(raw, opts = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const rowOrg = str(raw.org_id) || str(raw.orgId);
  if (opts.orgId && rowOrg && rowOrg !== opts.orgId) return null;
  const memberId =
    str(raw.member_id) ||
    str(raw.memberId) ||
    str(raw.recipient_member_id) ||
    (raw.user_id !== undefined || raw.display_name !== undefined ? str(raw.id) : null);
  const userId = str(raw.user_id) || str(raw.userId) || str(raw.author_id);
  const name =
    str(raw.display_name) ||
    str(raw.name) ||
    str(raw.author_name) ||
    str(raw.sender_name) ||
    str(raw.full_name) ||
    null;
  const key = memberId ? `m:${memberId}` : userId ? `u:${userId}` : null;
  const src = safeImage(raw.avatar_url || raw.avatarUrl || raw.photo_url);
  return key || name ? { key, name, src } : null;
}

/** An organization (council, workspace, team) as the avatar needs it. */
export function orgIdentity(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = str(raw.id) || str(raw.org_id) || str(raw.orgId);
  const name = str(raw.university_name) || str(raw.name) || str(raw.label) || null;
  return id || name
    ? { key: id ? `o:${id}` : null, name, src: safeImage(raw.logo_url || raw.logoUrl) }
    : null;
}

/** The +N of a group, and the words a screen reader hears for the whole group. */
export function groupSummary({ shown = 0, total = 0, names = [], noun = 'member' } = {}) {
  const all = Math.max(shown, Math.floor(Number.isFinite(total) ? total : 0));
  const more = Math.max(0, all - shown);
  const plural = all === 1 ? noun : `${noun}s`;
  const listed = names.filter(Boolean);
  const label =
    all === 0
      ? `No ${noun}s`
      : listed.length
        ? `${all} ${plural}: ${listed.join(', ')}${more > 0 ? ` and ${more} more` : ''}`
        : `${all} ${plural}`;
  return { all, more, moreText: more > 99 ? '99+' : more > 0 ? `+${more}` : '', label };
}

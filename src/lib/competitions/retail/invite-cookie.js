/**
 * Keeps an invitation out of the address bar. Pure, used by the middleware (edge).
 *
 * A link such as /c/<slug>?invite=<token> is answered with a redirect to the same
 * page without the token, which moves into a cookie no script can read. So the
 * token never reaches a page, an analytics tag, a referrer or a screenshot, and it
 * is still there after signing up, signing in, confirming an email or a reload.
 *
 * Opening a link only stores it. Nothing is used up until someone registers, so
 * link previews and mail scanners change nothing.
 */
const GAME = /^\/c\/([a-z0-9-]{1,80})\/?$/;
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

export const PARTNER_INVITE_COOKIE = 'ez_partner_invite';
export const gameInviteCookie = (slug) => `ez_invite_${slug}`;
const WEEK = 7 * 86400;

/** For a request with an invitation in its address: { to, name, value }, else null. */
export function inviteHandoff(pathname, searchParams) {
  const partner = pathname === '/partner/join';
  const slug = partner ? null : GAME.exec(pathname)?.[1];
  if (!slug && !partner) return null;
  const token = searchParams.get('invite') ?? (partner ? searchParams.get('token') : null);
  if (token === null) return null;
  return {
    to: partner ? '/partner/join' : `/c/${slug}`,
    name: partner ? PARTNER_INVITE_COOKIE : gameInviteCookie(slug),
    /* A broken token is stored as such, so the page can say that the link is damaged. */
    value: TOKEN.test(token) ? token : 'damaged',
  };
}

export const inviteCookieOptions = (secure) => ({
  httpOnly: true,
  secure,
  sameSite: 'lax',
  path: '/',
  maxAge: WEEK,
});

/** The invitation this browser holds for a competition. */
export function inviteFromRequest(request, slug) {
  return request.cookies?.get?.(gameInviteCookie(slug))?.value || null;
}

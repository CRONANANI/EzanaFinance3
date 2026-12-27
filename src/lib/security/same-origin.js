/**
 * Whether a state-changing request came from Ezana's own pages. SameSite cookies already stop
 * most cross-site posts; this stops the rest. A request with no browser headers (a script or an
 * app with its own token) is not a cross-site browser request.
 */
export function isCrossSite(request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return false;
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site') return true;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    return new URL(origin).host !== (host || new URL(request.url).host);
  } catch {
    return true;
  }
}

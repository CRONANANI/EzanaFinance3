'use client';

/**
 * Choosing the active application context from the browser. The server decides and signs it
 * (POST /api/app-context); the browser only asks, then loads the new environment from scratch
 * so nothing held in memory for the last one is reused.
 */
import { landingFor, switchHref } from './core';
import { leavePage } from './page';

const CHANNEL = 'ezana.app-context';
/* A message also reaches listeners in the tab that sent it, and a reload there would cancel the
   navigation the choice is about to make. */
const TAB = `${Date.now()}-${Math.random()}`;
/* What this tab remembers about the environment it was in. Nothing here is a permission. */
const PER_CONTEXT = ['previous-route', 'ezana.trial-verdict.v1', 'ezana.notifications.view'];

/** @returns {Promise<{ ok: boolean, status: number, data: object }>} */
export async function chooseContext(context, { organizationId, accessToken, stay = false } = {}) {
  try {
    const res = await fetch('/api/app-context', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ context, ...(organizationId ? { organizationId } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      /* `stay`: the same version for a renewed session; the page is not leaving. */
      if (!stay) leavePage();
      forgetEnvironment();
      announceContext(context, organizationId);
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: 'Could not reach Ezana. Please try again.' } };
  }
}

/** Switch and open the environment, or the place to choose an organization first. */
export async function switchTo(context, { organizationId, next } = {}) {
  const r = await chooseContext(context, { organizationId });
  if (r.ok) window.location.assign(landingFor(context, next));
  else if (r.data?.code === 'choose_organization') window.location.assign(switchHref('org', next));
  return r;
}

export function forgetEnvironment() {
  try {
    PER_CONTEXT.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
}

/** Tell the other tabs. With an organization id, tabs on another council reload too. */
export function announceContext(context, organizationId = null) {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.postMessage({ context, organizationId, tab: TAB });
    c.close();
  } catch {
    /* no BroadcastChannel: the other tab checks when it is next focused */
  }
}

/** All tabs share one environment. Calls back when another tab changed it. */
export function onContextChange(cb) {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (e) => {
      if (e.data && e.data.tab !== TAB) cb(e.data);
    };
    return () => c.close();
  } catch {
    return () => {};
  }
}

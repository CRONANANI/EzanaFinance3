'use client';

/**
 * The council workspace preferences in the browser: one small store that the sidebar and every
 * KPI strip read, so a change shows at once and holds on the next page.
 *
 * The first paint uses what the server read from the cookie (OrgWorkspaceContext, set by
 * TeamHubShell). After that the store wins, because a layout kept by the router can hold an
 * older copy. Changing a preference fetches nothing.
 */
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import {
  DEFAULT_WORKSPACE,
  WORKSPACE_COOKIE,
  WORKSPACE_MAX_AGE,
  encodeWorkspace,
  kpisByDefault,
  kpisShown,
  withKpis,
  withKpisEverywhere,
  withNav,
  workspaceFromCookies,
} from '@/lib/org-workspace/prefs';

export const OrgWorkspaceContext = createContext(DEFAULT_WORKSPACE);

let current = null;
const listeners = new Set();

function getSnapshot() {
  if (!current) {
    try {
      current = workspaceFromCookies(document.cookie);
    } catch {
      current = DEFAULT_WORKSPACE;
    }
  }
  return current;
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function commit(next) {
  current = next;
  try {
    const secure = window.location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${WORKSPACE_COOKIE}=${encodeWorkspace(next)}; path=/; max-age=${WORKSPACE_MAX_AGE}; samesite=lax${secure}`;
  } catch {
    /* The choice still holds for this visit. */
  }
  listeners.forEach((fn) => fn());
}

function useWorkspace() {
  const initial = useContext(OrgWorkspaceContext);
  return useSyncExternalStore(subscribe, getSnapshot, () => initial);
}

/** ['expanded' | 'compact' | 'hidden', setter] */
export function useOrgNavState() {
  const { nav } = useWorkspace();
  const set = useCallback((next) => commit(withNav(getSnapshot(), next)), []);
  return [nav, set];
}

/** [are this page's figures shown, setter] */
export function useKpisShown(page) {
  const shown = kpisShown(useWorkspace(), page);
  const set = useCallback((next) => commit(withKpis(getSnapshot(), page, next)), [page]);
  return [shown, set];
}

/** [do figures start shown on every page, setter] */
export function useKpisEverywhere() {
  const shown = kpisByDefault(useWorkspace());
  const set = useCallback((next) => commit(withKpisEverywhere(getSnapshot(), next)), []);
  return [shown, set];
}

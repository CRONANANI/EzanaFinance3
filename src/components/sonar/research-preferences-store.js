'use client';

/**
 * The reader's research preferences, kept on this device (lib/sonar/research-preferences.js). Every read is
 * checked, so an old or edited value falls back to its default.
 */
import { useSyncExternalStore } from 'react';
import {
  DEFAULT_PREFERENCES,
  PREFERENCES_KEY as KEY,
  cleanPreferences,
  isDefaultPreferences,
} from '@/lib/sonar/research-preferences';

const subs = new Set();
let current = null;

export function readPreferences() {
  if (current) return current;
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    current = cleanPreferences(JSON.parse(window.localStorage.getItem(KEY) || '{}'));
  } catch {
    current = cleanPreferences({});
  }
  return current;
}
export function setPreferences(next) {
  current = cleanPreferences(next);
  try {
    if (isDefaultPreferences(current)) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* private mode: the choice still holds for this page */
  }
  subs.forEach((fn) => fn());
}
const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
/** [preferences, setPreferences] */
export function useResearchPreferences() {
  return [
    useSyncExternalStore(subscribe, readPreferences, () => DEFAULT_PREFERENCES),
    setPreferences,
  ];
}

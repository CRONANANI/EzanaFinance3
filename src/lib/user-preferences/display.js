/**
 * Small display choices a member makes on a page (which figures a row shows, for example), kept
 * with the account in `profiles.user_settings.display[key]`, the same record Settings saves. The
 * browser keeps a copy so the page opens on the choice at once, and so a guest's choice holds.
 * Never for anything that decides access.
 */
import { supabase } from '@/lib/supabase-browser';

const localKey = (key) => `ezana.display.${key}`;

async function readSettings() {
  const { data } = await supabase.auth.getUser();
  if (!data?.user) return null;
  const { data: row, error } = await supabase
    .from('profiles')
    .select('user_settings')
    .eq('id', data.user.id)
    .maybeSingle();
  if (error || !row) return null;
  return { id: data.user.id, settings: row.user_settings || {} };
}

export function readLocalChoice(key) {
  try {
    return JSON.parse(window.localStorage.getItem(localKey(key)) || 'null');
  } catch {
    return null;
  }
}

function writeLocalChoice(key, value) {
  try {
    window.localStorage.setItem(localKey(key), JSON.stringify(value));
  } catch {
    /* storage unavailable: the account copy stands */
  }
}

/** The choice kept with the account, or null for a guest, no choice, or a failed read. */
export async function readAccountChoice(key) {
  try {
    const value = (await readSettings())?.settings.display?.[key] ?? null;
    if (value !== null) writeLocalChoice(key, value);
    return value;
  } catch {
    return null;
  }
}

export async function saveChoice(key, value) {
  writeLocalChoice(key, value);
  try {
    const own = await readSettings();
    if (!own) return;
    const settings = {
      ...own.settings,
      display: { ...(own.settings.display || {}), [key]: value },
    };
    await supabase.from('profiles').update({ user_settings: settings }).eq('id', own.id);
  } catch {
    /* the browser copy stands */
  }
}

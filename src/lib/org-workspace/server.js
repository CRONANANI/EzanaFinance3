import 'server-only';
import { cookies } from 'next/headers';
import { WORKSPACE_COOKIE, decodeWorkspace } from './prefs';

/** The reader's workspace preference, for the first paint. Display only. */
export function readWorkspace() {
  try {
    return decodeWorkspace(cookies().get(WORKSPACE_COOKIE)?.value);
  } catch {
    return decodeWorkspace('');
  }
}

/**
 * The version this page was drawn in, for requests it makes later. Set by AppContextProvider
 * from the server's own value; null where the server gave none (a sign-in page, a public one),
 * and then nothing is sent. Browser only; it is a label, not a permission.
 */
import { PAGE_CONTEXT_HEADER, isContext } from './core';

let drawnIn = null;
let onStale = null;
let leaving = false;

export function setPageContext(context, reload = null) {
  drawnIn = isContext(context) ? context : null;
  if (reload) onStale = reload;
}

/** `init` with the page's version added, for a request to this site's own API. */
export function withPageContext(input, init) {
  if (!drawnIn || leaving || (typeof input !== 'string' && !(input instanceof URL))) return init;
  const headers = new Headers(init?.headers || {});
  headers.set(PAGE_CONTEXT_HEADER, drawnIn);
  return { ...init, headers };
}

/** This tab chose another version and is about to load it: its last requests are not stale. */
export const leavePage = () => {
  leaving = true;
};

/** The server said this page belongs to another version. */
export const pageIsStale = () => !leaving && onStale?.();

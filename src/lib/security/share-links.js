/**
 * A share link is a key: whoever has it can read the page, and a demo link opens an account. So
 * the key never goes to logs, error reports or page statistics. (The host's own request log
 * records every address as it arrives; it is private to the owner's account, and links end after
 * 90 days, demo links after 30.)
 */
const LINK = /(\/(?:sonar\/shared|demo\/open)\/)[^/?#\s"'\\]+/g;

export const withoutShareToken = (text) =>
  typeof text === 'string' ? text.replace(LINK, '$1[link]') : text;

/** The same for a whole error report or trace, whatever field the address is in. */
export function reportWithoutShareTokens(event) {
  try {
    const s = JSON.stringify(event);
    return /\/sonar\/shared\/|\/demo\/open\//.test(s) ? JSON.parse(withoutShareToken(s)) : event;
  } catch {
    return event;
  }
}

/** For Sentry.init: errors, page traces and structured logs. */
export const SENTRY_WITHOUT_TOKENS = {
  beforeSend: reportWithoutShareTokens,
  beforeSendTransaction: reportWithoutShareTokens,
  beforeSendLog: reportWithoutShareTokens,
  beforeBreadcrumb: reportWithoutShareTokens,
};

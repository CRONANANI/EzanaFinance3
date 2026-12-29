/**
 * Text without its markup, in one pass over the input. Pure.
 * A pattern such as /<[^>]+>/ leaves a new tag behind when one is hidden inside another
 * ("<scr<b>ipt>"); this never does. A "<" that starts no tag ("P/E < 20") stays. The text is still not safe as
 * HTML: escape it when it is shown as HTML.
 */
const WITH_CONTENT = ['script', 'style', 'iframe', 'object', 'noscript'];

/** @param {string} gap what stands where a tag was: ' ' keeps words apart */
export function withoutTags(html, gap = ' ') {
  const s = String(html ?? '');
  const low = s.toLowerCase();
  let out = '';
  let at = 0;
  while (at < s.length) {
    const open = s.indexOf('<', at);
    if (open < 0) break;
    if (!/[a-z/!?]/.test(low[open + 1] || '')) {
      out += s.slice(at, open + 1);
      at = open + 1;
      continue;
    }
    const close = s.indexOf('>', open);
    if (close < 0) break;
    out += s.slice(at, open);
    /* What stood before a tag and what stood after it must not become a new tag. */
    out += gap || (out.endsWith('<') ? ' ' : '');
    at = close + 1;
    const name = /^[a-z]+/.exec(low.slice(open + 1, open + 12))?.[0];
    if (!WITH_CONTENT.includes(name) || s[close - 1] === '/') continue;
    /* Its content goes too, up to its own end tag. Without one, everything after it goes. */
    const end = low.indexOf(`</${name}`, at);
    const endClose = end < 0 ? -1 : s.indexOf('>', end);
    if (endClose < 0) return out;
    at = endClose + 1;
  }
  return out + s.slice(at);
}

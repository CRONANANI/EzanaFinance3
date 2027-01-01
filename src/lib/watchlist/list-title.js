/**
 * How a watchlist's name is shown, everywhere (Jan 1 2027): every word starts with a capital.
 * "AI leaders" reads "AI Leaders". The rest of a word is left as the member typed it, so "S&P",
 * "NVDA" and "iShares" keep their own capitals.
 */
export function listTitle(label) {
  return String(label ?? '')
    .trim()
    .replace(/\S+/g, (word) =>
      /^\p{Ll}+\p{Lu}/u.test(word) ? word : word.replace(/\p{L}/u, (c) => c.toLocaleUpperCase()),
    );
}

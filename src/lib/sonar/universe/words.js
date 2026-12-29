/** Short names and lists for the group studies. Pure. */
export const some = (xs, n = 6) =>
  xs.length <= n ? xs.join(', ') : `${xs.slice(0, n).join(', ')} and ${xs.length - n} more`;
export const oneSentence = (s, n = 190) => {
  const t = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  return t.length <= n ? t : `${t.slice(0, t.lastIndexOf(' ', n - 1))}…`;
};
/** Who is in a shared dependency, with each company's own share where one is on record. */
export const dependencyText = (f) =>
  f.companies.some((c) => c.scale != null)
    ? `commitments against a year’s revenue: ${some(
        [...f.companies]
          .sort((a, b) => b.scale - a.scale)
          .map((c) => `${c.ticker} ${(c.scale * 100).toFixed(1)}%`),
        5,
      )}`
    : reportedText(f);
const reportedText = (f) =>
  f.companies.some((c) => c.share != null)
    ? some(
        [...f.companies]
          .sort((a, b) => b.share - a.share)
          .map((c) => `${c.ticker} ${(c.share * 100).toFixed(1)}% of revenue`),
        5,
      )
    : some(
        f.companies.map((c) => c.ticker),
        8,
      );

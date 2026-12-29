/**
 * The share of revenue a company says it earns from the US government, read from its own 10-K or 10-Q by
 * pattern (Phase VI, Dec 28 2026). No model reads anything.
 *
 * One sentence has to hold all of it: the government as the customer, a percentage, and "of" a revenue
 * word. Contract obligations, backlog and receivables are other things and are left out, and nothing is
 * worked out from them. A sentence in an unusual shape is not read, and never guessed.
 *
 * Stored as customer_concentration, with the sentence word for word. Pure. Tested in
 * scripts/check-sonar-scenario.mjs.
 */
const WHO =
  /\b(?:the )?(?:U\.?\s?S\.?|United States|federal) (?:federal )?government\b(?: agencies| customers)?|\b(?:the )?(?:U\.?\s?S\.? )?Department of (?:Defense|War)\b|\bDoD\b/i;
const SHARE =
  /(\d{1,3}(?:\.\d+)?)\s?(?:%|percent)(?:(?:,| and| or)? (?:and )?\d{1,3}(?:\.\d+)?\s?(?:%|percent)){0,2},? of (?:our |its |the company['’]s |consolidated |total |the )*(?:\$[\d.,]+ (?:billion|million) (?:in|of) )?(?:(?:net|total) )?(?:revenues?|sales)\b|\b(?:net )?(?:revenues?|sales)\b[^.;]{0,140}?\b(?:represent\w*|account\w* for|compris\w*|were|was) (?:approximately |about |nearly |over )?(\d{1,3}(?:\.\d+)?)\s?(?:%|percent) of (?:our |its |consolidated |total )*(?:net )?(?:revenues?|sales)\b/i;
const NOT_IT =
  /\b(?:receivables?|backlog|obligations?|orders|not|less than|no (?:single|one)|foreign|non-U\.?S|state and local|state governments?|if|could|would|segment['’]?s?)\b/i;
export const GOVERNMENT_REVENUE_KIND = 'government_revenue';

/* Large federal contractors, read for this sentence only. Extended by SONAR_GOV_REVENUE_TICKERS. */
export const GOVERNMENT_CONTRACTORS =
  'LMT RTX GD NOC BA LHX HII LDOS SAIC CACI BAH PLTR KTOS TXT AVAV HWM GE HON PSN KBR FLR J ACM ICFI MMS VVX BWXT CW TDG TDY MRCY DRS OSK CDW AMTM MCK'.split(
    ' ',
  );

const sentences = (text) =>
  String(text || '')
    .replace(/\bU\.\s?S\.(?=\s)/g, 'U§S§')
    .split(/(?<=[.!?])\s+(?=[A-Z(“"])|\n+/)
    .map((s) => s.replace(/U§S§/g, 'U.S.').trim());

/** @returns {Array<{ quote: string, party: string, share: number, text: string }>} one a company, at most 3 */
export function governmentRevenue(text) {
  const out = [];
  for (const s of sentences(text)) {
    if (s.length < 40 || s.length > 700) continue;
    const who = s.match(WHO);
    const m = who && s.match(SHARE);
    if (!m || NOT_IT.test(s)) continue;
    const share = Number(m[1] ?? m[2]);
    if (!(share > 0 && share <= 100)) continue;
    if (out.some((x) => x.quote === s)) continue;
    out.push({
      quote: s,
      party: who[0].replace(/^the /i, 'the '),
      share: share / 100,
      of: (m[0].match(/(?:net )?(?:revenues?|sales)\b/gi) || ['revenue']).at(-1).toLowerCase(),
      text: `${m[1] ?? m[2]}${/%/.test(m[0]) ? '%' : ' percent'}`,
    });
    if (out.length === 3) break;
  }
  return out;
}

export function governmentTickers(env = process.env) {
  const more = String(env.SONAR_GOV_REVENUE_TICKERS || '')
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set([...GOVERNMENT_CONTRACTORS, ...more])];
}

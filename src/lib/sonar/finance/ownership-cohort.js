/**
 * Institutional ownership compared through the same managers (Phase V-B, Dec 28 2026).
 *
 * Adding up reported shares in two quarters mixes two things: managers that bought or sold, and
 * managers that are in one quarter's data and not in the other's. On production, Microsoft's reported
 * shares rose 5% from June to September 2026 while the managers present in both quarters held 4%
 * fewer. So four things are kept apart:
 *
 *   reported   shares and value from everyone who filed, quarter by quarter
 *   matched    the same managers in both quarters. The only one that can show a change in holdings
 *   coverage   how many managers filed, and how much of the holding the matched ones cover
 *   price      how much of the change in value is the share price alone
 *
 * Amended filings are replaced and added to upstream (sec_13f_effective_filings). Options and bonds are
 * left out there (share type SH, no put or call). Several share classes are never added together.
 * It describes holdings on the last day of a quarter, filed up to 45 days later, and never trading.
 *
 * Pure. Tested in scripts/check-sonar-methods.mjs.
 */
export const COHORT_VERSION = 'ownership-cohort-v1';

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const growth = (now, before) => (before > 0 && now != null ? now / before - 1 : null);
const near = (a, b, by) => Math.abs(a / b - 1) <= by;
const SPLITS = [2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 50, 1.5];

/**
 * A split between the two quarter ends, seen in the holdings' own price a share and confirmed by the
 * company's share count. One sign alone is not enough to restate anybody's shares.
 * @returns {null | { factor: number, confirmed: boolean }}
 */
export function splitBetween({ priceNow, pricePrior, outstandingNow, outstandingPrior }) {
  const p = num(pricePrior) && num(priceNow) ? pricePrior / priceNow : null;
  const o = num(outstandingNow) && num(outstandingPrior) ? outstandingNow / outstandingPrior : null;
  for (const f of [...SPLITS, ...SPLITS.map((x) => 1 / x)]) {
    const byPrice = p != null && near(p, f, 0.25) && Math.abs(Math.log(p)) > 0.35;
    const byCount = o != null && near(o, f, 0.08) && Math.abs(Math.log(o)) > 0.35;
    if (byCount && (byPrice || p == null)) return { factor: f, confirmed: true };
    if (byPrice && o == null && f !== 1.5 && f !== 1 / 1.5) return { factor: f, confirmed: false };
  }
  return null;
}

/**
 * @param {{ now: object, prior: object|null, period: string, priorPeriod: string|null, filers, filersPrior,
 *   matchedFilers, outstandingNow?, outstandingPrior?, cusipPrior?, otherClasses?: number }} q
 *   now, prior  rows of sonar_13f_ownership for the security: `now` with the comparison, `prior` alone
 */
export function cohortOf(q) {
  const { now, prior, period, priorPeriod } = q;
  if (!now || !num(now.shares)) return null;
  const base = {
    version: COHORT_VERSION,
    period,
    priorPeriod: priorPeriod || null,
    holders: num(now.managers),
    shares: num(now.shares),
    value: num(now.value_usd),
    otherClasses: q.otherClasses || 0,
  };
  const only = (status, why) => ({ ...base, status, why });
  if (!priorPeriod || !prior || !num(prior.shares))
    return only('one_quarter', 'only one quarter of filings is available');
  if (q.cusipPrior && q.cusipPrior !== now.cusip)
    return only('changed_security', 'the security’s identifier changed between the quarters');
  const before = num(now.shares_prior_cmp);
  const after = num(now.shares_now_cmp);
  if (!before || after == null || !num(q.matchedFilers))
    return only('no_match', 'no manager reported it in both quarters');
  const priceNow = base.value > 0 ? base.value / base.shares : null;
  const pricePrior = num(prior.value_usd) > 0 ? prior.value_usd / prior.shares : null;
  const split = splitBetween({
    priceNow,
    pricePrior,
    outstandingNow: q.outstandingNow,
    outstandingPrior: q.outstandingPrior,
  });
  if (split && !split.confirmed)
    return only(
      'possible_split',
      'a stock split may fall between the quarters and is not confirmed',
    );
  const f = split?.factor || 1;
  const reportedPrior = num(prior.shares) * f;
  const priceChange = growth(priceNow, pricePrior ? pricePrior / f : null);
  const covered = after / base.shares;
  return {
    ...base,
    status: 'matched',
    split,
    reported: {
      shares: growth(base.shares, reportedPrior),
      value: growth(base.value, num(prior.value_usd)),
    },
    matched: {
      managers: num(q.matchedFilers),
      holdersNow: num(now.comparable_now),
      holdersPrior: num(now.comparable_prior),
      opened: num(now.new_managers),
      closed: num(now.exited_managers),
      sharesNow: after,
      sharesPrior: before * f,
      change: growth(after, before * f),
    },
    coverage: {
      filers: num(q.filers),
      filersPrior: num(q.filersPrior),
      /* In the first quarter and not in the second: late, below the threshold or gone. Not a sale. */
      notRefiled: Math.max(0, num(q.filersPrior) - num(q.matchedFilers)) || 0,
      /* The matched managers' part of all reported shares now. */
      share: covered,
    },
    priceChange,
  };
}

/** The dated sentences for the writer. */
export function cohortText(c, name) {
  if (!c) return null;
  const n = (v) => Math.round(v).toLocaleString('en-US');
  const s = (v) => `${v >= 0 ? 'up' : 'down'} ${(Math.abs(v) * 100).toFixed(1)}%`;
  if (c.status !== 'matched')
    return `Institutional managers reported ${n(c.shares)} shares of ${name} for the quarter ended ${c.period}. No change is stated, because ${c.why}.`;
  const m = c.matched;
  const wide = Math.sign(c.reported.shares) !== Math.sign(m.change) && Math.abs(m.change) > 0.005;
  return [
    `The ${n(m.managers)} managers that filed for both ${c.priorPeriod} and ${c.period} held ${n(m.sharesPrior)} shares of ${name} and then ${n(m.sharesNow)}, ${s(m.change)}: ${n(m.opened)} opened a position and ${n(m.closed)} closed one.`,
    `All reported shares were ${s(c.reported.shares)}${wide ? ', the other way, because different managers are in the two quarters' : ''}. ${n(c.coverage.notRefiled)} managers in the first quarter are not in the second, which is not a sale.`,
    c.priceChange != null
      ? `The value reported was ${s(c.reported.value)}, and the price of the shares ${s(c.priceChange)}.`
      : null,
    c.split ? `Shares before the split are restated by ${c.split.factor}.` : null,
    'These are positions at quarter ends, filed up to 45 days later, and not current trading.',
  ]
    .filter(Boolean)
    .join(' ');
}

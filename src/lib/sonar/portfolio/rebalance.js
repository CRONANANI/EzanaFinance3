/**
 * Rebalancing and shock arithmetic (Dec 27 2026). Pure and client-safe: the widget's scenario
 * builder and the server use the same functions. Nothing here places a trade.
 *
 * Weights are of TODAY'S INVESTED VALUE (the page's basis), and that denominator stays fixed,
 * so money moved to cash shows as a cash row instead of silently inflating every other weight.
 * Limits apply in order: named targets, an even shift, the single-position limit, then sector limits measured
 * AFTER the first two, so a cut that already lowered a sector is never counted twice.
 */
const EPS = 1e-9;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const rd = (x, d = 6) => Number(x.toFixed(d));

/**
 * @param {{ holdings: {ticker, sector, weight, value?}[], cash?: number (share of invested) }} book
 * @param {{ targets?: Record<string, number>, maxPosition?: number|null,
 *   shift?: number (share of every uncapped holding sold),
 *   sectorCaps?: Record<string, number>, keep?: string[],
 *   to?: 'cash'|'holdings'|{ticker,label,share}[] }} rules
 */
export function rebalance(book, rules = {}) {
  const {
    targets = {},
    shift = 0,
    maxPosition = null,
    sectorCaps = {},
    keep = [],
    to = 'cash',
  } = rules;
  const rows = book.holdings.map((h) => ({ ...h, current: h.weight, proposed: h.weight }));
  const kept = new Set(keep);
  const warnings = [];
  const problems = [];
  for (const [t, w] of Object.entries(targets)) {
    const row = rows.find((x) => x.ticker === t);
    if (!row) problems.push(`${t} is not a holding.`);
    else if (!(w >= 0 && w <= 1)) problems.push(`${t} needs a weight between 0% and 100%.`);
    else row.proposed = w;
  }
  if (maxPosition != null && !(maxPosition > 0 && maxPosition <= 1))
    problems.push('The position limit must be between 0% and 100%.');
  if (!(shift >= 0 && shift < 1)) problems.push('The share to move must be between 0% and 100%.');
  if (problems.length) return { ok: false, problems };
  if (shift > 0)
    for (const x of rows)
      if (targets[x.ticker] == null && !kept.has(x.ticker)) x.proposed = x.current * (1 - shift);

  if (maxPosition != null)
    for (const x of rows)
      if (x.proposed > maxPosition + EPS) {
        if (kept.has(x.ticker)) warnings.push(`${x.ticker} is kept above the position limit.`);
        else x.proposed = maxPosition;
      }
  for (const [sector, cap] of Object.entries(sectorCaps)) {
    const all = rows.filter((x) => x.sector === sector);
    const now = sum(all.map((x) => x.proposed));
    if (now <= cap + EPS) continue;
    const free = all.filter((x) => !kept.has(x.ticker) && targets[x.ticker] == null);
    const fixed = now - sum(free.map((x) => x.proposed));
    const room = Math.max(0, cap - fixed);
    const base = sum(free.map((x) => x.proposed));
    if (fixed > cap + EPS || !free.length)
      warnings.push(
        `${sector} cannot reach ${Math.round(cap * 100)}% with the positions you kept.`,
      );
    for (const x of free) x.proposed = base > 0 ? (x.proposed * room) / base : 0;
  }

  let freed = sum(rows.map((x) => x.current - x.proposed));
  const added = [];
  if (freed < -EPS) {
    const have = book.cash || 0;
    if (-freed > have + EPS)
      return { ok: false, problems: ['These targets need more cash than the account holds.'] };
  } else if (freed > EPS && Array.isArray(to) && to.length) {
    const share = sum(to.map((c) => c.share));
    for (const c of to)
      added.push({
        ticker: c.ticker,
        label: c.label,
        sector: c.sector || null,
        current: 0,
        proposed: (freed * c.share) / share,
      });
    freed = 0;
  } else if (freed > EPS && to === 'holdings') {
    /* Water-fill the uncut holdings, never past a limit; what does not fit stays in cash. */
    for (let k = 0; k < 50 && freed > EPS; k += 1) {
      const open = rows
        .map((x) => {
          if (x.proposed < x.current - EPS || targets[x.ticker] != null) return null;
          const pos = maxPosition != null ? maxPosition - x.proposed : Infinity;
          const cap = sectorCaps[x.sector];
          const sec =
            cap != null
              ? cap - sum(rows.filter((y) => y.sector === x.sector).map((y) => y.proposed))
              : Infinity;
          const room = Math.min(pos, sec);
          return room > EPS && x.proposed > 0 ? { x, room } : null;
        })
        .filter(Boolean);
      if (!open.length) break;
      const base = sum(open.map((o) => o.x.proposed));
      const step = Math.min(1, ...open.map((o) => o.room / ((freed * o.x.proposed) / base)));
      const pass = freed * step;
      for (const o of open) o.x.proposed += (pass * o.x.proposed) / base;
      freed -= pass;
    }
    if (freed > EPS)
      warnings.push(
        'Part of the freed money does not fit under these limits, so it stays in cash.',
      );
  }

  const all = [...rows, ...added];
  const change = (x) => x.proposed - x.current;
  const bySector = new Map();
  for (const x of all) {
    const k = x.sector || 'Unclassified';
    const g = bySector.get(k) || { sector: k, current: 0, proposed: 0 };
    g.current += x.current;
    g.proposed += x.proposed;
    bySector.set(k, g);
  }
  const eff = (key) => {
    const t = sum(all.map((x) => x[key]));
    return t > 0 ? rd(1 / sum(all.map((x) => (x[key] / t) ** 2)), 2) : null;
  };
  const cashChange = -sum(all.map(change));
  /* Everything still adds up, to rounding. */
  const total = sum(all.map((x) => x.proposed)) + (book.cash || 0) + cashChange;
  const expected = sum(all.map((x) => x.current)) + (book.cash || 0);
  return {
    ok: Math.abs(total - expected) < 1e-6,
    problems: [],
    warnings,
    rows: all
      .map((x) => ({
        ticker: x.ticker,
        label: x.label || null,
        sector: x.sector || null,
        current: rd(x.current),
        proposed: rd(x.proposed),
        change: rd(change(x)),
      }))
      .sort((a, b) => b.current - a.current || b.proposed - a.proposed),
    sectors: [...bySector.values()]
      .map((g) => ({ ...g, current: rd(g.current), proposed: rd(g.proposed) }))
      .sort((a, b) => b.current - a.current),
    cash: {
      current: rd(book.cash || 0),
      change: rd(cashChange),
      proposed: rd((book.cash || 0) + cashChange),
    },
    /* One-way: what is sold, as a share of invested value. */
    turnover: rd(sum(all.map((x) => Math.max(0, -change(x))))),
    effective: { current: eff('current'), proposed: eff('proposed') },
    largest: {
      current: rd(Math.max(...all.map((x) => x.current))),
      proposed: rd(Math.max(...all.map((x) => x.proposed))),
    },
  };
}

/** Historical volatility of a set of weights from an annualized covariance matrix, as a share
 *  of the whole account (cash adds none). Null if any weight is outside the matrix. */
export function modelledVolatility(weights, matrix, cashShare = 0) {
  if (!matrix?.tickers) return null;
  const idx = new Map(matrix.tickers.map((t, i) => [t, i]));
  const w = Object.entries(weights).filter(([, x]) => x > EPS);
  if (!w.length || w.some(([t]) => !idx.has(t))) return null;
  const total = sum(w.map(([, x]) => x)) + Math.max(0, cashShare);
  let v = 0;
  for (const [a, x] of w)
    for (const [b, y] of w) v += (x / total) * (y / total) * matrix.cov[idx.get(a)][idx.get(b)];
  return v >= 0 ? Math.sqrt(v) : null;
}

/**
 * A shock, by arithmetic. kind 'sector': the sector's holdings fall by `size` and everything
 * else is ASSUMED unchanged. kind 'market': each holding falls by its past beta times `size`;
 * holdings without a beta are left out and named. Loss is a share of the whole account.
 */
export function shock({ holdings, cash = 0, kind, sector = null, size, betas = {} }) {
  const total = sum(holdings.map((h) => h.weight)) + cash;
  const missing = [];
  const rows = holdings.map((h) => {
    let move = 0;
    if (kind === 'sector') move = h.sector === sector ? -size : 0;
    else if (Number.isFinite(betas[h.ticker])) move = Math.max(-1, -size * betas[h.ticker]);
    else missing.push(h.ticker);
    return { ticker: h.ticker, move: rd(move), loss: rd((h.weight * move) / total) };
  });
  return {
    kind,
    sector,
    size,
    loss: rd(sum(rows.map((x) => x.loss))),
    rows: rows.filter((x) => x.loss !== 0).sort((a, b) => a.loss - b.loss),
    missing,
    assumption:
      kind === 'sector'
        ? `Direct exposure only: ${sector} holdings fall ${Math.round(size * 100)}% and nothing else moves. In a real sell-off other holdings usually move too.`
        : `Each holding moves by its past beta times ${Math.round(size * 100)}%. Betas change, most of all in a sell-off.`,
  };
}

/**
 * A portfolio under several shocks at once (Phase VI, Dec 28 2026).
 *
 * Each holding is moved once by the most specific thing said about it, so nothing is counted twice:
 *
 *   1 a shock to the holding itself      nothing else is added
 *   2 a shock to its sector              the market's shock is not added
 *   3 a shock to the market              its past beta times the shock
 *
 * A move in rates, the dollar or oil is measured beside the market, so it can be added to 3 and to nothing
 * above it. It is used only for a holding whose own past link is clear; the rest is named as not modelled.
 * A holding with no beta is left out of a market shock and named, never given an average one.
 *
 * Weights are shares of the whole account and keep their sign: a short position gains when its price
 * falls. Cash does not move. Pure.
 */
import { ok, pct, signed } from './figures.js';
import { MACRO_SERIES } from '../portfolio/regress.js';

export const STRESS_VERSION = 'stress-v2';
export const BASIS = {
  stated: 'Your assumption',
  beta: 'Past beta',
  factor: 'Past sensitivity',
};
const N = String.raw`(\d{1,3}(?:\.\d+)?)`;
const VERB =
  '(falls?|fell|drops?|dropped|declines?|declined|loses?|lost|crash(?:es|ed)?|slides?|slid|down|plunges?|tumbles?|weakens?|cut|rises?|rose|gains?|jumps?|climbs?|up|rall(?:y|ies)|strengthens?|increases?|surges?|spikes?)';
const UP = /^(?:ris|ros|gain|jump|climb|up|rall|strength|increas|surg|spik)/i;
const FACTOR = [
  ['rates', /\b(?:interest rates?|rates?|yields?|treasur(?:y|ies))\b/i],
  ['dollar', /\b(?:us )?dollar\b/i],
  ['oil', /\b(?:oil|crude)\b/i],
  ['inflation', /\binflation\b/i],
];
const MARKET =
  /\b(?:markets?|s&p(?: 500)?|equities|index|everything)\b|(?:^|\bif|\ball|\bwhat)\s*(?:us |american )?stocks\b/i;

/**
 * The shocks a question states: [{ kind, target, size }], sizes as signed decimals.
 * @param {{ tickerOf?: (text) => string|null, sectorOf?: (text) => string|null }} known
 *   A move whose subject cannot be placed comes back as { kind: 'unknown' }, so it can be named.
 */
export function readShocks(question, { tickerOf = () => null, sectorOf = () => null } = {}) {
  const q = String(question || '').slice(0, 600);
  const out = [];
  const seen = new Set();
  const add = (s) => {
    const k = `${s.kind}:${s.target || ''}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  };
  for (const part of q.split(/,|;|\band\b|\bwhile\b|\bplus\b|\bwith\b/i)) {
    const m =
      part.match(
        new RegExp(
          String.raw`^(.*?)\b${VERB}\b(?: by)?(?: another| about| around)? ${N}\s?(%|percent|basis points|bps?|points?)`,
          'i',
        ),
      ) ||
      part.match(
        new RegExp(
          String.raw`^(.*?)()\b${N}\s?(%|percent|basis points|bps?|points?)[- ](?:fall|drop|decline|crash|sell-?off|loss|correction)`,
          'i',
        ),
      );
    if (!m) continue;
    /* "A 20% fall in tech" names its subject after the figure. */
    const said =
      m[1].trim() && !/^(?:what (?:if|happens)|how|if|a|an|\W)*$/i.test(m[1].trim()) ? m[1] : part;
    const up = UP.test(m[2] || '');
    const size = (Number(m[3]) / (/basis|bp/i.test(m[4]) ? 1e4 : 100)) * (up ? 1 : -1);
    const words = said.replace(/[^\w&. -]/g, ' ');
    const own = tickerOf(words);
    const factor = FACTOR.find(([, r]) => r.test(words));
    const sector =
      sectorOf(words) ||
      (/\b(?:oil|gas|crude) (?:stocks|shares|compan)/i.test(words) ? 'Energy' : null);
    if (own) add({ kind: 'security', target: own, size: Math.max(-1, size) });
    else if (factor && !/\bstocks?\b/i.test(words))
      add({ kind: 'factor', target: factor[0], size });
    else if (sector) add({ kind: 'sector', target: sector, size: Math.max(-1, size) });
    else if (MARKET.test(words)) add({ kind: 'market', target: null, size: Math.max(-1, size) });
    else add({ kind: 'unknown', target: part.trim().slice(0, 60), size });
  }
  return out.some((s) => s.kind !== 'unknown') ? out : [];
}

const series = Object.fromEntries(MACRO_SERIES.map((m) => [m.key, m]));

/**
 * @param {{
 *   holdings: Array<{ ticker, weight, sector?, fund?, name? }>,  weights are shares of the account
 *   cash?: number,
 *   shocks: Array<{ kind, target, size }>,
 *   betas?: Record<string, number>,
 *   links?: Record<string, Record<string, { perUnit: number, state: string }>>,  by ticker, then factor
 *   asOf?: string|null
 * }} q
 */
export function stressTest({
  holdings,
  cash = 0,
  shocks: asked,
  betas = {},
  links = {},
  asOf = null,
}) {
  const shocks = asked.filter((s) => s.kind !== 'unknown');
  const unread = asked.filter((s) => s.kind === 'unknown').map((s) => s.target);
  const at = (kind) => shocks.filter((s) => s.kind === kind);
  const market = at('market')[0] || null;
  const missing = { beta: [], link: [] };
  const overlaps = [];
  const rows = holdings.map((h) => {
    const own = at('security').find((s) => s.target === h.ticker);
    const sector = at('sector').find((s) => s.target === h.sector);
    const parts = [];
    if (own) {
      parts.push({ by: own.target, basis: 'stated', move: own.size });
      if (sector || market) overlaps.push(h.ticker);
    } else if (sector) {
      parts.push({ by: sector.target, basis: 'stated', move: sector.size });
      if (market) overlaps.push(h.ticker);
    } else {
      if (market) {
        if (ok(betas[h.ticker]))
          parts.push({ by: 'market', basis: 'beta', move: market.size * betas[h.ticker] });
        else missing.beta.push(h.ticker);
      }
      for (const f of at('factor')) {
        const l = links[h.ticker]?.[f.target];
        /* The link is a change in price for a change in the series: points for a yield, a share for a price. */
        const unit = series[f.target]?.kind === 'diff' ? f.size * 100 : f.size;
        if (l?.state === 'clear')
          parts.push({ by: f.target, basis: 'factor', move: l.perUnit * unit });
        else missing.link.push(h.ticker);
      }
    }
    const move = parts.length
      ? Math.max(
          -1,
          parts.reduce((s, p) => s + p.move, 0),
        )
      : null;
    return {
      ticker: h.ticker,
      weight: h.weight,
      sector: h.sector || null,
      move,
      impact: move == null ? 0 : h.weight * move,
      parts,
    };
  });
  const gross = holdings.reduce((s, h) => s + Math.abs(h.weight), 0);
  const unmodelled = [...new Set([...missing.beta, ...missing.link])].filter(
    (t) => !rows.find((r) => r.ticker === t)?.parts.length,
  );
  const out = {
    version: STRESS_VERSION,
    shocks,
    unread,
    asOf,
    impact: rows.reduce((s, r) => s + r.impact, 0),
    rows: rows
      .filter((r) => Math.abs(r.impact) > 1e-9)
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)),
    cash,
    gross,
    leverage: gross > 1.0001 ? gross : null,
    shorts: holdings.filter((h) => h.weight < 0).map((h) => h.ticker),
    missingBeta: [...new Set(missing.beta)],
    missingLink: [...new Set(missing.link)],
    unmodelled,
    unmodelledWeight: holdings
      .filter((h) => unmodelled.includes(h.ticker))
      .reduce((s, h) => s + Math.abs(h.weight), 0),
    overlaps: [...new Set(overlaps)],
    basis: [...new Set(rows.flatMap((r) => r.parts.map((p) => p.basis)))],
  };
  return { ...out, assumption: explain(out) };
}

const NAMES = {
  rates: 'the 10-year Treasury yield',
  dollar: 'the US dollar',
  oil: 'the oil price',
  inflation: 'expected inflation',
};
export const shockText = (s) =>
  s.kind === 'market'
    ? `the market ${signed(s.size, 0)}`
    : s.kind === 'factor'
      ? `${NAMES[s.target]} ${series[s.target]?.kind === 'diff' ? `${s.size > 0 ? '+' : ''}${(s.size * 100).toFixed(2)} points` : signed(s.size, 0)}`
      : `${s.target} ${signed(s.size, 0)}`;

function explain(o) {
  const out = [
    `Assumed: ${o.shocks.map(shockText).join(', ')}. Everything not named stays where it is.`,
  ];
  if (o.unread.length)
    out.push(
      `Not applied, because no holding, sector or market matches it: “${o.unread.join('”, “')}”.`,
    );
  if (o.basis.includes('beta'))
    out.push(
      'Market moves use each holding’s past beta, which changes, most of all in a sell-off.',
    );
  if (o.basis.includes('factor'))
    out.push(
      'Rate, currency and oil moves use links measured over a past window. They are not causes and can reverse.',
    );
  const partly = o.missingLink.filter((t) => !o.unmodelled.includes(t));
  if (partly.length)
    out.push(
      `No clear past link with the rate, currency or oil move, so it is left out for ${partly.join(', ')}.`,
    );
  if (o.overlaps.length)
    out.push(`${o.overlaps.join(', ')}: moved once, by the most specific shock.`);
  if (o.unmodelled.length)
    out.push(
      `Not modelled: ${o.unmodelled.join(', ')} (${pct(o.unmodelledWeight)} of the account).`,
    );
  if (o.shorts.length)
    out.push(`Short positions gain when their price falls: ${o.shorts.join(', ')}.`);
  if (o.leverage)
    out.push(
      `Positions add up to ${pct(o.leverage, 0)} of the account, so losses are larger than the moves. Margin calls are not modelled.`,
    );
  out.push('A hypothetical result, not a likely loss or the largest possible one.');
  return out.join(' ');
}

/**
 * A portfolio stress that adds factors up (Phase VI-B, Dec 28 2026), beside the one in stress.js.
 *
 *   stress.js   most specific shock wins. Each holding moves once, by what was said about it
 *   this file   every factor counts. A holding's move is the sum of its links to the market, rates, the
 *               dollar, oil and inflation, all measured together in one regression, plus anything the reader
 *               says about that holding on top
 *
 * The links come from one regression because five separate ones would each claim the part they share. One
 * regression limits that and does not end it: where factors move together the split is uncertain, which is said, and
 * a link whose sign differs between halves of the window is left out. The kinds of shock are kept apart:
 *
 *   market, macro    a factor move times the holding's own joint link
 *   sector           replaces the factor part for that sector's holdings: a sector's stated move already
 *                    holds the market's
 *   security         the residual, on top of the factors, when the reader says it comes on top. Otherwise it is
 *                    the whole move
 *
 * A link that is not clear is left out and named. No holding gets an average one. Pure.
 */
import { ok, pct, signed } from './figures.js';
import { MACRO_SERIES } from '../portfolio/regress.js';
import { shockText } from './stress.js';

export const FACTOR_STRESS_VERSION = 'factor-stress-v1';
const CLEAR = 2;
const kindOf = Object.fromEntries(MACRO_SERIES.map((m) => [m.key, m.kind]));
/* A stated move that comes on top of the others. */
const ON_TOP =
  /\b(?:on top|in addition|additional(?:ly)?|further|extra|another|as well|also|of its own|company[- ]specific|idiosyncratic|residual)\b/i;
export const saysOnTop = (q) => ON_TOP.test(String(q || ''));
/* The two methods differ only where at least two factors, or a factor and an own move, meet. */
export const canAdd = (shocks) => {
  const wide = shocks.filter((s) => ['market', 'factor'].includes(s.kind)).length;
  return wide > 1 || (wide === 1 && shocks.some((s) => s.kind === 'security'));
};

/**
 * @param {{
 *   holdings: Array<{ ticker, weight, sector? }>,   signed shares of the account
 *   cash?: number,
 *   shocks: Array<{ kind, target, size }>,
 *   joint: Record<string, { observations, crowded, r2, market: { value, t }, rows: Array<{ key, perUnit, t }> }>,
 *     factorSensitivity().together of each holding
 *   onTop?: boolean
 * }} q
 */
export function factorStress({ holdings, cash = 0, shocks: asked, joint = {}, onTop = false }) {
  const shocks = asked.filter((s) => s.kind !== 'unknown');
  const at = (k) => shocks.filter((s) => s.kind === k);
  const market = at('market')[0];
  const none = [];
  const unclear = {};
  const crowded = [];
  const rows = holdings.map((h) => {
    const own = at('security').find((s) => s.target === h.ticker);
    const sector = at('sector').find((s) => s.target === h.sector);
    const parts = [];
    if (own && !onTop) parts.push({ by: own.target, kind: 'security', move: own.size });
    else if (sector) parts.push({ by: sector.target, kind: 'sector', move: sector.size });
    else {
      const j = joint[h.ticker];
      const wide = [
        market && { key: 'market', size: market.size },
        ...at('factor').map((s) => ({ key: s.target, size: s.size })),
      ].filter(Boolean);
      if (!j && wide.length) none.push(h.ticker);
      if (j?.crowded) crowded.push(h.ticker);
      for (const f of j ? wide : []) {
        const link =
          f.key === 'market'
            ? { perUnit: j.market?.value, t: j.market?.t, stable: j.market?.stable }
            : j.rows.find((r) => r.key === f.key);
        if (!ok(link?.perUnit) || !(Math.abs(link.t ?? 0) >= CLEAR) || link.stable === false) {
          (unclear[f.key] ||= []).push(h.ticker);
          continue;
        }
        const unit = kindOf[f.key] === 'diff' ? f.size * 100 : f.size;
        parts.push({
          by: f.key,
          kind: f.key === 'market' ? 'market' : 'macro',
          move: link.perUnit * unit,
        });
      }
    }
    if (own && onTop) parts.push({ by: own.target, kind: 'residual', move: own.size });
    const sum = parts.reduce((s, p) => s + p.move, 0);
    /* A share price cannot lose more than all of itself. */
    const move = parts.length ? Math.max(-1, sum) : null;
    return {
      ticker: h.ticker,
      weight: h.weight,
      sector: h.sector || null,
      move,
      impact: move == null ? 0 : h.weight * move,
      parts,
    };
  });
  const by = {};
  for (const r of rows)
    for (const p of r.parts) {
      const k = ['market', 'macro'].includes(p.kind) ? p.by : p.kind;
      const total = r.parts.reduce((s, x) => s + x.move, 0);
      /* Where a loss is held at 100%, its parts are held with it, so the parts add up to the whole. */
      by[k] = (by[k] || 0) + r.weight * p.move * (total ? r.move / total : 1);
    }
  const still = rows.filter((r) => r.move == null);
  const gross = holdings.reduce((s, h) => s + Math.abs(h.weight), 0);
  const out = {
    version: FACTOR_STRESS_VERSION,
    method: 'additive',
    impact: rows.reduce((s, r) => s + r.impact, 0),
    byFactor: Object.entries(by).map(([id, impact]) => ({ id, impact })),
    rows: rows
      .filter((r) => r.parts.length)
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)),
    cash,
    leverage: gross > 1.0001 ? gross : null,
    noHistory: none,
    unclear,
    crowded,
    unmodelled: still.map((r) => r.ticker),
    unmodelledWeight: still.reduce((s, r) => s + Math.abs(r.weight), 0),
    onTop,
  };
  return { ...out, assumption: explain(out, shocks) };
}

const NAME = {
  market: 'the market',
  rates: 'rates',
  dollar: 'the dollar',
  oil: 'oil',
  inflation: 'expected inflation',
  sector: 'sector moves',
  security: 'holdings’ own moves',
  residual: 'holdings’ own moves on top',
};
function explain(o, shocks) {
  const out = [
    `Factors added up: ${signed(o.impact)} from ${shocks.map(shockText).join(', ')}.`,
    ...(o.byFactor.length > 1
      ? [
          `By part: ${o.byFactor.map((f) => `${NAME[f.id] || f.id} ${signed(f.impact)}`).join(', ')}.`,
        ]
      : []),
    'Each holding’s links to all factors are measured together over one past window. That limits counting one move twice and does not rule it out.',
  ];
  for (const [k, xs] of Object.entries(o.unclear))
    out.push(`No clear link with ${NAME[k]}, so it is left out: ${xs.join(', ')}.`);
  if (o.crowded.length)
    out.push(
      `The factors move together for ${o.crowded.join(', ')}, so the split between them is uncertain.`,
    );
  if (o.unmodelled.length)
    out.push(
      `Not modelled: ${o.unmodelled.join(', ')} (${pct(o.unmodelledWeight)} of the account).`,
    );
  if (o.leverage)
    out.push(
      `Positions add up to ${pct(o.leverage, 0)} of the account. Margin calls are not modelled.`,
    );
  out.push('Links are not causes and can reverse. Hypothetical.');
  return out.join(' ');
}

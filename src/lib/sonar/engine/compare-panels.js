/**
 * The reported figures of the other companies in a comparison (Phase VI-B, Dec 28 2026).
 *
 * The same readers the first company had, run once for each, within one time limit. How many is set by the
 * depth of the run (scenario/compare.js COMPARE_MOST). A company that is over the limit, is not listed or
 * could not be read is named, never dropped in silence.
 */
import { canonicalMatches } from '../canonical-entities.js';
import { mentionedCompanies, typedTickers } from '../company-mentions.js';
import { COMPARE_MOST } from '../scenario/compare.js';

const READ = ['company_financials', 'estimates', 'capex_monetization', 'balance_sheet'];

/**
 * Every listed company a question names, the one the run is about first.
 * @param {{ company?: { ticker, name }, entities?: object[] }} q  `entities`: tickers the run has checked
 */
export function companiesIn(question, { company = null, entities = [] } = {}) {
  const out = new Map();
  const add = (ticker, name) => {
    const t = String(ticker || '').toUpperCase();
    if (/^[A-Z][A-Z.-]{0,6}$/.test(t) && !out.has(t)) out.set(t, { ticker: t, name: name || t });
  };
  if (company?.ticker) add(company.ticker, company.name);
  for (const m of canonicalMatches(question))
    if (m.type === 'company') add(m.id, m.name || m.label);
  for (const m of mentionedCompanies(question)) add(m.ticker, m.name);
  for (const m of typedTickers(question)) add(m.ticker, m.name);
  for (const e of entities) if (e.kind === 'ticker') add(e.id, e.label);
  return [...out.values()];
}

export async function buildComparePanels({
  companies,
  first,
  depth,
  runners,
  ctx,
  allowed = null,
  ms = 6000,
}) {
  const seen = new Set([first]);
  const all = (companies || []).filter(
    (c) => c?.ticker && !seen.has(c.ticker) && seen.add(c.ticker),
  );
  const most = Math.max(0, (COMPARE_MOST[depth] ?? COMPARE_MOST.standard) - 1);
  const dropped = all
    .slice(most)
    .map((c) => ({ ticker: c.ticker, why: `over the limit of ${most + 1} companies` }));
  const until = Date.now() + ms;
  const sources = READ.filter((s) => !allowed || allowed.has(s));
  const read = await Promise.all(
    all.slice(0, most).map(async (c) => {
      const panels = {};
      await Promise.all(
        sources.map(async (s) => {
          let t;
          const out = await Promise.race([
            Promise.resolve(
              runners[s]({ ticker: c.ticker, name: c.name }, { ...ctx, ms: until - Date.now() }),
            ).catch(() => null),
            new Promise((r) => {
              t = setTimeout(() => r(null), Math.max(0, until - Date.now()));
            }),
          ]);
          clearTimeout(t);
          Object.assign(panels, out?.layout || {});
        }),
      );
      return { ticker: c.ticker, name: c.name || c.ticker, panels };
    }),
  );
  for (const r of read)
    if (!r.panels.financials)
      dropped.push({ ticker: r.ticker, why: 'its results could not be read' });
  return { read: read.filter((r) => r.panels.financials), dropped };
}

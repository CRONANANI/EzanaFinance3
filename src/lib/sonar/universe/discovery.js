/**
 * What an investor should look into next, from the evidence a run already has (Phase VII-B, Dec 29 2026).
 *
 * A finding is a comparison that came out large on a stated basis, never a record that is merely recent. It says
 * what was observed, how that could matter, what speaks against it, what is missing and which question would take
 * it further. That question is offered. Nothing more is read until the reader asks it. There is no score: findings
 * are ordered by kind, and within a kind by size. Pure.
 */
import { SCREEN_FROM } from '../finance/procurement.js';
import { ok, signed } from '../scenario/figures.js';
import { dependencyText } from './words.js';
import { divergences } from './divergence.js';
import { sharedDependencies } from './dependencies.js';
import { amongPeers, materiality } from './materiality.js';
import { MEASURE } from './measures.js';

export const DISCOVERY_VERSION = 'discovery-v1';
export const FINDING_KINDS = {
  divergence: 'Figures moved apart',
  procurement: 'Government work changed',
  positioning: 'Managers moved',
  dependency: 'Shared dependency',
  outlier: 'Unlike the others',
};
const ORDER = Object.keys(FINDING_KINDS);
const NEEDS = [
  'id',
  'kind',
  'entities',
  'theme',
  'observed',
  'mechanism',
  'period',
  'basis',
  'missing',
  'next',
  'panels',
];

/** @returns {string[]} what a finding lacks. One that lacks anything is not shown */
export const checkFinding = (f) =>
  NEEDS.filter((k) => f?.[k] == null || f[k] === '' || (Array.isArray(f[k]) && !f[k].length));

const OUTLIERS = [
  [
    'revenue_growth',
    'Growth this far from the others has a cause of its own: a product, a price or a purchase.',
    (t) => `What is driving ${t}'s revenue growth?`,
  ],
  [
    'operating_margin',
    'A margin this far from the others means a different mix, price or cost.',
    (t) => `Why is ${t}'s margin so different from its peers?`,
  ],
  [
    'capex_share',
    'Spending this heavy has to be earned back by later sales.',
    (t) => `What is ${t} building, and how is it paid for?`,
  ],
];

/**
 * @param {object[]} records
 * @param {{ focus?: string|null, max?: number, words?: string[] }} q  `focus`: only findings about this company
 */
export function discover(records, { focus = null, max = 6, words = [] } = {}) {
  const out = [];
  const about = (t) => !focus || t === focus;
  const period = (r) => `${r.before || 'n/a'} to ${r.end}`;
  const d = divergences(records, { words });
  for (const x of d.found.filter((v) => about(v.ticker)))
    out.push({
      id: `divergence_${x.pair}_${x.ticker}`,
      kind: 'divergence',
      entities: [x.ticker],
      theme: x.label,
      observed: x.text,
      mechanism:
        x.narrows ||
        'One of the two has to give: the first figure slows, or the second catches up.',
      period: `${x.period.from} to ${x.period.to}`,
      basis: `Both lines crossed: ${x.line}`,
      against: x.others,
      missing: x.narrows ? 'Whether the change lasts' : 'Which of these explains it',
      next: x.next,
      panels: x.panels,
      size: x.size,
    });
  for (const r of records.filter((v) => about(v.ticker) && v.contracts)) {
    const m = materiality('procurement', {
      amount: r.contracts.now - r.contracts.before,
      against: r.now?.revenue,
      period: `federal fiscal ${r.contracts.year}`,
    });
    if (!ok(m.value) || m.value < SCREEN_FROM || !(r.contracts.before > 0)) continue;
    out.push({
      id: `procurement_${r.ticker}`,
      kind: 'procurement',
      entities: [r.ticker],
      theme: 'Federal commitments',
      observed: `Federal commitments ${signed(r.contracts.now / r.contracts.before - 1)} on the year before`,
      mechanism: 'Committed money can become revenue as the work is done, often over years.',
      period: `Federal fiscal ${r.contracts.year - 1} to ${r.contracts.year}`,
      basis: `The change is ${m.text}`,
      against: ['One large award can move a year', 'Money can be taken back later'],
      missing: 'How much of it is already in revenue',
      next: `How dependent is ${r.ticker} on government contracts?`,
      panels: ['universe', 'universeContracts'],
      size: m.value,
    });
  }
  const moves = records.map((r) => MEASURE.share_change.get(r)).filter(ok);
  for (const r of records.filter((v) => about(v.ticker) && v.positions)) {
    const v = MEASURE.share_change.get(r);
    const p = amongPeers(v, moves);
    /* Among few companies the group cannot say what is usual, so a fixed and larger line stands in. */
    const far = p.status === 'ok' ? p.far && Math.abs(v) >= 0.05 : Math.abs(v) >= 0.15;
    if (!ok(v) || !far) continue;
    out.push({
      id: `positioning_${r.ticker}`,
      kind: 'positioning',
      entities: [r.ticker],
      theme: 'Institutional positions',
      observed: `Shares held by the same ${r.positions.managers.toLocaleString('en-US')} managers ${signed(v)}`,
      mechanism: 'Large holders changing size can move the price while they do it.',
      period: `${r.positions.from} to ${r.positions.to}`,
      basis:
        p.status === 'ok'
          ? `Far from the middle company here (${signed(p.middle)}, ${p.of} companies)`
          : 'At least 15% in one quarter',
      against: ['Index funds follow an index', 'Money moving in and out of the funds'],
      missing: 'Why they traded, and what they did since the quarter ended',
      next: `Which managers changed their position in ${r.ticker}?`,
      panels: ['universe', 'universePositions'],
      size: Math.abs(v),
    });
  }
  for (const f of sharedDependencies(records).rows) {
    const t = f.companies.map((c) => c.ticker);
    if (focus && !t.includes(focus)) continue;
    out.push({
      id: `dependency_${f.id.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`,
      kind: 'dependency',
      entities: t,
      theme: f.label,
      observed: dependencyText(f),
      mechanism: f.mechanism,
      period: 'Newest filings and the last complete federal year',
      basis: `${t.length} companies have a record of it`,
      against: ['Each company’s share of it differs'],
      missing:
        f.family === 'agency' ? 'Work done as a subcontractor' : 'How large it is for each company',
      next:
        f.family === 'regulation'
          ? `How exposed are ${t.slice(0, 3).join(', ')} to export rules?`
          : `How would a budget cut reach ${t.slice(0, 3).join(', ')}?`,
      panels: f.panels,
      size: t.length / Math.max(1, records.length),
    });
  }
  for (const [id, mechanism, next] of OUTLIERS) {
    const all = records.map((r) => MEASURE[id].get(r));
    for (const r of records.filter((v) => about(v.ticker))) {
      if (!(r.now?.revenue >= 5e7)) continue;
      const v = MEASURE[id].get(r);
      const p = amongPeers(v, all);
      if (p.status !== 'ok' || !p.far) continue;
      out.push({
        id: `outlier_${id}_${r.ticker}`,
        kind: 'outlier',
        entities: [r.ticker],
        theme: MEASURE[id].label,
        observed: `${MEASURE[id].label} ${MEASURE[id].text(v)}, against ${MEASURE[id].text(p.middle)} at the middle company`,
        mechanism,
        period: period(r),
        basis: `Set against the spread of ${p.of} companies`,
        against: ['The companies are not alike in every line of business'],
        missing: 'What makes it different',
        next: next(r.ticker),
        panels: ['universe'],
        size: Math.min(50, Math.abs(p.distance)),
      });
    }
  }
  const whole = out.filter((f) => !checkFinding(f).length);
  whole.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.size - a.size);
  /* Two of a kind at most at first, so one kind does not fill the page. */
  const first = whole.filter((f) => whole.filter((x) => x.kind === f.kind).indexOf(f) < 2);
  const kept = [...first, ...whole.filter((f) => !first.includes(f))].slice(0, max);
  return {
    version: DISCOVERY_VERSION,
    findings: kept.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.size - a.size),
    more: whole.length - kept.length,
    looked: { companies: records.filter((r) => r.now).length, pairs: d.tested },
  };
}

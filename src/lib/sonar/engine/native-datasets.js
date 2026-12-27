/**
 * Three datasets that had a page but no Sonar source (Dec 27 2026): agency rulings (Federal
 * Register), search attention (Wikipedia page views) and campaign finance (FEC). This file turns
 * what the page's own loader returns into evidence items for one question. No ingestion, no
 * model, and no figure the page could not show: every number is counted or summed here from the
 * loaded rows, with its period and its coverage stated in the text.
 *
 * Pure. Runners: sources-native.js. Tested in scripts/check-sonar-native-datasets.mjs.
 */
const day = (d, offset = 0) =>
  new Date(Date.parse(`${d}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
const int = (n) => Number(n).toLocaleString('en-US');
const usd = (v) => {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return a >= 1e3 ? `$${Math.round(v / 1e3)}K` : `$${Math.round(v)}`;
};
const norm = (s) =>
  ` ${String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/* ── agency rulings ─────────────────────────────────────────────────── */

const RULE_SECTORS = [
  [
    'finance',
    'financial',
    /\b(banks?|banking|financials?|financial services|brokers?|insurers?)\b/i,
  ],
  [
    'healthcare',
    'healthcare',
    /\b(health ?care|drug ?makers?|pharma\w*|biotech\w*|hospitals?|medical)\b/i,
  ],
  [
    'technology',
    'technology',
    /\b(tech(nology)?|semiconductors?|chip ?makers?|chips?|telecoms?|software)\b/i,
  ],
  ['energy', 'energy', /\b(energy|oil|gas|utilit(y|ies)|nuclear|power|environmental)\b/i],
  [
    'industrials',
    'industrial and transportation',
    /\b(industrials?|airlines?|aviation|transport\w*|auto ?makers?|manufactur\w*|trucking|rail\w*)\b/i,
  ],
];
const TYPE = { RULE: 'Final rule', PRORULE: 'Proposed rule', NOTICE: 'Notice' };
const RULES = new Set(['RULE', 'PRORULE']);

/** The sector a question is about, as the page classifies documents, or null for all. */
export const ruleSectorOf = (q) => RULE_SECTORS.find(([, , re]) => re.test(q))?.[0] || null;
/** The word a suggested question uses for a sector id ("healthcare"). */
export const ruleSectorWord = (id) => RULE_SECTORS.find(([x]) => x === id)?.[1] || null;

/**
 * Rules and proposed rules per sector in the latest 28 days against the 28 before, counted from
 * the loaded window. Notices are left out: they are loaded for some agencies only.
 */
export function ruleActivity(data) {
  const last = data?.lastPublished;
  if (!last || !data.since || day(last, -55) < data.since) return [];
  const rules = data.documents.filter((d) => RULES.has(d.documentType));
  const count = (id, from, to) =>
    rules.filter(
      (d) => d.sectors.includes(id) && d.publicationDate >= from && d.publicationDate <= to,
    ).length;
  return RULE_SECTORS.map(([id, word]) => ({
    id,
    word,
    recent: count(id, day(last, -27), last),
    prior: count(id, day(last, -55), day(last, -28)),
    from: day(last, -27),
    to: last,
  }));
}

export function rulesEvidence(data, question = '', { limit = 8 } = {}) {
  if (!data?.documents?.length) return [];
  const sector = ruleSectorOf(question);
  const agency = [
    ['Environmental Protection', /\bEPA\b/],
    ['Food and Drug', /\bFDA\b/],
    ['Securities and Exchange', /\bSEC\b/],
    ['Communications Commission', /\bFCC\b/],
    ['Trade Commission', /\bFTC\b/],
    ['Industry and Security', /\bBIS\b|\bexport controls?\b/i],
  ].find(([, re]) => re.test(question))?.[0];
  const docs = data.documents.filter(
    (d) =>
      RULES.has(d.documentType) &&
      (!sector || d.sectors.includes(sector)) &&
      (!agency || String(d.primaryAgency || '').includes(agency)),
  );
  const window = `${data.since} to ${data.until}`;
  const coverage = `${data.complete ? 'All' : 'Not all'} documents from the tracked regulators in this window were loaded. A sector tag means the publishing agency or a phrase in the document points to that sector, not that a particular company is affected.`;
  const act = ruleActivity(data);
  const items = [
    {
      kind: 'aggregate',
      title: 'Federal rules published by sector',
      text: `Federal Register, ${window}. ${
        act.length
          ? act
              .map(
                (a) =>
                  `${a.word}: ${a.recent} rules and proposed rules in the 28 days to ${a.to}, ${a.prior} in the 28 days before`,
              )
              .join('; ')
          : `${docs.length} rules and proposed rules match`
      }. ${coverage}`,
      period: window,
      date: data.lastPublished,
      entities: [],
    },
  ];
  for (const d of docs.slice(0, limit - 1))
    items.push({
      kind: 'record',
      title: d.title,
      text: `${TYPE[d.documentType] || d.documentType} from ${d.primaryAgency || 'an agency'}, published ${d.publicationDate}${d.effectiveDate ? `, effective ${d.effectiveDate}` : ', no effective date stated'}.${d.abstract ? ` ${String(d.abstract).slice(0, 420)}` : ''}`,
      url: d.officialUrl || null,
      date: d.publicationDate,
      period: d.publicationDate,
      entities: [d.primaryAgency].filter(Boolean),
    });
  return items;
}

/* ── search attention ───────────────────────────────────────────────── */

/**
 * Page views over the latest 28 days against the 28 before, only where every day of both
 * windows was observed. The page's own rule (WikipediaAttentionClient analysis()).
 */
export function attentionChange(topic) {
  const ps = topic?.points || [];
  const to = ps.at(-1)?.date;
  if (!to) return null;
  const window = (a, b) => ps.filter((p) => p.date >= a && p.date <= b);
  const recent = window(day(to, -27), to);
  const prior = window(day(to, -55), day(to, -28));
  const sum = (l) => l.reduce((v, p) => v + p.views, 0);
  if (recent.length !== 28 || prior.length !== 28 || !(sum(prior) > 0)) return null;
  return {
    views: sum(recent),
    prior: sum(prior),
    change: sum(recent) / sum(prior) - 1,
    from: day(to, -27),
    to,
  };
}

const ATTENTION_NOTE =
  'Page views of one English Wikipedia article show attention, not sales, sentiment or demand.';
export function attentionEvidence(data, question = '', { limit = 6 } = {}) {
  const topics = data?.topics || [];
  if (!topics.length) return [];
  const q = norm(question);
  const named = topics.filter((t) =>
    [t.label, t.company_name, t.ticker].some((n) => n && q.includes(norm(n))),
  );
  const rows = (named.length ? named : topics)
    .map((t) => ({ t, c: attentionChange(t) }))
    .filter((r) => r.c);
  /* The article read is named, so a brand's page is never presented as its owner's. */
  const line = ({ t, c }) =>
    `${t.label} (article "${t.article_title || t.label}"${t.attention_type === 'brand' ? `, a product or service of ${t.company_name}` : ''}): ${int(c.views)} views from ${c.from} to ${c.to}, ${(c.change * 100).toFixed(1)}% against the 28 days before`;
  const items = [];
  if (!named.length && rows.length) {
    const by = [...rows].sort((a, b) => b.c.change - a.c.change);
    items.push({
      kind: 'aggregate',
      title: 'Change in public attention, tracked companies and brands',
      text: `Largest rises: ${by.slice(0, 4).map(line).join('; ')}. Largest falls: ${by.slice(-3).reverse().map(line).join('; ')}. ${topics.length} topics are tracked, not the whole market. ${ATTENTION_NOTE}`,
      period: `${rows[0].c.from} to ${rows[0].c.to}`,
      date: data.through,
      entities: by.slice(0, 4).map((r) => r.t.label),
    });
  }
  for (const r of rows
    .sort((a, b) => Math.abs(b.c.change) - Math.abs(a.c.change))
    .slice(0, limit - items.length))
    items.push({
      kind: 'aggregate',
      title: `Public attention: ${r.t.label}`,
      text: `${line(r)}. ${ATTENTION_NOTE}`,
      period: `${r.c.from} to ${r.c.to}`,
      date: r.c.to,
      entities: [r.t.label, r.t.ticker].filter(Boolean),
      data: { views: r.c.views, prior: r.c.prior, change: r.c.change },
    });
  return items;
}

/* ── campaign finance ───────────────────────────────────────────────── */

const PARTY = { D: 'Democrat', R: 'Republican', I: 'Independent' };
export function campaignEvidence(o, question = '') {
  if (!o?.ready) return [];
  const pd = `${o.cycle} cycle, reports through ${o.latestPeriodEnd || 'the latest filing'}`;
  const cover = `Covers ${o.coverage.members} sitting members of Congress, from their own campaign committees' reports. Challengers and candidates who do not hold a seat are not included.`;
  const who = (m) =>
    `${m.name} (${[PARTY[m.party], m.state].filter(Boolean).join(', ')}${m.chamber === 'S' ? ', Senate' : m.chamber === 'H' ? ', House' : ''})`;
  const top = (k, n = 6) =>
    o.members
      .filter((m) => m[k] > 0 && m.name)
      .sort((a, b) => b[k] - a[k])
      .slice(0, n);
  const list = (k) =>
    top(k)
      .map((m) => `${who(m)} ${usd(m[k])}`)
      .join('; ');
  const item = (title, text, entities = []) => ({
    kind: 'aggregate',
    title,
    text: `${text} ${cover}`,
    period: pd,
    date: o.latestPeriodEnd || null,
    entities,
  });
  const t = o.totals;
  const out = [
    item(
      'Campaign money raised, spent and held',
      `${pd}: raised ${usd(t.raised)}, spent ${usd(t.spent)}, cash on hand ${usd(t.cash)}.`,
    ),
    item(
      'Members of Congress who raised the most',
      `${pd}: ${list('raised')}.`,
      top('raised').map((m) => m.name),
    ),
    item('Largest campaign cash balances', `${pd}: ${list('cash')}.`),
    item(
      'Members receiving the most from political action committees',
      `${pd}: ${list('pac')}. Total from committees ${usd(t.pac)}, ${((100 * t.pac) / t.raised).toFixed(1)}% of money raised.`,
    ),
  ];
  if (o.outside?.members)
    out.push(
      item(
        'Outside spending for and against members',
        `${pd}: independent groups reported ${usd(o.outside.support)} supporting and ${usd(o.outside.oppose)} opposing ${o.outside.members} members. Largest groups: ${o.groups
          .slice(0, 5)
          .map((g) => `${g.name} ${usd(g.total)}`)
          .join(
            '; ',
          )}. Outside groups spend independently; this money is not given to the campaigns.`,
        o.groups.slice(0, 5).map((g) => g.name),
      ),
    );
  if (top('oppose', 1).length)
    out.push(
      item(
        'Members facing the most outside spending against them',
        `${pd}: ${list('oppose')}. This is spent by independent groups, not by an opponent's campaign.`,
        top('oppose').map((m) => m.name),
      ),
    );
  if (o.byParty?.D && o.byParty?.R)
    out.push(
      item(
        'Money raised by party',
        `${pd}: ${['D', 'R']
          .map(
            (p) =>
              `${PARTY[p]}s raised ${usd(o.byParty[p].raised.total)} across ${o.byParty[p].raised.n} members`,
          )
          .join('; ')}.`,
      ),
    );
  /* The part the question asks for is read first; the rest is context. */
  const first = /\bagainst\b/i.test(question)
    ? /against them/
    : /\b(outside|super pacs?|independent)\b/i.test(question)
      ? /Outside/
      : /\b(pacs?|political action|corporate)\b/i.test(question)
        ? /political action/
        : /\b(cash|war chest)\b/i.test(question)
          ? /cash balances/
          : /\b(part(y|ies)|democrats?|republicans?)\b/i.test(question)
            ? /by party/
            : /raised the most/;
  return out.sort((a, b) => first.test(b.title) - first.test(a.title));
}

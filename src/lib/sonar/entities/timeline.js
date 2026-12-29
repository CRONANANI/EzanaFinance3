/**
 * Which company a record belonged to on its own date (Phase VII, Dec 29 2026).
 *
 * A name, a registrant or a subsidiary is linked to a company for a period and on some evidence. A record is
 * tied only through a link that covers its date. A subsidiary bought in 2024 does not bring its 2020 contracts
 * with it, and a link with no dates says so and is not used for the past. An unmatched record stays unmatched.
 *
 * Pure. Tested in scripts/check-sonar-cross.mjs.
 */
export const ENTITY_VERSION = 'entity-timeline-v1';
export const LINK_TYPES = [
  'same_company',
  'former_name',
  'predecessor',
  'subsidiary',
  'contractor',
  'lobbying_client',
  'security',
  'customer',
  'supplier',
  'segment',
  'jurisdiction',
];
/* Best first. `name_only` is a look-alike and never ties a record by itself. */
export const LINK_EVIDENCE = {
  filed: 'Stated in a filing',
  registry: 'Official register',
  reviewed: 'Checked by a person',
  legal_name: 'Same legal name',
  name_only: 'Similar name only',
};
const day = (x) => (/^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? String(x).slice(0, 10) : null);
export const plainName = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(
      /\b(?:incorporated|inc|corporation|corp|company|co|limited|ltd|llc|lp|plc|sa|nv|ag|holdings?|the)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

/** @returns {object|null} null when the link says too little to be kept */
export function entityLink({
  from,
  to,
  type,
  evidence,
  start = null,
  end = null,
  source = null,
  id = null,
}) {
  if (!from || !to || !LINK_TYPES.includes(type) || !LINK_EVIDENCE[evidence]) return null;
  const [a, b] = [day(start), day(end)];
  if (a && b && a > b) return null;
  return {
    from,
    to,
    type,
    evidence,
    evidenceLabel: LINK_EVIDENCE[evidence],
    start: a,
    end: b,
    source,
    id,
    verified: evidence !== 'name_only',
    /* Known for the past only where it has a start, or is the company under another name. */
    dated: Boolean(a) || type === 'same_company',
  };
}

/** Names from the SEC's own register: the current one and each former one with its dates. */
export function namesOf(submissions, ticker) {
  if (!submissions?.name) return [];
  const former = (submissions.formerNames || []).map((n) =>
    entityLink({
      from: n.name,
      to: ticker,
      type: 'former_name',
      evidence: 'registry',
      start: n.from,
      end: n.to,
      source: 'SEC EDGAR',
    }),
  );
  const lastEnd =
    former
      .filter(Boolean)
      .map((n) => n.end)
      .filter(Boolean)
      .sort()
      .at(-1) || null;
  return [
    entityLink({
      from: submissions.name,
      to: ticker,
      type: 'same_company',
      evidence: 'registry',
      start: lastEnd,
      source: 'SEC EDGAR',
    }),
    ...former,
  ].filter(Boolean);
}
/** Reviewed successions (sec_registrant_successions) as links that end where the new registrant begins. */
export const successionLinks = (rows) =>
  (rows || [])
    .filter((r) => r.verified === true)
    .map((r) =>
      entityLink({
        from: String(r.predecessor_cik),
        to: String(r.ticker).toUpperCase(),
        type: 'predecessor',
        evidence: 'filed',
        start: r.applies_from || '1990-01-01',
        end: r.effective_date,
        source: r.source_accession,
      }),
    )
    .filter(Boolean);
export const clientLinks = (rows) =>
  (rows || [])
    .map((r) =>
      entityLink({
        from: r.client_name,
        to: String(r.ticker).toUpperCase(),
        type: 'lobbying_client',
        evidence:
          r.status === 'name_identity' ? 'legal_name' : r.verified ? 'reviewed' : 'name_only',
        source: r.sec_entity_name || null,
      }),
    )
    .filter(Boolean);

/**
 * Customers a company names in its own filings, from the day the filing said so. Nothing says when the business
 * began, so a record from before is not tied.
 */
export const customerLinks = (ticker, rows) =>
  (rows || [])
    .filter((r) => r.kind === 'customer_concentration' && r.party)
    .map((r) =>
      entityLink({
        from: r.party,
        to: ticker,
        type: 'customer',
        evidence: 'filed',
        start: r.filedAt,
        source: r.url || null,
      }),
    )
    .filter((l) => l?.start);
/**
 * Businesses bought or sold, by the day the SEC's list gives (Form 8-K item 2.01). The list has no name and does
 * not say which of the two it was, so each stays open. An award to a business bought later is not the company's.
 */
export const openDeals = (events) =>
  (events || [])
    .filter((e) => (e.items || []).some((i) => i.item === '2.01'))
    .map((e) => ({
      date: e.eventDate || e.filedAt,
      status: 'unresolved',
      source: e.accession,
      why: 'The filing list says that a purchase or sale closed, and not of what.',
    }));

/**
 * Ties one record to a company on its date.
 * @returns {{ status: 'matched'|'undated'|'outside_period'|'unmatched', link: object|null, why: string }}
 */
export function matchOn(name, date, links) {
  const n = plainName(name);
  const on = day(date);
  const same = n ? links.filter((l) => plainName(l.from) === n) : [];
  if (!same.length) return { status: 'unmatched', link: null, why: 'No link for this name.' };
  const sure = same.filter((l) => l.verified);
  if (!sure.length)
    return { status: 'unmatched', link: same[0], why: 'Only a similar name. It is not joined.' };
  const covers = sure.find(
    (l) => l.dated && (!l.start || !on || l.start <= on) && (!l.end || !on || on <= l.end),
  );
  if (covers && on) return { status: 'matched', link: covers, why: covers.evidenceLabel };
  const undated = sure.find((l) => !l.dated);
  if (undated || !on)
    return {
      status: 'undated',
      link: undated || sure[0],
      why: 'The link is verified for today. Since when is not stored, so it is not used for the past.',
    };
  const l = sure[0];
  return {
    status: 'outside_period',
    link: l,
    why: `The link holds ${l.start ? `from ${l.start}` : ''}${l.end ? ` to ${l.end}` : ''}, and the record is from ${on}.`.replace(
      'holds  to',
      'holds to',
    ),
  };
}

/** How many records are tied, and on what. For the limits of an answer. */
export function matchSummary(records, links, { name, date }) {
  const out = { matched: 0, undated: 0, outside_period: 0, unmatched: 0 };
  for (const r of records || []) out[matchOn(r[name], r[date], links).status] += 1;
  return out;
}

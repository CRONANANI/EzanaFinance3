/**
 * Reads a company's results releases and periodic reports from SEC EDGAR for guidance, segments and debt
 * (Phase VI-B, Dec 28 2026). SERVER ONLY.
 *
 * One reader for the ingest and for a question asked before the ingest has reached that company. A filing
 * never changes once it is accepted, so what was read from it is kept and shared. Every read returns what it
 * could not reach, and a failure is never an empty answer.
 */
import { edgarUrls, getSubmissions, secFetchText } from '../sec-edgar.js';
import { latestPeriodic } from '../disclosures/filings.js';
import { eventsFrom, plainText } from '../sonar/corporate/events.js';
import { pressReleaseUrl } from '../sonar/corporate/filing-facts.js';
import { GUIDANCE_VERSION, readGuidance } from './guidance.js';
import { FILING_FACTS_VERSION, factsOf } from './ixbrl-facts.js';

const RELEASE_CHARS = 90_000;
/* An annual report of a bank can run to 30 MB. Past this it is not read, and that is said. */
const REPORT_CHARS = 25_000_000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

/** The filings to read: results releases (Form 8-K item 2.02) and the latest annual and quarterly report. */
export function filingsToRead(submissions, { now = new Date(), releases = 5 } = {}) {
  const since = iso(now.getTime() - 550 * 864e5);
  const results = eventsFrom(submissions, { since })
    .filter((e) => e.items.some((i) => i.item === '2.02'))
    .slice(0, releases)
    .map((e) => ({
      kind: 'release',
      accession: e.accession,
      form: '8-K',
      filedAt: e.filedAt,
      doc: e.primaryDocument,
    }));
  const reports = latestPeriodic(submissions, { limit: 8, since }).filter((f) =>
    /^10-[KQ]$/.test(f.form),
  );
  const annual = reports.find((f) => f.form === '10-K');
  const interim = reports.find((f) => f.form === '10-Q');
  return [
    ...results,
    ...[annual, interim].filter(Boolean).map((f) => ({
      kind: 'report',
      accession: f.accessionNo,
      form: f.form,
      filedAt: f.filedAt,
      periodEnd: f.periodEnd,
      doc: f.primaryDoc,
    })),
  ];
}

/** Guidance of one results release. @returns {{ rows, state: 'read'|'no_release' , url }} */
export async function readRelease(f, cik) {
  const { primaryDocUrl } = edgarUrls({ accessionNo: f.accession, cik, primaryDoc: f.doc });
  const cover = await secFetchText(primaryDocUrl);
  const url = pressReleaseUrl(cover, primaryDocUrl);
  if (!url) return { rows: [], state: 'no_release', url: primaryDocUrl };
  const text = plainText(await secFetchText(url)).slice(0, RELEASE_CHARS);
  return {
    state: 'read',
    url,
    rows: readGuidance(text).map((r) => ({
      ...r,
      accession: f.accession,
      publishedAt: f.filedAt,
      url,
      extractor: GUIDANCE_VERSION,
    })),
  };
}

/** Segments, debt and the fiscal calendar of one report. */
export async function readReport(f, cik) {
  const { primaryDocUrl } = edgarUrls({ accessionNo: f.accession, cik, primaryDoc: f.doc });
  const html = await secFetchText(primaryDocUrl);
  if (html.length > REPORT_CHARS)
    return { state: 'too_long', facts: [], calendar: null, url: primaryDocUrl };
  const { facts, calendar, notes } = factsOf(html);
  return {
    state: 'read',
    url: primaryDocUrl,
    facts,
    calendar,
    notes,
    accession: f.accession,
    form: f.form,
    filedAt: f.filedAt,
    version: FILING_FACTS_VERSION,
  };
}

export const submissionsOf = (cik) => getSubmissions(cik);

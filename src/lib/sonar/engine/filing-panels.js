/**
 * Guidance, segments and debt of one company for a scenario question (Phase VI-B, Dec 28 2026).
 *
 * What the ingest has stored comes first (lib/filings/store.js). Where a company has not been reached, its
 * filings are read now, a few of them, within the time the run has, and kept in the shared cache: they are
 * public records and never change. What could not be read is said on the panel, never filled in.
 */
import { filingsToRead, readRelease, readReport, submissionsOf } from '@/lib/filings/read';
import { storedOutlook } from '@/lib/filings/store';
import { guidanceHistory } from '@/lib/filings/guidance';
import { cacheGet, cacheSet } from './cache';

const KEEP = 30 * 86400;
const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise((r) => {
      t = setTimeout(() => r(null), Math.max(0, ms));
    }),
  ]).finally(() => clearTimeout(t));
};
const cached = async (key, read) => {
  const hit = await cacheGet(key);
  if (hit !== undefined) return hit;
  const got = await read();
  if (got) await cacheSet(key, got, KEEP);
  return got;
};

/** The guidance panel from releases that were read, newest first. */
export function guidancePanel(rows, { calendar = null, read = 0, from = null, why = null } = {}) {
  return { history: guidanceHistory(rows), calendar, read, from, why };
}
/** The newest report that has the figures asked for. A debt table is usually in the annual one only. */
export function factsPanel(reports) {
  const sorted = [...reports].sort((a, b) => String(b.filedAt).localeCompare(String(a.filedAt)));
  if (!sorted.length) return null;
  const annual = sorted.find((r) => r.form === '10-K');
  const has = (r, kind) => r?.facts?.some((f) => f.kind === kind && f.span === 'year');
  /* Segments of one report only. Debt from both: the schedule of one, and today's total of the other. */
  const seg = has(annual, 'segment')
    ? annual
    : sorted.find((r) => r.facts?.some((f) => f.kind === 'segment')) || annual || sorted[0];
  return {
    facts: [
      ...seg.facts.filter((f) => f.kind !== 'debt'),
      ...sorted
        .flatMap((r) => r.facts.filter((f) => f.kind === 'debt'))
        .filter(
          (f, i, all) =>
            all.findIndex((x) => x.metric === f.metric && x.end === f.end && x.span === f.span) ===
            i,
        ),
    ],
    calendar: sorted.find((r) => r.calendar)?.calendar || null,
    reports: sorted.map((r) => ({ form: r.form, filedAt: r.filedAt, url: r.url })),
  };
}

/**
 * @param {{ admin, ticker, cik?: string|null, wants: string[], now?: Date, ms?: number }} q
 *   wants: 'guidance', 'facts'
 * @returns {Promise<{ guidance?, filingFacts? }>}
 */
export async function buildFilingPanels({
  admin,
  ticker,
  cikOf,
  wants,
  now = new Date(),
  ms = 7000,
}) {
  const until = Date.now() + ms;
  const left = () => until - Date.now();
  const t = String(ticker || '').toUpperCase();
  const stored = await within(storedOutlook(admin, t), 1500);
  let releases = null;
  let reports = stored?.reports || [];
  let guidance = stored?.guidance || [];
  const readBefore = (stored?.reads || []).filter((r) => r.kind === 'release');
  const need = {
    guidance: wants.includes('guidance') && !readBefore.length,
    facts: wants.includes('facts') && !reports.length,
  };
  /* The fiscal calendar comes from a report, so guidance needs one too. */
  const needCalendar = wants.includes('guidance') && !reports.some((r) => r.calendar);
  if ((need.guidance || need.facts || needCalendar) && left() > 800) {
    const cik = await within(cikOf(admin, t), 1200);
    const list = cik ? await within(submissionsOf(cik), Math.min(3000, left())) : null;
    const files = list ? filingsToRead(list, { now, releases: 4 }) : [];
    const jobs = files.filter((f) =>
      f.kind === 'release' ? need.guidance : need.facts || needCalendar,
    );
    const got = await Promise.all(
      jobs.map((f) =>
        within(
          cached(`sec${f.kind}:v1:${f.accession}`, () =>
            (f.kind === 'release' ? readRelease : readReport)(f, cik),
          ),
          left(),
        ).then((r) => (r ? { f, r } : null)),
      ),
    );
    const ok = got.filter(Boolean);
    if (need.guidance) {
      releases = ok.filter((x) => x.f.kind === 'release' && x.r.state === 'read');
      guidance = releases.flatMap((x) => x.r.rows);
      if (!files.some((f) => f.kind === 'release')) releases = null;
    }
    const read = ok
      .filter((x) => x.f.kind === 'report' && x.r.state === 'read')
      .map((x) => ({ ...x.r, form: x.f.form }));
    if (read.length && !reports.length) reports = read;
  }
  const facts = factsPanel(reports);
  const dates = need.guidance
    ? (releases || []).map((x) => x.f.filedAt)
    : readBefore.map((r) => r.filed_at);
  const out = {};
  if (wants.includes('guidance'))
    out.guidance = guidancePanel(guidance, {
      calendar: facts?.calendar || null,
      read: dates.length,
      from: dates.length ? [...dates].sort()[0] : null,
      why: dates.length
        ? null
        : 'The company’s results releases could not be read in the time this answer had.',
    });
  if (wants.includes('facts') && facts) out.filingFacts = facts;
  return out;
}

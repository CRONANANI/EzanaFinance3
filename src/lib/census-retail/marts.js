/**
 * U.S. Census Bureau, Advance Monthly Retail Trade Survey (MARTS): the official
 * machine-readable file, parsed and normalized (Consumer Spending Trends, Dec 4 2026).
 * Pure: no network, no database. ../macro-sync/sources/census.js fetches the file and
 * writes the rows through the shared macro-sync engine.
 *
 * Why the file and not the API: api.census.gov/data/timeseries/eits/marts answers a
 * keyless data query with a redirect to /data/missing_key.html (HTTP 200, HTML), so it
 * needs a key. The file at census.gov/econ_getzippedfile/?programCode=MARTS is keyless
 * (tested Dec 4 2026): a zip holding MARTS-mf.csv and a README.
 *
 * File layout (sections, each a title line then a CSV header):
 *   CATEGORIES      cat_idx, cat_code, cat_desc, cat_indent
 *   DATA TYPES      dt_idx, dt_code, dt_desc, dt_unit   (SM = Sales - Monthly, MLN$)
 *   ERROR TYPES     et_idx, ...                          (CVs and SEs, not stored)
 *   GEO LEVELS      geo_idx, geo_code, geo_desc          (US only)
 *   TIME PERIODS    per_idx, per_name                    ("Oct-2026")
 *   NOTES           quoted lines; "NA = Not available. Z = Estimates round to zero."
 *   DATA UPDATED ON one line, the source's own release timestamp
 *   DATA            per_idx, cat_idx, dt_idx, et_idx, geo_idx, is_adj, val
 */
import { inflateRawSync } from 'node:zlib';
import { SOURCE_UNIT, TOTAL_CODE, UNIT, seriesKey } from './categories.js';

export * from './categories.js';

export const FILE_URL = 'https://www.census.gov/econ_getzippedfile/?programCode=MARTS';
export const API_URL = 'https://api.census.gov/data/timeseries/eits/marts';
/* Bounds on what one download may be (the Dec 2026 file: 238 KB zipped, 1.2 MB CSV). */
export const MAX_ZIP_BYTES = 8 * 1024 * 1024;
export const MAX_CSV_BYTES = 32 * 1024 * 1024;

const MONTHS = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};

/** "Oct-2026" -> "2026-10", anything else -> null. */
export function periodOf(name) {
  const m = /^([A-Z][a-z]{2})-(\d{4})$/.exec(String(name || '').trim());
  if (!m || !MONTHS[m[1]]) return null;
  return `${m[2]}-${String(MONTHS[m[1]]).padStart(2, '0')}`;
}

/** Minimal zip reader (stored or deflated entries, no data descriptors). name -> Buffer. */
export function readZip(buf) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
  if (buf.length > MAX_ZIP_BYTES) throw new Error(`Census file too large (${buf.length} bytes)`);
  if (buf.length < 30 || buf.readUInt32LE(0) !== 0x04034b50) {
    const head = buf.subarray(0, 200).toString('utf8').trimStart().toLowerCase();
    if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
      throw new Error('Census returned an HTML page instead of the data file');
    }
    throw new Error('Census file is not a zip archive');
  }
  const files = new Map();
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const flags = buf.readUInt16LE(i + 6);
    const method = buf.readUInt16LE(i + 8);
    const csize = buf.readUInt32LE(i + 18);
    const usize = buf.readUInt32LE(i + 22);
    const nlen = buf.readUInt16LE(i + 26);
    const elen = buf.readUInt16LE(i + 28);
    if (flags & 0x08) throw new Error('Census zip uses data descriptors (unsupported)');
    if (usize > MAX_CSV_BYTES) throw new Error(`Census zip entry too large (${usize} bytes)`);
    const name = buf.subarray(i + 30, i + 30 + nlen).toString('utf8');
    const start = i + 30 + nlen + elen;
    const data = buf.subarray(start, start + csize);
    if (data.length !== csize) throw new Error('Census zip is truncated');
    let out;
    if (method === 0) out = data;
    else if (method === 8) out = inflateRawSync(data, { maxOutputLength: MAX_CSV_BYTES });
    else throw new Error(`Census zip compression ${method} unsupported`);
    files.set(name.replace(/^\/+/, ''), out);
    i = start + csize;
  }
  return files;
}

/* One CSV line, quotes honoured (descriptions contain commas). */
function splitCsv(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const SECTION_HEADERS = {
  CATEGORIES: 'cat_idx,cat_code,cat_desc,cat_indent',
  'DATA TYPES': 'dt_idx,dt_code,dt_desc,dt_unit',
  'GEO LEVELS': 'geo_idx,geo_code,geo_desc',
  'TIME PERIODS': 'per_idx,per_name',
  DATA: 'per_idx,cat_idx,dt_idx,et_idx,geo_idx,is_adj,val',
};

function sections(text) {
  const out = {};
  let cur = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (/^[A-Z][A-Z ]+$/.test(line.trim())) {
      cur = line.trim();
      out[cur] = [];
      continue;
    }
    if (cur && line.trim()) out[cur].push(line);
  }
  return out;
}

/** "Tuesday, 17-Nov-26 07:30:44 EST" -> "2026-11-17" (the source's own date), else null. */
export function releaseDateOf(s) {
  const m = /(\d{1,2})-([A-Z][a-z]{2})-(\d{2,4})/.exec(String(s || ''));
  if (!m || !MONTHS[m[2]]) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${y}-${String(MONTHS[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * MARTS-mf.csv -> { categories, releasedRaw, releaseDate, notes, observations,
 * published, stats }. Throws when the layout or a unit is not what the parser was
 * written for, so a changed file never lands silently.
 *   observations: [{ code, period, adj: 'SA'|'NSA', value }] for Sales - Monthly
 *   published:    Census's own monthly % change (MPCSM), keyed `${code}|${adj}|${period}`
 */
export function parseMarts(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Census file is empty');
  const head = text.slice(0, 200).trimStart().toLowerCase();
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) {
    throw new Error('Census returned an HTML page instead of the data file');
  }
  const s = sections(text);
  for (const [name, header] of Object.entries(SECTION_HEADERS)) {
    if (!s[name] || s[name][0] !== header) {
      throw new Error(`Census file: section ${name} missing or changed`);
    }
  }
  const rows = (name) => s[name].slice(1).map(splitCsv);

  const catByIdx = new Map();
  for (const [idx, code, desc] of rows('CATEGORIES')) {
    catByIdx.set(idx, { code, desc: desc.replace(/^[^:]+:\s*/, '') });
  }
  const dt = new Map(
    rows('DATA TYPES').map(([idx, code, desc, unit]) => [idx, { code, desc, unit }]),
  );
  const smIdx = [...dt].find(([, d]) => d.code === 'SM')?.[0];
  const pctIdx = [...dt].find(([, d]) => d.code === 'MPCSM')?.[0];
  if (!smIdx) throw new Error('Census file: Sales - Monthly (SM) not found');
  if (dt.get(smIdx).unit !== SOURCE_UNIT) {
    throw new Error(`Census file: SM unit is ${dt.get(smIdx).unit}, expected ${SOURCE_UNIT}`);
  }
  const usIdx = rows('GEO LEVELS').find(([, code]) => code === 'US')?.[0];
  if (!usIdx) throw new Error('Census file: U.S. geography not found');
  const perByIdx = new Map(rows('TIME PERIODS').map(([idx, name]) => [idx, periodOf(name)]));

  const stats = {
    rows: 0,
    sales: 0,
    invalidPeriod: 0,
    notAvailable: 0,
    roundsToZero: 0,
    duplicates: 0,
    otherGeo: 0,
  };
  const seen = new Map();
  const published = {};
  for (const r of rows('DATA')) {
    stats.rows += 1;
    const [per, cat, dtIdx, etIdx, geo, isAdj, val] = r;
    if (etIdx !== '0') continue; // sampling-variability measures
    if (geo !== usIdx) {
      stats.otherGeo += 1;
      continue;
    }
    if (dtIdx !== smIdx && dtIdx !== pctIdx) continue;
    const period = perByIdx.get(per);
    const c = catByIdx.get(cat);
    if (!period || !c) {
      stats.invalidPeriod += 1;
      continue;
    }
    const adj = isAdj === '1' ? 'SA' : isAdj === '0' ? 'NSA' : null;
    if (!adj) continue;
    const v = String(val ?? '').trim();
    if (v === 'Z') {
      stats.roundsToZero += 1; // a real estimate that rounds to zero; never shown as a level
      continue;
    }
    if (!/^-?\d+(\.\d+)?$/.test(v)) {
      stats.notAvailable += 1; // NA, (S) and anything else non-numeric
      continue;
    }
    if (dtIdx === pctIdx) {
      published[`${c.code}|${adj}|${period}`] = Number(v);
      continue;
    }
    const key = `${c.code}|${adj}|${period}`;
    if (seen.has(key)) stats.duplicates += 1;
    seen.set(key, { code: c.code, period, adj, value: Number(v) });
  }
  const observations = [...seen.values()];
  stats.sales = observations.length;
  const releasedRaw = (s['DATA UPDATED ON'] || [])[0] || null;
  return {
    categories: [...catByIdx.values()],
    releasedRaw,
    releaseDate: releaseDateOf(releasedRaw),
    notes: (s.NOTES || []).map((l) => l.replace(/^"|"$/g, '')),
    observations,
    published,
    stats,
  };
}

/** The latest month with a sales observation for a category, or null. */
export function latestPeriod(observations, code = TOTAL_CODE, adj = 'SA') {
  let best = null;
  for (const o of observations) {
    if (o.code === code && o.adj === adj && (!best || o.period > best)) best = o.period;
  }
  return best;
}

/** Parsed file -> macro_series_values rows (both adjustment bases, every category). */
export function toMacroRows(parsed) {
  const desc = new Map(parsed.categories.map((c) => [c.code, c.desc]));
  return parsed.observations.map((o) => ({
    series_key: seriesKey(o.code, o.adj),
    country_iso3: 'USA',
    period: o.period,
    value: o.value,
    series_name: `Retail sales: ${desc.get(o.code) || o.code} (${o.adj === 'SA' ? 'seasonally adjusted' : 'not seasonally adjusted'})`,
    unit: UNIT,
    frequency: 'M',
    dataset: 'MARTS',
  }));
}

#!/usr/bin/env node
/**
 * Global Power Rankings: live provider runner (pilot, backfill, WGI, publish,
 * audit). Runs on a workstation, not inside a 300 s Vercel function, with the
 * same modules the cron uses. Needs network access to api.worldbank.org and
 * the project's server environment in .env.local (NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY; `vercel env pull .env.local` writes it). The key
 * is read from the environment and never printed.
 *
 *   node --import ./scripts/register-empire-loader.mjs scripts/empire-live.mjs <command>
 *   (npm run empire:live -- <command>)
 *
 * Commands
 *   preflight Read-only checks before any production operation: repository,
 *             branch, clean tree, environment variables present (values never
 *             printed), Supabase project id, .env.local gitignored, World Bank
 *             reachable, database readable, published snapshot. Writes nothing.
 *   pilot     Small live run: 5 indicators x 26 representative economies
 *             (major, frontier, small, territories), 2015-2024, then re-fetches
 *             each country from the World Bank and compares with what was
 *             stored. Writes observations; never refreshes or publishes.
 *             Also pilots WGI Rule of Law for the same economies.
 *   backfill  Worldwide World Bank backfill in bounded, resumable year windows
 *             (newest first, 2001 onward by default): each window re-runs only
 *             the indicators that did not complete, up to 4 attempts, then the
 *             next window. Publishes ONE validated snapshot at the end, and
 *             only if every window completed.  --from 2001 --to 2026 --window 8
 *   wgi       All six Worldwide Governance Indicators (estimates, uncertainty,
 *             0-100 scores), 1996 onward, into the shadow indicator store.
 *   publish   Refresh the staging scores, then stage, validate and publish.
 *   audit     Post-run counts: registry, observations, coverage by year,
 *             publication state, WGI coverage.
 *   series    Extra World Bank WDI series for analysis (FDI, manufacturing and
 *             industry value added, GDP per worker, life expectancy), 2001
 *             onward, into the shadow indicator store only.
 *   shadow    After WGI ingestion: the 6x6 WGI correlation matrix (Pearson
 *             and Spearman) for the latest common year, and the PROPOSED
 *             governance mapping applied to the published snapshot as extra
 *             dimensions with rank changes. Reads only; changes nothing.
 *
 * Every command writes a JSON report next to this script
 * (empire-live-<command>-<timestamp>.json) and logs a row in ingest_runs.
 */
import { writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['.env.local', '.env']) {
  const p = path.join(ROOT, f);
  if (existsSync(p)) loadEnv({ path: p, override: false });
}

const EXPECTED_PROJECT = 'jhdzpadfzrhiekcfgtai';

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** Read-only checks. Returns { ok, checks }. Never prints a secret. */
async function preflight() {
  const checks = [];
  const add = (id, ok, detail) => {
    checks.push({ id, ok, detail });
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}: ${detail}`);
  };
  console.log('Preflight (read-only)');
  const remote = git(['remote', 'get-url', 'origin']) || '';
  add('repository', /EzanaFinance3|cronanani/i.test(remote), remote.replace(/\/\/[^@/]+@/, '//') || 'no git remote');
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
  add('branch', branch === 'main', branch || 'unknown');
  const dirty = git(['status', '--porcelain']);
  add('working tree', dirty === '', dirty ? `${dirty.split('\n').length} changed file(s): commit or stash first` : 'clean');
  add('latest commit', true, git(['log', '-1', '--format=%h %s']) || 'unknown');
  add('.env.local ignored by git', git(['check-ignore', '.env.local']) === '.env.local', '.env.local is not committed');
  for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) add(`env ${k}`, Boolean(process.env[k]), process.env[k] ? 'present (value not shown)' : 'missing');
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  add('supabase project', url.includes(EXPECTED_PROJECT), url.includes(EXPECTED_PROJECT) ? EXPECTED_PROJECT : 'URL does not point at the production project');
  add('node version', Number(process.versions.node.split('.')[0]) >= 18, process.versions.node);
  try {
    const t0 = Date.now();
    const res = await fetch('https://api.worldbank.org/v2/country/USA/indicator/NY.GDP.MKTP.CD?format=json&per_page=1&date=2023');
    const body = await res.json().catch(() => null);
    const meta = Array.isArray(body) ? body[0] : null;
    add('world bank api', res.ok && meta && Array.isArray(body[1]), `HTTP ${res.status} in ${Date.now() - t0} ms; pages=${meta?.pages ?? '?'} lastupdated=${meta?.lastupdated ?? '?'}`);
  } catch (err) {
    add('world bank api', false, `unreachable: ${String(err?.message || err).slice(0, 120)}`);
  }
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && url) {
    try {
      const { getServerSupabase } = await import('@/lib/supabase/server');
      const sb = getServerSupabase();
      const { count, error } = await sb.from('empire_countries').select('code', { count: 'exact', head: true });
      add('database read', !error && count > 0, error ? error.message : `${count} registry rows`);
      const { data: snap, error: e2 } = await sb.from('empire_snapshots').select('id, observation_year, methodology_version').eq('status', 'published').limit(1);
      add('published snapshot', !e2 && snap?.length === 1, e2 ? e2.message : snap?.[0] ? `#${snap[0].id}, ${snap[0].observation_year}, ${snap[0].methodology_version}` : 'none');
    } catch (err) {
      add('database read', false, String(err?.message || err).slice(0, 120));
    }
  }
  const ok = checks.every((c) => c.ok);
  console.log(ok ? '\nAll checks passed.' : '\nFix the FAIL lines before running pilot or backfill.');
  return { ok, checks };
}

/** One raw provider call, to show what the API actually returns. */
async function probeProvider(seriesId) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${seriesId}?format=json&date=2020:2024&per_page=20000&page=1`;
  const t0 = Date.now();
  try {
    const res = await fetch(url);
    const body = await res.json().catch(() => null);
    const meta = Array.isArray(body) ? body[0] : body;
    const rows = Array.isArray(body?.[1]) ? body[1] : [];
    return {
      seriesId,
      httpStatus: res.status,
      ms: Date.now() - t0,
      page: meta?.page ?? null,
      pages: meta?.pages ?? null,
      perPage: meta?.per_page ?? null,
      total: meta?.total ?? null,
      lastUpdated: meta?.lastupdated ?? null,
      rowKeys: rows[0] ? Object.keys(rows[0]) : [],
      rows: rows.length,
      nullValues: rows.filter((r) => r.value == null).length,
      aggregatesInResponse: rows.filter((r) => !/^[A-Z]{3}$/.test(r.countryiso3code || '')).length,
      providerMessage: meta?.message ?? null,
    };
  } catch (err) {
    return { seriesId, httpStatus: null, error: String(err?.message || err).slice(0, 160) };
  }
}

const PILOT_COUNTRIES = [
  'USA', 'CHN', 'JPN', 'DEU', 'IND', 'BRA', 'NGA', 'GHA', 'KEN', 'TZA', 'ETH', 'COD',
  'LUX', 'ISL', 'EST', 'LTU', 'UZB', 'NPL', 'MNG', 'KHM', 'FJI', 'PNG',
  'HKG', 'MAC', 'XKX', 'PRI',
];
const PILOT_METRICS = [
  'gdp_growth_annual',
  'central_gov_debt_pct_gdp',
  'internet_users_pct',
  'military_expenditure_pct_gdp',
  'gini_index',
];

function args() {
  const [, , cmd, ...rest] = process.argv;
  const opts = {};
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i].startsWith('--')) opts[rest[i].slice(2)] = rest[i + 1];
  }
  return { cmd, opts };
}

function requireEnv() {
  const missing = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`Missing ${missing.join(', ')}. Run "vercel env pull .env.local" in the repo first.`);
    process.exit(2);
  }
}

function save(cmd, report) {
  const file = path.join(ROOT, 'scripts', `empire-live-${cmd}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`\nReport written to ${path.relative(ROOT, file)}`);
}

async function logRun(supabase, source, startedAt, status, rowsWritten, note, validation) {
  try {
    await supabase.from('ingest_runs').insert({
      source,
      started_at: new Date(startedAt).toISOString(),
      finished_at: new Date().toISOString(),
      status,
      rows_written: rowsWritten,
      note: String(note).slice(0, 300),
      validation: String(validation ?? '').slice(0, 300),
    });
  } catch {
    /* logging is best effort */
  }
}

const near = (a, b) => Math.abs(Number(a) - Number(b)) <= 1e-6 * Math.max(1, Math.abs(Number(b)));

async function pilot(supabase, mods) {
  const { syncAllSources } = mods.sync;
  const { METRIC_REGISTRY, WB_BASE } = mods.wb;
  const { fetchJson } = mods.http;
  console.log(`Pilot: ${PILOT_METRICS.length} indicators x ${PILOT_COUNTRIES.length} economies, 2015-2024`);
  console.log('  Writes raw observations only (country_scores_raw). It never refreshes the staging');
  console.log('  scores and never stages or publishes a snapshot, so the published rankings cannot change.');
  const probes = [];
  for (const m of ['central_gov_debt_pct_gdp', 'internet_users_pct']) {
    // eslint-disable-next-line no-await-in-loop
    const p = await probeProvider(METRIC_REGISTRY[m].seriesId);
    probes.push(p);
    console.log(
      `  provider ${p.seriesId}: HTTP ${p.httpStatus}, page ${p.page}/${p.pages}, ${p.total} rows total, ` +
        `${p.nullValues} null values, ${p.aggregatesInResponse} aggregate rows (filtered out), lastupdated ${p.lastUpdated}; row fields: ${p.rowKeys.join(', ')}`,
    );
  }
  const run = await syncAllSources({
    yearStart: 2015,
    yearEnd: 2024,
    metricIds: PILOT_METRICS,
    countries: PILOT_COUNTRIES,
    publish: false,
    budgetMs: 15 * 60_000,
  });
  console.log(`  status ${run.status}, ${run.fetched} observations fetched, ${run.rowsWritten} rows written`);

  // Verify stored values against a fresh single-country provider response.
  const checks = [];
  for (const metricId of PILOT_METRICS) {
    const seriesId = METRIC_REGISTRY[metricId].seriesId;
    for (const iso of ['USA', 'NGA', 'FJI', 'HKG', 'XKX', 'EST']) {
      // eslint-disable-next-line no-await-in-loop
      const body = await fetchJson(
        `${WB_BASE}/country/${iso}/indicator/${seriesId}?format=json&date=2015:2024&per_page=100`,
        { timeoutMs: 30000, retries: 3 },
      ).catch((e) => ({ error: String(e?.message || e) }));
      const provider = Array.isArray(body?.[1]) ? body[1].filter((r) => r.value != null) : [];
      // eslint-disable-next-line no-await-in-loop
      const { data: stored } = await supabase
        .from('country_scores_raw')
        .select('year, raw_value')
        .eq('country_iso3', iso)
        .eq('metric_id', metricId)
        .gte('year', 2015)
        .lte('year', 2024);
      const storedBy = new Map((stored || []).map((r) => [r.year, Number(r.raw_value)]));
      let match = 0;
      const mismatch = [];
      for (const r of provider) {
        const y = Number(r.date);
        if (storedBy.has(y) && near(storedBy.get(y), r.value)) match += 1;
        else mismatch.push({ year: y, provider: r.value, stored: storedBy.get(y) ?? null });
      }
      checks.push({ iso, metricId, providerValues: provider.length, stored: storedBy.size, match, mismatch: mismatch.slice(0, 5) });
    }
  }
  const bad = checks.filter((c) => c.mismatch.length);
  console.log(`  verification: ${checks.length} country-indicator pairs, ${bad.length} with mismatches`);
  for (const c of checks) {
    console.log(`    ${c.iso} ${c.metricId}: provider ${c.providerValues}, stored ${c.stored}, matching ${c.match}`);
  }

  const codes = new Set(PILOT_COUNTRIES);
  const wgi = await mods.wgi.ingestWgi(supabase, { codes, concepts: ['rl'], yearStart: 2015 });
  const rl = wgi.report[0];
  console.log(
    `  WGI Rule of Law: estimate series ${rl.estimate.seriesId ?? 'NOT FOUND'} (${rl.estimate.rows} rows, release ${rl.estimate.lastUpdated ?? 'n/a'}), ` +
      `score ${rl.score.seriesId ?? 'NOT FOUND'}, std error ${rl.stdError.seriesId ?? 'not available'}, sources ${rl.nSources.seriesId ?? 'not available'}`,
  );
  const published = await mods.publish.readPublishedSnapshot(supabase);
  console.log(`  published snapshot after the pilot: #${published.snapshot?.id ?? 'none'} (unchanged by design)`);
  return { probes, run, checks, wgi, publishedAfter: published.snapshot?.id ?? null, ok: run.status === 'complete' && bad.length === 0 && probes.every((p) => p.httpStatus === 200) };
}

function windows(from, to, size) {
  const out = [];
  for (let end = to; end >= from; end -= size) out.push([Math.max(from, end - size + 1), end]);
  return out;
}

async function backfill(supabase, mods, opts) {
  const { syncAllSources } = mods.sync;
  const from = Number(opts.from ?? 2001);
  const to = Number(opts.to ?? new Date().getUTCFullYear());
  const size = Number(opts.window ?? 8);
  const plan = windows(from, to, size);
  console.log(`Backfill ${from}-${to} in ${plan.length} windows: ${plan.map((w) => w.join('-')).join(', ')}`);
  const report = [];
  let allComplete = true;
  const countRows = async (y0, y1) => {
    const { count } = await supabase
      .from('country_scores_raw')
      .select('id', { count: 'exact', head: true })
      .gte('year', y0)
      .lte('year', y1);
    return count ?? 0;
  };
  for (const [y0, y1] of plan) {
    const before = await countRows(y0, y1);
    const t0 = Date.now();
    let pending = null;
    let attempt = 0;
    let last = null;
    while (attempt < 4) {
      attempt += 1;
      // eslint-disable-next-line no-await-in-loop
      last = await syncAllSources({
        yearStart: y0,
        yearEnd: y1,
        publish: false,
        budgetMs: 20 * 60_000,
        ...(pending ? { metricIds: pending } : {}),
      });
      const left = (last.indicators || []).filter((r) => !r.complete).map((r) => r.metricId);
      console.log(`  ${y0}-${y1} attempt ${attempt}: ${last.status}, ${last.rowsWritten} rows, ${left.length} indicators left`);
      report.push({ window: [y0, y1], attempt, status: last.status, rowsWritten: last.rowsWritten, left, errors: last.errors });
      if (!left.length) break;
      pending = left;
    }
    if ((last?.indicators || []).some((r) => !r.complete)) allComplete = false;
    const after = await countRows(y0, y1);
    const written = report.filter((r) => r.window[0] === y0).reduce((n, r) => n + (r.rowsWritten || 0), 0);
    const summary = {
      window: [y0, y1],
      rowsBefore: before,
      rowsAfter: after,
      inserted: after - before,
      updated: Math.max(0, written - (after - before)),
      seconds: Math.round((Date.now() - t0) / 1000),
      failed: (last?.indicators || []).filter((r) => !r.complete).map((r) => `${r.metricId}: ${r.error || 'incomplete'}`),
      unavailable: (last?.indicators || []).filter((r) => r.unavailable).map((r) => `${r.metricId}: ${r.note || 'not served by the provider'}`),
      countries: last?.countriesWithObservations ?? null,
    };
    report.push({ summary });
    console.log(
      `  ${y0}-${y1}: ${summary.inserted} inserted, ${summary.updated} updated, ${summary.countries ?? '?'} economies, ${summary.seconds}s` +
        (summary.failed.length ? `; FAILED ${summary.failed.join('; ')}` : '') +
        (summary.unavailable.length ? `; unavailable ${summary.unavailable.join('; ')}` : ''),
    );
  }
  let publication = null;
  if (allComplete) {
    const { error } = await supabase.rpc('refresh_empire_scores_mat');
    if (error) {
      publication = { published: false, error: `refresh: ${error.message}` };
    } else {
      publication = await mods.publish.stageAndPublish(supabase, {
        complete: true,
        sourceVintage: { world_bank: { last_fetched_at: new Date().toISOString(), years: [from, to], mode: 'backfill' } },
        notes: `empire-live backfill ${from}-${to}`,
      });
    }
  } else {
    console.log('  Some indicators did not complete: NOT publishing. Re-run backfill to resume.');
  }
  if (publication) {
    const failed = (publication.validation?.checks || []).filter((c) => !c.ok);
    console.log(
      publication.published
        ? `  Published snapshot ${publication.snapshotId}: year ${publication.validation.observationYear}, ${publication.validation.eligibleSovereign} sovereign states eligible`
        : `  Not published: ${publication.error || failed.map((c) => `${c.id} (${c.detail})`).join('; ')}`,
    );
  }
  return { windows: report, allComplete, publication };
}

async function audit(supabase, mods) {
  const count = async (table, build = (q) => q) => {
    const { count: n, error } = await build(supabase.from(table).select('*', { count: 'exact', head: true }));
    return error ? `error: ${error.message}` : n;
  };
  const out = {
    registry: await count('empire_countries'),
    rawObservations: await count('country_scores_raw'),
    stagingScores: await count('country_dimension_scores_mat'),
    wgiObservations: await count('country_indicator_observations', (q) => q.like('indicator_id', 'wgi_%')),
  };
  const { snapshot } = await mods.publish.readPublishedSnapshot(supabase);
  out.published = snapshot
    ? { id: snapshot.id, year: snapshot.observation_year, methodology: snapshot.methodology_version, publishedAt: snapshot.published_at }
    : null;
  out.coverage = await mods.publish.yearCoverage(supabase, null).catch((e) => String(e.message));
  console.log(JSON.stringify(out, null, 2));
  return out;
}

async function shadow(mods) {
  const ids = ['wgi_va_est', 'wgi_pv_est', 'wgi_ge_est', 'wgi_rq_est', 'wgi_rl_est', 'wgi_cc_est'];
  const data = await mods.store.getCountryIndicators({ indicatorIds: ids });
  if (!data || !data.observations.length) {
    console.log('No WGI observations yet: run the wgi command first.');
    return { ok: false };
  }
  const years = ids.map((id) => data.coverage[id]?.lastYear).filter(Number.isFinite);
  const year = Math.min(...years);
  const corr = mods.shadow.correlationMatrix(data.observations, ids, year);
  console.log(`WGI correlations, ${year} (Pearson; n per pair in brackets)`);
  console.log(`          ${ids.map((i) => i.slice(4, 6).toUpperCase().padStart(7)).join('')}`);
  corr.pearson.forEach((row, i) =>
    console.log(
      `  ${ids[i].slice(4, 6).toUpperCase().padEnd(6)}${row.map((v, j) => (v == null ? '      -' : `${v.toFixed(2).padStart(6)}`) + (i === j ? ` ` : ' ')).join('')}  [${corr.n[i][i]}]`,
    ),
  );
  const snap = await mods.store.getEmpireSnapshot();
  const model = mods.model.buildEmpireModel(snap);
  const shadowYear = Math.min(snap.year, year);
  const g = mods.shadow.governanceShadow(model, data.observations, shadowYear);
  console.log(
    `\nProposed governance mapping on snapshot ${snap.snapshot?.id ?? '(staging)'} (scores ${snap.year}, WGI ${shadowYear}): ` +
      `+${g.added.join(', +')}; ranked ${g.baselineRanked} -> ${g.shadowRanked}; ${g.movedFivePlus} move 5+ places; governance weight ${(g.governanceWeight * 100).toFixed(1)}%`,
  );
  for (const c of g.changes.filter((x) => x.delta != null).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 15))
    console.log(`  ${c.name.padEnd(28)} ${String(c.before).padStart(4)} -> ${String(c.after).padStart(4)}`);
  return { ok: true, correlation: corr, governance: g };
}

async function main() {
  const { cmd, opts } = args();
  const COMMANDS = ['preflight', 'pilot', 'backfill', 'wgi', 'series', 'publish', 'audit', 'shadow'];
  if (!COMMANDS.includes(cmd)) {
    console.log(`Usage: empire-live.mjs <${COMMANDS.join('|')}> [--from 2001 --to 2026 --window 8]`);
    process.exit(1);
  }
  if (cmd === 'preflight') {
    const r = await preflight();
    save('preflight', r);
    process.exit(r.ok ? 0 : 3);
  }
  requireEnv();
  const [supa, sync, wb, http, wgi, publish, store, shadowMod, model, wdi] = await Promise.all([
    import('@/lib/supabase/server'),
    import('@/lib/empire/sync'),
    import('@/lib/empire/sources/world-bank'),
    import('@/lib/http/fetch-json'),
    import('@/lib/empire/wgi'),
    import('@/lib/empire/snapshot-publish'),
    import('@/lib/empire-public-store'),
    import('@/lib/empire/shadow-analysis'),
    import('@/app/datasets/oecd-macro/oecd-empire-model'),
    import('@/lib/empire/wdi-extra'),
  ]);
  const supabase = supa.getServerSupabase();
  const mods = { sync, wb, http, wgi, publish, store, shadow: shadowMod, model };
  const startedAt = Date.now();
  let report;
  let status = 'complete';
  let rows = 0;
  if (cmd === 'pilot') {
    report = await pilot(supabase, mods);
    status = report.ok ? 'complete' : 'partial';
    rows = report.run.rowsWritten + report.wgi.rowsWritten;
  } else if (cmd === 'backfill') {
    report = await backfill(supabase, mods, opts);
    status = report.allComplete ? 'complete' : 'partial';
    rows = report.windows.reduce((n, w) => n + (w.rowsWritten || 0), 0);
  } else if (cmd === 'wgi') {
    const registry = await store.readEmpireRegistry(supabase);
    report = await wgi.ingestWgi(supabase, {
      codes: new Set(registry.map((c) => c.code)),
      yearStart: Number(opts.from ?? wgi.WGI_FIRST_YEAR),
    });
    for (const r of report.report) {
      console.log(
        `  ${r.name}: estimate ${r.estimate.seriesId ?? 'NOT FOUND'} ${r.estimate.rows} rows / ${r.estimate.countries} economies, ` +
          `score ${r.score.seriesId ?? 'NOT FOUND'} ${r.score.rows} rows, std error ${r.stdError.seriesId ?? 'n/a'}, written ${r.rowsWritten}`,
      );
    }
    status = report.complete ? 'complete' : 'partial';
    rows = report.rowsWritten;
  } else if (cmd === 'publish') {
    const { error } = await supabase.rpc('refresh_empire_scores_mat');
    report = error ? { published: false, error: error.message } : await publish.stageAndPublish(supabase, { notes: 'empire-live publish' });
    console.log(JSON.stringify(report, null, 2));
    status = report.published ? 'complete' : 'partial';
  } else if (cmd === 'series') {
    const registry = await store.readEmpireRegistry(supabase);
    report = await wdi.ingestWdiExtra(supabase, {
      codes: new Set(registry.map((c) => c.code)),
      yearStart: Number(opts.from ?? 2001),
    });
    for (const r of report.report)
      console.log(`  ${r.seriesId}: ${r.rows} rows / ${r.countries} economies, written ${r.rowsWritten}${r.error ? `, ERROR ${r.error}` : ''}`);
    status = report.complete ? 'complete' : 'partial';
    rows = report.rowsWritten;
  } else if (cmd === 'shadow') {
    report = await shadow(mods);
    status = report.ok ? 'complete' : 'partial';
  } else {
    report = await audit(supabase, mods);
  }
  await logRun(supabase, `empire-live-${cmd}`, startedAt, status, rows, `empire-live ${cmd}`, JSON.stringify({ status }));
  save(cmd, report);
  process.exit(status === 'complete' ? 0 : 3);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/**
 * Regression tests for the security guard helpers added in the Sep 2026
 * security sweep (src/lib/sanitize.js). Run directly:
 *   node scripts/check-security-guards.mjs   (wired as `npm run test:security`)
 *
 * These exist so the vulnerabilities they close cannot be silently
 * reintroduced: open redirect via protocol-relative paths, javascript: URLs
 * in user-submitted link fields.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { safeInternalPath, httpUrlOrNull } from '../src/lib/sanitize.js';

// ── safeInternalPath: post-auth redirect validation ────────────────────────

test('safeInternalPath accepts normal internal paths', () => {
  assert.equal(safeInternalPath('/home'), '/home');
  assert.equal(safeInternalPath('/org-team-hub?tab=1'), '/org-team-hub?tab=1');
});

test('safeInternalPath rejects protocol-relative outbound redirects', () => {
  assert.equal(safeInternalPath('//evil.com'), '/home');
  assert.equal(safeInternalPath('//evil.com/phish'), '/home');
});

test('safeInternalPath rejects backslash-based outbound redirects', () => {
  assert.equal(safeInternalPath('/\\evil.com'), '/home');
});

test('safeInternalPath rejects absolute URLs and garbage', () => {
  assert.equal(safeInternalPath('https://evil.com'), '/home');
  assert.equal(safeInternalPath('javascript:alert(1)'), '/home');
  assert.equal(safeInternalPath(null), '/home');
  assert.equal(safeInternalPath(undefined), '/home');
  assert.equal(safeInternalPath(42), '/home');
});

test('safeInternalPath rejects control-character bypasses (F-06)', () => {
  for (const evil of [
    '/\t/evil.com',
    '/\n/evil.com',
    '/\r\n//evil.com',
    decodeURIComponent('/%09/evil.com'),
    decodeURIComponent('/%0d%0a/evil.com/verify'),
    '/ /evil.com',
    '/\u007f/evil.com',
    '/a\\b',
  ]) {
    assert.equal(safeInternalPath(evil), '/home', JSON.stringify(evil));
  }
});

test('safeInternalPath keeps query and hash, normalises dot segments in place', () => {
  assert.equal(safeInternalPath('/settings?tab=security#mfa'), '/settings?tab=security#mfa');
  assert.equal(safeInternalPath('/a/../home'), '/home');
  assert.equal(safeInternalPath('/%2Fevil.com'), '/%2Fevil.com');
});

test('safeInternalPath honors a custom fallback', () => {
  assert.equal(safeInternalPath('//evil.com', '/org-team-hub'), '/org-team-hub');
});

// ── httpUrlOrNull: user-submitted link fields ──────────────────────────────

test('httpUrlOrNull accepts http(s) URLs and trims', () => {
  assert.equal(httpUrlOrNull('https://example.com/deck.pdf'), 'https://example.com/deck.pdf');
  assert.equal(httpUrlOrNull('  http://example.com  '), 'http://example.com');
});

test('httpUrlOrNull rejects javascript:, data:, and relative values', () => {
  assert.equal(httpUrlOrNull('javascript:alert(1)'), null);
  assert.equal(httpUrlOrNull('data:text/html,<script>1</script>'), null);
  assert.equal(httpUrlOrNull('//evil.com'), null);
  assert.equal(httpUrlOrNull('example.com'), null);
  assert.equal(httpUrlOrNull(''), null);
  assert.equal(httpUrlOrNull(null), null);
});

test('httpUrlOrNull caps length', () => {
  const long = 'https://example.com/' + 'a'.repeat(5000);
  assert.equal(httpUrlOrNull(long, 400)?.length, 400);
});

// ── CSV formula-injection neutralization contract ──────────────────────────
// The exporters each embed the same prefix rule; assert the canonical regex
// classifies correctly so a future "simplification" shows up here.

const needsNeutralizing = (s) => /^[=+\-@\t\r]/.test(s);

test('CSV formula prefixes are detected', () => {
  for (const bad of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tX', '\rX']) {
    assert.equal(needsNeutralizing(bad), true, bad);
  }
  for (const ok of ['AAPL', '1.23', 'plain text', '(=inner)']) {
    assert.equal(needsNeutralizing(ok), false, ok);
  }
});

// ── Public-key exposure (Oct 2026 HAR lockdown) ────────────────────────────
// Dataset tables are closed to the public (anon) key; the browser reaches them
// only through server routes. These checks stop a client-side read, or a
// public copy of the admin list, from coming back.

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(m?js|jsx)$/.test(name)) out.push(p);
  }
  return out;
}

const SRC = walk(new URL('../src', import.meta.url).pathname);
const LOCKED_PREFIXES =
  /from\(\s*['"`](congress_|congressional_trades|contract_awards_resolved|contractor_|country_scores_raw|dimension_metric_map|earnings_|echo_article_chunks|empire_|eyes_|ezq_|fec_|gov_contract_|house_|institution_registry|institutional_holdings_cache|lobbying_|oecd_|personas|politician_annual_performance|polymarket_market_index|prediction_market_index|prediction_market_snapshots|sec_|senate_|snaptrade_brokerages_cache|ticker_sectors|usaspending_contract_awards|whale_moves)/;

test('no client component reads a locked dataset table directly', () => {
  const offenders = SRC.filter((p) => {
    const s = readFileSync(p, 'utf8');
    const isClient = /^\s*['"]use client['"]/m.test(s) || s.includes('@/lib/supabase-browser');
    return isClient && LOCKED_PREFIXES.test(s);
  });
  assert.deepEqual(offenders, []);
});

test('the admin allowlist never ships to the browser', () => {
  const offenders = SRC.filter((p) => readFileSync(p, 'utf8').includes('NEXT_PUBLIC_ADMIN_EMAILS'));
  assert.deepEqual(offenders, []);
});

test('browser code reads other users through public_profiles, not profiles(*)', () => {
  const offenders = SRC.filter((p) => {
    if (p.includes('/_legacy/') || p.endsWith('/profile/ProfilePageClient.jsx')) return false;
    const s = readFileSync(p, 'utf8');
    if (!s.includes('@/lib/supabase-browser')) return false;
    return /from\(\s*['"]profiles['"]\s*\)\s*\.select\(\s*['"]\*['"]/.test(s);
  });
  assert.deepEqual(offenders, []);
});

// ── Nov 2026 hardening (20-vector review) ──────────────────────────────────
// Source-level guards: each one fails if the vulnerable form comes back.

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('middleware always runs on /api, whatever the last path segment', () => {
  const src = read('src/middleware.js');
  assert.match(src, /'\/api\/:path\*'/, 'matcher must list /api/:path*');
  /* The image-extension pattern alone would skip /api/x/y.png. */
  const first = new RegExp(
    '^/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)$',
  );
  assert.equal(first.test('/api/comps/AAPL.png'), false);
});

test('x-ezana-uid is stripped on every middleware branch that forwards headers', () => {
  const src = read('src/middleware.js');
  const strips = src.match(/\.delete\('x-ezana-uid'\)/g) || [];
  assert.ok(strips.length >= 2, 'strip on the /v1 branch and the main branch');
});

test('MFA level is never read from an unverified Authorization header', () => {
  for (const f of ['src/lib/api-guard.js', 'src/lib/auth/assurance.js'])
    assert.doesNotMatch(read(f), /headers\.get\(\s*['"]authorization['"]/i, f);
  assert.match(read('src/lib/auth/assurance.js'), /await assurance\(ctx\)/);
});

test('no Math.random() in auth routes', () => {
  const offenders = SRC.filter(
    (p) => /src\/app\/api\/auth\//.test(p) && /Math\.random\(/.test(readFileSync(p, 'utf8')),
  );
  assert.deepEqual(offenders, []);
});

test('shared secrets are compared in constant time', () => {
  const plain =
    /(===|!==)\s*(`Bearer \$\{|process\.env\.(CRON_SECRET|ADMIN_LOCK_SECRET)\b|ADMIN_SECRET\b|secret\s*[;)])/;
  const offenders = SRC.filter(
    (p) => /src\/(app\/api|lib)\//.test(p) && plain.test(readFileSync(p, 'utf8')),
  );
  assert.deepEqual(offenders, []);
});

test('reserved usernames are refused', async () => {
  const { isValidUsername } = await import('../src/lib/auth/password-rules.js');
  for (const bad of [
    'admin',
    'support',
    'ezana',
    'ezana_support',
    'ezanateam',
    'Noah',
    'nоah',
    'a'.repeat(52),
  ]) {
    assert.equal(isValidUsername(bad), false, bad);
  }
  for (const ok of ['noah_a', 'quant42', 'lazar']) assert.equal(isValidUsername(ok), true, ok);
});

test('taking tags out of a text leaves none behind, and keeps a plain "less than"', async () => {
  const { withoutTags } = await import('../src/lib/text/without-tags.js');
  assert.equal(withoutTags('a<b>b</b>c', ''), 'abc');
  assert.equal(withoutTags('P/E < 20 and growth > 5', ''), 'P/E < 20 and growth > 5');
  assert.equal(withoutTags('x<SCRIPT src=1>alert(1)</script >y', ''), 'xy');
  assert.equal(withoutTags('x<style>p{}', ''), 'x', 'a script or style that never ends');
  for (const s of [
    '<scr<b>ipt>x',
    '<<b>script>x</script>',
    '<<b><i>img src=x onerror=1>',
    '<!--<b>-->',
  ])
    assert.doesNotMatch(withoutTags(s, ''), /<[a-z/!?][^>]*>/i, s);
  const start = Date.now();
  withoutTags('<b'.repeat(200000) + '<script>'.repeat(50000));
  assert.ok(Date.now() - start < 1000, 'time grows with the length and no faster');
});

test('a text from outside cannot keep a pattern busy', async () => {
  const { cleanFilerName } = await import('../src/lib/sonar/composer/ownership.js');
  assert.equal(cleanFilerName('MORGAN STANLEY (MS, MS-PA)'), 'MORGAN STANLEY');
  assert.equal(cleanFilerName('MORGAN STANLEY'), 'MORGAN STANLEY');
  const start = Date.now();
  cleanFilerName(`X (${'-'.repeat(5000)}!`);
  assert.ok(Date.now() - start < 1000);
});

#!/usr/bin/env node
/* The made-up accounts and councils of a staging database (docs/security/STAGING_PLAN.md). Refuses to run
   anywhere but on staging. Can be run again: it updates what is there. The one password of all accounts comes
   from STAGING_PASSWORD, and is never printed.
   Usage: EZANA_ENV=staging STAGING_PASSWORD=… node scripts/staging/seed.mjs [--dry] */
import { pathToFileURL } from 'node:url';
import { ACCOUNTS, ORGS } from '../app-context/accounts.mjs';
import { unsafeForStaging } from '../../src/lib/env-guard/staging.js';

/** Every row, from the same list of accounts the authorization tests use. Pure. */
export function rows() {
  return {
    organizations: Object.values(ORGS).map((o) => ({
      ...o,
      slug: o.name.toLowerCase().replace(/\W+/g, '-'),
      email_domain: 'example.test',
    })),
    org_members: ACCOUNTS.flatMap((a) => [
      ...a.orgs.map(([org_id, role]) => ({ user_id: a.id, org_id, role, is_active: true })),
      ...(a.formerOrgs || []).map(([org_id, role]) => ({
        user_id: a.id,
        org_id,
        role,
        is_active: false,
      })),
    ]),
    partners: ACCOUNTS.filter((a) => a.partner || a.formerPartner).map((a) => ({
      user_id: a.id,
      display_name: a.key,
      status: a.partner ? 'active' : 'revoked',
    })),
    admin_users: ACCOUNTS.filter((a) => a.admin).map((a) => ({
      user_id: a.id,
      role: a.key === 'admin' ? 'staff' : 'super_admin',
      status: 'active',
      reason: 'Made-up staging account',
    })),
    ...work(),
  };
}

/* Invented work, so that every screen has something and nothing in it is anyone's. Fixed ids: a second run changes
   the same rows. AAA, BBB and CCC are not companies. */
const made = (n) => `00000000-0000-4000-9000-0000000000${String(n).padStart(2, '0')}`;
function work() {
  const at = (days) => new Date(Date.UTC(2026, 0, 2 + days, 15)).toISOString();
  const by = (key) => ACCOUNTS.find((a) => a.key === key).id;
  const [one, two] = Object.keys(ORGS);
  const holding = (n, org_id, ticker, shares, avg_cost, current_price) => ({
    id: made(n),
    org_id,
    ticker,
    name: `Made-up company ${ticker}`,
    shares,
    avg_cost,
    current_price,
    sector: 'Industrials',
    source: 'manual',
    added_by_user_id: by('all-three'),
  });
  const run = (n, key, question, scope, org_id = null) => ({
    id: made(n),
    user_id: by(key),
    org_id,
    status: 'complete',
    question,
    depth: 'standard',
    created_at: at(n),
    report: {
      headline: `Made-up answer ${n}`,
      summary: 'Invented for staging. Not research.',
      takeaways: ['Nothing here is a real figure.'],
      evidence: [{ title: 'Made-up source', url: 'https://example.test/source' }],
      dataScope: { scope, context: org_id ? 'org' : 'personal', rule: 2, reasons: [] },
    },
  });
  return {
    mock_trades: ['personal', 'personal-partner', 'all-three'].flatMap((key, i) => [
      {
        id: made(10 + i * 2),
        user_id: by(key),
        ticker: 'AAA',
        quantity: 10,
        price: 100,
        trade_type: 'buy',
        total_amount: 1000,
        created_at: at(i),
      },
      {
        id: made(11 + i * 2),
        user_id: by(key),
        ticker: 'BBB',
        quantity: 5,
        price: 40,
        trade_type: 'buy',
        total_amount: 200,
        created_at: at(i + 1),
      },
    ]),
    org_positions: [
      holding(20, one, 'AAA', 100, 50, 60),
      holding(21, one, 'BBB', 40, 90, 80),
      holding(22, two, 'CCC', 75, 20, 22),
    ],
    org_research_notes: [
      [30, one, 'all-three'],
      [31, two, 'two-councils'],
    ].map(([n, org_id, key]) => ({
      id: made(n),
      org_id,
      author_id: by(key),
      title: `Made-up note ${n}`,
      body: 'Invented for staging. Not research.',
      visibility: 'org',
    })),
    sonar_research_runs: [
      run(40, 'personal', 'A made-up public question', 'public'),
      run(41, 'personal', 'A made-up question about my portfolio', 'private'),
      run(42, 'council', 'A made-up council question', 'private', one),
      run(43, 'two-councils', 'A made-up question of the other council', 'private', two),
    ],
  };
}

export function refuse(env) {
  const no = env.EZANA_ENV === 'staging' ? unsafeForStaging(env) : ['EZANA_ENV is not staging'];
  if (!env.SUPABASE_SERVICE_ROLE_KEY) no.push('SUPABASE_SERVICE_ROLE_KEY is not set');
  if (String(env.STAGING_PASSWORD || '').length < 16)
    no.push('STAGING_PASSWORD needs 16 characters or more');
  return no;
}

export async function seed(db, password) {
  for (const a of ACCOUNTS) {
    const { error } = await db.auth.admin.createUser({
      id: a.id,
      email: a.email,
      password,
      email_confirm: true, // so that no message is ever sent
      user_metadata: { full_name: `Test ${a.key}` },
      ...(a.disabled ? { ban_duration: '87600h' } : {}),
    });
    if (error && !/already/i.test(error.message)) throw new Error(`${a.key}: ${error.message}`);
  }
  const KEY = {
    organizations: 'id',
    org_members: 'user_id,org_id',
    partners: 'user_id',
    admin_users: 'user_id',
  };
  /* Everything else has an id of its own. */
  for (const [table, list] of Object.entries(rows())) {
    const { error } = await db.from(table).upsert(list, { onConflict: KEY[table] || 'id' });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv.includes('--dry')) {
    for (const [t, l] of Object.entries(rows())) console.log(`${t}: ${l.length} rows`);
  } else {
    const no = refuse(process.env);
    if (no.length) {
      console.error(`Not run: ${no.join('; ')}`);
      process.exit(1);
    }
    const { createClient } = await import('@supabase/supabase-js');
    const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
    await seed(
      createClient(url, key, { auth: { persistSession: false } }),
      process.env.STAGING_PASSWORD,
    );
    console.log(`✔ ${ACCOUNTS.length} made-up accounts and ${Object.keys(ORGS).length} councils`);
  }
}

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
  for (const [table, list] of Object.entries(rows())) {
    const { error } = await db.from(table).upsert(list, { onConflict: KEY[table] });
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

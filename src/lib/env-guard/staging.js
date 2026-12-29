/**
 * Staging must not be able to touch production, real money or real people. With EZANA_ENV=staging the
 * server refuses to start while one setting could do so. No imports, so scripts can use it too.
 */
/** Not a secret: it is in the address of every request the site makes. */
export const PRODUCTION_DATABASE = 'jhdzpadfzrhiekcfgtai';

/** The settings that make a staging environment unsafe. Names only, never a value. */
export function unsafeForStaging(env) {
  const no = [];
  const has = (k) => Boolean(String(env[k] || '').trim());
  if (!has('NEXT_PUBLIC_SUPABASE_URL')) no.push('NEXT_PUBLIC_SUPABASE_URL is not set');
  for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL', 'DATABASE_URL', 'SUPABASE_DB_URL'])
    if (String(env[k] || '').includes(PRODUCTION_DATABASE)) no.push(`${k} is production`);
  /* A Supabase key says inside for which project it was made. */
  for (const k of ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
    const body = String(env[k] || '').split('.')[1];
    if (body && Buffer.from(body, 'base64url').toString('utf8').includes(PRODUCTION_DATABASE))
      no.push(`${k} is for production`);
  }
  if (has('STRIPE_SECRET_KEY') && !/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY.trim()))
    no.push('STRIPE_SECRET_KEY is not a test key');
  if (has('PLAID_ENV') && env.PLAID_ENV.trim() !== 'sandbox') no.push('PLAID_ENV is not sandbox');
  if (has('ALPACA_ENV') && !/^(sandbox|paper)$/.test(env.ALPACA_ENV.trim()))
    no.push('ALPACA_ENV is not sandbox');
  if (has('ALPACA_BROKER_BASE_URL') && !/sandbox|paper/.test(env.ALPACA_BROKER_BASE_URL))
    no.push('ALPACA_BROKER_BASE_URL is not the sandbox');
  if (has('SNAPTRADE_CONSUMER_KEY'))
    no.push('SNAPTRADE_CONSUMER_KEY is set: it has no sandbox here');
  /* A real Resend key delivers. The placeholder is `re_staging_off`. */
  if (has('RESEND_API_KEY') && env.RESEND_API_KEY.trim() !== 're_staging_off')
    no.push('RESEND_API_KEY can send real email');
  if (has('VAPID_PRIVATE_KEY')) no.push('VAPID_PRIVATE_KEY can send real notifications');
  if (/^https?:\/\/(www\.)?ezana\.world/.test(env.NEXT_PUBLIC_SITE_URL || ''))
    no.push('NEXT_PUBLIC_SITE_URL is the live site');
  if (env.VERCEL_ENV === 'production') no.push('EZANA_ENV=staging is set on Production');
  return no;
}

/** Production keys a preview of a branch has no need for. Names only. */
export const NEVER_IN_PREVIEW = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'DATABASE_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'PLAID_SECRET',
  'ALPACA_API_SECRET',
  'ALPACA_BROKER_API_SECRET',
  'SNAPTRADE_CONSUMER_KEY',
  'RESEND_API_KEY',
  'VAPID_PRIVATE_KEY',
  'CRON_SECRET',
  'ADMIN_LOCK_SECRET',
  'APP_CONTEXT_SECRET',
  'TOKEN_ENCRYPTION_KEY',
];

/** Which of them this preview was given. The setting is Vercel's; this only makes a mistake visible. */
export function keysInPreview(env) {
  if (env.VERCEL_ENV !== 'preview' || env.EZANA_ENV === 'staging') return [];
  return NEVER_IN_PREVIEW.filter((k) => String(env[k] || '').trim());
}

/** Called once when the server starts. */
export function assertHarmlessStaging(env = process.env) {
  const given = keysInPreview(env);
  if (given.length) console.error('[preview-guard] this preview holds:', given.join(', '));
  if (env.EZANA_ENV !== 'staging') return;
  const no = unsafeForStaging(env);
  /* On Production a stray setting must not take the site down: it is reported instead. */
  if (env.VERCEL_ENV === 'production') return void console.error('[staging-guard]', no.join('; '));
  if (no.length) throw new Error(`Staging does not start: ${no.join('; ')}`);
}

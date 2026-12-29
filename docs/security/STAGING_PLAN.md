# Staging environment plan

**Status: planned. Nothing is created and nothing is charged.** It needs the owner's yes, because it
costs money.

Today every change is tested on throwaway local databases and then goes to production. Staging is
the missing step: the same app and the same database rules, with made-up people and money.

## Cost

| Part                                                      | Monthly               | Note                                                             |
| --------------------------------------------------------- | --------------------- | ---------------------------------------------------------------- |
| Second Supabase project, smallest size (Micro), always on | about $10             | The organization is already on Pro. Billed by the hour           |
| Vercel custom environment "staging"                       | $0                    | One per project is included on Pro                               |
| Vercel usage by staging                                   | a few dollars at most | Counts toward the same included usage. Scheduled jobs do not run |
| Stripe, Plaid and Alpaca sandboxes                        | $0                    | Test keys                                                        |
| Market data                                               | $0 extra              | Staging uses the built-in samples (`FMP_SAMPLE_MODE`)            |
| Claude API for Sonar tests                                | $5 to $20             | Its own key with a monthly limit                                 |
| **Total**                                                 | **about $15 to $35**  |                                                                  |

Prices were read on December 28, 2026 from supabase.com/pricing and vercel.com/docs. The cheaper
choice is to run the Supabase project only for test weeks: it can be deleted and rebuilt from the
steps below. A Supabase branch costs about the same ($0.01344 an hour) but lives inside the
production project, so a separate project is the safer choice.

## Shape

| Part          | Production              | Staging                                                             |
| ------------- | ----------------------- | ------------------------------------------------------------------- |
| App           | `main` to `ezana.world` | Branch `staging` to `staging.ezana.world`, behind Vercel sign-in    |
| Database      | Current project         | Its own project, same region and Postgres version                   |
| Accounts      | Real people             | The fourteen made-up accounts in `scripts/app-context/accounts.mjs` |
| Files         | Production storage      | Its own, empty at first                                             |
| Secrets       | Production              | All new. No value is shared with production                         |
| Email         | Resend                  | No key. Messages are not sent                                       |
| Brokers, bank | Live                    | Sandbox only                                                        |
| Payments      | Stripe live             | Stripe test mode, test prices                                       |
| Push          | Production keys         | Not set                                                             |
| Search        | Indexed                 | `noindex`, not reachable without a Vercel account                   |

## Settings that keep it harmless

| Setting                                                                               | Staging value                                                          |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, both Supabase keys                                        | The staging project                                                    |
| `STRIPE_SECRET_KEY`, price ids, webhook secret                                        | Test mode only (`sk_test_`)                                            |
| `PLAID_ENV`                                                                           | `sandbox`                                                              |
| `ALPACA_BROKER_BASE_URL`                                                              | The Alpaca sandbox address                                             |
| `RESEND_API_KEY`                                                                      | `re_staging_off`, so nothing can be delivered                          |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and its private key                                    | Not set                                                                |
| `CRON_SECRET`                                                                         | Its own. Vercel runs schedules in production only, so jobs run by hand |
| `APP_CONTEXT_SECRET`, `ADMIN_LOCK_SECRET`, `LOGIN_OTP_SECRET`, `TOKEN_ENCRYPTION_KEY` | New values                                                             |
| `NEXT_PUBLIC_SITE_URL`                                                                | `https://staging.ezana.world`                                          |
| `FMP_SAMPLE_MODE`                                                                     | `demo`                                                                 |
| `ADMIN_MFA_ENFORCED`                                                                  | `true`, to rehearse it before production                               |

**`EZANA_ENV=staging` is required.** With it the server refuses to start while any of these settings could
reach production, real money or real people (`src/lib/env-guard/staging.js`, `npm run test:staging`).

**Never import variables from Production** when creating the environment: that button copies the
live keys. Start empty and add each one.

## Made-up data

1. The accounts: each version alone and together, two councils with the same role in both, a member
   who left, a locked account, one of each administrator role, one with two-step sign-in.
2. Two councils with positions, research in each state, votes open and closed, a cohort with
   applicants and an assigned interviewer.
3. Portfolios with invented holdings, an active and a removed partner, each paid plan and none.

No customer data is copied, not even with names removed. Public reference data (filings, prices,
countries) may be loaded again from its source.

## Steps, after a yes

1. Create the Supabase project. Region us-west-2, Postgres 17, Micro.
2. Load the structure without any rows: a schema-only dump of production (`supabase db dump`, which
   leaves data out by default). The 360 files in `supabase/migrations` do not rebuild production by
   themselves, since some changes were made by hand, so the dump is the starting point. From then on
   every change is a file and runs on staging first.
3. Compare rules, functions and permissions of both databases with one query. They must match.
4. `node scripts/staging/seed.mjs`: the made-up accounts and councils. It refuses to run on anything but staging.
5. In Vercel: Settings, Environments, Create `staging`, follow the branch `staging`, add the
   settings above and the domain, and keep Deployment Protection on.
6. Run the checks: the browser tests with `E2E_BASE_URL`, then the list in
   the live-site steps from the private notes, for each account.

Building this takes the owner about 30 minutes of approvals and keys. The rest is scripted work.

## Afterwards

- A change to sign-in, database rules or administration runs on staging first, with the wrong person
  refused and the right person still working, and then goes to production.
- Rehearsed there first: SQL 6, 7 and 8 if they have not run, required two-step sign-in, and the
  framework upgrade.

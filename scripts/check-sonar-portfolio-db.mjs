#!/usr/bin/env node
/* Portfolio answers against a real database (Dec 26 2026).

   Starts a throwaway LOCAL Postgres (never production), applies the migrations, adds the
   organization tables with the policies the live database has (read from it on Dec 26 2026),
   and stores two readers, two councils and a former member, all synthetic. Then:
     1. what each signed-in reader can read and write directly (role `authenticated` + claims,
        what PostgREST does);
     2. what the portfolio loader returns when its own queries run in that database as the
        service role, where nothing but the loader's filters separates one reader from another.
   Skips when no Postgres binaries exist. Usage: npm run test:sonar-portfolio-db */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIVE_P1, MIGRATIONS } from './lib/live-schema.mjs';
import { startPg } from './lib/pg-harness.mjs';

const lib = (f) => import(`../src/lib/sonar/portfolio/${f}.js`);
const { runPortfolioResearch } = await lib('run-core');
const { portfolioIntent } = await lib('intent');
const { readPreviousPortfolio } = await lib('previous');
const { PORTFOLIOS, REFERENCE } = await import('../src/lib/sonar/dev/portfolio-fixtures.js');

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const M = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'; /* analyst in council 1 */
const N = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'; /* executive in council 2 */
const X = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'; /* left council 1 */
const O1 = '11111111-1111-4111-8111-111111111111';
const O2 = '22222222-2222-4222-8222-222222222222';
const RUN_A = 'a0000000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-26T12:00:00Z');

/* Live columns and policies. */
const ORG = `
create table if not exists public.organizations (id uuid primary key default gen_random_uuid(), name text);
create table if not exists public.org_members (id uuid primary key default gen_random_uuid(),
  user_id uuid, org_id uuid, role text, is_active boolean default true);
create table if not exists public.org_positions (id uuid primary key default gen_random_uuid(),
  org_id uuid not null, team_id uuid, ticker text not null, name text, shares numeric not null,
  avg_cost numeric not null, current_price numeric, sector text, source text, added_by_user_id uuid,
  is_active boolean not null default true, created_at timestamptz default now(), last_priced_at timestamptz);
create table if not exists public.org_fund_config (org_id uuid primary key, investment_thesis text,
  mandate_horizon text, investment_style text, focus_sectors text[] default '{}', excluded_sectors text[] default '{}');
create or replace function public.auth_org_ids() returns setof uuid language sql stable security definer
  set search_path to 'public' as $$
  select org_id from public.org_members where user_id = auth.uid() and is_active = true $$;
alter table public.org_members enable row level security;
alter table public.org_positions enable row level security;
alter table public.org_fund_config enable row level security;
create policy "Users read own org membership" on public.org_members for select using (user_id = auth.uid());
create policy "Org members read members" on public.org_members for select using (org_id in (select auth_org_ids()));
create policy "org members read org_positions" on public.org_positions for select using (exists (
  select 1 from org_members om where om.org_id = org_positions.org_id and om.user_id = auth.uid()));
create policy "service role manages org_positions" on public.org_positions for all
  using (auth.role() = 'service_role') with check (auth.role() = 'service_role');
create policy "members read fund config" on public.org_fund_config for select using (org_id in (
  select org_id from org_members where user_id = auth.uid() and is_active = true));
create policy "execs write fund config" on public.org_fund_config for all using (org_id in (
  select org_id from org_members where user_id = auth.uid() and role = 'executive' and is_active = true))
  with check (org_id in (
  select org_id from org_members where user_id = auth.uid() and role = 'executive' and is_active = true));
alter table public.plaid_holdings add column if not exists ticker_symbol text,
  add column if not exists security_name text, add column if not exists security_type text,
  add column if not exists quantity numeric, add column if not exists price_per_share numeric,
  add column if not exists total_value numeric, add column if not exists cost_basis numeric,
  add column if not exists synced_at timestamptz default now();
create table if not exists public.ticker_sectors (ticker text, sector text, is_current boolean default true);
create table if not exists public.company_industry (ticker text, business_country text);
create table if not exists public.sec_etf_funds (series_id text, ticker text, report_date date, status text);
create table if not exists public.sec_etf_holdings (series_id text, report_date date, ticker text, name text,
  pct_value numeric, asset_category text, country text);
create table if not exists public.company_contract_history (ticker text, awarding_agency text,
  total_amount numeric, award_count int, fiscal_year int);
create table if not exists public.sec_insider_transactions (issuer_ticker text, table_kind text, transaction_code text, reporter_cik text, transaction_date date, filed_at timestamptz, value_usd numeric);
create table if not exists public.congress_trades (ticker text, type text, bioguide_id text, transaction_date date);
alter table public.sonar_research_runs add column if not exists org_id uuid;
alter table public.sec_fundamentals add column if not exists value numeric, add column if not exists period_end date,
  add column if not exists concept text, add column if not exists period_type text;
`;

const lit = (v) =>
  v == null
    ? 'null'
    : typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`;
const insert = (t, rows) =>
  rows.length
    ? `insert into ${t} (${Object.keys(rows[0]).join(',')}) values ${rows
        .map((r) => `(${Object.values(r).map(lit).join(',')})`)
        .join(',')};`
    : '';

const account = (acc) => {
  const positions = Object.fromEntries(
    acc.book.positions.map((p) => [
      p.ticker,
      { symbol: p.ticker, qty: p.quantity, avgCost: p.cost / p.quantity, currentPrice: p.price },
    ]),
  );
  const spent = acc.book.trades.reduce((s, t) => s + t.total_amount, 0);
  return { startingCash: spent + acc.book.cash, cash: acc.book.cash, positions };
};
const refA = REFERENCE();
const refB = PORTFOLIOS.international();

let pg = null;
test.before(async () => {
  pg = await startPg({ migrations: MIGRATIONS, extraSchema: LIVE_P1 });
  if (!pg) return;
  pg.sql(ORG);
  const trades = (u, acc) =>
    acc.book.trades.map(({ ticker, quantity, price, trade_type, total_amount, created_at }) => ({
      user_id: u,
      ticker,
      quantity,
      price,
      trade_type,
      total_amount,
      created_at,
    }));
  pg.sql(
    [
      insert(
        'auth.users',
        [A, B, M, N, X].map((id) => ({ id })),
      ),
      insert('mock_portfolios', [
        { user_id: A, portfolio: account(refA) },
        { user_id: B, portfolio: account(refB) },
      ]),
      insert('mock_trades', [...trades(A, refA), ...trades(B, refB)]),
      insert('mock_theses', [
        { user_id: A, name: 'A thesis', objective: 'A private objective', is_active: true },
        { user_id: B, name: 'B thesis', objective: 'B private objective', is_active: true },
      ]),
      insert('plaid_holdings', [
        holding(A, 'AONE', 40),
        holding(A, 'ATWO', 60),
        holding(B, 'BONE', 100),
      ]),
      insert('organizations', [
        { id: O1, name: 'Council one' },
        { id: O2, name: 'Council two' },
      ]),
      insert('org_members', [
        { user_id: M, org_id: O1, role: 'analyst', is_active: true },
        { user_id: N, org_id: O2, role: 'executive', is_active: true },
        { user_id: X, org_id: O1, role: 'analyst', is_active: false },
      ]),
      insert('org_positions', [
        fundRow(O1, 'FONE', 100, 50),
        fundRow(O1, 'FTWO', 10, 100),
        fundRow(O2, 'GONE1', 100, 70),
      ]),
      insert('org_fund_config', [
        { org_id: O1, investment_thesis: 'Council one thesis' },
        { org_id: O2, investment_thesis: 'Council two thesis' },
      ]),
      insert(
        'ticker_sectors',
        [...refA.book.positions, ...refB.book.positions].map((p) => ({
          ticker: p.ticker,
          sector: p.sector,
        })),
      ),
    ].join('\n'),
  );
});
test.after(() => pg?.stop());
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
const holding = (user_id, ticker_symbol, quantity) => ({
  user_id,
  ticker_symbol,
  security_type: 'equity',
  quantity,
  price_per_share: 100,
  total_value: quantity * 100,
});
const fundRow = (org_id, ticker, shares, price) => ({
  org_id,
  ticker,
  shares,
  avg_cost: price,
  current_price: price,
  source: 'manual',
  sector: 'Energy',
});

const last = (s) => s.split('\n').at(-1);
const as = (user, q) =>
  last(
    pg.sql(
      `begin; set local role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: user, role: 'authenticated' })}', true); ${q}; commit;`,
    ),
  );
const count = (user, t) => Number(as(user, `select count(*) from ${t}`));
const refused = (f) => assert.throws(f, /row-level security|permission denied/);

/** The query calls the loader makes, run as SQL in the test database. */
function client(role, sub = null) {
  const reads = [];
  return {
    reads,
    from(table) {
      const where = [];
      let cols = '*';
      let order = '';
      let limit = '';
      const run = () => {
        reads.push({ table, where: [...where] });
        const claims = JSON.stringify({ role, ...(sub ? { sub } : {}) });
        const q = `select coalesce(json_agg(x), '[]') from (select ${cols} from public.${table}${where.length ? ` where ${where.join(' and ')}` : ''}${order}${limit}) x`;
        const out = pg.sql(
          `begin; set local role ${role}; select set_config('request.jwt.claims', '${claims}', true); ${q}; commit;`,
        );
        return JSON.parse(out.slice(out.indexOf('\n') + 1));
      };
      const safe = async (f) => {
        try {
          return { data: f(run()), error: null };
        } catch (e) {
          return { data: null, error: { message: String(e.stderr || e.message) } };
        }
      };
      const q = {
        select: (c) => ((cols = c), q),
        eq: (k, v) => (where.push(`${k} = ${lit(v)}`), q),
        gte: (k, v) => (where.push(`${k} >= ${lit(v)}`), q),
        in: (k, v) => (where.push(v.length ? `${k} in (${v.map(lit).join(',')})` : 'false'), q),
        order: (k, o) => (
          (order = ` order by ${k}${o?.ascending === false ? ' desc nulls last' : ''}`),
          q
        ),
        limit: (n) => ((limit = ` limit ${n}`), q),
        maybeSingle: () => safe((r) => r[0] || null),
        then: (ok, no) => safe((r) => r).then(ok, no),
      };
      return q;
    },
  };
}

const DIV = 'How could I diversify my portfolio?';
const PAGE = (source) => ({ portfolio: { source, benchmark: 'SPY', period: '6M' } });
const research = (
  user,
  { question = DIV, source = 'mock', orgId = null, previous = null } = {},
) => {
  const admin = client('service_role');
  const closes = { ...refB.closes, ...refA.closes };
  return runPortfolioResearch({
    question,
    intent: portfolioIntent(question, source ? PAGE(source) : null, previous),
    access: { user: { id: user }, scope: { orgId } },
    admin,
    runId: 'r1',
    now: NOW,
    previous,
    getCloses: async (t) => closes[t] || [],
    hasRiskPlan: async () => true,
  }).then((run) => ({ run, p: run.portfolio, admin }));
};
const names = (p) => p.concentration.holdings.map((h) => h.ticker).sort();

/* ── 1. direct access ──────────────────────────────────────────────────── */

test('a reader sees only their own portfolio, trades, holdings and thesis', (t) => {
  if (need(t)) return;
  assert.equal(count(A, 'mock_portfolios'), 1);
  assert.equal(count(A, 'mock_trades'), refA.book.trades.length);
  assert.equal(count(A, 'plaid_holdings'), 2);
  assert.equal(as(A, 'select name from mock_theses'), 'A thesis');
  for (const tbl of ['mock_portfolios', 'mock_trades', 'plaid_holdings', 'mock_theses'])
    assert.equal(as(A, `select count(*) from ${tbl} where user_id = '${B}'`), '0', tbl);
});

test('a reader cannot write into someone else’s account, holdings or thesis', (t) => {
  if (need(t)) return;
  refused(() =>
    as(
      A,
      `insert into mock_trades (user_id, ticker, quantity, price, trade_type) values ('${B}', 'X', 1, 1, 'buy')`,
    ),
  );
  as(A, `update mock_portfolios set portfolio = '{}' where user_id = '${B}'`);
  assert.equal(
    last(
      pg.sql(`select portfolio->'positions' <> '{}' from mock_portfolios where user_id = '${B}'`),
    ),
    't',
  );
  refused(() =>
    as(A, `insert into plaid_holdings (user_id, ticker_symbol) values ('${A}', 'FAKE')`),
  );
  refused(() => as(A, `insert into mock_theses (user_id, name) values ('${B}', 'forged')`));
});

test('stored research runs: own rows only, and no writes from the browser', (t) => {
  if (need(t)) return;
  pg.sql(
    insert('sonar_research_runs', [
      {
        id: RUN_A,
        user_id: A,
        status: 'complete',
        report: { portfolio: { context: { source: 'mock' } } },
      },
    ]),
  );
  assert.equal(count(A, 'sonar_research_runs'), 1);
  assert.equal(count(B, 'sonar_research_runs'), 0);
  refused(() =>
    as(
      B,
      `insert into sonar_research_runs (id, user_id, status) values (gen_random_uuid(), '${B}', 'complete')`,
    ),
  );
  as(A, `delete from sonar_research_runs where id = '${RUN_A}'`);
  assert.equal(count(A, 'sonar_research_runs'), 1, 'history cannot be deleted from the browser');
});

test('a council’s positions and mandate stay with its members', (t) => {
  if (need(t)) return;
  assert.equal(count(M, 'org_positions'), 2);
  assert.equal(count(N, 'org_positions'), 1);
  assert.equal(count(A, 'org_positions'), 0);
  assert.equal(as(M, 'select investment_thesis from org_fund_config'), 'Council one thesis');
  assert.equal(count(A, 'org_fund_config'), 0);
  refused(() =>
    as(
      M,
      `insert into org_positions (org_id, ticker, shares, avg_cost) values ('${O1}', 'X', 1, 1)`,
    ),
  );
  as(M, `update org_fund_config set investment_thesis = 'x'`);
  assert.equal(as(M, 'select investment_thesis from org_fund_config'), 'Council one thesis');
});

test('a former member reads neither the mandate nor the positions', (t) => {
  if (need(t)) return;
  assert.equal(count(X, 'org_fund_config'), 0);
  /* The first policy asked for a membership row, not an active one. */
  assert.equal(count(X, 'org_positions'), 2, 'before the Dec 27 2026 migration');
  pg.sql(
    readFileSync(
      new URL(
        '../supabase/migrations/20261227180000_org_positions_active_members.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  assert.equal(count(X, 'org_positions'), 0, 'closed by the migration');
  assert.equal(count(M, 'org_positions'), 2, 'active members are unaffected');
  assert.equal(count(N, 'org_positions'), 1);
});

/* ── 2. the loader ─────────────────────────────────────────────────────── */

test('loader: each reader’s answer is built from their own rows', async (t) => {
  if (need(t)) return;
  const a = await research(A);
  const b = await research(B);
  assert.equal(a.p.status, 'ok');
  assert.deepEqual(names(a.p), refA.book.positions.map((p) => p.ticker).sort());
  assert.deepEqual(names(b.p), refB.book.positions.map((p) => p.ticker).sort());
  assert.ok(a.p.study && b.p.study, 'both accounts reconcile with their own trades');
  assert.ok(!JSON.stringify(a.run).includes('B private') && !JSON.stringify(a.run).includes(B));
  const PRIVATE = ['mock_portfolios', 'mock_trades', 'plaid_holdings', 'mock_theses'];
  const own = a.admin.reads.filter((r) => PRIVATE.includes(r.table));
  assert.ok(own.length >= 2);
  for (const r of own) assert.ok(r.where.includes(`user_id = '${A}'`), r.table);
});

test('loader: connected holdings and the thesis are the reader’s own', async (t) => {
  if (need(t)) return;
  const c = await research(A, { source: 'connected' });
  assert.deepEqual(names(c.p), ['AONE', 'ATWO']);
  const th = await research(A, { question: 'Does my portfolio fit my thesis?' });
  assert.match(JSON.stringify(th.p), /A private objective/);
  assert.ok(!JSON.stringify(th.p).includes('B private objective'));
});

test('loader: a council fund needs the verified membership, not the page’s word for it', async (t) => {
  if (need(t)) return;
  const m = await research(M, { source: 'fund', orgId: O1 });
  assert.deepEqual(names(m.p), ['FONE', 'FTWO']);
  assert.ok(m.run.orgId === O1 && !JSON.stringify(m.run).includes('GONE1'));
  /* Reader A says "fund" with no membership: nothing is read and nothing is charged. */
  const none = await research(A, { source: 'fund' });
  assert.ok(!none.admin.reads.some((r) => r.table.startsWith('org_')));
  assert.equal(none.run.answered, false);
  assert.ok(!/FONE|GONE1/.test(JSON.stringify(none.run)));
});

test('loader: another reader’s run id returns nothing', async (t) => {
  if (need(t)) return;
  const admin = client('service_role');
  assert.ok(await readPreviousPortfolio(admin, A, RUN_A));
  assert.equal(await readPreviousPortfolio(admin, B, RUN_A), null);
  assert.equal(await readPreviousPortfolio(admin, null, RUN_A), null);
  /* A council's run follows the reader only while they are using that council. */
  pg.sql(`update sonar_research_runs set org_id = '${O1}' where id = '${RUN_A}'`);
  assert.equal(await readPreviousPortfolio(admin, A, RUN_A), null, 'not in Personal');
  assert.equal(await readPreviousPortfolio(admin, A, RUN_A, O2), null, 'not in another council');
  assert.ok(await readPreviousPortfolio(admin, A, RUN_A, O1));
});

test('loader: strategies stored in the database come back exactly', async (t) => {
  if (need(t)) return;
  const one = await research(A);
  const id = 'a0000000-0000-4000-8000-000000000002';
  pg.sql(
    insert('sonar_research_runs', [
      { id, user_id: A, status: 'complete', report: { portfolio: one.p } },
    ]),
  );
  const previous = await readPreviousPortfolio(client('service_role'), A, id);
  const two = await research(A, {
    question: 'Compare these strategies for my portfolio over past prices.',
    previous,
  });
  const shape = (p) => p.strategies.map((s) => [s.id, s.rules, s.candidates.map((c) => c.ticker)]);
  assert.deepEqual(shape(two.p), shape(one.p));
  assert.ok(two.p.carried);
});

test('loader: the same queries as the signed-in reader return no more than as the service', async (t) => {
  if (need(t)) return;
  const mine = await client('authenticated', B)
    .from('mock_portfolios')
    .select('user_id')
    .eq('user_id', A);
  assert.deepEqual(mine.data, []);
});

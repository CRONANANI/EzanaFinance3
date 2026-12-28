/* A stand-in Supabase (auth and REST) for the environment tests, LOCAL ONLY. It keeps rows in
   memory and applies the row rules that matter here: with a user's token, people see their own
   profile, partner row, memberships and runs; the service key sees everything. It is not a
   security test of the database: scripts/check-rls.mjs and check-sonar-portfolio-db.mjs run
   the real policies in Postgres. */
import http from 'node:http';
import { ACCOUNTS, ORGS, ORG_A, ORG_B } from './accounts.mjs';

export const SERVICE_KEY = 'service-key';
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
export const tokenFor = (user, sessionId = `s-${user.key}-1`, aal = 'aal1', amr = []) =>
  [
    b64({ alg: 'HS256', typ: 'JWT' }),
    b64({
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      aud: 'authenticated',
      session_id: sessionId,
      aal,
      amr,
      exp: 4102444800,
      app_metadata: user.app_metadata || {},
    }),
    'stub',
  ].join('.');
const claimsOf = (t) => {
  try {
    return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString());
  } catch {
    return null;
  }
};
const authUser = (a) => ({
  id: a.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: a.email,
  email_confirmed_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
  app_metadata: a.app_metadata || {},
  user_metadata: a.user_metadata || { full_name: 'Test Reader' },
  factors: a.factors || [],
});

export function tables() {
  const member = (a, [org_id, role], is_active) => ({
    id: `m-${a.key}-${org_id.slice(0, 4)}`,
    user_id: a.id,
    org_id,
    role,
    is_active,
    team_id: null,
    joined_at: org_id === ORG_A ? '2026-01-01' : '2026-02-01',
    organizations: ORGS[org_id],
  });
  return {
    profiles: ACCOUNTS.map((a) => ({
      id: a.id,
      email_verified: true,
      is_disabled: a.disabled === true,
      investor_questionnaire_completed: true,
      onboarding_completed: true,
      login_otp_first_verified_at: '2026-01-01',
      has_seen_tutorial: true,
      ...(process.env.STUB_THEME ? { user_settings: { theme: process.env.STUB_THEME } } : {}),
      beginner_tips_pref: 'off',
      login_otp_enabled: false,
      subscription_plan: a.plan,
      subscription_status: a.plan ? a.status || 'active' : 'free',
    })),
    partners: ACCOUNTS.filter((a) => a.partner || a.formerPartner).map((a) => ({
      id: `p-${a.key}`,
      user_id: a.id,
      status: a.partner ? 'active' : 'revoked',
      partner_role: 'both',
    })),
    org_members: ACCOUNTS.flatMap((a) => [
      ...a.orgs.map((o) => member(a, o, true)),
      ...(a.formerOrgs || []).map((o) => member(a, o, false)),
    ]),
    organizations: Object.values(ORGS),
    org_positions: [
      { id: 'pa', org_id: ORG_A, ticker: 'ALPHASECRET', shares: 1, avg_cost: 1, is_active: true },
      { id: 'pb', org_id: ORG_B, ticker: 'BETASECRET', shares: 1, avg_cost: 1, is_active: true },
    ],
    sonar_research_runs: ACCOUNTS.flatMap((a) => [
      {
        id: `${a.id.slice(0, -4)}aa${a.id.slice(-2)}`,
        user_id: a.id,
        org_id: null,
        question: 'personal question',
        created_at: '2026-12-01T00:00:00Z',
        depth: 'standard',
        status: 'complete',
      },
      ...a.orgs.map(([org]) => ({
        id: `${a.id.slice(0, -4)}${org.slice(0, 2)}${a.id.slice(-2)}`,
        user_id: a.id,
        org_id: org,
        question: `council question ${org.slice(0, 1)}`,
        created_at: '2026-12-02T00:00:00Z',
        depth: 'deep',
        status: 'complete',
      })),
    ]),
    sonar_queries: [],
    security_audit_log: [],
    competitions: [
      { id: 'c0000000-0000-4000-8000-000000000001', name: 'Test', status: 'upcoming' },
    ],
    /* null = the table has not been created yet; 'down' = it cannot be read. */
    admin_users: ACCOUNTS.filter((a) => a.admin).map((a) => ({
      user_id: a.id,
      role: 'super_admin',
      status: 'active',
      extra_capabilities: [],
    })),
  };
}
const OWN = {
  profiles: 'id',
  partners: 'user_id',
  sonar_research_runs: 'user_id',
};

export function startStub(port = 0) {
  const db = tables();
  const rpc = {};
  const log = [];
  const test = (v, e) => {
    if (e.startsWith('not.')) return !test(v, e.slice(4));
    const i = e.indexOf('.');
    const op = e.slice(0, i);
    const x = e.slice(i + 1);
    if (op === 'eq') return String(v) === x;
    if (op === 'is') return x === 'null' ? v == null : String(v) === x;
    if (op === 'in') return x.slice(1, -1).replace(/"/g, '').split(',').includes(String(v));
    if (op === 'gte') return String(v ?? '') >= x;
    if (op === 'lt') return String(v ?? '') < x;
    if (op === 'lte') return String(v ?? '') <= x;
    if (op === 'neq') return String(v) !== x;
    if (op === 'like')
      return new RegExp(
        `^${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%|\\\*/g, '.*')}$`,
      ).test(String(v ?? ''));
    return true;
  };
  const server = http.createServer((q, s) => {
    let body = '';
    q.on('data', (d) => (body += d));
    q.on('end', () => {
      const u = new URL(q.url, 'http://stub');
      const J = (d, code = 200, h = {}) => {
        s.writeHead(code, {
          'content-type': 'application/json',
          'access-control-allow-origin': q.headers.origin || '*',
          'access-control-allow-headers':
            '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version, accept-profile, content-profile, prefer',
          'access-control-allow-methods': '*',
          ...h,
        });
        s.end(JSON.stringify(d));
      };
      if (q.method === 'OPTIONS') return J({});
      const token = (q.headers.authorization || '').replace(/^Bearer /, '');
      const claims = token.includes('.') ? claimsOf(token) : null;
      const me = ACCOUNTS.find((a) => a.id === claims?.sub);
      if (u.pathname === '/auth/v1/token') {
        const { email, password } = JSON.parse(body || '{}');
        const a = ACCOUNTS.find((x) => x.email === email);
        if (!a || password !== 'test-password')
          return J({ code: 'invalid_credentials', msg: 'Invalid' }, 400);
        const access_token = tokenFor(a, `s-${a.key}-${Date.now()}`);
        return J({
          access_token,
          token_type: 'bearer',
          expires_in: 3600 * 24,
          expires_at: 4102444800,
          refresh_token: 'r',
          user: authUser(a),
        });
      }
      if (u.pathname === '/auth/v1/admin/users' && token === SERVICE_KEY)
        return J({ users: ACCOUNTS.map(authUser), aud: 'authenticated' });
      if (u.pathname.startsWith('/auth/v1/admin/users/') && token === SERVICE_KEY) {
        const a = ACCOUNTS.find((x) => x.id === u.pathname.split('/').pop());
        return a ? J(authUser(a)) : J({ code: 'user_not_found', msg: 'User not found' }, 404);
      }
      if (u.pathname === '/auth/v1/user')
        return me ? J(authUser(me)) : J({ msg: 'bad token' }, 401);
      if (u.pathname.startsWith('/auth/v1/')) return J({});
      if (!u.pathname.startsWith('/rest/v1/')) return J({}, 404);
      const t = u.pathname.slice('/rest/v1/'.length);
      if (t.startsWith('rpc/')) {
        /* A test may stand in for a database function: (arguments, caller id, tables). */
        const fn = rpc[t.slice(4)];
        if (!fn) return J({ message: 'no function', code: 'PGRST202' }, 404);
        return J(fn(JSON.parse(body || '{}'), me?.id || null, db));
      }
      const f = [...u.searchParams].filter(
        ([k]) =>
          !['select', 'order', 'limit', 'offset', 'or', 'on_conflict', 'columns'].includes(k),
      );
      log.push({
        method: q.method,
        table: t,
        filters: Object.fromEntries(f),
        by:
          me?.key ||
          (token === SERVICE_KEY || q.headers.apikey === SERVICE_KEY ? 'service' : 'anon'),
      });
      const single = (q.headers.accept || '').includes('pgrst.object');
      if (t === 'admin_users' && !db[t])
        return J({ code: 'PGRST205', message: 'Could not find the table' }, 404);
      if (db[t] === 'down') return J({ code: 'XX000', message: 'unavailable' }, 500);
      let rows = db[t] || [];
      if (q.method === 'POST' && u.searchParams.get('on_conflict') === 'user_id') {
        const r = JSON.parse(body);
        const row = [].concat(r)[0];
        db[t] = [...db[t].filter((x) => x.user_id !== row.user_id), row];
        return J([row], 201);
      }
      if (q.method === 'POST') {
        const add = [].concat(JSON.parse(body || '[]')).map((r) => ({
          id: crypto.randomUUID(),
          created_at: new Date().toISOString(),
          ...r,
        }));
        (db[t] ||= []).push(...add);
        return J(single ? add[0] : add, 201);
      }
      /* As the database does since SQL 7: a password alone reads nothing of an account that has a
         second step. */
      if (
        me &&
        claims?.aal !== 'aal2' &&
        (me.factors || []).some((x) => x.status === 'verified') &&
        ['profiles', 'partners', 'org_members', 'sonar_research_runs'].includes(t)
      )
        rows = [];
      if (me && OWN[t]) rows = rows.filter((r) => r[OWN[t]] === me.id);
      if (me && (t === 'org_positions' || t === 'org_members')) {
        const mine = db.org_members
          .filter((m) => m.user_id === me.id && m.is_active)
          .map((m) => m.org_id);
        rows = rows.filter((r) => mine.includes(r.org_id));
      }
      const field = (r, k) =>
        k.includes('->>') ? r[k.split('->>')[0]]?.[k.split('->>')[1]] : r[k];
      for (const [k, e] of f) rows = rows.filter((r) => test(field(r, k), e));
      if ((u.searchParams.get('order') || '') === 'created_at.desc')
        rows = [...rows].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      if (q.method === 'PATCH' && t !== 'rate_limit_buckets') {
        rows.forEach((r) => Object.assign(r, JSON.parse(body || '{}')));
        return J(rows);
      }
      if (q.method !== 'GET' && q.method !== 'HEAD') return J([]);
      const n = rows.length;
      rows = rows.slice(0, Number(u.searchParams.get('limit')) || 1000);
      const h = { 'content-range': `${rows.length ? `0-${rows.length - 1}` : '*'}/${n}` };
      if (single)
        return rows.length === 1
          ? J(rows[0], 200, h)
          : J(
              {
                code: 'PGRST116',
                message: 'rows',
                details: `The result contains ${rows.length} rows`,
              },
              406,
              h,
            );
      return J(rows, 200, h);
    });
  });
  return new Promise((ok) => {
    server.listen(port, '127.0.0.1', () =>
      ok({
        url: `http://127.0.0.1:${server.address().port}`,
        db,
        log,
        rpc,
        reset: () => Object.assign(db, tables()),
        close: () => server.close(),
      }),
    );
  });
}

/* node scripts/app-context/supabase-stub.mjs 5998   -> for a browser run */
if (process.argv[1]?.endsWith('supabase-stub.mjs') && process.argv[2])
  startStub(Number(process.argv[2])).then((x) => console.log(`stub Supabase on ${x.url}`));

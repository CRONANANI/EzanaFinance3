/** Rows in memory behind the parts of the database client that a reader uses. For tests only. */
export function fakeAdmin(tables, { rpc = {} } = {}) {
  const calls = [];
  const from = (name) => {
    let rows = null;
    let act = { kind: 'select' };
    const tests = [];
    let sort = [];
    let cut = [0, Infinity];
    const same = (a, b) => String(a) === String(b);
    const q = {
      select: (_c, o) => {
        if (o?.head) act = { kind: 'count' };
        return q;
      },
      insert: (r) => ((act = { kind: 'upsert', rows: [].concat(r), keys: [] }), q),
      upsert: (r, o = {}) => {
        act = {
          kind: 'upsert',
          rows: [].concat(r),
          keys: String(o.onConflict || '')
            .split(',')
            .filter(Boolean),
          skip: o.ignoreDuplicates,
        };
        return q;
      },
      update: (set) => ((act = { kind: 'update', set }), q),
      eq: (k, v) => (tests.push((r) => same(r[k], v)), q),
      in: (k, vs) => (tests.push((r) => vs.some((v) => same(r[k], v))), q),
      gte: (k, v) => (tests.push((r) => r[k] >= v), q),
      lte: (k, v) => (tests.push((r) => r[k] <= v), q),
      lt: (k, v) => (tests.push((r) => r[k] != null && r[k] < v), q),
      contains: (k, vs) => (tests.push((r) => vs.every((v) => (r[k] || []).includes(v))), q),
      order: (k, o = {}) => (sort.push([k, o.ascending === false ? -1 : 1]), q),
      limit: (n) => ((cut = [0, n]), q),
      range: (a, b) => ((cut = [a, b + 1]), q),
      then: (ok, no) => Promise.resolve(run()).then(ok, no),
    };
    const run = () => {
      calls.push([name, act.kind]);
      if (!(name in tables))
        return { data: null, error: { code: 'PGRST205', message: `no table ${name}` } };
      rows = tables[name];
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (act.kind === 'count') return { data: null, count: hit.length, error: null };
      if (act.kind === 'update') {
        for (const r of hit) Object.assign(r, act.set);
        return { data: null, error: null };
      }
      if (act.kind === 'upsert') {
        for (const r of act.rows) {
          const old = act.keys.length && rows.find((x) => act.keys.every((k) => same(x[k], r[k])));
          if (old && act.skip) continue;
          if (old) Object.assign(old, r);
          else rows.push({ attempts: 0, ...r });
        }
        return { data: null, error: null };
      }
      const out = [...hit].sort((a, b) => {
        for (const [k, d] of sort) {
          const c = a[k] == null ? -1 : b[k] == null ? 1 : a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0;
          if (c) return c * d;
        }
        return 0;
      });
      return { data: out.slice(...cut).map((r) => ({ ...r })), error: null };
    };
    return q;
  };
  return {
    from,
    calls,
    rpc: async (name, args) =>
      rpc[name]
        ? { data: await rpc[name](args), error: null }
        : { data: null, error: { code: 'PGRST202', message: `no function ${name}` } },
  };
}

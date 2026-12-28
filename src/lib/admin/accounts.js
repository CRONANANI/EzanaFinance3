/** Looking accounts up for the admin tools. SERVER ONLY; used behind withAdmin. */
const PER_PAGE = 1000;

/** The auth record for a confirmed or unconfirmed address, or null. Throws when it cannot look. */
export async function findAccountByEmail(admin, email) {
  const want = String(email || '')
    .trim()
    .toLowerCase();
  if (!want) return null;
  for (let page = 1; page <= 50; page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PER_PAGE });
    if (error) throw new Error(error.message);
    const users = data?.users ?? [];
    const hit = users.find((u) => u.email?.toLowerCase() === want);
    if (hit) return hit;
    if (users.length < PER_PAGE) return null;
  }
  return null;
}

/** What the access page shows about one administrator. No token, factor id or address book. */
export async function describeAccount(admin, userId) {
  const [auth, profile] = await Promise.all([
    admin.auth.admin.getUserById(userId),
    admin.from('profiles').select('full_name, is_disabled').eq('id', userId).maybeSingle(),
  ]);
  const u = auth.data?.user || null;
  return {
    email: u?.email || null,
    name: profile.data?.full_name || null,
    confirmed: Boolean(u?.email_confirmed_at),
    locked: profile.data?.is_disabled === true,
    secondStep: u ? (u.factors || []).some((f) => f?.status === 'verified') : null,
    lastSignIn: u?.last_sign_in_at || null,
  };
}

/** Names for a page of log rows: { id: 'Name or address' }. */
export async function accountLabels(admin, ids) {
  const wanted = [...new Set(ids.filter(Boolean))].slice(0, 100);
  if (!wanted.length) return {};
  const { data } = await admin.from('profiles').select('id, full_name, username').in('id', wanted);
  return Object.fromEntries(
    (data || []).map((p) => [p.id, p.full_name || (p.username ? `@${p.username}` : null)]),
  );
}

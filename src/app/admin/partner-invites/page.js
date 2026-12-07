'use client';

/**
 * /admin/partner-invites: create private partner invite links (e.g. a
 * competition host). The page shows only to admins; /api/admin/partner-invites
 * is the real gate. The link is shown once: only its hash is stored.
 */
import { useCallback, useEffect, useState } from 'react';
import { Alert, Checkbox, EmptyState, Input, Textarea } from '@/components/ds';
import { useAuth } from '@/components/AuthProvider';
import { useIsAdmin } from '@/lib/admin-helpers-client';
import { supabase } from '@/lib/supabase-browser';
import { when } from '@/components/competitions/retail/client';
import '@/styles/hosted-competitions.css';
import '@/styles/home-canvas.css';

async function call(path, init = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

function inviteStatus(i) {
  if (i.used_at) return `Used ${when(i.used_at, false)}`;
  if (i.revoked_at) return 'Revoked';
  if (Date.parse(i.expires_at) < Date.now()) return 'Expired';
  return 'Waiting';
}

export default function PartnerInvitesAdminPage() {
  const { user, loading } = useAuth() || {};
  const { isAdmin, checking } = useIsAdmin(user);
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({ email: '', fullName: '', note: '', canHost: true, sendEmail: false });
  const [created, setCreated] = useState(null);
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    const r = await call('/api/admin/partner-invites');
    if (r.ok) setRows(r.data.invites || []);
    else setMsg(r.data.error || 'Invites could not be loaded.');
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  async function create(e) {
    e.preventDefault();
    setMsg(null);
    const r = await call('/api/admin/partner-invites', { method: 'POST', body: JSON.stringify(form) });
    if (r.ok && r.data.ok) {
      setCreated({ url: r.data.url, emailed: r.data.emailed });
      setForm({ email: '', fullName: '', note: '', canHost: true, sendEmail: false });
      load();
    } else setMsg(r.data.error || 'The invite could not be created.');
  }
  async function revoke(id) {
    const r = await call(`/api/admin/partner-invites?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (r.ok) load();
    else setMsg(r.data.error);
  }

  if (loading || checking) return <main className="ez-canvas hc-page hc-standalone" aria-busy="true" />;
  if (!isAdmin) {
    return (
      <main className="ez-canvas hc-page hc-standalone">
        <EmptyState icon="bi-shield-lock" title="Admins only" />
      </main>
    );
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <main className="ez-canvas hc-page hc-partner hc-standalone">
      <div className="hc-head">
        <div>
          <span className="hc-label">Admin</span>
          <h1 className="hc-title">Partner invites</h1>
          <p className="hc-sub">A private link that creates a partner account with only a password. Valid for 14 days, usable once.</p>
        </div>
      </div>
      <section className="hc-section">
        <form onSubmit={create} className="hc-form">
          <Input id="pi-name" label="Full name" value={form.fullName} onChange={set('fullName')} required />
          <Input id="pi-email" label="Email" type="email" value={form.email} onChange={set('email')} required />
          <div className="hc-wide">
            <Textarea id="pi-note" label="Personal note (shown on the invite page)" rows={2} maxLength={1000} value={form.note} onChange={set('note')} />
          </div>
          <div className="hc-wide">
            <Checkbox label="Turn on competition hosting" checked={form.canHost} onChange={set('canHost')} />
            <Checkbox label="Email the link now (otherwise copy it below)" checked={form.sendEmail} onChange={set('sendEmail')} />
          </div>
          <div className="hc-wide hc-actions">
            <button type="submit" data-native-button className="hc-btn">
              Create invite
            </button>
          </div>
        </form>
        {created ? (
          <Alert tone="success">
            {created.emailed ? 'Emailed. ' : ''}Copy the link now; it is not shown again: <span className="hc-code">{created.url}</span>
          </Alert>
        ) : null}
        {msg ? <Alert tone="error">{msg}</Alert> : null}
      </section>
      <section className="hc-section">
        <h2 className="hc-section-title">Invites</h2>
        {rows?.length ? (
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Hosting</th>
                  <th scope="col">Created</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="hc-num">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id}>
                    <td>{i.full_name}</td>
                    <td>{i.email}</td>
                    <td>{i.can_host ? 'On' : 'Off'}</td>
                    <td>{when(i.created_at, false)}</td>
                    <td>{inviteStatus(i)}</td>
                    <td className="hc-num">
                      {!i.used_at && !i.revoked_at ? (
                        <button type="button" data-native-button className="hc-btn hc-btn--danger" onClick={() => revoke(i.id)}>
                          Revoke
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="hc-muted">{rows ? 'No invites yet.' : 'Loading.'}</p>
        )}
      </section>
    </main>
  );
}

'use client';

import { useEffect, useRef, useState, useCallback } from 'react';

import { PERMISSION_TIERS } from '@/lib/org-permissions-config';
import { EmailTagInput } from '@/components/ds/TagInputVariants';
import { INVITE_BATCH_MAX, INVITE_RESULT_LABEL } from '@/lib/org-invite-batch';

/* Dec 6: results that need attention are listed first; created invites carry their link. */
const RESULT_TONE = {
  invited: 'ok',
  delivery_failed: 'warn',
  already_invited: 'muted',
  already_member: 'muted',
  invalid: 'err',
  unauthorized: 'err',
  duplicate: 'muted',
  failed: 'err',
};

const ROLES = [
  { v: 'analyst', l: 'Analyst' },
  { v: 'portfolio_manager', l: 'Portfolio Manager' },
  { v: 'executive', l: 'Executive' },
];

export function InviteOnboarding() {
  const [invites, setInvites] = useState([]);
  const [teams, setTeams] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [emailDomain, setEmailDomain] = useState(null);
  const [loading, setLoading] = useState(true);
  const EMPTY = {
    emails: [],
    role: 'analyst',
    sub_role: '',
    team_id: '',
    cohort_id: '',
    can_invite: false,
  };
  const [form, setForm] = useState(EMPTY);
  // Executives can create links whose acceptor may invite others; delegated
  // inviters cannot pass that on, nor invite executives.
  const [canGrantInvite, setCanGrantInvite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(null);
  const [results, setResults] = useState(null);
  const emailsRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [iRes, mRes, cRes] = await Promise.all([
        fetch('/api/org/invites', { cache: 'no-store' }),
        fetch('/api/org/members', { cache: 'no-store' }),
        fetch('/api/org/cohorts', { cache: 'no-store' }),
      ]);
      const iData = await iRes.json().catch(() => ({}));
      if (!iRes.ok) throw new Error(iData?.error || 'Failed to load invites');
      const mData = await mRes.json().catch(() => ({}));
      const cData = await cRes.json().catch(() => ({}));
      setInvites(iData.invites || []);
      setEmailDomain(iData.emailDomain || null);
      setCanGrantInvite(iData.canGrantInvite === true);
      setTeams(mData.teams || []);
      setCohorts((cData.cohorts || []).filter((c) => !c.archived));
    } catch (e) {
      setMsg({ err: e.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /* Dec 6: one bounded, authorized batch request (POST /api/org/invites/batch); each address
     gets its own result, so a partial failure is shown exactly as it happened. */
  const submit = async (e) => {
    e.preventDefault();
    /* An address still being typed is added (and checked) before sending. */
    const flushed = emailsRef.current?.flush?.() ?? { items: form.emails, draft: '' };
    const emails = flushed.items;
    if (flushed.draft.trim()) {
      setMsg({ err: 'Fix or remove the address left in the field before sending.' });
      return;
    }
    if (!emails.length) {
      setMsg({ err: 'Add at least one email address.' });
      return;
    }
    setSubmitting(true);
    setMsg(null);
    setResults(null);
    try {
      const res = await fetch('/api/org/invites/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emails,
          role: form.role,
          sub_role: form.sub_role || null,
          team_id: form.team_id || null,
          cohort_id: form.cohort_id || null,
          can_invite: canGrantInvite && form.can_invite,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Invites failed');
      const list = Array.isArray(data.results) ? data.results : [];
      const created = list.filter((r) => r.invite).map((r) => r.invite);
      if (created.length) setInvites((prev) => [...created, ...prev]);
      setResults(list);
      /* Addresses that were not invited stay in the field to correct or remove. */
      const keep = list
        .filter((r) => ['invalid', 'unauthorized', 'failed'].includes(r.status))
        .map((r) => r.email);
      setForm((f) => ({
        ...EMPTY,
        role: f.role,
        sub_role: f.sub_role,
        team_id: f.team_id,
        cohort_id: f.cohort_id,
        emails: [...new Set(keep)],
      }));
      const sent = list.filter((r) => r.status === 'invited').length;
      const unsent = list.filter((r) => r.status === 'delivery_failed').length;
      const other = list.length - sent - unsent;
      const parts = [
        sent ? `${sent} invited` : null,
        unsent ? `${unsent} created but not emailed (copy the link)` : null,
        other ? `${other} not invited` : null,
      ].filter(Boolean);
      setMsg(
        sent && !unsent && !other
          ? { ok: `${parts.join(', ')}.` }
          : { err: `${parts.join(', ') || 'Nothing was sent'}. See each address below.` },
      );
    } catch (err) {
      setMsg({ err: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const revoke = async (id) => {
    setMsg(null);
    try {
      const res = await fetch(`/api/org/invites/${id}`, { method: 'DELETE' });
      // 404: already accepted, revoked or gone. Either way it is no longer pending.
      if (!res.ok && res.status !== 404) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Could not revoke the invite');
      }
      setInvites((prev) => prev.map((i) => (i.id === id ? { ...i, status: 'revoked' } : i)));
    } catch (err) {
      setMsg({ err: err.message });
    }
  };

  const inviteLink = (token) =>
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/org-login?invite=${token}`
      : `/auth/org-login?invite=${token}`;

  const copy = (token) => {
    try {
      navigator.clipboard.writeText(inviteLink(token));
      setCopied(token);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  };

  const pending = invites.filter((i) => i.status === 'pending');

  return (
    <div className="settings-panel">
      <div className="settings-panel-header">
        <h2 className="settings-panel-title">Invite &amp; Onboarding</h2>
        <p className="settings-panel-desc">
          Invite members to the council.{' '}
          {emailDomain ? (
            <>
              Emails must end in <strong>@{emailDomain}</strong>.
            </>
          ) : (
            'No email-domain restriction set for this organization.'
          )}
        </p>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">New invite</div>
        <form onSubmit={submit}>
          <div className="settings-row">
            <div className="settings-field">
              <EmailTagInput
                ref={emailsRef}
                id="invite-email"
                label="Emails"
                value={form.emails}
                onChange={(emails) => setForm((f) => ({ ...f, emails }))}
                domain={emailDomain}
                max={INVITE_BATCH_MAX}
                hint="Paste a list or press Enter after each address. Everyone gets the role and options below."
              />
            </div>
            <div className="settings-field">
              <label className="settings-label" htmlFor="invite-role">
                Role
              </label>
              <select
                id="invite-role"
                className="settings-input"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value, sub_role: '' }))}
              >
                {ROLES.filter((r) => canGrantInvite || r.v !== 'executive').map((r) => (
                  <option key={r.v} value={r.v}>
                    {r.l}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="settings-row">
            <div className="settings-field">
              <label className="settings-label" htmlFor="invite-sub-role">
                Sub-role (optional)
              </label>
              {form.role === 'executive' ? (
                <input
                  id="invite-sub-role"
                  className="settings-input"
                  value={form.sub_role}
                  placeholder="e.g. Faculty Advisor"
                  onChange={(e) => setForm((f) => ({ ...f, sub_role: e.target.value }))}
                />
              ) : (
                <select
                  id="invite-sub-role"
                  className="settings-input"
                  value={form.sub_role}
                  onChange={(e) => setForm((f) => ({ ...f, sub_role: e.target.value }))}
                >
                  <option value="">Default for tier</option>
                  {PERMISSION_TIERS[form.role].sub_roles.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="settings-field">
              <label className="settings-label" htmlFor="invite-team">
                Team (optional)
              </label>
              <select
                id="invite-team"
                className="settings-input"
                value={form.team_id}
                onChange={(e) => setForm((f) => ({ ...f, team_id: e.target.value }))}
              >
                <option value="">None</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="settings-field">
              <label className="settings-label" htmlFor="invite-cohort">
                Cohort (optional)
              </label>
              <select
                id="invite-cohort"
                className="settings-input"
                value={form.cohort_id}
                onChange={(e) => setForm((f) => ({ ...f, cohort_id: e.target.value }))}
              >
                <option value="">None</option>
                {cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {canGrantInvite ? (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                margin: '4px 0 12px',
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={form.can_invite}
                onChange={(e) => setForm((f) => ({ ...f, can_invite: e.target.checked }))}
                style={{ marginTop: 2 }}
              />
              <span>
                <strong>Can invite other members.</strong> Whoever accepts this link can create
                their own invite links (not for executives, and they cannot pass this right on).
              </span>
            </label>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <button
              type="submit"
              className="settings-btn-primary"
              disabled={submitting}
              style={{ opacity: submitting ? 0.7 : 1 }}
            >
              {submitting
                ? 'Sending…'
                : form.emails.length > 1
                  ? `Send ${form.emails.length} invites`
                  : 'Send invite'}
            </button>
            {msg?.ok && <span className="sorg-msg-ok">✓ {msg.ok}</span>}
            {msg?.err && <span className="sorg-msg-err">{msg.err}</span>}
          </div>
          {results?.length ? (
            <ul className="sorg-invite-results" aria-label="Invite results">
              {results.map((r, i) => (
                <li key={`${r.email}-${i}`} data-tone={RESULT_TONE[r.status] || 'muted'}>
                  <span className="sorg-invite-results__email" title={r.email}>
                    {r.email}
                  </span>
                  <span className="sorg-invite-results__status">
                    {INVITE_RESULT_LABEL[r.status] || r.status}
                    {r.message ? `: ${r.message}` : ''}
                  </span>
                  {r.invite?.token ? (
                    <button
                      type="button"
                      onClick={() => copy(r.invite.token)}
                      className="sorg-pill sorg-pill--emerald"
                    >
                      {copied === r.invite.token ? 'Copied!' : 'Copy link'}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Pending invites ({pending.length})</div>
        {loading ? (
          <p className="sorg-fg-muted" style={{ fontSize: '0.85rem' }}>
            Loading…
          </p>
        ) : pending.length === 0 ? (
          <p className="sorg-fg-muted" style={{ fontSize: '0.85rem' }}>
            No pending invites.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {pending.map((i) => (
              <div
                key={i.id}
                className="sorg-row-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="sorg-fg-primary" style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                    {i.email}
                  </div>
                  <div
                    className="sorg-fg-muted"
                    style={{ fontSize: '0.7rem', textTransform: 'capitalize' }}
                  >
                    {i.role.replace('_', ' ')}
                    {i.sub_role ? ` · ${i.sub_role}` : ''}
                    {i.can_invite ? ' · can invite others' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copy(i.token)}
                  className="sorg-pill sorg-pill--emerald"
                >
                  {copied === i.token ? 'Copied!' : 'Copy link'}
                </button>
                <button
                  type="button"
                  onClick={() => revoke(i.id)}
                  className="sorg-pill sorg-pill--danger"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

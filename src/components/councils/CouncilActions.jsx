'use client';

/** What a signed-in reader may do on a council's page: claim it, be named on it, or keep it. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionButton, Input, Modal, Textarea, Toggle } from '@/components/ds';
import p from '@/components/professional/professional.module.css';

export async function councilCall(path, method, body) {
  const res = await fetch(`/api/councils/${path}`, {
    method,
    cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) || {};
  if (!res?.ok) throw new Error(data.error || 'That did not work. Please try again.');
  return data;
}

export function CouncilActions({ id, slug, state, signedIn, manages, me, claim }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ role: '', evidence: '' });
  const [st, setSt] = useState({});
  const run = async (body) => {
    setSt({ busy: true });
    try {
      await councilCall(id, 'POST', body);
      setOpen(false);
      setSt({});
      router.refresh();
    } catch (e) {
      setSt({ error: e.message });
    }
  };
  const canClaim = state !== 'verified' && !manages && !claim;
  return (
    <div className={p.stack} style={{ gap: 12, justifyItems: 'start' }}>
      {manages ? (
        <ActionButton href={`/councils/${slug}/manage`}>Edit this page</ActionButton>
      ) : null}
      {me ? (
        <Toggle
          label="Name me on this page"
          checked={me.named}
          disabled={st.busy}
          onChange={(e) => run({ step: 'name_me', on: e.target.checked })}
        />
      ) : null}
      {claim ? (
        <div className={p.actions}>
          <p className={p.muted}>Ezana is checking your claim.</p>
          <ActionButton
            size="sm"
            disabled={st.busy}
            onClick={() => run({ step: 'withdraw', claim: claim.id })}
          >
            Take it back
          </ActionButton>
        </div>
      ) : null}
      {canClaim ? (
        signedIn ? (
          <ActionButton onClick={() => setOpen(true)}>I speak for this council</ActionButton>
        ) : (
          <ActionButton href={`/auth/signin?redirect=/councils/${slug}`}>
            Sign in to claim it
          </ActionButton>
        )
      ) : null}
      {st.error && !open ? (
        <p className={p.error} role="alert">
          {st.error}
        </p>
      ) : null}
      <Modal open={open} onClose={() => setOpen(false)} title="Claim this council" size={520}>
        <form
          className={p.form}
          onSubmit={(e) => {
            e.preventDefault();
            run({ step: 'claim', ...f });
          }}
        >
          <p className={p.note}>
            Ezana checks every claim with a person at the council or the university. A university
            email address alone is not enough. A claim lets you keep this page. It does not open the
            council’s workspace.
          </p>
          <Input
            id="cl-role"
            label="Your role at the council"
            maxLength={120}
            value={f.role}
            onChange={(e) => setF((x) => ({ ...x, role: e.target.value }))}
          />
          <Textarea
            id="cl-ev"
            label="How can Ezana check it?"
            hint="A page that names you, or a faculty contact"
            rows={4}
            maxLength={1500}
            value={f.evidence}
            onChange={(e) => setF((x) => ({ ...x, evidence: e.target.value }))}
          />
          {st.error ? (
            <p className={p.error} role="alert">
              {st.error}
            </p>
          ) : null}
          <div>
            <ActionButton type="submit" variant="primary" loading={st.busy}>
              Send the claim
            </ActionButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

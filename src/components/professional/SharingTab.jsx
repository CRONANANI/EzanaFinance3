'use client';

import { useState } from 'react';
import { ActionButton, Input, Select, Toggle } from '@/components/ds';
import { Segmented } from '@/components/dashboard/kit';
import { VISIBILITY } from '@/lib/professional/model';
import { shareLink } from '@/lib/share';
import { call } from './api';
import { EventChoices } from './EventChoices';
import { ProfessionalView } from './ProfessionalView';
import s from './professional.module.css';

const DAYS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
];
const day = (v) =>
  new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function SharingTab({ desk, run, busy }) {
  const { profile } = desk;
  const [link, setLink] = useState({ label: '', days: '30' });
  const [made, setMade] = useState(null);
  const [as, setAs] = useState('public');
  const [preview, setPreview] = useState(null);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const address = `${origin}/p/${profile.handle}`;
  const isOpen = profile.public_on || profile.network_on;

  const show = async (next) => {
    setAs(next);
    setPreview({ status: 'loading' });
    try {
      setPreview({ status: 'ready', page: (await call('view', 'POST', { preview: next })).page });
    } catch (e) {
      setPreview({ status: 'error', text: e.message });
    }
  };
  return (
    <div className={s.view}>
      <section>
        <h2 className={s.title}>Who can open your page</h2>
        <ul className={s.list}>
          {VISIBILITY.map((v) => (
            <li key={v.scope}>
              <Toggle
                label={v.label}
                checked={profile[`${v.scope}_on`]}
                disabled={busy}
                onChange={(e) =>
                  run('visibility', 'POST', { scope: v.scope, on: e.target.checked })
                }
              />
              <p className={s.muted}>{v.text}</p>
            </li>
          ))}
        </ul>
        <p className={s.muted}>
          You can change this at any time, and it takes effect at once. Ezana keeps a record of each
          choice. It cannot take back what someone already saw or copied.
        </p>
      </section>
      <EventChoices />
      <section>
        <h2 className={s.title}>Your address</h2>
        <p className={s.note}>
          {isOpen ? address : 'Your page has an address once it is open to someone.'}
        </p>
        {isOpen ? (
          <div className={s.actions} style={{ marginTop: 12 }}>
            <ActionButton
              icon="bi-share"
              onClick={() => shareLink({ title: 'My professional profile on Ezana', url: address })}
            >
              Share
            </ActionButton>
            <ActionButton href={`/p/${profile.handle}`}>Open</ActionButton>
            <ActionButton
              disabled={busy}
              onClick={() =>
                window.confirm(
                  'Give your page a new address? The old one and every private link stop working.',
                ) && run('visibility', 'POST', { newAddress: true }, 'Your page has a new address.')
              }
            >
              New address
            </ActionButton>
          </div>
        ) : null}
      </section>
      <section>
        <h2 className={s.title}>Private links</h2>
        <p className={s.note}>
          A link for one person or one occasion, even while your page is private. Whoever has it can
          read every part except those marked Only me, until it ends or you turn it off.
        </p>
        {made ? (
          <div className={s.form} style={{ marginTop: 12 }}>
            <Input
              id="link-made"
              label="Copy it now. It is not shown again."
              readOnly
              value={made}
              onFocus={(e) => e.target.select()}
            />
            <div>
              <ActionButton
                icon="bi-share"
                onClick={() => shareLink({ title: 'My professional profile on Ezana', url: made })}
              >
                Share
              </ActionButton>
            </div>
          </div>
        ) : null}
        <form
          className={s.form}
          style={{ marginTop: 16 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const out = await run('links', 'POST', { label: link.label, days: Number(link.days) });
            if (out?.path) {
              setMade(`${origin}${out.path}`);
              setLink({ label: '', days: '30' });
            }
          }}
        >
          <div className={s.pair}>
            <Input
              id="link-label"
              label="What it is for (only you see this)"
              maxLength={60}
              value={link.label}
              onChange={(e) => setLink((x) => ({ ...x, label: e.target.value }))}
            />
            <Select
              id="link-days"
              label="Works for"
              options={DAYS}
              value={link.days}
              onChange={(e) => setLink((x) => ({ ...x, days: e.target.value }))}
            />
          </div>
          <div>
            <ActionButton type="submit" loading={busy}>
              Make a private link
            </ActionButton>
          </div>
        </form>
        {desk.links.length ? (
          <ul className={s.list} style={{ marginTop: 16 }}>
            {desk.links.map((l) => (
              <li key={l.id} className={s.row}>
                <div>
                  <h3 className={s.itemTitle}>{l.label || 'Private link'}</h3>
                  <p className={s.muted}>Works until {day(l.expires_at)}</p>
                </div>
                <ActionButton
                  size="sm"
                  disabled={busy}
                  onClick={() => run('links', 'DELETE', { id: l.id }, 'The link no longer works.')}
                >
                  Turn off
                </ActionButton>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section>
        <div className={s.head} style={{ marginBottom: 16 }}>
          <h2 className={s.title} style={{ margin: 0 }}>
            See it as others do
          </h2>
          <Segmented
            words
            label="Preview as"
            options={[
              { value: 'public', label: 'Everyone' },
              { value: 'network', label: 'Signed in' },
              { value: 'employer', label: 'Approved employers' },
              { value: 'link', label: 'With a private link' },
            ]}
            value={preview ? as : null}
            onChange={show}
          />
        </div>
        {preview?.status === 'loading' ? <p className={s.muted}>Loading the preview</p> : null}
        {preview?.status === 'error' ? (
          <p className={s.error} role="alert">
            {preview.text}
          </p>
        ) : null}
        {preview?.page ? <ProfessionalView page={preview.page} as="h3" /> : null}
        {!preview ? (
          <p className={s.muted}>Choose a reader to see exactly what they would.</p>
        ) : null}
      </section>
    </div>
  );
}

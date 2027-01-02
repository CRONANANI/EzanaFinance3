'use client';

/** The owner's Ezana Card: turn it on, choose what it shows, hold it up, give it a new address, turn it off. */
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Checkbox, Modal, Select } from '@/components/ds';
import { ErrorState, Skeleton } from '@/components/dashboard/kit';
import { shareLink } from '@/lib/share';
import { call } from './api';
import { EzanaCard } from './EzanaCard';
import { QrCode } from './QrCode';
import s from './professional.module.css';

export function CardTab({ desk }) {
  const [mine, setMine] = useState(null);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [present, setPresent] = useState(false);

  const load = useCallback(() => {
    setFailed(null);
    return call('card', 'GET').then(setMine, setFailed);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (method, body, done) => {
    setBusy(true);
    setNote(null);
    try {
      await call('card', method, body);
      await load();
      setNote(done ? { text: done } : null);
    } catch (e) {
      setNote({ text: e.message, bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <ErrorState message={failed.message} onRetry={load} />;
  if (!mine) return <Skeleton rows={4} height={48} />;

  const url =
    mine.path && typeof window !== 'undefined' ? `${window.location.origin}${mine.path}` : '';
  const set = (change) => run('PUT', { ...mine.shows, ...change });
  const roles = mine.choices.filter((c) => c.kind === 'council_role');
  const shown = mine.shows.credentials;
  const { public_on: everyone, network_on: members } = desk.profile;
  const qr = url ? <QrCode value={url} label="QR code that opens your Ezana Card" /> : null;

  return (
    <div className={s.view}>
      <p
        className={note?.bad ? s.error : s.note}
        role={note?.bad ? 'alert' : 'status'}
        hidden={!note}
      >
        {note?.text}
      </p>
      {mine.on ? (
        <div className={s.cardCols}>
          <section>
            <h2 className={s.title}>Your Ezana Card</h2>
            <EzanaCard card={mine.card}>{qr}</EzanaCard>
            <div className={s.actions} style={{ marginTop: 16 }}>
              <ActionButton variant="primary" icon="bi-qr-code" onClick={() => setPresent(true)}>
                Show my card
              </ActionButton>
              <ActionButton
                icon="bi-share"
                onClick={() => shareLink({ title: 'My Ezana Card', url })}
              >
                Share the link
              </ActionButton>
              <ActionButton href={mine.path}>See what others see</ActionButton>
            </div>
            <p className={s.muted} style={{ marginTop: 16 }}>
              {everyone
                ? 'Your full page is open to everyone, so the card links to it.'
                : members
                  ? 'Your full page is open to signed-in members, so only they see a link to it.'
                  : 'Your full page is private. The card shows only what is on it.'}
            </p>
          </section>
          <section>
            <h2 className={s.title}>What it shows</h2>
            <div className={s.form}>
              <Checkbox
                label="My headline"
                checked={mine.shows.headline}
                disabled={busy}
                onChange={(e) => set({ headline: e.target.checked })}
              />
              <Checkbox
                label="My picture"
                checked={mine.shows.photo}
                disabled={busy}
                onChange={(e) => set({ photo: e.target.checked })}
              />
              {roles.length ? (
                <Select
                  id="card-affiliation"
                  label="Affiliation"
                  disabled={busy}
                  value={mine.shows.affiliation || ''}
                  options={[
                    { value: '', label: 'None' },
                    ...roles.map((r) => ({ value: r.key, label: `${r.title}, ${r.issuer}` })),
                  ]}
                  onChange={(e) => set({ affiliation: e.target.value || null })}
                />
              ) : null}
              {mine.choices.length ? (
                <fieldset className={s.group}>
                  <legend>Credentials, up to four</legend>
                  {mine.choices.map((c) => (
                    <Checkbox
                      key={c.key}
                      label={`${c.title}, ${c.issuer}`}
                      checked={shown.includes(c.key)}
                      disabled={busy || (!shown.includes(c.key) && shown.length >= 4)}
                      onChange={() =>
                        set({
                          credentials: shown.includes(c.key)
                            ? shown.filter((x) => x !== c.key)
                            : [...shown, c.key],
                        })
                      }
                    />
                  ))}
                </fieldset>
              ) : (
                <p className={s.muted}>
                  Council roles and competition results can be added here once Ezana has a record of
                  them.
                </p>
              )}
            </div>
            <h2 className={s.title} style={{ marginTop: 32 }}>
              Lost or passed on?
            </h2>
            <p className={s.note}>
              A new address makes the old QR code and link stop at once. Changing your username or
              your page’s address never affects the card.
            </p>
            <div className={s.actions} style={{ marginTop: 12 }}>
              <ActionButton
                disabled={busy}
                onClick={() =>
                  window.confirm(
                    'Give your card a new address? The QR code you shared before stops working.',
                  ) && run('POST', { step: 'replace' }, 'Your card has a new address.')
                }
              >
                New address
              </ActionButton>
              <ActionButton
                disabled={busy}
                onClick={() =>
                  run('POST', { step: 'off' }, 'Your card is off. Its address no longer works.')
                }
              >
                Turn off
              </ActionButton>
            </div>
          </section>
          <Modal open={present} onClose={() => setPresent(false)} title="My Ezana Card" size={420}>
            <EzanaCard card={mine.card}>
              {url ? (
                <QrCode value={url} label="QR code that opens your Ezana Card" size={240} />
              ) : null}
            </EzanaCard>
          </Modal>
        </div>
      ) : (
        <section>
          <h2 className={s.title}>Your Ezana Card</h2>
          <p className={s.note}>
            A card with a QR code to hold up at an event. Anyone who scans it sees your name and the
            few things you choose. It gives no email or phone number, connects you with nobody by
            itself and does not show you to employers. You can turn it off or change its address at
            any time.
          </p>
          <div className={s.cardPreview}>
            <EzanaCard card={mine.card} />
          </div>
          <ActionButton
            variant="primary"
            loading={busy}
            onClick={() => run('POST', { step: 'on' })}
          >
            Turn on my card
          </ActionButton>
        </section>
      )}
    </div>
  );
}

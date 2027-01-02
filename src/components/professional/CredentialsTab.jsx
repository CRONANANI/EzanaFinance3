'use client';

import { Checkbox } from '@/components/ds';
import { EmptyState } from '@/components/dashboard/kit';
import { VERIFIED_BY } from '@/lib/professional/model';
import s from './professional.module.css';

export function CredentialsTab({ desk, run, busy }) {
  const shown = desk.profile.shown_credentials;
  const toggle = (key) =>
    run('profile', 'PUT', {
      shown_credentials: shown.includes(key) ? shown.filter((x) => x !== key) : [...shown, key],
    });
  return (
    <section>
      <h2 className={s.title}>Credentials</h2>
      <p className={s.note}>
        These come from records on Ezana: your council&rsquo;s membership, a host&rsquo;s results,
        an approved publication. They cannot be written by hand. If a record is corrected, the
        credential follows it. Choose which ones your page shows.
      </p>
      {desk.credentials.length ? (
        <ul className={s.list} style={{ marginTop: 16 }}>
          {desk.credentials.map((c) => (
            <li key={c.key}>
              <Checkbox
                label={`${c.title}, ${c.issuer}`}
                checked={shown.includes(c.key)}
                disabled={busy}
                onChange={() => toggle(c.key)}
              />
              <p className={s.muted}>
                {[c.detail, c.period, VERIFIED_BY[c.verifiedBy]].filter(Boolean).join(', ')}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="bi-patch-check"
          message="Nothing yet. A council role, a finished competition or an approved publication appears here by itself."
        />
      )}
    </section>
  );
}

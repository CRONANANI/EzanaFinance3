'use client';

/** The Council Directory: every listing the server sent, and its filters. Alphabetical, never ranked. */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Input, Select } from '@/components/ds';
import { EmptyState, k } from '@/components/dashboard/kit';
import { STATES, filterListings } from '@/lib/councils/model';
import p from '@/components/professional/professional.module.css';
import s from './councils.module.css';
import '@/styles/home-canvas.css';

export function CouncilState({ state }) {
  const x = STATES[state];
  return (
    <span className={s.state} title={x.text}>
      <i
        className={`bi ${state === 'verified' ? `bi-patch-check-fill ${s.verified}` : state === 'claimed' ? 'bi-person-check' : 'bi-circle'}`}
        aria-hidden="true"
      />
      {x.label}
    </span>
  );
}
const values = (list, get) =>
  [...new Set(list.flatMap(get).filter(Boolean))].sort().map((v) => ({ value: v, label: v }));
const START = { text: '', country: '', region: '', fund: '', specialization: '', only: '' };

export function Directory({ listings, failed }) {
  const [q, setQ] = useState(START);
  const set = (key) => (e) => setQ((x) => ({ ...x, [key]: e.target.value }));
  const choices = useMemo(
    () => ({
      country: values(listings, (l) => [l.country]),
      region: values(listings, (l) => [l.region]),
      fund: values(listings, (l) => [l.fund]),
      specialization: values(listings, (l) => l.specializations),
    }),
    [listings],
  );
  const found = filterListings(listings, q);
  const pick = (key, label) =>
    choices[key].length > 1 ? (
      <Select
        id={`d-${key}`}
        label={label}
        value={q[key]}
        options={[{ value: '', label: 'Any' }, ...choices[key]]}
        onChange={set(key)}
      />
    ) : null;
  return (
    <div className="ez-canvas">
      <div className={`${k.page} ${p.view}`}>
        <header className={s.top}>
          <div>
            <h1 className={p.name}>Council Directory</h1>
            <p className={p.note}>
              Student investment councils and funds. A council does not need a rating or a record to
              be here. Ezana says which ones it has verified and which have not joined.
            </p>
          </div>
          <Link className={p.link} href="/council-rankings">
            Council Rankings
          </Link>
        </header>
        {listings.length ? (
          <div className={s.filters}>
            <Input
              id="d-text"
              label="Search"
              placeholder="Council, university or topic"
              value={q.text}
              onChange={set('text')}
            />
            {pick('country', 'Country')}
            {pick('region', 'Region')}
            {pick('fund', 'Kind of fund')}
            {pick('specialization', 'Specialization')}
            <Select
              id="d-only"
              label="Only"
              value={q.only}
              options={[
                { value: '', label: 'All councils' },
                { value: 'recruiting', label: 'Taking applications' },
                { value: 'collaborating', label: 'Open to collaboration' },
                { value: 'competed', label: 'With competition results' },
                { value: 'verified', label: 'Verified by Ezana' },
              ]}
              onChange={set('only')}
            />
          </div>
        ) : null}
        {found.length ? (
          <section aria-label="Councils">
            <p className={p.muted} role="status">
              {found.length} {found.length === 1 ? 'council' : 'councils'}
            </p>
            <ul className={s.grid}>
              {found.map((l) => (
                <li key={l.slug}>
                  <div>
                    <h2 className={p.itemTitle}>
                      <Link href={`/councils/${l.slug}`}>{l.name}</Link>
                    </h2>
                    <p className={p.muted}>
                      {[l.university, l.region, l.country].filter(Boolean).join(', ')}
                    </p>
                    {l.mandate ? <p className={p.prose}>{l.mandate}</p> : null}
                  </div>
                  <p className={p.muted}>
                    {[
                      l.fund,
                      ...l.specializations.slice(0, 3),
                      l.recruiting && 'Taking applications',
                      l.collaborating && 'Open to collaboration',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <CouncilState state={l.state} />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <EmptyState
            icon="bi-buildings"
            message={
              failed
                ? 'The directory could not be loaded. Please try again.'
                : listings.length
                  ? 'No council fits these filters.'
                  : 'No council is listed yet.'
            }
          />
        )}
      </div>
    </div>
  );
}

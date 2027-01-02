'use client';

import { useState } from 'react';
import { ActionButton, Checkbox, Input, Select, Textarea } from '@/components/ds';
import {
  AVAILABILITY,
  CAREER_FIELDS,
  SECTIONS,
  SECTION_LEVELS,
  SPECIALIZATIONS,
} from '@/lib/professional/model';
import s from './professional.module.css';

const ENTRIES = {
  education: {
    title: 'Education',
    add: 'Add education',
    max: 6,
    blank: { school: '', program: '', from: '', to: '' },
    fields: [
      ['school', 'University or school', 120],
      ['program', 'Program', 120],
      ['from', 'From (year)', 4],
      ['to', 'To (year)', 4],
    ],
  },
  experience: {
    title: 'Experience',
    add: 'Add experience',
    max: 12,
    blank: { role: '', at: '', from: '', to: '', note: '' },
    fields: [
      ['role', 'Role', 120],
      ['at', 'Organization', 120],
      ['from', 'From (year)', 4],
      ['to', 'To (year)', 4],
    ],
  },
  links: {
    title: 'Links',
    add: 'Add a link',
    max: 6,
    blank: { label: '', url: '' },
    fields: [
      ['label', 'Name', 40],
      ['url', 'Address (https://)', 400],
    ],
  },
};

function Entries({ name, rows, onRows }) {
  const e = ENTRIES[name];
  const set = (i, key, v) => onRows(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <fieldset className={s.group}>
      <legend>{e.title}</legend>
      {rows.map((r, i) => (
        <div key={i} className={s.entry}>
          <div className={s.pair}>
            {e.fields.map(([key, label, max]) => (
              <Input
                key={key}
                id={`${name}-${i}-${key}`}
                label={label}
                maxLength={max}
                inputMode={max === 4 ? 'numeric' : undefined}
                value={r[key] ?? ''}
                onChange={(ev) => set(i, key, ev.target.value)}
              />
            ))}
          </div>
          {name === 'experience' ? (
            <Textarea
              id={`${name}-${i}-note`}
              label="What you did"
              rows={2}
              maxLength={500}
              value={r.note ?? ''}
              onChange={(ev) => set(i, 'note', ev.target.value)}
            />
          ) : null}
          <div>
            <ActionButton size="sm" onClick={() => onRows(rows.filter((_, j) => j !== i))}>
              Remove
            </ActionButton>
          </div>
        </div>
      ))}
      {rows.length < e.max ? (
        <div>
          <ActionButton
            size="sm"
            icon="bi-plus-lg"
            onClick={() => onRows([...rows, { ...e.blank }])}
          >
            {e.add}
          </ActionButton>
        </div>
      ) : null}
    </fieldset>
  );
}

function Checks({ title, hint, options, value, max, onChange }) {
  return (
    <fieldset className={s.group}>
      <legend>{title}</legend>
      {hint ? <p className={s.muted}>{hint}</p> : null}
      <div className={s.checks}>
        {options.map((o) => (
          <Checkbox
            key={o}
            label={o}
            checked={value.includes(o)}
            disabled={!value.includes(o) && value.length >= max}
            onChange={() =>
              onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

export function ProfileTab({ desk, run, busy }) {
  const [p, setP] = useState(desk.profile);
  const set = (key, v) => setP((x) => ({ ...x, [key]: v }));
  const detail = (key, v) => setP((x) => ({ ...x, details: { ...x.details, [key]: v } }));
  const d = p.details;
  const save = async (e) => {
    e.preventDefault();
    const { headline, about, location, graduation_year, details, sections } = p;
    await run(
      'profile',
      'PUT',
      { headline, about, location, graduation_year, details, sections },
      'Saved.',
    );
  };
  return (
    <form className={s.form} onSubmit={save}>
      <p className={s.note}>
        Everything on this tab is your own description. Your page says so, and keeps it apart from
        the roles and results that Ezana&rsquo;s records confirm.
      </p>
      <Input
        id="pro-headline"
        label="Headline"
        maxLength={120}
        placeholder="Equity research analyst, technology"
        value={p.headline}
        onChange={(e) => set('headline', e.target.value)}
      />
      <Textarea
        id="pro-about"
        label="About"
        rows={5}
        maxLength={2000}
        value={p.about}
        onChange={(e) => set('about', e.target.value)}
      />
      <div className={s.pair}>
        <Input
          id="pro-location"
          label="Location (optional)"
          maxLength={80}
          value={p.location}
          onChange={(e) => set('location', e.target.value)}
        />
        <Input
          id="pro-grad"
          label="Graduation year (optional)"
          inputMode="numeric"
          maxLength={4}
          value={p.graduation_year ?? ''}
          onChange={(e) => set('graduation_year', e.target.value)}
        />
      </div>
      <Checkbox
        label="Show my Ezana profile picture"
        checked={d.photo}
        onChange={(e) => detail('photo', e.target.checked)}
      />
      <Entries name="education" rows={d.education} onRows={(r) => detail('education', r)} />
      <Entries name="experience" rows={d.experience} onRows={(r) => detail('experience', r)} />
      <Checks
        title="Specializations"
        hint="Up to eight."
        options={SPECIALIZATIONS}
        value={d.specializations}
        max={8}
        onChange={(v) => detail('specializations', v)}
      />
      <Checks
        title="Career interests (optional)"
        options={CAREER_FIELDS}
        value={d.career}
        max={6}
        onChange={(v) => detail('career', v)}
      />
      <div className={s.pair}>
        <Select
          id="pro-availability"
          label="Availability"
          options={AVAILABILITY}
          value={d.availability}
          onChange={(e) => detail('availability', e.target.value)}
        />
        <Input
          id="pro-regions"
          label="Where you would work (optional)"
          hint="Separate places with a comma."
          defaultValue={d.regions.join(', ')}
          onChange={(e) => detail('regions', e.target.value.split(','))}
        />
      </div>
      <Entries name="links" rows={d.links} onRows={(r) => detail('links', r)} />
      <fieldset className={s.group}>
        <legend>Who may read each part, once your page is open</legend>
        <div className={s.pair}>
          {SECTIONS.map((x) => (
            <Select
              key={x.key}
              id={`pro-level-${x.key}`}
              label={x.label}
              options={SECTION_LEVELS}
              value={p.sections[x.key]}
              onChange={(e) => set('sections', { ...p.sections, [x.key]: e.target.value })}
            />
          ))}
        </div>
      </fieldset>
      <div className={s.actions}>
        <ActionButton variant="primary" type="submit" loading={busy}>
          Save
        </ActionButton>
      </div>
    </form>
  );
}

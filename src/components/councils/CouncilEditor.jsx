'use client';

/** For whoever keeps a council's page: its words, who reads which part, and the page as each reader gets it. */
import { useCallback, useEffect, useState } from 'react';
import { ActionButton, Checkbox, Input, Select, Textarea, Toggle } from '@/components/ds';
import { ErrorState, Segmented, Skeleton, k } from '@/components/dashboard/kit';
import { SPECIALIZATIONS } from '@/lib/professional/model';
import { FUND_TYPES, LEVELS, PARTS } from '@/lib/councils/model';
import p from '@/components/professional/professional.module.css';
import { CouncilProfile } from './CouncilProfile';
import { councilCall } from './CouncilActions';
import '@/styles/home-canvas.css';

export function CouncilEditor({ slug }) {
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [st, setSt] = useState({});
  const [as, setAs] = useState('public');
  const load = useCallback(
    () =>
      councilCall(slug, 'GET').then(
        (x) => {
          setD(x);
          setF(x.listing);
        },
        (e) => setSt({ failed: e.message }),
      ),
    [slug],
  );
  useEffect(() => {
    load();
  }, [load]);
  const save = async (change, done) => {
    setSt({ busy: true });
    try {
      await councilCall(d.id, 'PUT', { ...f, ...change });
      await load();
      setSt({ done });
    } catch (e) {
      setSt({ error: e.message });
    }
  };
  let content = <Skeleton rows={6} height={40} />;
  if (st.failed) content = <ErrorState message={st.failed} onRetry={() => (setSt({}), load())} />;
  else if (d && f) {
    const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }));
    content = (
      <>
        <div className={p.head}>
          <h1 className={p.name}>{d.name}</h1>
          <ActionButton href={`/councils/${slug}`}>Open the page</ActionButton>
        </div>
        {st.error ? (
          <p className={p.error} role="alert">
            {st.error}
          </p>
        ) : null}
        <p className={p.note} role="status" hidden={!st.done}>
          {st.done}
        </p>
        <section>
          <Toggle
            label="In the Council Directory"
            checked={d.listed}
            disabled={st.busy || d.suspended}
            onChange={(e) =>
              save(
                { listed: e.target.checked },
                e.target.checked
                  ? 'The page is in the directory.'
                  : 'The page is out of the directory.',
              )
            }
          />
          <p className={p.muted}>
            {d.suspended
              ? 'Ezana has suspended this page. Contact support.'
              : 'Anyone can read the directory. Nothing from your council’s workspace is in it.'}
          </p>
        </section>
        <form
          className={p.form}
          onSubmit={(e) => {
            e.preventDefault();
            save({}, 'Saved.');
          }}
        >
          <h2 className={p.title} style={{ margin: 0 }}>
            What it says
          </h2>
          <Textarea
            id="l-about"
            label="About"
            rows={5}
            maxLength={2000}
            value={f.about}
            onChange={set('about')}
          />
          <Textarea
            id="l-man"
            label="Investment mandate"
            rows={3}
            maxLength={600}
            value={f.mandate}
            onChange={set('mandate')}
          />
          <div className={p.pair}>
            <Select
              id="l-fund"
              label="Kind of fund"
              value={f.fund_type}
              options={[{ value: '', label: 'Not said' }, ...FUND_TYPES]}
              onChange={set('fund_type')}
            />
            <Input
              id="l-web"
              label="Website"
              placeholder="https://"
              value={f.website}
              onChange={set('website')}
            />
            <Input
              id="l-reg"
              label="Province, state or region"
              maxLength={60}
              value={f.region}
              onChange={set('region')}
            />
            <Input
              id="l-cty"
              label="Country"
              maxLength={60}
              value={f.country}
              onChange={set('country')}
            />
          </div>
          <fieldset className={p.group}>
            <legend>Specializations, up to eight</legend>
            <div className={p.checks}>
              {SPECIALIZATIONS.map((x) => (
                <Checkbox
                  key={x}
                  label={x}
                  checked={f.specializations.includes(x)}
                  disabled={!f.specializations.includes(x) && f.specializations.length >= 8}
                  onChange={() =>
                    setF((y) => ({
                      ...y,
                      specializations: y.specializations.includes(x)
                        ? y.specializations.filter((z) => z !== x)
                        : [...y.specializations, x],
                    }))
                  }
                />
              ))}
            </div>
          </fieldset>
          <Checkbox
            label="Open to working with other councils"
            checked={f.collaborating}
            onChange={(e) => setF((x) => ({ ...x, collaborating: e.target.checked }))}
          />
          <h2 className={p.title} style={{ margin: '16px 0 0' }}>
            Who reads which part
          </h2>
          <ul className={p.list}>
            {PARTS.map((x) => (
              <li key={x.key} className={p.row}>
                <div>
                  <h3 className={p.itemTitle}>{x.label}</h3>
                  <p className={p.muted}>{x.note}</p>
                </div>
                <Segmented
                  words
                  label={x.label}
                  options={LEVELS}
                  value={f.sections[x.key]}
                  onChange={(v) => setF((y) => ({ ...y, sections: { ...y.sections, [x.key]: v } }))}
                />
              </li>
            ))}
          </ul>
          {!d.linked ? (
            <p className={p.muted}>
              People, research, competitions and applications appear once Ezana links this page to
              your council’s workspace.
            </p>
          ) : null}
          <div>
            <ActionButton type="submit" variant="primary" loading={st.busy}>
              Save
            </ActionButton>
          </div>
        </form>
        <section>
          <div className={p.head} style={{ marginBottom: 24 }}>
            <h2 className={p.title} style={{ margin: 0 }}>
              As saved, seen by
            </h2>
            <Segmented
              words
              label="Preview as"
              options={LEVELS.slice(0, 2)}
              value={as}
              onChange={setAs}
            />
          </div>
          {d.views[as] ? <CouncilProfile view={d.views[as]} as="h3" /> : null}
        </section>
      </>
    );
  }
  return (
    <div className="ez-canvas">
      <div className={`${k.page} ${p.view}`}>{content}</div>
    </div>
  );
}

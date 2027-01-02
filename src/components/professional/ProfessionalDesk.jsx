'use client';

/**
 * Where a person keeps their professional profile (/professional). Free for every account. Nothing
 * here is visible to anyone else until a switch under Sharing is turned on; the server and the
 * database decide that, and this page only asks.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ActionButton, VisuallyHidden } from '@/components/ds';
import { EmptyState, ErrorState, Segmented, Skeleton, cx, k } from '@/components/dashboard/kit';
import { call } from './api';
import { ProfileTab } from './ProfileTab';
import { WorkTab } from './WorkTab';
import { CredentialsTab } from './CredentialsTab';
import { RecommendationsTab } from './RecommendationsTab';
import { CardTab } from './CardTab';
import { ConnectionsTab } from './ConnectionsTab';
import { SharingTab } from './SharingTab';
import s from './professional.module.css';
import '@/styles/home-canvas.css';

const TABS = [
  { value: 'profile', label: 'Profile' },
  { value: 'work', label: 'Body of work' },
  { value: 'credentials', label: 'Credentials' },
  { value: 'recommendations', label: 'Recommendations' },
  { value: 'card', label: 'Ezana Card', network: true },
  { value: 'connections', label: 'Connections', network: true },
  { value: 'sharing', label: 'Sharing' },
];

export function ProfessionalDesk() {
  const [desk, setDesk] = useState(null);
  const [failed, setFailed] = useState(null);
  /* The tab is in the address, so a link, the sidebar and the back button all reach it. */
  const asked = useSearchParams()?.get('tab');
  const tabs = TABS.filter((t) => !t.network || desk?.network);
  const tab = tabs.some((t) => t.value === asked) ? asked : 'profile';
  const setTab = (t) =>
    window.history.pushState(
      null,
      '',
      t === 'profile' ? '/professional' : `/professional?tab=${t}`,
    );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setDesk(await call('profile', 'GET'));
    } catch (e) {
      setFailed(e);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  /** Runs one change, then reads everything again. Resolves to its answer, or null. */
  const run = useCallback(
    async (path, method, body, done) => {
      setBusy(true);
      setNotice(null);
      try {
        const out = await call(path, method, body);
        await load();
        if (done) setNotice({ text: done });
        return out;
      } catch (e) {
        setNotice({ text: e.message, bad: true });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  let content;
  if (failed)
    content =
      failed.status === 503 ? (
        <EmptyState icon="bi-person-badge" message="Professional profiles are not open yet." />
      ) : (
        <ErrorState message={failed.message} onRetry={load} />
      );
  else if (!desk) content = <Skeleton rows={6} height={40} />;
  else if (!desk.profile)
    content = (
      <section>
        <h2 className={s.title}>Start your professional profile</h2>
        <p className={s.note}>
          One page for your investment research, your roles and what others say about your work. It
          is free, and it is private until you choose who may see it. Your brokerage accounts,
          holdings and council records are never part of it.
        </p>
        <div className={s.actions} style={{ marginTop: 16 }}>
          <ActionButton variant="primary" loading={busy} onClick={() => run('profile', 'POST')}>
            Start my profile
          </ActionButton>
        </div>
        {desk.waiting.length ? <WorkTab desk={desk} run={run} busy={busy} onlyWaiting /> : null}
      </section>
    );
  else {
    const props = { desk, run, busy };
    content = (
      <>
        <div className={s.head}>
          <Segmented
            tabs="pro"
            words
            large
            label="Professional profile"
            options={tabs.map((t) =>
              t.value === 'work' && desk.waiting.length
                ? { ...t, label: `${t.label} (${desk.waiting.length} waiting)` }
                : t,
            )}
            value={tab}
            onChange={(t) => {
              setTab(t);
              setNotice(null);
            }}
          />
          <p className={s.muted}>
            {desk.profile.public_on
              ? 'Open to everyone with the address'
              : desk.profile.network_on
                ? 'Open to signed-in members'
                : 'Private'}
          </p>
        </div>
        <div id={`pro-panel-${tab}`} role="tabpanel" aria-labelledby={`pro-tab-${tab}`}>
          {tab === 'profile' ? <ProfileTab {...props} /> : null}
          {tab === 'work' ? <WorkTab {...props} /> : null}
          {tab === 'credentials' ? <CredentialsTab {...props} /> : null}
          {tab === 'recommendations' ? <RecommendationsTab {...props} /> : null}
          {tab === 'card' ? <CardTab {...props} /> : null}
          {tab === 'connections' ? <ConnectionsTab /> : null}
          {tab === 'sharing' ? <SharingTab {...props} /> : null}
        </div>
      </>
    );
  }

  return (
    <div className="ez-canvas">
      <div className={cx(k.page)}>
        <VisuallyHidden>
          <h1>Professional profile</h1>
        </VisuallyHidden>
        <p
          className={notice?.bad ? s.error : s.note}
          role={notice?.bad ? 'alert' : 'status'}
          hidden={!notice}
        >
          {notice?.text}
        </p>
        {content}
      </div>
    </div>
  );
}

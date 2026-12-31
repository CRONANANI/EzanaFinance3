'use client';

/** The Dashboard's first section: the member's watchlists on the shared board. */
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useWatchlists } from '@/hooks/useWatchlists';
import { useQuotes } from '@/hooks/useWatchlistMonitor';
import { isPriced } from '@/lib/watchlist/asset-classes';
import { ActionButton } from '@/components/ds';
import { WatchlistBoard } from './WatchlistBoard';

const NewWatchlistDialog = dynamic(
  () => import('../NewWatchlistDialog').then((m) => m.NewWatchlistDialog),
  { ssr: false, loading: () => null },
);

export function DashboardWatchlists() {
  const { watchlists, loading, error, refresh, createList, addItem } = useWatchlists();
  const [draft, setDraft] = useState(null);
  const symbols = useMemo(
    () =>
      watchlists
        .flatMap((l) => l.stocks || [])
        .filter((i) => isPriced(i.type))
        .map((i) => String(i.ticker).toUpperCase()),
    [watchlists],
  );
  const { quotes } = useQuotes(symbols);

  return (
    <>
      <WatchlistBoard
        title="Watchlists"
        lists={watchlists}
        quotes={quotes}
        loading={loading}
        error={error}
        onRetry={() => refresh({ force: true })}
        onCreate={setDraft}
        tools={
          <ActionButton icon="bi-plus-lg" onClick={() => setDraft({})}>
            New list
          </ActionButton>
        }
      />
      {draft ? (
        <NewWatchlistDialog
          open
          onOpenChange={(open) => (open ? null : setDraft(null))}
          initialName={draft.label}
          initialKind={draft.kind}
          createList={createList}
          addItem={addItem}
        />
      ) : null}
    </>
  );
}

export default DashboardWatchlists;

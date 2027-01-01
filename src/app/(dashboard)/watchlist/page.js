'use client';

/**
 * Watchlist: Market Monitor 2.0 (Nov 2026) plus Smart Watchlists.
 *
 * Everything on the page is the user's own data: the active watchlist's items
 * with live quotes, the selected asset's panel (chart,
 * holders), one securities table, signals computed from the
 * visible items, the latest 'watchlist' notifications, and the smart
 * watchlist rules with their auto-adds.
 *
 * URL state: ?list=<id>&class=stocks&symbol=AAPL&range=1M (defaults dropped).
 * Council watch (Nov 2026): council members, once org loading has finished,
 * also see a council section under the personal watchlist (held names, open
 * pitches, owners, research dates, policy caps). Nobody else fetches or sees
 * any of it; the personal watchlist is unchanged for everyone.
 *
 * Dec 27 2026: rebuilt on the dashboard kit from the founder's approved wireframe
 * (docs/EZANA_BRANDING_GUIDE.md section 28). Dec 31 2026: no page title and no
 * overview figures. Jan 1 2027: no row with the list's name and asset classes
 * either. Rows: the board of the member's lists with the page's actions, then
 * the open list (the chart carries its name) or the selected asset beside its
 * monitoring cards, then every asset on the list beside smart rules and alerts.
 * home-canvas.css stays the last CSS import.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { useChecklist } from '@/hooks/useChecklist';
import { EducationTip } from '@/components/beginner/EducationTip';
import { useOrg } from '@/contexts/OrgContext';
import { useWatchlists } from '@/hooks/useWatchlists';
import { useWatchlistNotes } from '@/hooks/useWatchlistNotes';
import {
  WITH_CATALYSTS,
  useSmartExplain,
  useWatchlistCatalysts,
} from '@/hooks/useWatchlistCatalysts';
import { appendCatalyst } from '@/lib/watchlist/notes';
import {
  useInstitutions,
  usePoliticians,
  useQuotes,
  useSmartWatchlists,
  useSparklines,
  useWatchlistAlerts,
} from '@/hooks/useWatchlistMonitor';
import { NewWatchlistDialog } from '@/components/watchlist/NewWatchlistDialog';
import { ASSET_CLASSES, classIdOfType, isPriced } from '@/lib/watchlist/asset-classes';
import {
  itemsForClass,
  starredFirst,
  readUrlState,
  writeUrlState,
} from '@/lib/watchlist/watchlist-view';
import {
  BOARD_TOOL,
  BoardButton,
  WatchlistBoard,
} from '@/components/watchlist/board/WatchlistBoard';
import { firstClass } from '@/lib/watchlist/board';
import { listTitle } from '@/lib/watchlist/list-title';
import { SecuritiesTable } from '@/components/watchlist/monitor/SecuritiesTable';
import { MonitoringNote, NoteModal } from '@/components/watchlist/monitor/MonitoringNote';
import { SignalExplainer } from '@/components/watchlist/monitor/SignalExplainer';
import { CatalystPanel, catalystLine } from '@/components/watchlist/monitor/CatalystPanel';
import {
  AddAssetDialog,
  AssetDetail,
  Holders,
  ListDetail,
  ListTools,
} from '@/components/watchlist/monitor/MonitorPanels';
import {
  SmartWatchlistCard,
  SmartWatchlistDialog,
} from '@/components/watchlist/monitor/SmartWatchlist';
import { useSonarPageContext } from '@/components/sonar/companion/SonarCompanionContext';
import {
  LearnLink,
  RecentAlerts,
  WatchlistComposition,
  WatchlistSignals,
} from '@/components/watchlist/monitor/WatchlistInsights';
import { Skeleton, cx, k } from '@/components/dashboard/kit';
import './watchlist.css';
import '@/styles/home-canvas.css';
import { markChecklistView } from '@/lib/onboarding/markView';
import { useCouncilWatchlist } from '@/components/watchlist/council/useCouncilWatchlist';

const OrgSendToTeamModal = dynamic(
  () =>
    import('@/components/org/OrgSendToTeamModal').then((m) => ({ default: m.OrgSendToTeamModal })),
  { ssr: false, loading: () => null },
);

const CouncilWatch = dynamic(() => import('@/components/watchlist/council/CouncilWatch'), {
  ssr: false,
  loading: () => null,
});

const PREFS_KEY = 'ezana.watchlistPrefs';
const itemKey = (i) => `${i.type}:${i.ticker}`;

function readPrefs() {
  try {
    return JSON.parse(window.localStorage.getItem(PREFS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function writePrefs(prefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* storage blocked: the toggle just will not persist */
  }
}

/** One toast at a time, with an optional action (Undo). */
function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((text, action) => {
    clearTimeout(timer.current);
    setToast({ text, action, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), action ? 6000 : 3500);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, show, hide: () => setToast(null) };
}

function WatchlistMonitor() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  /* Dec 5 2026: the page's own copy of the query string. A tab, row, range or
     list change sets it first (so the table re-renders on the click) and then
     mirrors it to the address bar. Reading only useSearchParams left the
     table on the previous class: the URL changed, the rows did not. Real
     navigations (a link to ?class=..., back and forward) are adopted below. */
  const [query, setQuery] = useState(() => searchParams?.toString() || '');
  /* The address bar is the truth: Next can re-emit an older searchParams
     object (a refresh) that never saw the replaceState writes. */
  useEffect(() => {
    setQuery(window.location.search.replace(/^\?/, ''));
  }, [searchParams]);
  useEffect(() => {
    const onPop = () => setQuery(window.location.search.replace(/^\?/, ''));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const params = useMemo(() => new URLSearchParams(query), [query]);
  const url = useMemo(() => readUrlState(params), [params]);

  const { completeTask } = useChecklist();
  const { isOrgUser, hasPermission, isLoading: orgLoading, orgData } = useOrg();
  /* Council watch: council members only, once membership is known. */
  const councilReady = Boolean(isOrgUser && !orgLoading);
  const council = useCouncilWatchlist(councilReady);
  const {
    watchlists,
    loading,
    error,
    addItem,
    removeItem,
    moveItem,
    createList,
    renameList,
    deleteList,
    refresh,
    toggleStar,
    authedFetch,
  } = useWatchlists();
  const smart = useSmartWatchlists(authedFetch);
  const alerts = useWatchlistAlerts(3);
  const { toast, show: notify, hide: hideToast } = useToast();

  /* null when closed; a suggested list fills in its name and kind. */
  const [newList, setNewList] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [smartDialog, setSmartDialog] = useState({ open: false, rule: null });
  const [sendTicker, setSendTicker] = useState(null);
  /* The table's smart-only filter (also set from the smart card). */
  const [smartOnly, setSmartOnly] = useState(false);
  /* Why I'm watching: the note modal, optionally opened with a catalyst added. */
  const [noteModal, setNoteModal] = useState({ open: false, prefill: null });
  const [prefs, setPrefs] = useState({});
  useEffect(() => setPrefs(readPrefs()), []);

  /* ---------------- URL state ----------------
     Dec 5 2026: state first, then the address bar with history.replaceState
     (no router.replace: that sent every click through the server and the
     route's loading.js boundary). */
  const setUrl = useCallback(
    (patch) => {
      const qs = writeUrlState(params, { ...url, ...patch });
      setQuery(qs);
      window.history.replaceState(window.history.state, '', qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, params, url],
  );

  const activeList = useMemo(
    () => watchlists.find((w) => w.id === url.listId) || watchlists[0] || null,
    [watchlists, url.listId],
  );
  const classId = url.classId;

  /* ---------------- data ---------------- */
  const pricedOf = (lists) =>
    lists
      .flatMap((l) => l?.stocks || [])
      .filter((i) => isPriced(i.type))
      .map((i) => String(i.ticker).toUpperCase());
  /* One quote request for the board and the open list. */
  const boardSymbols = useMemo(() => pricedOf(watchlists), [watchlists]);
  const pricedSymbols = useMemo(() => pricedOf([activeList]), [activeList]);
  const { quotes, updatedAt: quotesAt } = useQuotes(boardSymbols);
  const sparks = useSparklines(pricedSymbols);
  const politicianIds = useMemo(
    () => (activeList?.stocks || []).filter((i) => i.type === 'politician').map((i) => i.ticker),
    [activeList],
  );
  const { byId: politicians } = usePoliticians(politicianIds);

  /* Everything on the list, of every class: priced assets in one table, members of Congress in
     their own (they have a party and trades where an asset has a price). */
  const listItems = useMemo(
    () =>
      starredFirst(
        ASSET_CLASSES.filter((c) => c.id !== 'politicians').flatMap((c) =>
          itemsForClass(activeList, c.id, quotes),
        ),
      ),
    [activeList, quotes],
  );
  const members = useMemo(() => itemsForClass(activeList, 'politicians'), [activeList]);
  const stocks = useMemo(() => listItems.filter((i) => i.type === 'stock'), [listItems]);
  /* Getting Started checklist: the composition card shows how the list is spread. */
  useEffect(() => {
    if (stocks.length) markChecklistView('watchlist.sector_exposure');
  }, [stocks.length]);

  /* No asset chosen: the panel shows the whole list (Dec 31 2026). Members of Congress have no
     price to draw, so a list of nothing else opens on its first name. */
  const selected = useMemo(() => {
    const hits = [...listItems, ...members].filter(
      (i) => String(i.ticker).toUpperCase() === url.symbol,
    );
    return (
      hits.find((i) => classIdOfType(i.type) === classId) ||
      hits[0] ||
      (listItems.length ? null : members[0]) ||
      null
    );
  }, [listItems, members, url.symbol, classId]);
  const selectedKey = selected ? itemKey(selected) : null;
  /* The Sonar Companion follows the selected row (its context chip and the
     question prefix), not the symbol the page was first opened with. A
     politician is not a security, so it carries no symbol. */
  const sonarTicker = selected ? String(selected.ticker).toUpperCase() : null;
  useSonarPageContext(
    selected
      ? selected.type === 'politician'
        ? { entity: { type: 'politician', id: String(selected.ticker) } }
        : {
            entity: {
              type: 'security',
              id: sonarTicker,
              symbol: sonarTicker,
              name: selected.name || null,
            },
          }
      : null,
  );
  const inst = useInstitutions(selected?.type === 'stock' ? selected.ticker : null);

  /* Research features for the selected row: its note, the smart rule and the
     event that added it, the live re-check and related catalysts. Each one
     fails quietly; the rest of the page keeps working. */
  const notes = useWatchlistNotes(authedFetch, activeList?.id);
  const selectedNote = notes.noteFor(selected);
  const activeRule = useMemo(
    () => (smart.rules || []).find((r) => r.listId === activeList?.id && r.enabled) || null,
    [smart.rules, activeList?.id],
  );
  const selectedEvent = useMemo(() => {
    if (!selected || !activeList) return null;
    const t = String(selected.ticker).toUpperCase();
    return (
      (smart.events || []).find(
        (e) =>
          e.listId === activeList.id &&
          e.type === selected.type &&
          String(e.ticker).toUpperCase() === t,
      ) || null
    );
  }, [smart.events, selected, activeList]);
  const explain = useSmartExplain(
    authedFetch,
    selected?.addedBy === 'smart' ? activeRule?.id || null : null,
    selected,
  );
  const catalysts = useWatchlistCatalysts(selected);

  const existing = useMemo(() => new Set((activeList?.stocks || []).map(itemKey)), [activeList]);

  /* ---------------- actions ---------------- */
  const stockSelectedOnce = useRef(false);
  const select = useCallback(
    (item) => {
      const symbol = String(item.ticker).toUpperCase();
      /* The chosen asset, chosen again, gives the whole list back. */
      setUrl({
        classId: classIdOfType(item.type),
        symbol: symbol === url.symbol ? null : symbol,
      });
      if (item.type === 'stock' && !stockSelectedOnce.current) {
        stockSelectedOnce.current = true;
        completeTask('watchlist_1');
      }
    },
    [setUrl, completeTask, url.symbol],
  );

  /* A name or a row on the board opens here, without a page load. A modified click (new tab)
     is left to the link. */
  const openFromBoard = (e, list, item, { add = false } = {}) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    setSmartOnly(false);
    const symbol = item ? String(item.ticker).toUpperCase() : null;
    const again = symbol === url.symbol && list.id === activeList?.id;
    setUrl({
      listId: list.id,
      classId: item ? classIdOfType(item.type) : firstClass(list),
      symbol: again ? null : symbol,
    });
    completeTask('watchlist_2');
    if (add) setAddOpen(true);
  };
  const star = useCallback(
    async (item, on) => {
      if (!activeList) return;
      const r = await toggleStar(activeList.id, { type: item.type, ticker: item.ticker }, on);
      if (r && r.ok === false) notify('Could not update the star.');
    },
    [activeList, toggleStar, notify],
  );

  const payloadOf = (item) => ({
    type: item.type,
    ticker: item.ticker,
    name: item.name,
    sector: item.sector,
    metadata: item.metadata,
  });

  const remove = useCallback(
    async (item) => {
      if (!activeList) return;
      const listId = activeList.id;
      const r = await removeItem(listId, { type: item.type, ticker: item.ticker });
      if (r && r.ok === false) {
        notify('Could not remove it. Try again.');
        return;
      }
      /* Undo puts the row back as it was: its star and, for a smart add, why it was added. */
      const was = r?.removed || item;
      notify(
        `Removed ${item.type === 'politician' ? item.name : item.ticker} from ${activeList.label}`,
        {
          label: 'Undo',
          run: () =>
            addItem(listId, {
              ...payloadOf(item),
              restore: {
                starred: !!was.starredAt,
                addedBy: was.addedBy === 'smart' ? 'smart' : 'user',
                addedReason: was.addedReason || null,
              },
            }),
        },
      );
    },
    [activeList, removeItem, addItem, notify],
  );

  const move = useCallback(
    async (item, toId) => {
      if (!activeList) return;
      const target = watchlists.find((w) => w.id === toId);
      /* One server call: the row moves with its star and provenance. */
      const r = await moveItem(activeList.id, toId, { type: item.type, ticker: item.ticker });
      if (!r.ok) {
        notify(
          r.status === 409
            ? `${target?.label || 'That list'} already has it.`
            : 'Could not move it. Try again.',
        );
        return;
      }
      notify(`Moved to ${target?.label || 'watchlist'}`);
    },
    [activeList, watchlists, moveItem, notify],
  );

  const addAsset = useCallback(
    async (asset) => {
      if (!activeList) return;
      const r = await addItem(activeList.id, asset);
      if (r && r.ok === false) {
        notify(r.reason || 'Could not add it.');
        return;
      }
      notify(`Added ${asset.type === 'politician' ? asset.name : asset.ticker}`);
      if (asset.type === 'stock') completeTask('watchlist_1');
    },
    [activeList, addItem, notify, completeTask],
  );

  const alertsFor = (listId) => !!prefs[listId]?.alertsEnabled;
  const setListAlerts = (listId, on) => {
    const list = watchlists.find((w) => w.id === listId);
    const next = {
      ...readPrefs(),
      [listId]: { ...(readPrefs()[listId] || {}), alertsEnabled: on },
    };
    writePrefs(next);
    setPrefs(next);
    notify(
      on
        ? `Big-move alerts on for ${list?.label || 'this list'}`
        : `Big-move alerts off for ${list?.label || 'this list'}`,
    );
  };

  const rename = async (listId, label) => {
    const r = await renameList(listId, label);
    if (r && r.ok !== false) notify(`Renamed to ${listTitle(label)}`);
    return r;
  };
  const removeList = async (list) => {
    const r = await deleteList(list.id);
    if (r && r.ok === false) {
      notify('Could not delete the list. Try again.');
      return;
    }
    notify(`Deleted ${list.label}`);
    if (list.id === activeList?.id) {
      const next = watchlists.find((w) => w.id !== list.id);
      setUrl({ listId: next?.id || null, symbol: null });
    }
  };

  const afterSmartChange = useCallback(async () => {
    await Promise.all([refresh?.({ force: true }), alerts.reload()]);
  }, [refresh, alerts]);

  const onSmartSaved = async (out, created) => {
    setSmartDialog({ open: false, rule: null });
    await smart.reload();
    await afterSmartChange();
    if (out?.removed) {
      notify('Smart rule turned off. The list and its items stay.');
      return;
    }
    const n = out?.added?.length || 0;
    if (created && out?.watchlist?.id)
      setUrl({
        listId: out.watchlist.id,
        symbol: null,
        classId: classIdOfType(out.rule.assetClass),
      });
    notify(
      out?.rule?.enabled === false
        ? 'Saved as paused. Turn it on under Smart watchlists when you are ready.'
        : n
          ? `Saved. ${n} added now; new matches will keep coming.`
          : 'Saved. Nothing matches yet; it checks every hour.',
    );
  };

  const canSend = isOrgUser && typeof hasPermission === 'function' && hasPermission('send_to_team');

  /* Council watch: add a council name to the viewer's own active list. A
     sample row is never saved. */
  const onActiveList = useCallback((ticker) => existing.has(`stock:${ticker}`), [existing]);
  const addCouncilName = useCallback(
    async (row, { sample } = {}) => {
      if (sample) {
        notify('Sample content. Nothing was saved.');
        return;
      }
      if (!activeList) {
        notify('Create a list first, then add council names to it.');
        return;
      }
      const r = await addItem(activeList.id, {
        type: 'stock',
        ticker: row.ticker,
        name: row.name || row.ticker,
        sector: row.sector || undefined,
      });
      if (r && r.ok === false) {
        notify(r.reason || 'Could not add it.');
        return;
      }
      notify(`Added ${row.ticker} to ${activeList.label}`);
    },
    [activeList, addItem, notify],
  );

  /* ---------------- render ---------------- */
  return (
    <div className="wlm-page dashboard-page-inset ez-canvas">
      <div className={k.page}>
        <h1 className={k.srOnly}>Watchlist</h1>
        <WatchlistBoard
          lists={watchlists}
          quotes={quotes}
          activeId={activeList?.id}
          selectedKey={selectedKey}
          loading={loading}
          error={error}
          onRetry={() => refresh({ force: true })}
          onOpen={openFromBoard}
          onCreate={setNewList}
          tools={
            <>
              <BoardButton
                icon="bi-plus-lg"
                data-task-target="watchlist-create-list"
                onClick={() => setNewList({})}
              >
                New list
              </BoardButton>
              <BoardButton
                icon="bi-lightning-charge"
                onClick={() => setSmartDialog({ open: true, rule: null })}
              >
                Create smart rule
              </BoardButton>
              {activeList ? (
                <ListTools
                  list={activeList}
                  className={BOARD_TOOL}
                  onRename={rename}
                  onDelete={removeList}
                  alertsFor={alertsFor}
                  onAlertsChange={setListAlerts}
                />
              ) : null}
              <BoardButton
                variant="primary"
                icon="bi-plus-lg"
                data-task-target="watchlist-add-button"
                disabled={!activeList}
                onClick={() => setAddOpen(true)}
              >
                Add asset
              </BoardButton>
            </>
          }
        />

        {/* The whole list, or the asset chosen in it. An empty list skips straight to its table. */}
        {!selected && listItems.length ? (
          <div className="wlm-work">
            <ListDetail
              key={activeList.id}
              label={activeList.label}
              items={listItems}
              range={url.range}
              onRange={(range) => setUrl({ range })}
            />
            <div className="wlm-col wlm-col--side">
              <WatchlistSignals items={listItems} />
              {stocks.length ? <WatchlistComposition items={stocks} /> : null}
            </div>
          </div>
        ) : selected ? (
          <div className="wlm-work">
            <div className="wlm-col">
              <AssetDetail
                item={selected}
                politician={selected.type === 'politician' ? politicians[selected.ticker] : null}
                range={url.range}
                onRange={(range) => setUrl({ range })}
                onStar={star}
                onRemove={remove}
                onMove={move}
                lists={watchlists}
                activeListId={activeList?.id}
                updatedAt={quotesAt}
                onShowList={listItems.length ? () => setUrl({ symbol: null }) : null}
                onSendToTeam={canSend ? (it) => setSendTicker(it.ticker) : null}
              />
              {selected.type === 'stock' ? (
                <Holders key={selectedKey} inst={inst} ticker={sonarTicker} />
              ) : null}
              <MonitoringNote
                note={selectedNote}
                status={notes.status}
                onEdit={() => setNoteModal({ open: true, prefill: null })}
              />
            </div>
            <div className="wlm-col wlm-col--side">
              {listItems.length ? <WatchlistSignals items={listItems} /> : null}
              {stocks.length ? <WatchlistComposition items={stocks} /> : null}
              <SignalExplainer
                item={selected}
                rule={activeRule}
                event={selectedEvent}
                explain={explain}
                note={selectedNote}
                onNote={() => setNoteModal({ open: true, prefill: null })}
                onEditRule={(rule) => setSmartDialog({ open: true, rule })}
              />
              {/* No event source covers crypto or members of Congress, so no empty card. */}
              {WITH_CATALYSTS.has(selected.type) ? (
                <CatalystPanel
                  item={selected}
                  catalysts={catalysts}
                  onAddToNote={(c) =>
                    setNoteModal({
                      open: true,
                      prefill: {
                        catalysts: appendCatalyst(selectedNote?.catalysts || '', catalystLine(c)),
                      },
                    })
                  }
                />
              ) : null}
            </div>
          </div>
        ) : loading ? (
          <div className="wlm-work" aria-hidden="true">
            <div className={cx(k.card, 'wlm-hold')}>
              <Skeleton rows={6} height={40} gap={20} />
            </div>
            <div className={cx(k.card, 'wlm-hold')}>
              <Skeleton rows={6} height={40} gap={20} />
            </div>
          </div>
        ) : null}

        <div className="wlm-work">
          <div className="wlm-col">
            {[
              listItems.length || !members.length
                ? { id: 'assets', label: 'Watchlist securities', rows: listItems }
                : null,
              members.length
                ? { id: 'politicians', label: 'Members of Congress', rows: members }
                : null,
            ]
              .filter(Boolean)
              .map((t) => (
                <SecuritiesTable
                  key={t.id}
                  kind={t.id}
                  title={t.label}
                  items={t.rows}
                  listEmpty={!loading && (activeList?.stocks || []).length === 0}
                  loading={loading}
                  sparks={sparks}
                  politicians={politicians}
                  selectedKey={selectedKey}
                  lists={watchlists}
                  activeListId={activeList?.id}
                  smartOnly={smartOnly}
                  onSmartOnly={setSmartOnly}
                  onSelect={select}
                  onStar={star}
                  onMove={move}
                  onRemove={remove}
                  onAdd={() => setAddOpen(true)}
                  onCreateRule={() => setSmartDialog({ open: true, rule: null })}
                />
              ))}
          </div>
          <div className="wlm-col wlm-col--side">
            <SmartWatchlistCard
              smart={smart}
              notify={notify}
              onCreate={() => setSmartDialog({ open: true, rule: null })}
              onEdit={(rule) => setSmartDialog({ open: true, rule })}
              onOpenList={(listId) => {
                const rule = smart.rules.find((r) => r.listId === listId);
                setUrl({
                  listId,
                  symbol: null,
                  classId: rule ? classIdOfType(rule.assetClass) : classId,
                });
              }}
              onViewMatches={(listId) => {
                const rule = smart.rules.find((r) => r.listId === listId);
                setUrl({
                  listId,
                  symbol: null,
                  classId: rule ? classIdOfType(rule.assetClass) : classId,
                });
                setSmartOnly(true);
              }}
              onChanged={afterSmartChange}
            />
            <RecentAlerts alerts={alerts} />
          </div>
        </div>

        <LearnLink />
        <EducationTip topic="diversification" />
      </div>

      {councilReady ? (
        <CouncilWatch
          council={council}
          councilName={orgData?.org?.name || null}
          listLabel={activeList?.label || null}
          onList={onActiveList}
          onAddToList={addCouncilName}
          onSendToTeam={canSend ? setSendTicker : null}
        />
      ) : null}

      <NoteModal
        open={noteModal.open}
        item={selected}
        note={selectedNote}
        prefill={noteModal.prefill}
        onClose={() => setNoteModal({ open: false, prefill: null })}
        onSave={async (n) => {
          const r = await notes.save(n);
          if (r.ok) notify('Note saved');
          return r;
        }}
        onDelete={async () => {
          const r = await notes.remove({ type: selected.type, ticker: selected.ticker });
          if (r.ok) notify('Note deleted');
          return r;
        }}
      />
      <NewWatchlistDialog
        open={Boolean(newList)}
        onOpenChange={(open) => (open ? null : setNewList(null))}
        initialName={newList?.label}
        initialKind={newList?.kind}
        createList={createList}
        addItem={addItem}
        onCreated={(id) => {
          setPrefs(readPrefs());
          if (id) setUrl({ listId: id, symbol: null });
        }}
      />
      <AddAssetDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        initialClass={classId}
        listLabel={activeList?.label}
        existing={existing}
        onAdd={addAsset}
      />
      <SmartWatchlistDialog
        open={smartDialog.open}
        rule={smartDialog.rule}
        smart={smart}
        onClose={() => setSmartDialog({ open: false, rule: null })}
        onSaved={onSmartSaved}
      />
      {sendTicker ? (
        <OrgSendToTeamModal
          onClose={() => setSendTicker(null)}
          attachment={{
            kind: 'watchlist_ticker',
            ref: JSON.stringify({ ticker: sendTicker }),
            label: `${sendTicker} (watchlist)`,
            meta: { page: 'watchlist' },
          }}
        />
      ) : null}

      <div className="wlm-toast-region" role="status" aria-live="polite">
        {toast ? (
          <div key={toast.id} className="wlm-toast">
            <span>{toast.text}</span>
            {toast.action ? (
              <button
                type="button"
                className="wlm-link"
                onClick={() => {
                  toast.action.run();
                  hideToast();
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
            <button
              type="button"
              className="ds-act ds-act--sm ds-act--icon"
              aria-label="Dismiss"
              onClick={hideToast}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* useSearchParams needs a Suspense boundary in the App Router. */
export default function WatchlistPage() {
  return (
    <Suspense
      fallback={<div className="wlm-page dashboard-page-inset ez-canvas" aria-busy="true" />}
    >
      <WatchlistMonitor />
    </Suspense>
  );
}

'use client';

/**
 * Watchlist panels (Dec 27 2026): the selected asset (header, actions, chart, or a politician's
 * trades), its 13F holders, the list selector (with rename, list settings and delete) and the
 * add-asset dialog.
 */
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ActionButton,
  Button,
  Dropdown,
  Input,
  MenuDivider,
  MenuItem,
  Modal,
  Table,
  TBody,
  TD,
  TH,
  THead,
  Toggle,
  TR,
} from '@/components/ds';
import { Badge, Card, InfoTip, Skeleton, cx, k } from '@/components/dashboard/kit';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { useCompanySearchFinnhub } from '@/hooks/useFinnhub';
import {
  ASSET_CLASSES,
  CLASS_BY_ID,
  FIXED_UNIVERSE,
  classIdOfType,
  displayTicker,
} from '@/lib/watchlist/asset-classes';
import {
  RANGES,
  capBucket,
  fmtSignedPct,
  fmtSignedUSD,
  fmtUSD,
  signOf,
  sonarPrompt,
} from '@/lib/watchlist/watchlist-view';
import { useAskSonar } from './useAskSonar';
import { AssetAvatar } from './MonitorParts';
import { canPaperTrade } from './SecuritiesTable';

const WatchlistChart = dynamic(() => import('./WatchlistChart'), {
  ssr: false,
  loading: () => <div className={cx(k.skel, 'wlm-chart-state')} aria-hidden="true" />,
});

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const usdShort = (v) => {
  if (!Number.isFinite(v)) return 'N/A';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${Math.round(v)}`;
};
const amountRange = (t) =>
  t.amountMin != null && t.amountMax != null
    ? `${usdShort(t.amountMin)} to ${usdShort(t.amountMax)}`
    : t.amountMin != null
      ? `${usdShort(t.amountMin)}+`
      : 'Undisclosed';

/* ------------------------------------------------------------------ */
/* Asset detail                                                        */
/* ------------------------------------------------------------------ */

/* A filing date is a calendar day: read it as one, or it slips a day west of UTC. */
const fmtFiled = (v) => {
  const d = new Date(`${String(v).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
/** "2026-09-30" -> "Q3 2026": the 13F reporting period, not a holding date. */
const quarterOf = (period) => {
  const d = new Date(`${String(period).slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return period;
  return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;
};
/* Filer names arrive as filed ("VANGUARD GROUP INC", "BLACKROCK, INC."). The whole name is kept
   and only its capitals are eased; vowel-less words (FMR) and legal forms (LLC, LP) stay caps. */
const KEEP_CAPS = /^(LLC|LP|LLP|PLC|NA|SA|AG|USA|US|UK)$/;
const readableFiler = (name) =>
  String(name || '')
    .trim()
    .replace(/[A-Za-z0-9&'.]+/g, (w) => {
      const up = w.toUpperCase();
      if (w !== up) return w;
      return KEEP_CAPS.test(up.replace(/\./g, '')) || !/[AEIOUY]/.test(up)
        ? up
        : up.charAt(0) + up.slice(1).toLowerCase();
    });

const FIRST_HOLDERS = 5;

/**
 * Institutional holders (13F): the largest reported positions in the latest quarter, with the
 * shares and value as reported and the day each filer filed. Quarterly disclosures, labelled as
 * such: never current ownership. Stocks only.
 */
export function Holders({ inst, ticker }) {
  const [all, setAll] = useState(false);
  const loaded = inst.holders || [];
  const shown = all ? loaded : loaded.slice(0, FIRST_HOLDERS);
  const research = `/company-research?ticker=${encodeURIComponent(ticker)}`;
  const busy = inst.status === 'loading' || inst.status === 'idle';
  return (
    <Card
      title="Institutional holders (13F)"
      titleExtra={
        <InfoTip
          label="institutional holders"
          text="Large US managers report their holdings once a quarter, up to 45 days after it ends. Values and shares are as reported for that quarter. A manager may have bought or sold since."
        />
      }
      tools={
        <span className={k.note}>
          {inst.period
            ? `Reported for ${quarterOf(inst.period)}, not current ownership`
            : 'Quarterly filings, not current ownership'}
        </span>
      }
    >
      {busy ? (
        <Skeleton rows={5} height={36} gap={16} />
      ) : inst.status === 'error' || !loaded.length ? (
        <p className={k.note}>
          {inst.status === 'error'
            ? '13F holders could not load.'
            : `No 13F positions on record for ${ticker}.`}
        </p>
      ) : (
        <>
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll area must be reachable by keyboard */}
          <div className={k.scrollX} role="region" aria-label="Institutional holders" tabIndex={0}>
            <Table variant="finance" className="wlm-holders">
              <caption className={k.srOnly}>Largest reported 13F positions in {ticker}</caption>
              <THead>
                <TR>
                  <TH scope="col">Institution</TH>
                  <TH scope="col" numeric>
                    Reported value
                  </TH>
                  <TH scope="col" numeric>
                    Shares
                  </TH>
                  <TH scope="col" numeric>
                    Filing date
                  </TH>
                </TR>
              </THead>
              <TBody>
                {shown.map((h) => (
                  <TR key={h.id || h.name}>
                    <TD className="wlm-holders__name">{readableFiler(h.name)}</TD>
                    <TD numeric className={k.strong}>
                      {usdShort(h.valueUsd)}
                    </TD>
                    <TD numeric>
                      {Number.isFinite(h.shares) ? h.shares.toLocaleString('en-US') : 'N/A'}
                    </TD>
                    <TD numeric>{(h.filedAt && fmtFiled(h.filedAt)) || 'N/A'}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </div>
          <div className={k.tableFoot}>
            <span>
              {shown.length} of {inst.total} reported holders
            </span>
            <span className="wlm-inline">
              {loaded.length > FIRST_HOLDERS ? (
                <button type="button" className="wlm-link" onClick={() => setAll((v) => !v)}>
                  {all ? 'Show fewer' : `Show ${loaded.length - FIRST_HOLDERS} more`}
                </button>
              ) : null}
              {inst.total > loaded.length ? (
                <Link
                  href={research}
                  className={k.link}
                  aria-label={`All ${inst.total} institutional holders of ${ticker} in research`}
                >
                  View all in research <i className="bi bi-arrow-right" aria-hidden="true" />
                </Link>
              ) : null}
            </span>
          </div>
        </>
      )}
    </Card>
  );
}

function PoliticianDetail({ item, politician }) {
  const trades = politician?.trades || [];
  return (
    <div className="wlm-pol">
      {trades.length === 0 ? (
        <p className={k.note}>No disclosed trades on record for this member.</p>
      ) : (
        <div className={k.scrollX}>
          <table className="ds-table ds-table--finance wlm-trades">
            <caption className={k.srOnly}>Recent disclosed trades by {item.name}</caption>
            <thead>
              <tr>
                <th scope="col">Traded</th>
                <th scope="col">Asset</th>
                <th scope="col">Side</th>
                <th scope="col" className="ds-num">
                  Amount
                </th>
                <th scope="col" className="ds-num">
                  Disclosed
                </th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <tr key={`${t.date}-${t.ticker}-${i}`}>
                  <td className={k.num}>{t.date}</td>
                  <td>
                    {t.ticker ? (
                      <Link
                        href={`/company-research?ticker=${encodeURIComponent(t.ticker)}`}
                        className="wlm-link wlm-num"
                      >
                        {t.ticker}
                      </Link>
                    ) : (
                      <span className="wlm-ellipsis">{t.asset || 'N/A'}</span>
                    )}
                  </td>
                  <td>
                    <Badge
                      badge={
                        t.side === 'buy'
                          ? { label: 'Buy', tone: 'up' }
                          : t.side === 'sell'
                            ? { label: 'Sell', tone: 'down' }
                            : { label: 'Other', tone: 'flat' }
                      }
                    />
                  </td>
                  <td className="ds-num">{amountRange(t)}</td>
                  <td className="ds-num">{t.disclosed || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Link href={`/inside-the-capitol/${slugify(item.name)}`} className={k.link}>
        Full trading profile <i className="bi bi-arrow-right" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function AssetDetail({
  item,
  politician,
  range,
  onRange,
  onStar,
  onRemove,
  onMove,
  lists = [],
  activeListId = null,
  updatedAt = null,
  onSendToTeam,
}) {
  const askSonar = useAskSonar();
  const others = lists.filter((l) => l.id !== activeListId);
  const label = item.type === 'politician' ? item.name : displayTicker(item.ticker);
  const cls = CLASS_BY_ID[classIdOfType(item.type)];
  const isPol = item.type === 'politician';
  const bucket =
    item.type === 'stock' ? capBucket(item.marketCap ?? item.metadata?.marketCap) : null;
  const chips = isPol
    ? [
        politician?.party === 'D'
          ? 'Democrat'
          : politician?.party === 'R'
            ? 'Republican'
            : politician?.party,
        politician?.chamber === 'senate'
          ? 'Senate'
          : politician?.chamber === 'house'
            ? 'House'
            : null,
        politician?.state,
      ].filter(Boolean)
    : [
        cls.label === 'Stocks' ? 'Stock' : cls.singular[0].toUpperCase() + cls.singular.slice(1),
        item.sector,
        bucket,
      ].filter(Boolean);

  const display = isPol ? item.name : displayTicker(item.ticker);
  const quoteTime =
    updatedAt != null
      ? new Date(updatedAt).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          timeZoneName: 'short',
        })
      : null;

  return (
    <section className={cx(k.card, k.chartHost)} aria-labelledby="wlm-detail-h">
      <header className="wlm-asset">
        <div className="wlm-asset__id">
          <AssetAvatar item={item} size={44} />
          <div className="wlm-asset__names">
            <h2 id="wlm-detail-h" className={k.cardTitle}>
              <span className="wlm-asset__name">{item.name || item.ticker}</span>
              {!isPol ? <span className={cx(k.num, 'wlm-asset__sym')}>{display}</span> : null}
            </h2>
            <span className="wlm-asset__tags">
              {chips.map((c) => (
                <span key={c} className="wlm-tag">
                  {c}
                </span>
              ))}
              {item.addedBy === 'smart' ? (
                <span className="wlm-tag is-smart" title={item.addedReason || 'Smart match'}>
                  <i className="bi bi-lightning-charge-fill" aria-hidden="true" /> Smart match
                </span>
              ) : null}
            </span>
          </div>
        </div>
        {!isPol ? (
          <div className="wlm-asset__px">
            <span className="wlm-asset__line">
              <span className="wlm-asset__price">{fmtUSD(item.price)}</span>
              {item.changePct != null ? (
                <span className={cx(k.num, k[signOf(item.changePct)], k.strong)}>
                  {fmtSignedPct(item.changePct)}
                  {item.change != null ? ` (${fmtSignedUSD(item.change)})` : ''}
                </span>
              ) : null}
            </span>
            {quoteTime ? <span className={k.note}>Quote as of {quoteTime}</span> : null}
          </div>
        ) : null}
        <div className="wlm-asset__actions">
          {item.type === 'stock' ? (
            <ActionButton
              size="sm"
              icon="bi-box-arrow-up-right"
              href={`/company-research?ticker=${encodeURIComponent(item.ticker)}`}
            >
              Open Research
            </ActionButton>
          ) : null}
          <ActionButton
            size="sm"
            variant="primary"
            icon="bi-activity"
            aria-haspopup="dialog"
            onClick={() => askSonar(sonarPrompt(item))}
          >
            Ping Sonar
          </ActionButton>
          <ActionButton
            size="sm"
            iconOnly
            icon={item.starredAt ? 'bi-star-fill' : 'bi-star'}
            aria-pressed={!!item.starredAt}
            aria-label={item.starredAt ? `Unstar ${label}` : `Star ${label}`}
            onClick={() => onStar(item, !item.starredAt)}
          />
          <Dropdown
            align="right"
            trigger={
              <span
                className="ds-act ds-act--secondary ds-act--sm ds-act--icon"
                aria-label={`More actions for ${label}`}
              >
                <i className="bi bi-three-dots" aria-hidden="true" />
              </span>
            }
          >
            {onSendToTeam && item.type === 'stock' ? (
              <MenuItem icon="bi-send" onClick={() => onSendToTeam(item)}>
                Send to team
              </MenuItem>
            ) : null}
            {canPaperTrade(item) ? (
              <MenuItem
                icon="bi-graph-up-arrow"
                onClick={() =>
                  window.location.assign(`/trading/mock?symbol=${encodeURIComponent(item.ticker)}`)
                }
              >
                Buy in mock trading
              </MenuItem>
            ) : null}
            {others.length ? <MenuDivider /> : null}
            {others.map((l) => (
              <MenuItem key={l.id} icon="bi-arrow-left-right" onClick={() => onMove(item, l.id)}>
                Move to {l.label}
              </MenuItem>
            ))}
            <MenuDivider />
            <MenuItem icon="bi-trash3" danger onClick={() => onRemove(item)}>
              Remove
            </MenuItem>
          </Dropdown>
        </div>
      </header>

      {isPol ? (
        <PoliticianDetail item={item} politician={politician} />
      ) : (
        <WatchlistChart
          key={item.ticker}
          symbol={item.ticker}
          label={display}
          range={range}
          ranges={RANGES}
          onRange={onRange}
          benchmark={item.type === 'stock' || item.type === 'bond_etf'}
        />
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* My watchlists                                                       */
/* ------------------------------------------------------------------ */

function RenameListModal({ list, onClose, onRename }) {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (list) {
      setLabel(list.label || '');
      setError(null);
    }
  }, [list]);
  const save = async (e) => {
    e.preventDefault();
    const next = label.trim();
    if (!next || busy) return;
    setBusy(true);
    const r = await onRename(list.id, next);
    setBusy(false);
    if (r && r.ok === false) setError('Could not rename the list. Try again.');
    else onClose();
  };
  return (
    <Modal
      open={Boolean(list)}
      onClose={onClose}
      title="Rename list"
      size="420px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="wlm-rename-form" loading={busy} disabled={!label.trim()}>
            Save
          </Button>
        </>
      }
    >
      <form id="wlm-rename-form" onSubmit={save}>
        <Input
          id="wlm-rename-input"
          label="List name"
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
          error={error}
        />
      </form>
    </Modal>
  );
}

/* Until server-side alerts ship, big moves are checked by the open page. */
const BIG_MOVE_COPY =
  'A notification when an item in this list moves 5% or more in a day. Checked while Ezana is open in this browser.';

function ListSettingsModal({ list, alertsOn, onAlertsChange, onClose }) {
  return (
    <Modal
      open={Boolean(list)}
      onClose={onClose}
      title={list ? `${list.label} settings` : ''}
      size="440px"
    >
      {list ? (
        <div className="wlm-settings">
          <Toggle
            label="Big-move alerts"
            checked={alertsOn}
            onChange={(e) => onAlertsChange(list.id, e.target.checked)}
          />
          <p className="wlm-sm wlm-muted">{BIG_MOVE_COPY}</p>
        </div>
      ) : null}
    </Modal>
  );
}

function DeleteListModal({ list, onClose, onDelete }) {
  const [busy, setBusy] = useState(false);
  const n = list?.stocks?.length || 0;
  return (
    <Modal
      open={Boolean(list)}
      onClose={onClose}
      title={list ? `Delete ${list.label}?` : ''}
      size="420px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onDelete(list);
              setBusy(false);
              onClose();
            }}
          >
            Delete list
          </Button>
        </>
      }
    >
      {list ? (
        <p className="wlm-sm wlm-soft">
          This removes the list and its {n} {n === 1 ? 'item' : 'items'}. It cannot be undone.
        </p>
      ) : null}
    </Modal>
  );
}

/* Past this many lists, a dropdown of all of them joins the strip. */
const MANY_LISTS = 6;

/**
 * The user's watchlists in one strip: name, asset count and the selected state, with the open
 * list's menu (rename, settings, delete) and New List beside it. The strip scrolls sideways, and
 * a dropdown with type-ahead joins it when there are many lists.
 *   alertsFor(listId) -> boolean; onAlertsChange(listId, on)
 */
export function ListSelector({
  lists,
  activeList,
  smartListIds,
  onListChange,
  onNewList,
  onRename,
  onDelete,
  alertsFor,
  onAlertsChange,
  loading,
}) {
  const [renaming, setRenaming] = useState(null);
  const [settings, setSettings] = useState(null);
  const [deleting, setDeleting] = useState(null);

  return (
    <nav className="wlm-lists" aria-label="My watchlists">
      {loading ? (
        <div className="wlm-lists__strip" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className={k.skel} style={{ width: 150, height: 40 }} />
          ))}
        </div>
      ) : lists.length ? (
        <ul className="wlm-lists__strip">
          {lists.map((l) => {
            const on = l.id === activeList?.id;
            const smart = smartListIds?.has(l.id);
            return (
              <li key={l.id}>
                <button
                  type="button"
                  className="wlm-lists__item"
                  aria-current={on || undefined}
                  title={l.label}
                  onClick={() => onListChange(l.id)}
                >
                  <i className={`bi ${smart ? 'bi-lightning-charge' : 'bi-folder'}`} aria-hidden />
                  <span className="wlm-lists__name">{l.label}</span>
                  {smart ? <span className={k.srOnly}>Smart list</span> : null}
                  <span className="wlm-lists__count">
                    {l.stocks?.length || 0}
                    <span className={k.srOnly}> assets</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={k.note}>No lists yet. Create one to start tracking.</p>
      )}

      <div className="wlm-lists__tools">
        {lists.length > MANY_LISTS ? (
          <EzDropdown
            label="All watchlists"
            options={lists.map((l) => ({
              value: l.id,
              label: `${l.label} (${l.stocks?.length || 0})`,
            }))}
            value={activeList?.id}
            onChange={onListChange}
          />
        ) : null}
        {activeList ? (
          <Dropdown
            align="right"
            trigger={
              <span
                className="ds-act ds-act--secondary ds-act--icon"
                aria-label={`${activeList.label} options: rename, settings, delete`}
              >
                <i className="bi bi-three-dots" aria-hidden="true" />
              </span>
            }
          >
            <MenuItem icon="bi-pencil" onClick={() => setRenaming(activeList)}>
              Rename
            </MenuItem>
            <MenuItem icon="bi-gear" onClick={() => setSettings(activeList)}>
              List settings
            </MenuItem>
            <MenuItem icon="bi-trash3" danger onClick={() => setDeleting(activeList)}>
              Delete
            </MenuItem>
          </Dropdown>
        ) : null}
        <ActionButton
          icon="bi-plus-lg"
          data-task-target="watchlist-create-list"
          onClick={onNewList}
        >
          New List
        </ActionButton>
      </div>

      <RenameListModal list={renaming} onClose={() => setRenaming(null)} onRename={onRename} />
      <ListSettingsModal
        list={settings}
        alertsOn={settings ? alertsFor(settings.id) : false}
        onAlertsChange={onAlertsChange}
        onClose={() => setSettings(null)}
      />
      <DeleteListModal list={deleting} onClose={() => setDeleting(null)} onDelete={onDelete} />
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Add asset                                                           */
/* ------------------------------------------------------------------ */

function usePoliticianSearch(q, enabled) {
  const [state, setState] = useState({ loading: false, results: [] });
  useEffect(() => {
    if (!enabled || q.trim().length < 2) {
      setState({ loading: false, results: [] });
      return undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      fetch(`/api/watchlist/politicians?q=${encodeURIComponent(q.trim())}`, {
        credentials: 'include',
      })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => !cancelled && setState({ loading: false, results: d.results || [] }))
        .catch(() => !cancelled && setState({ loading: false, results: [] }));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, enabled]);
  return state;
}

export function AddAssetDialog({ open, onClose, initialClass, listLabel, existing, onAdd }) {
  const [classId, setClassId] = useState(initialClass || 'stocks');
  const [q, setQ] = useState('');
  const company = useCompanySearchFinnhub();
  const pols = usePoliticianSearch(q, classId === 'politicians');

  useEffect(() => {
    if (open) {
      setClassId(initialClass || 'stocks');
      setQ('');
      company.setQuery('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialClass]);

  const cls = CLASS_BY_ID[classId];
  const results = useMemo(() => {
    if (classId === 'stocks') {
      return (company.suggestions || [])
        .filter((s) => s.symbol && !s.symbol.includes(':'))
        .slice(0, 10)
        .map((s) => ({ type: 'stock', ticker: s.symbol.toUpperCase(), name: s.name }));
    }
    if (classId === 'politicians') {
      return pols.results.map((p) => ({
        type: 'politician',
        ticker: p.id,
        name: p.name,
        sub: [
          p.party,
          p.chamber === 'senate' ? 'Senate' : p.chamber === 'house' ? 'House' : null,
          p.state,
        ]
          .filter(Boolean)
          .join(' · '),
        metadata: { party: p.party, chamber: p.chamber, state: p.state },
      }));
    }
    const s = q.trim().toLowerCase();
    return (FIXED_UNIVERSE[cls.type] || [])
      .filter((u) => !s || `${u.name} ${u.ticker} ${u.display || ''}`.toLowerCase().includes(s))
      .map((u) => ({ type: cls.type, ticker: u.ticker, name: u.name }));
  }, [classId, company.suggestions, pols.results, q, cls.type]);

  const loading =
    classId === 'stocks' ? company.loading : classId === 'politicians' ? pols.loading : false;
  const needsQuery = classId === 'stocks' || classId === 'politicians';

  return (
    <Modal open={open} onClose={onClose} size="520px" title={`Add to ${listLabel || 'watchlist'}`}>
      <div className="wlm-add">
        <div className="wlm-chips__row" role="group" aria-label="Asset class">
          {ASSET_CLASSES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`wlm-chip${classId === c.id ? ' is-on' : ''}`}
              aria-pressed={classId === c.id}
              onClick={() => {
                setClassId(c.id);
                setQ('');
                company.setQuery('');
              }}
            >
              <i className={`bi ${c.icon}`} aria-hidden="true" /> {c.label}
            </button>
          ))}
        </div>
        <div className="wlm-search ds-search">
          <i className="bi bi-search" aria-hidden="true" />
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            type="search"
            className="wlm-input wlm-input--bare ds-search-input"
            aria-label={`Search ${cls.label.toLowerCase()}`}
            placeholder={
              classId === 'politicians'
                ? 'Search members of Congress'
                : `Search ${cls.label.toLowerCase()}`
            }
            value={classId === 'stocks' ? company.query : q}
            onChange={(e) =>
              classId === 'stocks' ? company.setQuery(e.target.value) : setQ(e.target.value)
            }
          />
        </div>
        <ul className="wlm-add__results" aria-busy={loading}>
          {loading ? <li className="wlm-xs wlm-muted">Searching…</li> : null}
          {!loading &&
          needsQuery &&
          (classId === 'stocks' ? company.query : q).trim().length < 2 ? (
            <li className="wlm-xs wlm-muted">Type at least two characters.</li>
          ) : null}
          {!loading &&
            results.map((r) => {
              const has = existing.has(`${r.type}:${r.ticker}`);
              return (
                <li key={`${r.type}:${r.ticker}`} className="wlm-add__row">
                  <AssetAvatar item={r} />
                  <span className="wlm-add__names">
                    <span className="wlm-strong wlm-ellipsis">
                      {r.type === 'politician' ? r.name : displayTicker(r.ticker)}
                    </span>
                    <span className="wlm-xs wlm-muted wlm-ellipsis">
                      {r.type === 'politician' ? r.sub : r.name}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={`wlm-btn wlm-btn--sm${has ? '' : ' wlm-btn--accent'}`}
                    disabled={has}
                    onClick={() => onAdd(r)}
                  >
                    {has ? 'Added' : 'Add'}
                  </button>
                </li>
              );
            })}
        </ul>
      </div>
    </Modal>
  );
}

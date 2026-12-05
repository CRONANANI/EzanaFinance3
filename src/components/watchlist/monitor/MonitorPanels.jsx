'use client';

/**
 * Watchlist Market Monitor panels (Nov 2026; Market Monitor 2.0): the asset
 * panel (header with actions, institutional holders, chart, politician
 * variant), the "My watchlists" side card (lists only, with rename, list
 * settings and delete) and the add-asset dialog.
 */
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Button, Dropdown, Input, MenuDivider, MenuItem, Modal, Toggle } from '@/components/ds';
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
  loading: () => <span className="wlm-skel wlc-skel wlc-skel--boot" aria-hidden="true" />,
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

const fmtFiled = (v) => {
  const d = new Date(v);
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
/* Filer names arrive as filed ("VANGUARD GROUP INC", "BLACKROCK, INC."). The
   strip shows a short form ("Vanguard", "BlackRock" stays as filed in title
   case); the full filed name is the tooltip. Vowel-less words (FMR) stay caps. */
const SUFFIX =
  /[\s,.]+(INC|INCORPORATED|CORP|CORPORATION|LLC|L\.?L\.?C|LP|L\.?P|LTD|LIMITED|PLC|CO|COMPANY|N\.?A|GROUP|HOLDINGS?|& CO|SA|AG)\.?$/i;
const shortFiler = (name) => {
  let s = String(name || '').trim();
  for (let i = 0; i < 4 && SUFFIX.test(s); i++) s = s.replace(SUFFIX, '').trim();
  return (s || String(name || ''))
    .toLowerCase()
    .replace(/[a-z0-9&'.]+/g, (w) =>
      /[aeiouy]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w.toUpperCase(),
    );
};

/**
 * Institutional holders (13F): the largest reported positions in the latest
 * quarter, the reported value of each, and when the filer filed. Quarterly
 * disclosures, labelled as such: never current ownership.
 */
function Holders({ inst, ticker }) {
  const head = (
    <div className="wlm-holders__head">
      <span className="wlm-caps">
        <i className="bi bi-bank" aria-hidden="true" /> Institutional holders (13F)
      </span>
      <span className="wlm-holders__period">
        {inst.period
          ? `Reported for ${quarterOf(inst.period)}, not current ownership`
          : 'Quarterly filings, not current ownership'}
      </span>
    </div>
  );
  if (inst.status === 'loading' || inst.status === 'idle') {
    return (
      <div className="wlm-holders" aria-busy="true">
        {head}
        <span className="wlm-skel wlm-skel--chip" aria-hidden="true" />
        <span className="wlm-skel wlm-skel--chip" aria-hidden="true" />
      </div>
    );
  }
  if (inst.status === 'error' || !inst.holders.length) {
    return (
      <div className="wlm-holders">
        {head}
        <span className="wlm-holders__empty">
          {inst.status === 'error'
            ? '13F holders could not load.'
            : `No 13F positions on record for ${ticker}.`}
        </span>
      </div>
    );
  }
  const shown = inst.holders.slice(0, 4);
  const more = Math.max(0, inst.total - shown.length);
  return (
    <div className="wlm-holders">
      {head}
      <ul className="wlm-holders__list">
        {shown.map((h) => {
          const name = shortFiler(h.name);
          return (
            <li key={h.id || h.name} className="wlm-holder">
              <span className="wlm-holder__top">
                <span className="wlm-ellipsis" title={h.name}>
                  {name}
                </span>
                {Number.isFinite(h.valueUsd) ? (
                  <span className="wlm-num">{usdShort(h.valueUsd)}</span>
                ) : null}
              </span>
              <span className="wlm-holder__sub">
                {h.filedAt && fmtFiled(h.filedAt)
                  ? `Filed ${fmtFiled(h.filedAt)}`
                  : 'Filing date N/A'}
              </span>
            </li>
          );
        })}
        {more > 0 ? (
          <li className="wlm-holder wlm-holder--more">
            <Link
              href={`/company-research?ticker=${encodeURIComponent(ticker)}`}
              className="wlm-holders__more"
              aria-label={`${more} more institutional holders of ${ticker} in research`}
            >
              +{more} more
            </Link>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function PoliticianDetail({ item, politician }) {
  const trades = politician?.trades || [];
  return (
    <div className="wlm-pol">
      {trades.length === 0 ? (
        <p className="wlm-empty">No disclosed trades on record for this member.</p>
      ) : (
        <div className="wlm-table-scroll">
          <table className="wlm-table">
            <caption className="wlm-sr">Recent disclosed trades by {item.name}</caption>
            <thead>
              <tr>
                <th scope="col" className="is-left">
                  Traded
                </th>
                <th scope="col" className="is-left">
                  Asset
                </th>
                <th scope="col" className="is-left">
                  Side
                </th>
                <th scope="col">Amount</th>
                <th scope="col">Disclosed</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t, i) => (
                // eslint-disable-next-line react/no-array-index-key
                <tr key={`${t.date}-${t.ticker}-${i}`}>
                  <td className="is-left wlm-num">{t.date}</td>
                  <td className="is-left">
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
                  <td
                    className={`is-left wlm-tone is-${t.side === 'buy' ? 'up' : t.side === 'sell' ? 'down' : 'flat'}`}
                  >
                    {t.side === 'buy' ? 'Buy' : t.side === 'sell' ? 'Sell' : 'Other'}
                  </td>
                  <td className="wlm-num">{amountRange(t)}</td>
                  <td className="wlm-num wlm-muted">{t.disclosed || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Link href={`/inside-the-capitol/${slugify(item.name)}`} className="wlm-link">
        Full trading profile <i className="bi bi-arrow-right" aria-hidden="true" />
      </Link>
    </div>
  );
}

export function AssetDetail({
  item,
  politician,
  inst,
  range,
  onRange,
  onStar,
  onRemove,
  onMove,
  lists = [],
  activeListId = null,
  updatedAt = null,
  onSendToTeam,
  children,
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
    <section className="wl-chart-panel wlm-detail" aria-labelledby="wlm-detail-h">
      <header className="wlm-detail__head">
        <AssetAvatar item={item} size={48} />
        <div className="wlm-detail__id">
          <h1 id="wlm-detail-h" className="wlm-detail__name">
            <span className="wlm-ellipsis" title={item.name || item.ticker}>
              {item.name || item.ticker}
            </span>
            {!isPol ? <span className="wlm-detail__sym wlm-num">{display}</span> : null}
          </h1>
          <div className="wlm-detail__sub">
            {chips.map((c, i) => (
              <span key={c} className={`wlm-chip-tag${i === 0 ? ' is-type' : ''}`}>
                {c}
              </span>
            ))}
            {item.addedBy === 'smart' ? (
              <span className="wlm-chip-tag is-type" title={item.addedReason || 'Smart match'}>
                <i className="bi bi-lightning-charge-fill" aria-hidden="true" /> Smart match
              </span>
            ) : null}
          </div>
        </div>
        {!isPol ? (
          <div className="wlm-detail__px">
            <span className="wlm-detail__line">
              <span className="wlm-num wlm-detail__price">{fmtUSD(item.price)}</span>
              {item.changePct != null ? (
                <span className={`wlm-num wlm-detail__chg wlm-tone is-${signOf(item.changePct)}`}>
                  {fmtSignedPct(item.changePct)}
                  {item.change != null ? ` (${fmtSignedUSD(item.change)})` : ''}
                </span>
              ) : null}
            </span>
            {quoteTime ? (
              <span className="wlm-num wlm-detail__asof">Quote as of {quoteTime}</span>
            ) : null}
          </div>
        ) : null}
        <span className="wlm-detail__spacer" />
        <div className="wlm-detail__actions">
          {item.type === 'stock' ? (
            <Link
              data-native-button
              href={`/company-research?ticker=${encodeURIComponent(item.ticker)}`}
              className="wlm-btn wlm-btn--outline wlm-btn--sm"
            >
              <i className="bi bi-box-arrow-up-right" aria-hidden="true" /> Open Research
            </Link>
          ) : null}
          <button
            data-native-button
            type="button"
            className="wlm-btn wlm-btn--tint wlm-btn--sm"
            aria-haspopup="dialog"
            onClick={() => askSonar(sonarPrompt(item))}
          >
            <i className="bi bi-activity" aria-hidden="true" /> Ping Sonar
          </button>
          <button
            data-native-button
            type="button"
            className="wlm-icon-btn wlm-icon-btn--box"
            aria-pressed={!!item.starredAt}
            aria-label={item.starredAt ? `Unstar ${label}` : `Star ${label}`}
            onClick={() => onStar(item, !item.starredAt)}
          >
            <i className={`bi ${item.starredAt ? 'bi-star-fill' : 'bi-star'}`} aria-hidden="true" />
          </button>
          <Dropdown
            align="right"
            trigger={
              <span
                className="wlm-icon-btn wlm-icon-btn--box"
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
        <div className="wlm-chart">
          <WatchlistChart
            key={item.ticker}
            symbol={item.ticker}
            label={display}
            range={range}
            ranges={RANGES}
            onRange={onRange}
            benchmark={item.type === 'stock' || item.type === 'bond_etf'}
          />
        </div>
      )}

      <div className={`wlm-band${item.type === 'stock' ? '' : ' wlm-band--single'}`}>
        {item.type === 'stock' ? <Holders inst={inst} ticker={display} /> : null}
        {children}
      </div>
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

/**
 * My watchlists: list rows only (name, item count, Smart marker, active
 * state) with a per-row menu. The items live in the securities table.
 *   alertsFor(listId) -> boolean; onAlertsChange(listId, on)
 */
export function MyWatchlistsCard({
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
    <section className="wlm-card wlm-mylists" aria-labelledby="wlm-my-h">
      <header className="wlm-card__head">
        <i className="bi bi-list-ul wlm-card__icon" aria-hidden="true" />
        <h2 id="wlm-my-h" className="wlm-card__title">
          My watchlists
        </h2>
        <button
          data-native-button
          type="button"
          className="wlm-btn wlm-btn--outline wlm-btn--sm"
          onClick={onNewList}
        >
          <i className="bi bi-plus-lg" aria-hidden="true" /> New List
        </button>
      </header>

      {loading ? (
        <div className="wlm-skel-stack" aria-hidden="true">
          <span className="wlm-skel wlm-skel--row" />
          <span className="wlm-skel wlm-skel--row" />
        </div>
      ) : lists.length === 0 ? (
        <p className="wlm-empty">
          No lists yet.{' '}
          <button type="button" className="wlm-link" onClick={onNewList}>
            Create one
          </button>
        </p>
      ) : (
        <ul className="wlm-mylists__rows">
          {lists.map((l) => {
            const on = l.id === activeList?.id;
            const smart = smartListIds?.has(l.id);
            return (
              <li key={l.id} className={`wlm-mylists__row${on ? ' is-on' : ''}`}>
                <button
                  data-native-button
                  type="button"
                  className="wlm-rowbtn"
                  onClick={() => onListChange(l.id)}
                  aria-current={on || undefined}
                >
                  <i
                    className={`bi ${smart ? 'bi-lightning-charge' : 'bi-collection'} wlm-mylists__icon`}
                    aria-hidden="true"
                  />
                  <span className="wlm-strong wlm-ellipsis" title={l.label}>
                    {l.label}
                  </span>
                  {smart ? (
                    <span className="wlm-pill wlm-pill--smart wlm-pill--xs">
                      Smart<span className="wlm-sr"> list</span>
                    </span>
                  ) : null}
                  <span className="wlm-num wlm-mylists__count">{l.stocks?.length || 0}</span>
                </button>
                <Dropdown
                  align="right"
                  trigger={
                    <span
                      className="wlm-icon-btn wlm-icon-btn--sm"
                      aria-label={`${l.label} options: rename, settings, delete`}
                    >
                      <i className="bi bi-three-dots-vertical" aria-hidden="true" />
                    </span>
                  }
                >
                  <MenuItem icon="bi-pencil" onClick={() => setRenaming(l)}>
                    Rename
                  </MenuItem>
                  <MenuItem icon="bi-gear" onClick={() => setSettings(l)}>
                    List settings
                  </MenuItem>
                  <MenuItem icon="bi-trash3" danger onClick={() => setDeleting(l)}>
                    Delete
                  </MenuItem>
                </Dropdown>
              </li>
            );
          })}
        </ul>
      )}

      <RenameListModal list={renaming} onClose={() => setRenaming(null)} onRename={onRename} />
      <ListSettingsModal
        list={settings}
        alertsOn={settings ? alertsFor(settings.id) : false}
        onAlertsChange={onAlertsChange}
        onClose={() => setSettings(null)}
      />
      <DeleteListModal list={deleting} onClose={() => setDeleting(null)} onDelete={onDelete} />
    </section>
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

'use client';

/**
 * Mock Trading page sections (Nov 2026 redesign, thesis layer Nov 14): the
 * KPI strip, the performance card, the open positions table, the activity
 * and trade journal, market movers and the close-position confirmation.
 * Presentational only: the page owns the portfolio, prices and trade calls
 * (useMockPortfolio), and every figure comes from the pure helpers in
 * src/lib/trading/mock-ticket.js so the KPIs, rows and journal agree.
 *
 * Toggles and tabs are text only (the selected one in emerald text);
 * secondary actions are plain text buttons. Styles: mock-trading.css.
 */
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AssetLogo,
  Button,
  Dropdown,
  MenuItem,
  Modal,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ds';
import {
  POSITION_FILTERS,
  fmtPct,
  fmtQty,
  fmtSignedPct,
  fmtSignedUSD,
  fmtStampET,
  fmtUSD,
  normalizeMovers,
  signOf,
} from '@/lib/trading/mock-ticket';

const MockPortfolioChart = dynamic(() => import('@/components/trading/MockPortfolioChart'), {
  ssr: false,
  loading: () => <div className="mpc-skel" aria-hidden="true" />,
});

/* ------------------------------------------------------------------ */

export function LetterAvatar({ symbol }) {
  return (
    <span className="mock-avatar" aria-hidden="true">
      {(symbol || '?').charAt(0)}
    </span>
  );
}

function SkeletonRows({ rows = 4 }) {
  return (
    <div className="mock-skel-stack" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="mock-skel mock-skel--row" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Performance                                                         */
/* ------------------------------------------------------------------ */

/* Nov 23, 2026: no title and no chart-subject switch. The card
   is the portfolio chart, with the investment thesis strip (`top`) above the
   value, the return and the period selector. */
export function PerformanceCard({ startingCash, top = null }) {
  return (
    <section className="mock-card mock-perf" aria-label="Portfolio performance">
      <MockPortfolioChart startingCash={startingCash} top={top} hideTitle />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Open positions                                                      */
/* ------------------------------------------------------------------ */

/* Dec 30, 2026: the Dashboard's holdings table (ds Table, finance), one figure to a column, so
   each heading stands over its own figures. A heading sorts by its column. Clicking a row loads
   the position into the order ticket. */
const COLUMNS = [
  { key: 'symbol', label: 'Ticker' },
  { key: 'name', label: 'Company' },
  { key: 'qty', label: 'Shares', numeric: true },
  { key: 'avgCost', label: 'Avg. cost', numeric: true },
  { key: 'current', label: 'Price', numeric: true },
  { key: 'dayPct', label: 'Day', numeric: true },
  { key: 'value', label: 'Market value', numeric: true },
  { key: 'weight', label: 'Weight', numeric: true },
  { key: 'pnl', label: 'P&L', numeric: true },
];

function PosSort({ c, sort, onSort }) {
  const on = sort.key === c.key;
  return (
    <button
      type="button"
      className={`mock-sort${on ? ' is-on' : ''}`}
      onClick={() => onSort(c.key)}
      aria-label={`Sort by ${c.label}${on ? (sort.dir === 'asc' ? ', ascending' : ', descending') : ''}`}
    >
      {c.label}
      {on ? (
        <i
          className={`bi ${sort.dir === 'asc' ? 'bi-caret-up-fill' : 'bi-caret-down-fill'}`}
          aria-hidden="true"
        />
      ) : null}
    </button>
  );
}

/**
 * rows       the sorted, filtered rows to show
 * total      the unfiltered count (the header count)
 * filter     'all' | 'winners' | 'losers'
 * selected   the ticker loaded in the order ticket (that row is highlighted)
 * capTone    (row) => 'within' | 'nearing' | 'over' against the active thesis cap
 */
export function PositionsCard({
  rows,
  total = rows.length,
  loading,
  sort,
  onSort,
  filter = 'all',
  onFilter,
  selected = null,
  capTone = null,
  onSelect,
  onClose,
  pending,
  priceNote,
  headerExtra = null,
}) {
  const filterLabel = POSITION_FILTERS.find((f) => f.id === filter)?.label || 'All positions';
  return (
    <section className="mock-card mock-positions" aria-labelledby="mock-pos-h">
      <header className="mock-card-header">
        <h2 id="mock-pos-h" className="mock-card-title">
          Open positions <span className="mock-count mock-num">({total})</span>
        </h2>
        {priceNote ? (
          <span className="mock-note" title={priceNote}>
            <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Some live prices are
            delayed. Showing cost basis for those.
          </span>
        ) : null}
        <div className="mock-card-header__end">
          {headerExtra}
          {total > 0 ? (
            <Dropdown
              align="right"
              trigger={
                <span className="mock-btn mock-btn--sm" aria-label={`Filter: ${filterLabel}`}>
                  {filterLabel} <i className="bi bi-chevron-down" aria-hidden="true" />
                </span>
              }
            >
              {POSITION_FILTERS.map((f) => (
                <MenuItem
                  key={f.id}
                  icon={filter === f.id ? 'bi-check-lg' : undefined}
                  onClick={() => onFilter?.(f.id)}
                >
                  {f.label}
                </MenuItem>
              ))}
            </Dropdown>
          ) : null}
        </div>
      </header>
      {loading ? (
        <SkeletonRows rows={5} />
      ) : total === 0 ? (
        <p className="mock-empty">
          No open positions yet. Search a ticker to place your first paper trade.
        </p>
      ) : rows.length === 0 ? (
        <p className="mock-empty">
          No {filter === 'winners' ? 'winning' : 'losing'} positions right now.
        </p>
      ) : (
        <div className="mock-table-scroll mock-pos-scroll">
          <Table variant="finance" className="mock-pos-table">
            <caption className="mock-sr">Open positions</caption>
            <THead>
              <TR>
                {COLUMNS.map((c) => (
                  <TH
                    key={c.key}
                    scope="col"
                    numeric={c.numeric}
                    aria-sort={
                      sort.key === c.key
                        ? sort.dir === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    <PosSort c={c} sort={sort} onSort={onSort} />
                  </TH>
                ))}
                <TH scope="col" numeric>
                  Action
                </TH>
              </TR>
            </THead>
            <TBody>
              {rows.map((r) => {
                const tone = capTone ? capTone(r) : 'within';
                const company = r.name && r.name !== r.symbol ? r.name : 'N/A';
                return (
                  <TR
                    key={r.symbol}
                    className={selected === r.symbol ? 'is-selected' : undefined}
                    onClick={() => onSelect(r)}
                  >
                    <TD title={company}>
                      <button
                        type="button"
                        className="mock-ticker"
                        aria-label={`Load ${r.symbol} into the order ticket`}
                        aria-pressed={selected === r.symbol}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(r);
                        }}
                      >
                        <AssetLogo
                          ticker={r.symbol}
                          src={r.type === 'Crypto' || r.type === 'Commodity' ? null : undefined}
                          size={28}
                        />
                        {r.symbol}
                      </button>
                    </TD>
                    <TD className="mock-pos-company" title={company}>
                      {company}
                    </TD>
                    <TD numeric>{fmtQty(r.qty)}</TD>
                    <TD numeric>{fmtUSD(r.avgCost)}</TD>
                    <TD numeric>{fmtUSD(r.currentPrice)}</TD>
                    <TD numeric className={`mock-tone is-${signOf(r.dayPct)}`}>
                      {fmtSignedPct(r.dayPct)}
                    </TD>
                    <TD numeric className="mock-strong">
                      {fmtUSD(r.value)}
                    </TD>
                    <TD numeric className={`mock-weight is-${tone}`}>
                      {tone !== 'within' ? (
                        <i className="bi bi-exclamation-triangle" aria-hidden="true" />
                      ) : null}
                      {fmtPct(r.weight)}
                      {tone !== 'within' ? (
                        <span className="mock-sr">
                          {tone === 'over' ? ', past the thesis cap' : ', nearing the thesis cap'}
                        </span>
                      ) : null}
                    </TD>
                    <TD numeric className={`mock-pl is-${signOf(r.pnl)}`}>
                      <span>{fmtSignedUSD(r.pnl)}</span>
                      <span className="mock-pl__pct">{fmtSignedPct(r.pnlPct)}</span>
                    </TD>
                    <TD numeric>
                      <button
                        type="button"
                        data-native-button
                        className="mock-btn mock-btn--sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose(r);
                        }}
                        disabled={pending}
                        aria-label={`Close ${r.symbol} position`}
                      >
                        Close
                      </button>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Activity and trade journal                                          */
/* ------------------------------------------------------------------ */

/**
 * rows   journalRows() output, newest first
 * extra  optional header controls (the page adds filter tabs and export)
 * columns optional extra trailing columns: [{ key, label, render(row) }]
 */
export function ActivityCard({
  rows,
  loading,
  extra = null,
  columns = [],
  empty = 'No trades yet.',
}) {
  const [all, setAll] = useState(false);
  const list = all ? rows.slice(0, 50) : rows.slice(0, 5);
  return (
    <section className="mock-card mock-activity" aria-labelledby="mock-act-h">
      <header className="mock-card-header">
        <h2 id="mock-act-h" className="mock-card-title">
          Activity and trade journal
        </h2>
        <div className="mock-card-header__end">{extra}</div>
      </header>
      {loading ? (
        <SkeletonRows rows={4} />
      ) : rows.length === 0 ? (
        <p className="mock-empty">{empty}</p>
      ) : (
        <>
          <div className="mock-table-scroll">
            <Table variant="finance" className="mock-act-table">
              <caption className="mock-sr">Trades, newest first</caption>
              <THead>
                <TR>
                  <TH scope="col">Time (ET)</TH>
                  <TH scope="col">Ticker</TH>
                  <TH scope="col">Type</TH>
                  <TH scope="col" numeric>
                    Shares
                  </TH>
                  <TH scope="col" numeric>
                    Price
                  </TH>
                  <TH scope="col" numeric>
                    Amount
                  </TH>
                  <TH scope="col">Position impact</TH>
                  {columns.map((c) => (
                    <TH key={c.key} scope="col" numeric={c.align === 'right'}>
                      {c.label}
                    </TH>
                  ))}
                </TR>
              </THead>
              <TBody>
                {list.map((h) => {
                  const buy = h.side === 'buy';
                  return (
                    <TR key={h.id || `${h.ts}-${h.symbol}`}>
                      <TD>{fmtStampET(h.ts)}</TD>
                      <TD className="mock-num mock-strong">{h.symbol}</TD>
                      <TD>
                        <span className={`mock-badge ${buy ? 'is-up' : 'is-down'}`}>
                          {buy ? 'Buy' : 'Sell'}
                        </span>
                      </TD>
                      <TD numeric>{fmtQty(h.qty)}</TD>
                      <TD numeric>{fmtUSD(h.price)}</TD>
                      <TD numeric className="mock-strong">
                        {fmtUSD(h.total)}
                      </TD>
                      <TD>{h.impactText}</TD>
                      {columns.map((c) => (
                        <TD key={c.key} numeric={c.align === 'right'}>
                          {c.render(h)}
                        </TD>
                      ))}
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </div>
          {rows.length > 5 ? (
            <button
              type="button"
              className="mock-link mock-link--start"
              aria-expanded={all}
              onClick={() => setAll((v) => !v)}
            >
              {all ? 'Show recent' : 'All activity'}{' '}
              <i className={`bi ${all ? 'bi-chevron-up' : 'bi-arrow-right'}`} aria-hidden="true" />
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Market movers                                                       */
/* ------------------------------------------------------------------ */

export function MarketMoversCard({ onSelect }) {
  const [state, setState] = useState({ status: 'loading', gainers: [], losers: [] });
  const [side, setSide] = useState('gainers');
  useEffect(() => {
    let cancelled = false;
    fetch('/api/fmp/movers?limit=5', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { gainers: [], losers: [] }))
      .then((d) => {
        if (!cancelled) setState({ status: 'ready', ...normalizeMovers(d, 5) });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'ready', gainers: [], losers: [] });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const rows = state[side] || [];
  const nothing = state.gainers.length === 0 && state.losers.length === 0;

  return (
    <section className="mock-card mock-movers" aria-labelledby="mock-mov-h">
      <header className="mock-card-header">
        <h2 id="mock-mov-h" className="mock-card-title">
          Market movers
        </h2>
        <Link href="/market-analysis" className="mock-link">
          View more <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      </header>
      {state.status === 'loading' ? (
        <SkeletonRows rows={5} />
      ) : nothing ? (
        <p className="mock-empty">Market movers are unavailable right now.</p>
      ) : (
        <>
          <div className="mock-seg" role="group" aria-label="Show gainers or losers">
            {[
              ['gainers', 'Gainers'],
              ['losers', 'Losers'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-native-button
                className={`mock-seg__btn${side === id ? ' is-on' : ''}`}
                aria-pressed={side === id}
                onClick={() => setSide(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <p className="mock-empty">
              No {side === 'gainers' ? 'gainers' : 'losers'} to show right now.
            </p>
          ) : (
            <div className="mock-table-scroll">
              <Table variant="finance" className="mock-mov-table">
                <caption className="mock-sr">
                  Top {side === 'gainers' ? 'gainers' : 'losers'} today
                </caption>
                <THead>
                  <TR>
                    <TH scope="col">Ticker</TH>
                    <TH scope="col">Company</TH>
                    <TH scope="col" numeric>
                      Price
                    </TH>
                    <TH scope="col" numeric>
                      Change
                    </TH>
                    <TH scope="col" numeric>
                      % change
                    </TH>
                  </TR>
                </THead>
                <TBody>
                  {rows.map((m) => (
                    <TR key={m.ticker}>
                      <TD>
                        <button
                          type="button"
                          className="mock-ticker"
                          onClick={() => onSelect(m.ticker, m.name)}
                          aria-label={`Load ${m.ticker} into the order ticket, ${fmtSignedPct(m.pct)} today`}
                        >
                          {m.ticker}
                        </button>
                      </TD>
                      <TD className="mock-pos-company" title={m.name || undefined}>
                        {m.name || 'N/A'}
                      </TD>
                      <TD numeric>{fmtUSD(m.price)}</TD>
                      <TD numeric className={`mock-tone is-${signOf(m.change)}`}>
                        {fmtSignedUSD(m.change)}
                      </TD>
                      <TD numeric className={`mock-tone is-${signOf(m.pct)}`}>
                        {fmtSignedPct(m.pct)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Close position confirmation                                         */
/* ------------------------------------------------------------------ */

export function ClosePositionModal({ row, pending, onCancel, onConfirm }) {
  return (
    <Modal
      open={Boolean(row)}
      onClose={onCancel}
      title={row ? `Close your ${row.symbol} position?` : ''}
      size="440px"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={pending}>
            Close position
          </Button>
        </>
      }
    >
      {row ? (
        <div className="mock-confirm">
          <p className="mock-confirm__lead">
            This sells all of your {row.symbol} shares at the live price when you confirm.
          </p>
          <dl className="mock-confirm__list">
            <div>
              <dt>Shares</dt>
              <dd className="mock-num">{fmtQty(row.qty)}</dd>
            </div>
            <div>
              <dt>Estimated proceeds</dt>
              <dd className="mock-num">{fmtUSD(row.value)}</dd>
            </div>
            <div>
              <dt>P&amp;L realised</dt>
              <dd className={`mock-num mock-pl is-${signOf(row.pnl)}`}>
                {fmtSignedUSD(row.pnl)} ({fmtSignedPct(row.pnlPct)})
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </Modal>
  );
}

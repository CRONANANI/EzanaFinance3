'use client';

import {
  SummaryMetric,
  SummaryMetrics,
  SummaryMetricsSkeleton,
} from '@/components/ds/SummaryMetric';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ActionButton,
  Alert,
  EmptyState,
  Input,
  Modal,
  SkeletonChart,
  SkeletonTable,
  Textarea,
} from '@/components/ds';
import { Segmented } from '@/components/dashboard/kit';
import GuidedTour from '@/components/tour/GuidedTour';
import { ORDER_ERRORS } from '@/lib/competitions/retail/engine';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import {
  api,
  money,
  pct,
  qty,
  requestId,
  safeStore,
  SIDE_LABEL,
  STATUS_LABEL,
  timeLeft,
  tone,
  when,
} from './client';
import { Confirm, Labelled } from './ui';
import { PriceNotice } from './PriceNotice';

/* Recharts loads only when a player opens the desk. */
const EquityChart = dynamic(() => import('./EquityChart').then((m) => m.EquityChart), {
  ssr: false,
  loading: () => <SkeletonChart />,
});

const TABS = [
  ['holdings', 'Holdings'],
  ['orders', 'Orders'],
  ['history', 'History'],
  ['cash', 'Cash ledger'],
];

const SEEN = 'ez-competition-tour-seen';
/** The first visit, in the order someone needs it. */
function tourOf(desk) {
  const rules = desk.game.rules;
  return [
    {
      target: 'hc-figures',
      title: 'Your portfolio',
      body: `You start with ${money(desk.account.startingCash).replace('.00', '')} of virtual cash, like everyone else. Its value moves with the stocks you own.`,
    },
    {
      target: 'hc-ticket',
      title: 'Find a stock, then trade',
      body: 'Type a company name or its ticker, choose how much, and check the order before you place it. While the market is closed, orders wait for the next open.',
    },
    {
      target: 'hc-chart',
      title: 'How you are doing',
      body: 'After each market close we note the value of your portfolio and draw it here.',
    },
    {
      target: 'hc-rank',
      title: 'How the ranking works',
      body: `Participants are ranked by total return on starting cash${rules.minTradesToRank > 0 ? `, once they have placed ${rules.minTradesToRank} ${rules.minTradesToRank === 1 ? 'trade' : 'trades'}` : ''}.${desk.game.tradingEndsAt ? ` The last day to trade is ${when(desk.game.tradingEndsAt, false)}.` : ''}`,
    },
  ];
}

function Figures({ desk }) {
  const a = desk.account;
  const s = desk.standing;
  const need = s && !s.rank ? Math.max(0, (s.minTrades || 0) - s.trades) : 0;
  return (
    <SummaryMetrics label="Your portfolio" edges data-tour="hc-figures">
      <SummaryMetric
        label="Portfolio value"
        context={`started with ${money(a.startingCash).replace('.00', '')}`}
      >
        {money(a.equity)}
      </SummaryMetric>
      <SummaryMetric
        label="Total return"
        tone={a.returnPct > 0 ? 'pos' : a.returnPct < 0 ? 'neg' : undefined}
        context="on starting cash"
      >
        {pct(a.returnPct)}
      </SummaryMetric>
      <SummaryMetric
        label="Buying power"
        context={a.buyingPower > a.cash ? `${money(a.cash)} of it cash` : 'cash you can use'}
      >
        {money(a.buyingPower)}
      </SummaryMetric>
      <SummaryMetric
        label="Rank"
        na={!s?.rank}
        context={
          s?.rank
            ? `of ${s.of}${s.tied ? ', shared' : ''}`
            : desk.game.phase === 'practice'
              ? 'starts when practice ends'
              : need
                ? `${need} more ${need === 1 ? 'trade' : 'trades'} to be ranked`
                : 'after the first trades'
        }
      >
        <span data-tour="hc-rank">{s?.rank || 'N/A'}</span>
      </SummaryMetric>
    </SummaryMetrics>
  );
}

/** Find a stock by name or ticker. Arrows move, Enter picks, Escape closes. */
function SecuritySearch({ gameId, value, onPick, error }) {
  const [text, setText] = useState(value);
  const [hits, setHits] = useState(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const turn = useRef(0);
  const id = useId();
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    const q = text.trim();
    if (!open || !q || q === value) {
      setHits(null);
      return undefined;
    }
    const mine = (turn.current += 1);
    const t = setTimeout(async () => {
      const r = await api(`/api/retail-competitions/${gameId}/search?q=${encodeURIComponent(q)}`);
      if (mine === turn.current) {
        setHits(r.ok ? r.data.results : []);
        setAt(-1);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [text, open, gameId, value]);
  const pick = (symbol) => {
    setOpen(false);
    setHits(null);
    setText(symbol);
    onPick(symbol);
  };
  const show = open && hits;
  return (
    <div
      className="hc-find"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <Input
        id="hc-symbol"
        label="Stock or ETF"
        placeholder="Search a name or ticker"
        value={text}
        error={error}
        autoComplete="off"
        maxLength={40}
        role="combobox"
        aria-expanded={Boolean(show)}
        aria-controls={`${id}-list`}
        aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          if (value) onPick('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && hits?.length) {
            e.preventDefault();
            setAt((i) => (i + 1) % hits.length);
          } else if (e.key === 'ArrowUp' && hits?.length) {
            e.preventDefault();
            setAt((i) => (i <= 0 ? hits.length - 1 : i - 1));
          } else if (e.key === 'Escape') setOpen(false);
          else if (e.key === 'Enter' && text.trim() && text !== value) {
            e.preventDefault();
            pick(hits?.[Math.max(0, at)]?.symbol || text.trim().toUpperCase());
          }
        }}
        required
      />
      {show ? (
        <ul id={`${id}-list`} role="listbox" aria-label="Results" className="hc-find-menu">
          {hits.map((h, i) => (
            <li
              key={h.symbol}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(h.symbol);
              }}
            >
              <strong>{h.symbol}</strong>
              <span>{h.name}</span>
            </li>
          ))}
          {!hits.length ? (
            <li className="hc-muted" aria-disabled="true">
              Nothing found. Try the ticker, for example AAPL.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

function Ticket({ desk, onDone }) {
  const rules = desk.game.rules;
  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState('buy');
  const [orderType, setOrderType] = useState('market');
  const [sizeBy, setSizeBy] = useState('shares');
  const [size, setSize] = useState('');
  const [limitPrice, setLimitPrice] = useState('');
  const [stopPrice, setStopPrice] = useState('');
  const [thesis, setThesis] = useState('');
  const [quote, setQuote] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [rid, setRid] = useState(requestId);

  const owned = desk.holdings.find((h) => h.symbol === symbol)?.quantity || 0;
  const sides = [
    { value: 'buy', label: 'Buy' },
    { value: 'sell', label: 'Sell' },
    ...(rules.shortSelling ? [{ value: 'short', label: 'Short' }] : []),
    ...(rules.shortSelling || owned < 0 ? [{ value: 'cover', label: 'Cover a short' }] : []),
  ];
  const types = [
    { value: 'market', label: 'Market' },
    ...(rules.orderTypes?.limit ? [{ value: 'limit', label: 'Limit' }] : []),
    ...(rules.orderTypes?.stop ? [{ value: 'stop', label: 'Stop' }] : []),
  ];

  async function choose(s) {
    setSymbol(s);
    setQuote(null);
    setMsg(null);
    if (!s) return;
    const r = await api(
      `/api/retail-competitions/${desk.game.id}/quote?symbol=${encodeURIComponent(s)}`,
    );
    if (r.ok) setQuote(r.data);
    else setMsg({ tone: 'error', text: r.data.error });
  }

  const estimate = quote
    ? sizeBy === 'shares'
      ? Number(size || 0) * quote.price
      : Number(size || 0)
    : null;

  async function submit() {
    setBusy(true);
    setMsg(null);
    const body = {
      symbol: symbol.trim().toUpperCase(),
      side,
      orderType,
      clientRequestId: rid,
      thesisNote: thesis || undefined,
      ...(sizeBy === 'shares' ? { quantity: Number(size) } : { amount: Number(size) }),
      ...(orderType === 'limit' ? { limitPrice: Number(limitPrice) } : {}),
      ...(orderType === 'stop' ? { stopPrice: Number(stopPrice) } : {}),
    };
    const r = await api(`/api/retail-competitions/${desk.game.id}/orders`, {
      method: 'POST',
      body,
    });
    setBusy(false);
    setConfirm(false);
    if (r.ok) {
      setMsg({ tone: 'success', text: r.data.message });
      setSize('');
      setThesis('');
      setRid(requestId());
      onDone();
    } else {
      setMsg({ tone: 'error', text: r.data.error || 'The order was not placed.' });
      /* A rejected order never reached the database: a new id is safe. */
      if (r.status === 422) setRid(requestId());
    }
  }

  return (
    <section aria-labelledby="hc-ticket-title" className="hc-section">
      <h2 id="hc-ticket-title" className="hc-section-title">
        Trade
      </h2>
      {!desk.canTrade ? (
        <p className="hc-body">
          {['ended', 'finalized', 'cancelled'].includes(desk.game.phase)
            ? 'Trading in this competition is over.'
            : `Trading opens ${when(desk.game.tradingStartsAt)}, in ${timeLeft(desk.game.tradingStartsAt)}. You can place orders from then on.`}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirm(true);
          }}
          style={{ display: 'grid', gap: 12 }}
        >
          <p className="hc-muted">
            {desk.market.label}. Orders placed while the market is closed fill at the next open.
          </p>
          <SecuritySearch gameId={desk.game.id} value={symbol} onPick={choose} />
          {quote ? (
            <p className="hc-muted">
              {quote.name || quote.symbol}: <span className="hc-code">{money(quote.price)}</span>
              {quote.previousClose ? ` (previous close ${money(quote.previousClose)})` : ''}
              {quote.exchange ? `, ${quote.exchange}` : ''}
            </p>
          ) : null}
          <div className="hc-field-row">
            <Labelled label="Action">
              <EzDropdown block label="Action" options={sides} value={side} onChange={setSide} />
            </Labelled>
            <Labelled label="Order type">
              <EzDropdown
                block
                label="Order type"
                options={types}
                value={orderType}
                onChange={setOrderType}
              />
            </Labelled>
          </div>
          <div className="hc-field-row">
            <Labelled label="Size in">
              <EzDropdown
                block
                label="Size in"
                options={[
                  { value: 'shares', label: 'Shares' },
                  { value: 'dollars', label: 'Dollars' },
                ]}
                value={sizeBy}
                onChange={setSizeBy}
              />
            </Labelled>
            <Input
              id="hc-size"
              label={sizeBy === 'shares' ? 'Shares' : 'Amount (USD)'}
              type="number"
              min="0"
              step={sizeBy === 'shares' && !rules.fractionalShares ? '1' : 'any'}
              value={size}
              onChange={(e) => setSize(e.target.value)}
              required
            />
          </div>
          {orderType === 'limit' ? (
            <Input
              id="hc-limit"
              label="Limit price"
              type="number"
              min="0"
              step="any"
              value={limitPrice}
              onChange={(e) => setLimitPrice(e.target.value)}
              required
            />
          ) : null}
          {orderType === 'stop' ? (
            <Input
              id="hc-stop"
              label="Stop price"
              type="number"
              min="0"
              step="any"
              value={stopPrice}
              onChange={(e) => setStopPrice(e.target.value)}
              required
            />
          ) : null}
          <Textarea
            id="hc-thesis"
            label="Thesis note (optional)"
            hint="Saved with your order, for your own record."
            rows={2}
            maxLength={1000}
            value={thesis}
            onChange={(e) => setThesis(e.target.value)}
          />
          {estimate ? (
            <p className="hc-muted">
              Estimated value {money(estimate)} at the last price, before commission.
            </p>
          ) : null}
          <div className="hc-actions">
            <ActionButton
              type="submit"
              variant="primary"
              className="hc-block-button"
              disabled={busy || !symbol || !quote || !(Number(size) > 0)}
            >
              Review order
            </ActionButton>
          </div>
          {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        </form>
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Check your order"
        footer={
          <div className="hc-actions" style={{ justifyContent: 'flex-end' }}>
            <ActionButton onClick={() => setConfirm(false)}>Back</ActionButton>
            <ActionButton variant="primary" onClick={submit} loading={busy}>
              Place order
            </ActionButton>
          </div>
        }
      >
        <p className="hc-body">
          {SIDE_LABEL[side]} {sizeBy === 'shares' ? `${size} shares of` : `${money(size)} of`}{' '}
          {symbol.toUpperCase()} as a {orderType} order
          {orderType === 'limit' ? ` at ${money(limitPrice)}` : ''}
          {orderType === 'stop' ? ` with a stop at ${money(stopPrice)}` : ''}.{' '}
          {estimate ? `About ${money(estimate)} at the last price. ` : ''}
          {desk.market.open
            ? 'It fills at the market price at that moment, which can differ a little.'
            : 'The market is closed, so it fills after the next open, at the price then.'}
        </p>
      </Modal>
    </section>
  );
}

export function Desk({ gameId }) {
  const [desk, setDesk] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('holdings');
  const [resetOpen, setResetOpen] = useState(false);

  const load = useCallback(async () => {
    const r = await api(`/api/retail-competitions/${gameId}/desk`);
    if (r.ok) {
      setDesk(r.data);
      setError(null);
    } else setError(r.data.error || 'Your game account could not be loaded.');
  }, [gameId]);

  useEffect(() => {
    load();
  }, [load]);

  const [tour, setTour] = useState(false);
  const ready = Boolean(desk);
  useEffect(() => {
    if (!ready || safeStore(SEEN)) return undefined;
    /* After the page has settled, so the first stop is where it will stay. */
    const t = setTimeout(() => setTour(true), 900);
    return () => clearTimeout(t);
  }, [ready]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the words do not change while it runs
  const steps = useMemo(() => (desk ? tourOf(desk) : []), [ready]);
  const endTour = useCallback(() => {
    safeStore(SEEN, '1');
    setTour(false);
  }, []);

  const openOrders = useMemo(() => (desk?.orders || []).filter((o) => o.status === 'open'), [desk]);

  async function cancel(orderId) {
    const r = await api(`/api/retail-competitions/${gameId}/orders/${orderId}`, {
      method: 'DELETE',
    });
    if (r.ok) load();
    else setError(r.data.error);
  }

  async function reset() {
    const r = await api(`/api/retail-competitions/${gameId}/reset`, { method: 'POST' });
    setResetOpen(false);
    if (r.ok) load();
    else setError(r.data.error);
  }

  if (error && !desk) return <Alert tone="error">{error}</Alert>;
  if (!desk) {
    return (
      <div>
        <SummaryMetricsSkeleton count={4} label="Loading the figures" />
        <SkeletonTable rows={5} />
      </div>
    );
  }
  const a = desk.account;
  const rules = desk.game.rules;
  return (
    <div className="hc-stack-lg">
      <GuidedTour steps={steps} open={tour} onFinish={endTour} onSkip={endTour} />
      <Figures desk={desk} />
      <div className="hc-split">
        <div className="hc-main">
          <PriceNotice unpriced={a.unpriced} delayed={a.delayed} />
          {error ? <Alert tone="error">{error}</Alert> : null}
          <section className="hc-section" aria-labelledby="hc-perf-title">
            <h2 id="hc-perf-title" className="hc-section-title">
              Performance
            </h2>
            <div data-tour="hc-chart">
              <EquityChart series={desk.equitySeries} />
            </div>
          </section>
          <div className="hc-tabs">
            <Segmented
              words
              tabs="hc-desk"
              label="Your account"
              value={tab}
              onChange={setTab}
              options={TABS.map(([value, label]) => ({
                value,
                label:
                  value === 'orders' && openOrders.length
                    ? `${label} (${openOrders.length} open)`
                    : label,
              }))}
            />
          </div>
          <div
            className="hc-section"
            role="tabpanel"
            id={`hc-desk-panel-${tab}`}
            aria-labelledby={`hc-desk-tab-${tab}`}
          >
            {tab === 'holdings' ? (
              desk.holdings.length ? (
                <div className="hc-table-wrap">
                  <table className="ds-table ds-table--finance">
                    <thead>
                      <tr>
                        <th scope="col">Symbol</th>
                        <th scope="col" className="hc-num">
                          Shares
                        </th>
                        <th scope="col" className="hc-num">
                          Avg cost
                        </th>
                        <th scope="col" className="hc-num">
                          Price
                        </th>
                        <th scope="col" className="hc-num">
                          Value
                        </th>
                        <th scope="col" className="hc-num">
                          Gain
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {desk.holdings.map((h) => (
                        <tr key={h.symbol}>
                          <td>
                            <strong>{h.symbol}</strong>
                            {h.quantity < 0 ? <span className="hc-muted"> short</span> : null}
                            {h.name ? <div className="hc-muted">{h.name}</div> : null}
                          </td>
                          <td className="hc-num">{qty(h.quantity)}</td>
                          <td className="hc-num">{money(h.avgCost)}</td>
                          <td className="hc-num">
                            {money(h.price)}
                            {h.priceState === 'last_known' ? (
                              <div className="hc-muted">as of {when(h.priceAt)}</div>
                            ) : null}
                            {h.priceState === 'missing' ? (
                              <div className="hc-muted">at cost, no price</div>
                            ) : null}
                          </td>
                          <td className="hc-num">{money(h.value)}</td>
                          <td className={`hc-num ${tone(h.gain)}`}>{money(h.gain)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon="bi-briefcase"
                  title="No positions yet"
                  description="Place your first trade from the ticket."
                />
              )
            ) : null}
            {tab === 'orders' ? (
              desk.orders.length ? (
                <div className="hc-table-wrap">
                  <table className="ds-table ds-table--finance">
                    <thead>
                      <tr>
                        <th scope="col">Placed</th>
                        <th scope="col">Order</th>
                        <th scope="col" className="hc-num">
                          Shares
                        </th>
                        <th scope="col">Status</th>
                        <th scope="col" className="hc-num">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {desk.orders.map((o) => (
                        <tr key={o.id}>
                          <td>{when(o.created_at)}</td>
                          <td>
                            {SIDE_LABEL[o.side]} {o.symbol} ({o.order_type}
                            {o.limit_price ? ` ${money(o.limit_price)}` : ''}
                            {o.stop_price ? ` stop ${money(o.stop_price)}` : ''})
                          </td>
                          <td className="hc-num">{qty(o.quantity)}</td>
                          <td>
                            {STATUS_LABEL[o.status] || o.status}
                            {o.status === 'rejected' && o.reject_reason ? (
                              <div className="hc-muted">
                                {ORDER_ERRORS[o.reject_reason] || 'Not possible at that moment.'}
                              </div>
                            ) : null}
                          </td>
                          <td className="hc-num">
                            {o.status === 'open' ? (
                              <ActionButton size="sm" onClick={() => cancel(o.id)}>
                                Cancel
                              </ActionButton>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon="bi-list-check" title="No orders yet" />
              )
            ) : null}
            {tab === 'history' ? (
              desk.fills.length ? (
                <div className="hc-table-wrap">
                  <table className="ds-table ds-table--finance">
                    <thead>
                      <tr>
                        <th scope="col">Filled</th>
                        <th scope="col">Trade</th>
                        <th scope="col" className="hc-num">
                          Shares
                        </th>
                        <th scope="col" className="hc-num">
                          Price
                        </th>
                        <th scope="col" className="hc-num">
                          Commission
                        </th>
                        <th scope="col" className="hc-num">
                          Cash after
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {desk.fills.map((f) => (
                        <tr key={f.id}>
                          <td>{when(f.created_at)}</td>
                          <td>
                            {SIDE_LABEL[f.side]} {f.symbol}
                          </td>
                          <td className="hc-num">{qty(f.quantity)}</td>
                          <td className="hc-num">{money(f.price)}</td>
                          <td className="hc-num">{money(f.commission)}</td>
                          <td className="hc-num">{money(f.cash_after)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon="bi-clock-history" title="No trades yet" />
              )
            ) : null}
            {tab === 'cash' ? (
              <div className="hc-table-wrap">
                <table className="ds-table ds-table--finance">
                  <thead>
                    <tr>
                      <th scope="col">When</th>
                      <th scope="col">Entry</th>
                      <th scope="col" className="hc-num">
                        Amount
                      </th>
                      <th scope="col" className="hc-num">
                        Balance after
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {desk.ledger.map((e) => (
                      <tr key={e.id}>
                        <td>{when(e.created_at)}</td>
                        <td>{e.kind.replace('_', ' ')}</td>
                        <td className={`hc-num ${tone(e.amount)}`}>{money(e.amount)}</td>
                        <td className="hc-num">{money(e.balance_after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
          {rules.resets && desk.canTrade ? (
            <div className="hc-actions">
              <ActionButton
                size="sm"
                icon="bi-arrow-counterclockwise"
                onClick={() => setResetOpen(true)}
                disabled={a.resetsUsed >= rules.maxResets}
              >
                Start over ({Math.max(0, rules.maxResets - a.resetsUsed)} left)
              </ActionButton>
            </div>
          ) : null}
          <Confirm
            open={resetOpen}
            danger
            title="Start over?"
            action="Start over"
            onClose={() => setResetOpen(false)}
            onConfirm={reset}
          >
            <p className="hc-body">
              Your positions close and your cash goes back to {money(a.startingCash)}. Open orders
              are cancelled. Your earlier trades stay on record.
            </p>
          </Confirm>
        </div>
        <aside className="hc-side">
          <div data-tour="hc-ticket">
            <Ticket desk={desk} onDone={load} />
          </div>
          <section className="hc-section" aria-labelledby="hc-today">
            <h2 id="hc-today" className="hc-section-title">
              Today
            </h2>
            <p className="hc-muted">
              {desk.tradesToday} trade{desk.tradesToday === 1 ? '' : 's'} today
              {rules.maxTradesPerDay ? ` of ${rules.maxTradesPerDay} allowed` : ''}.{' '}
              {desk.market.label}.
            </p>
            <button type="button" className="hc-inline" onClick={() => setTour(true)}>
              Show me around again
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

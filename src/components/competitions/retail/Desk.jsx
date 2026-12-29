'use client';

import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Alert,
  EmptyState,
  Input,
  Modal,
  SkeletonChart,
  SkeletonStatStrip,
  SkeletonTable,
  Textarea,
} from '@/components/ds';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { api, money, pct, qty, requestId, SIDE_LABEL, STATUS_LABEL, tone, when } from './client';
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

function Kpis({ a }) {
  return (
    <SummaryMetrics label="Account figures">
      {[
        ['Portfolio value', money(a.equity)],
        ['Return on starting cash', pct(a.returnPct), tone(a.returnPct)],
        ['Cash', money(a.cash)],
        ['Buying power', money(a.buyingPower)],
        ['Starting cash', money(a.startingCash)],
      ].map(([label, value, cls]) => (
        <SummaryMetric key={label} label={label} valueClassName={cls}>
          {value}
        </SummaryMetric>
      ))}
    </SummaryMetrics>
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

  const sides = [
    { value: 'buy', label: 'Buy' },
    { value: 'sell', label: 'Sell' },
    ...(rules.shortSelling ? [{ value: 'short', label: 'Short' }] : []),
    { value: 'cover', label: 'Cover' },
  ];
  const types = [
    { value: 'market', label: 'Market' },
    ...(rules.orderTypes?.limit ? [{ value: 'limit', label: 'Limit' }] : []),
    ...(rules.orderTypes?.stop ? [{ value: 'stop', label: 'Stop' }] : []),
  ];

  async function lookup() {
    const s = symbol.trim().toUpperCase();
    if (!s) return;
    setQuote(null);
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
        <Alert tone="info">Trading opens {when(desk.game.tradingStartsAt)}.</Alert>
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
          <div className="hc-field-row">
            <Input
              id="hc-symbol"
              label="Ticker"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              onBlur={lookup}
              placeholder="AAPL"
              autoComplete="off"
              maxLength={10}
              required
            />
          </div>
          {quote ? (
            <p className="hc-muted">
              {quote.name || quote.symbol}: <span className="hc-code">{money(quote.price)}</span>
              {quote.previousClose ? ` (previous close ${money(quote.previousClose)})` : ''}
              {quote.exchange ? `, ${quote.exchange}` : ''}
            </p>
          ) : null}
          <div className="hc-field-row">
            <EzDropdown label="Side" options={sides} value={side} onChange={setSide} />
            <EzDropdown
              label="Order type"
              options={types}
              value={orderType}
              onChange={setOrderType}
            />
          </div>
          <div className="hc-field-row">
            <EzDropdown
              label="Size by"
              options={[
                { value: 'shares', label: 'Shares' },
                { value: 'dollars', label: 'Dollars' },
              ]}
              value={sizeBy}
              onChange={setSizeBy}
            />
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
            <button
              type="submit"
              className="hc-btn hc-btn--primary"
              disabled={busy || !symbol || !size}
            >
              Review order
            </button>
          </div>
          {msg ? <Alert tone={msg.tone}>{msg.text}</Alert> : null}
        </form>
      )}
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Confirm order"
        footer={
          <div className="hc-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="hc-btn hc-btn--text" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="hc-btn hc-btn--primary"
              onClick={submit}
              disabled={busy}
            >
              {busy ? 'Placing' : 'Place order'}
            </button>
          </div>
        }
      >
        <p className="hc-body">
          {SIDE_LABEL[side]} {sizeBy === 'shares' ? `${size} shares of` : `${money(size)} of`}{' '}
          {symbol.toUpperCase()} as a {orderType} order
          {orderType === 'limit' ? ` at ${money(limitPrice)}` : ''}
          {orderType === 'stop' ? ` with a stop at ${money(stopPrice)}` : ''}. The price is set by
          the server when it fills.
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
        <SkeletonStatStrip />
        <SkeletonTable rows={5} />
      </div>
    );
  }
  const a = desk.account;
  const rules = desk.game.rules;
  return (
    <div className="hc-split">
      <div className="hc-main">
        <Kpis a={a} />
        <PriceNotice unpriced={a.unpriced} delayed={a.delayed} />
        {error ? <Alert tone="error">{error}</Alert> : null}
        <section className="hc-section" aria-labelledby="hc-perf-title">
          <h2 id="hc-perf-title" className="hc-section-title">
            Performance
          </h2>
          <EquityChart series={desk.equitySeries} />
        </section>
        <div className="hc-tabs" role="tablist" aria-label="Account">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="hc-tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
              {id === 'orders' && openOrders.length ? (
                <span className="hc-tab-count">{openOrders.length}</span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="hc-section">
          {tab === 'holdings' ? (
            desk.holdings.length ? (
              <div className="hc-table-wrap">
                <table className="hc-table">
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
                <table className="hc-table">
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
                            <div className="hc-muted">{o.reject_reason}</div>
                          ) : null}
                        </td>
                        <td className="hc-num">
                          {o.status === 'open' ? (
                            <button
                              type="button"
                              className="hc-btn hc-btn--text"
                              onClick={() => cancel(o.id)}
                            >
                              Cancel
                            </button>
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
                <table className="hc-table">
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
              <table className="hc-table">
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
        {rules.resets ? (
          <div className="hc-actions">
            <button
              type="button"
              data-native-button
              className="hc-btn hc-btn--danger"
              onClick={() => setResetOpen(true)}
              disabled={a.resetsUsed >= rules.maxResets}
            >
              Reset portfolio ({rules.maxResets - a.resetsUsed} left)
            </button>
          </div>
        ) : null}
        <Modal
          open={resetOpen}
          onClose={() => setResetOpen(false)}
          title="Reset your portfolio?"
          footer={
            <div className="hc-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="hc-btn hc-btn--text"
                onClick={() => setResetOpen(false)}
              >
                Cancel
              </button>
              <button type="button" className="hc-btn hc-btn--primary" onClick={reset}>
                Reset
              </button>
            </div>
          }
        >
          <p className="hc-body">
            Your positions close and cash returns to {money(a.startingCash)}. Open orders are
            cancelled. Your trade history stays on record.
          </p>
        </Modal>
      </div>
      <aside className="hc-side">
        <Ticket desk={desk} onDone={load} />
        <section className="hc-section" aria-labelledby="hc-today">
          <h2 id="hc-today" className="hc-section-title">
            Today
          </h2>
          <p className="hc-muted">
            {desk.tradesToday} trade{desk.tradesToday === 1 ? '' : 's'} today
            {rules.maxTradesPerDay ? ` of ${rules.maxTradesPerDay} allowed` : ''}.
          </p>
        </section>
      </aside>
    </div>
  );
}

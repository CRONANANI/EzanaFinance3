'use client';

/**
 * The member's portfolio as one snapshot (buildDashboardData): the mock portfolio, or their linked
 * accounts priced from live quotes. The Dashboard and My Profile both read it, so the same figure
 * is never worked out twice.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { usePlaidPortfolioSummary } from '@/hooks/usePlaidPortfolioSummary';
import { useMockPortfolio } from '@/hooks/useMockPortfolio';
import { supabase } from '@/lib/supabase-browser';
import { assetClassOf, buildDashboardData } from '@/lib/dashboard/derive';

const num = (v) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Linked-account holdings with cost basis, priced from live quotes. */
function useLinkedHoldings(user, enabled) {
  const [state, setState] = useState({ data: null, error: null, loading: false });
  const load = useCallback(async () => {
    if (!user || !enabled) return;
    setState((st) => ({ ...st, loading: true, error: null }));
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Not signed in');
      const res = await fetch('/api/plaid/holdings', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState({ data: await res.json(), error: null, loading: false });
    } catch (e) {
      setState({ data: null, error: e, loading: false });
    }
  }, [user, enabled]);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load };
}

/** Quotes for tickers that are not in the mock portfolio, refreshed each minute. */
function useQuotes(tickers) {
  const [quotes, setQuotes] = useState({});
  const key = [...new Set(tickers.filter(Boolean))].sort().join(',');
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    const load = () =>
      fetch(`/api/market/batch-quotes?symbols=${encodeURIComponent(key)}`)
        .then((r) => (r.ok ? r.json() : {}))
        .then((d) => !cancelled && setQuotes(d.quotes || {}))
        .catch(() => {});
    load();
    const id = setInterval(load, 60000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [key]);
  return quotes;
}

export function usePortfolioSnapshot() {
  const { user } = useAuth();
  const mock = useMockPortfolio();
  const plaid = usePlaidPortfolioSummary();

  const useMock = mock.hasMockPortfolio;
  const linked = !useMock && plaid.connected;
  const mode = useMock ? 'mock' : linked ? 'linked' : 'none';
  const loading = mock.isLoading || plaid.isLoading;

  const linkedHoldings = useLinkedHoldings(user, linked);

  const quoteTickers = useMemo(
    () => (linkedHoldings.data?.aggregated || []).map((h) => h.ticker),
    [linkedHoldings.data],
  );
  const quotes = useQuotes(quoteTickers);

  const data = useMemo(() => {
    let holdings = [];
    let cash = null;
    let startingValue = null;
    let totalPnl = null;
    let totalReturnPct = null;
    let fallbackValue = null;
    let transactions = [];

    if (useMock) {
      holdings = mock.enrichedPositions.map((p) => {
        const hasQuote = !!mock.liveQuotes?.[p.symbol];
        /* With no quote the hook values a position at the last price it traded at, which for
           a single purchase is its own cost: that is no price, not a 0% return. */
        const priced = hasQuote || Math.abs(p.currentPrice - p.avgCost) > 1e-9;
        return {
          ticker: p.symbol,
          company: p.name && p.name !== p.symbol ? p.name : '',
          value: p.posValue,
          quantity: p.qty,
          price: p.currentPrice,
          dayChangeAbs: hasQuote ? p.dayChange : null,
          dayChangePct: hasQuote ? p.dayChangePct : null,
          avgCost: p.avgCost > 0 ? p.avgCost : null,
          unrealizedPnl: priced ? p.pnl : null,
          unrealizedPnlPct: priced ? p.pnlPct : null,
          sector: p.sector || 'Other',
          assetClass: assetClassOf(p),
        };
      });
      cash = mock.cash;
      startingValue = mock.effectiveStartingCash;
      transactions = (mock.portfolio?.history || []).map((h) => ({
        id: h.id,
        ticker: h.symbol,
        side: h.side,
        total: num(h.total),
        ts: h.ts,
      }));
    } else if (linked) {
      holdings = (linkedHoldings.data?.aggregated || [])
        .filter((h) => h.ticker)
        .map((h) => {
          const q = quotes[h.ticker];
          const qty = num(h.totalQuantity) || 0;
          const qp = num(q?.price);
          const price = qp ?? num(h.lastPrice) ?? (qty ? num(h.totalValue) / qty : null);
          const value = qp != null && qty ? qp * qty : (num(h.totalValue) ?? 0);
          const basis = num(h.totalCostBasis);
          return {
            ticker: h.ticker,
            company: h.name && h.name !== h.ticker ? h.name : '',
            value,
            quantity: qty,
            price,
            dayChangeAbs: q && qty ? num(q.change) * qty : null,
            dayChangePct: q ? num(q.changePercent) : null,
            avgCost: basis > 0 && qty ? basis / qty : null,
            unrealizedPnl: basis > 0 ? value - basis : null,
            unrealizedPnlPct: basis > 0 ? ((value - basis) / basis) * 100 : null,
            sector: h.sector || h.type || 'Other',
            assetClass: assetClassOf(h),
          };
        });
      totalPnl = num(plaid.summary?.totalGainLoss);
      totalReturnPct = num(plaid.summary?.totalGainLossPercent);
      fallbackValue = num(plaid.summary?.totalValue);
    }

    return buildDashboardData({
      holdings,
      cash,
      startingValue,
      totalPnl,
      totalReturnPct,
      fallbackValue,
      transactions,
    });
  }, [
    useMock,
    linked,
    mock.enrichedPositions,
    mock.liveQuotes,
    mock.cash,
    mock.effectiveStartingCash,
    mock.portfolio?.history,
    linkedHoldings.data,
    plaid.summary,
    quotes,
  ]);

  const holdingsLoading = loading || (linked && linkedHoldings.loading && !linkedHoldings.data);

  return { data, mode, loading, holdingsLoading, linked, linkedHoldings };
}

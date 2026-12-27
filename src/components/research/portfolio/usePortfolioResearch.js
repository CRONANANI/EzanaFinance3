'use client';

/**
 * Data for the US Equities Portfolio workspace (Dec 6 2026). Each source loads on its own
 * and fails on its own: holdings (connected and mock), sector reference, value history,
 * benchmark closes and the risk report. A failed benchmark never hides the holdings.
 * Nothing here fabricates a value; a missing piece stays null with a reason.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SAMPLE_POSITIONS,
  candlesToSeries,
  cleanSeries,
  isRealSeries,
  positionsFromConnected,
  positionsFromMock,
  withSectors,
} from '@/lib/portfolio-research/model';

const idle = { status: 'idle', data: null, error: null };

async function getJson(url) {
  const res = await fetch(url, { cache: 'no-store' });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { ok: res.ok, status: res.status, body };
}

/** Smallest candles range that covers the series' first day. */
function candleRange(firstDay) {
  if (!firstDay) return '1Y';
  const days = (Date.now() - Date.parse(`${firstDay}T00:00:00Z`)) / 86400000;
  if (days <= 30) return '1M';
  if (days <= 90) return '3M';
  if (days <= 180) return '6M';
  if (days <= 360) return '1Y';
  if (days <= 1090) return '3Y';
  if (days <= 1820) return '5Y';
  return '10Y';
}

export function usePortfolioResearch({ source, benchmark }) {
  const [holdings, setHoldings] = useState({
    status: 'loading',
    connected: null,
    mock: null,
    error: null,
    readAt: null,
  });
  const [sectors, setSectors] = useState(idle);
  const [series, setSeries] = useState(idle);
  const [bench, setBench] = useState(idle);
  const [risk, setRisk] = useState(idle);
  const [tick, setTick] = useState(0);
  const live = useRef(true);
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );

  /* Holdings: both sources in parallel; each keeps its own error. */
  useEffect(() => {
    let off = false;
    setHoldings((h) => ({ ...h, status: 'loading', error: null }));
    Promise.allSettled([getJson('/api/portfolio'), getJson('/api/mock-portfolio')]).then(
      ([c, m]) => {
        if (off) return;
        const conn = c.status === 'fulfilled' ? c.value : null;
        const mock = m.status === 'fulfilled' ? m.value : null;
        setHoldings({
          status: 'ready',
          readAt: new Date().toISOString(),
          connected: conn?.ok
            ? { positions: positionsFromConnected(conn.body), raw: conn.body, error: null }
            : {
                positions: [],
                raw: null,
                error: conn?.status === 401 ? 'signed-out' : 'unavailable',
              },
          mock: mock?.ok
            ? {
                positions: positionsFromMock(mock.body?.portfolio, mock.body?.updated_at || null),
                cash: Number(mock.body?.portfolio?.cash) || 0,
                updatedAt: mock.body?.updated_at || null,
                error: null,
              }
            : {
                positions: [],
                cash: 0,
                updatedAt: null,
                error: mock?.status === 401 ? 'signed-out' : 'unavailable',
              },
        });
      },
    );
    return () => {
      off = true;
    };
  }, [tick]);

  const base = useMemo(() => {
    if (source === 'sample') return { positions: SAMPLE_POSITIONS, cash: 0 };
    if (source === 'connected') return { positions: holdings.connected?.positions || [], cash: 0 };
    if (source === 'mock')
      return { positions: holdings.mock?.positions || [], cash: holdings.mock?.cash || 0 };
    return { positions: [], cash: 0 };
  }, [source, holdings]);

  const tickers = useMemo(
    () =>
      base.positions
        .map((p) => p.ticker)
        .filter(Boolean)
        .sort()
        .join(','),
    [base.positions],
  );

  /* Sector reference for real portfolios (the sample carries its own). */
  useEffect(() => {
    if (source === 'sample' || !tickers) {
      setSectors(idle);
      return undefined;
    }
    let off = false;
    setSectors({ status: 'loading', data: null, error: null });
    getJson(`/api/portfolio/sectors?tickers=${encodeURIComponent(tickers)}`)
      .then((r) => {
        if (off) return;
        setSectors(
          r.ok
            ? { status: 'ready', data: r.body?.sectors || {}, error: null }
            : { status: 'error', data: null, error: 'Sector reference unavailable' },
        );
      })
      .catch(
        () =>
          !off &&
          setSectors({ status: 'error', data: null, error: 'Sector reference unavailable' }),
      );
    return () => {
      off = true;
    };
  }, [source, tickers, tick]);

  /* Value history: the full series once; periods are clipped on the client. */
  useEffect(() => {
    if (source !== 'connected' && source !== 'mock') {
      setSeries(idle);
      return undefined;
    }
    let off = false;
    setSeries({ status: 'loading', data: null, error: null });
    const url =
      source === 'mock'
        ? '/api/portfolio/mock-value-series?range=ALL'
        : '/api/portfolio/value-series?range=ALL';
    getJson(url)
      .then((r) => {
        if (off) return;
        if (!r.ok) return setSeries({ status: 'error', data: null, error: 'History unavailable' });
        if (!isRealSeries(r.body))
          return setSeries({ status: 'unsupported', data: null, error: null, body: r.body });
        setSeries({ status: 'ready', data: cleanSeries(r.body.points), error: null, body: r.body });
      })
      .catch(
        () => !off && setSeries({ status: 'error', data: null, error: 'History unavailable' }),
      );
    return () => {
      off = true;
    };
  }, [source, tick]);

  /* Benchmark closes over the same span. */
  const firstDay = series.data?.[0]?.day || null;
  useEffect(() => {
    if (!firstDay || !benchmark) {
      setBench(idle);
      return undefined;
    }
    let off = false;
    setBench({ status: 'loading', data: null, error: null });
    getJson(
      `/api/market-data/stock-candles?symbol=${encodeURIComponent(benchmark)}&range=${candleRange(firstDay)}`,
    )
      .then((r) => {
        if (off) return;
        const data = r.ok ? candlesToSeries(r.body?.candles) : [];
        setBench(
          data.length >= 2
            ? { status: 'ready', data, error: null }
            : { status: 'error', data: null, error: 'Benchmark unavailable' },
        );
      })
      .catch(
        () => !off && setBench({ status: 'error', data: null, error: 'Benchmark unavailable' }),
      );
    return () => {
      off = true;
    };
  }, [firstDay, benchmark, tick]);

  /* Risk report (Quant Lab engine; plan-gated). */
  const loadRisk = useCallback(() => {
    if (source !== 'connected' && source !== 'mock') {
      setRisk(idle);
      return;
    }
    setRisk({ status: 'loading', data: null, error: null });
    getJson(`/api/quants/portfolio-risk?source=${source}`)
      .then((r) => {
        if (!live.current) return;
        if (r.status === 402 || r.status === 403)
          return setRisk({ status: 'gated', data: null, error: null });
        if (!r.ok) return setRisk({ status: 'error', data: null, error: 'Risk model unavailable' });
        if (r.body?.empty) return setRisk({ status: 'empty', data: r.body, error: null });
        setRisk({ status: 'ready', data: r.body, error: null });
      })
      .catch(
        () =>
          live.current && setRisk({ status: 'error', data: null, error: 'Risk model unavailable' }),
      );
  }, [source]);
  useEffect(() => {
    if (base.positions.length) loadRisk();
    else setRisk(idle);
  }, [loadRisk, base.positions.length, tick]);

  const sectorOf = useMemo(
    () => ({ ...(risk.data?.sectorOf || {}), ...(sectors.data || {}) }),
    [risk.data, sectors.data],
  );
  const positions = useMemo(
    () => (source === 'sample' ? base.positions : withSectors(base.positions, sectorOf)),
    [source, base.positions, sectorOf],
  );

  return {
    holdings,
    positions,
    cash: base.cash,
    sectors,
    series,
    bench,
    risk,
    retryRisk: loadRisk,
    refresh: () => setTick((t) => t + 1),
  };
}

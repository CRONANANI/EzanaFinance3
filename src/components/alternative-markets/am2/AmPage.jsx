'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useOrg } from '@/contexts/OrgContext';
import { useCouncilAlt } from '@/components/alternative-markets/council/useCouncilAlt';
import {
  CRYPTO_STATS,
  COMMODITY_STATS,
  CRYPTO_ROWS_TOP20,
  COMMODITY_TABLE_ROWS,
  ONCHAIN,
  CRYPTO_NEWS,
  COMM_NEWS,
  CRYPTO_TABLE_TABS,
  COMMODITY_TABLE_TABS,
} from '@/lib/alternative-markets-mock';

import { ActionButton } from '@/components/ds';
import { cx, k } from '@/components/dashboard/kit';
import { MarqueeTicker } from './MarqueeTicker';
import { AmPageHeader } from './AmPageHeader';
import { AmMetricsGrid } from './AmMetricsGrid';
import { AmPricesTable } from './AmPricesTable';
import { AmMovers } from './AmMovers';
import { AmPriceChart } from './AmPriceChart';
import { AmSnapshot } from './AmSnapshot';
import { AmSectors } from './AmSectors';
import { AmSentiment } from './AmSentiment';
import { AmOnchain, AmWhales } from './AmOnchain';
import { AmNews } from './AmNews';
import { AmPageFooter } from './AmPageFooter';

import {
  buildChartRows,
  buildMarqueeItems,
  buildSentimentTopics,
  buildWhaleEvents,
  changeInDollars,
  commoditySnapshot,
  cryptoSnapshot,
  enrichHeadlineMetric,
  enrichPricesRow,
  onchainRows,
  sectorGroups,
} from './am2-mappers';

import '@/app/(dashboard)/alternative-markets/am2.css';

/* Council cards load on demand, so the retail bundle does not carry them. */
const CouncilWorkspace = dynamic(
  () =>
    import('@/components/alternative-markets/council/CouncilAlt').then((m) => m.CouncilWorkspace),
  { ssr: false, loading: () => null },
);
const CouncilContext = dynamic(
  () => import('@/components/alternative-markets/council/CouncilAlt').then((m) => m.CouncilContext),
  { ssr: false, loading: () => null },
);
const CouncilChartActions = dynamic(
  () =>
    import('@/components/alternative-markets/council/CouncilAlt').then(
      (m) => m.CouncilChartActions,
    ),
  { ssr: false, loading: () => null },
);

/*
 * Every market figure on this page is fixed illustrative data built into the
 * app; nothing claims to be live or delayed. Council members (once their
 * membership is known) also see two council bands and chart actions; the
 * page is otherwise the same for everyone.
 */
export function AmPage() {
  const [assetClass, setAssetClass] = useState('crypto');
  const [picked, setPicked] = useState(null);
  const isCrypto = assetClass === 'crypto';
  const { isOrgUser, isLoading: orgLoading, hasPermission, orgData } = useOrg();
  const councilReady = Boolean(isOrgUser && !orgLoading);
  const council = useCouncilAlt(councilReady);

  const switchClass = (next) => {
    setAssetClass(next);
    setPicked(null);
  };

  const stats = isCrypto ? CRYPTO_STATS : COMMODITY_STATS;

  const pricesRows = useMemo(() => {
    const source = isCrypto ? CRYPTO_ROWS_TOP20 : COMMODITY_TABLE_ROWS;
    return source.map((row, i) => enrichPricesRow(row, i));
  }, [isCrypto]);

  /* What the overview can show: the headline figures, then every listed asset not among them. */
  const overview = useMemo(() => {
    const headline = stats.map(enrichHeadlineMetric);
    const named = new Set(headline.map((h) => h.label.toLowerCase()));
    return [
      ...headline,
      ...pricesRows
        .filter((r) => !named.has(r.name.toLowerCase()))
        .map((r) => ({
          id: `row-${r.ticker}-${r.rank}`,
          label: r.name,
          value: r.price,
          delta: r.chg24h,
          positive: r.positive,
          sparkline: r.sparkline,
          mood: null,
        })),
    ];
  }, [stats, pricesRows]);

  /* Movers come from the same rows as the table, so a row and its mover agree. */
  const winners = useMemo(
    () =>
      pricesRows
        .filter((r) => r.chg24h > 0)
        .sort((a, b) => b.chg24h - a.chg24h)
        .map((r, i) => ({ ...r, rank: i + 1 })),
    [pricesRows],
  );

  const losers = useMemo(
    () =>
      pricesRows
        .filter((r) => r.chg24h < 0)
        .sort((a, b) => a.chg24h - b.chg24h)
        .map((r, i) => ({ ...r, rank: i + 1 })),
    [pricesRows],
  );

  const rowTickers = useMemo(() => pricesRows.map((r) => r.ticker), [pricesRows]);

  const marqueeItems = useMemo(
    () =>
      buildMarqueeItems(
        stats.map((m) => ({ ...m, ticker: m.id.toUpperCase() })),
        pricesRows.slice(0, 12).map((r) => ({
          name: r.name,
          ticker: r.ticker,
          price: r.price,
          chg: `${r.chg24h > 0 ? '+' : ''}${r.chg24h.toFixed(2)}%`,
        })),
      ),
    [stats, pricesRows],
  );

  const selectedRow = useMemo(
    () => pricesRows.find((r) => r.ticker === picked) || pricesRows[0] || null,
    [pricesRows, picked],
  );

  const chartRows = useMemo(() => buildChartRows(selectedRow?.chg24h ?? 0), [selectedRow]);
  const snapshot = useMemo(
    () => (isCrypto ? cryptoSnapshot(stats, pricesRows) : commoditySnapshot(stats, pricesRows)),
    [isCrypto, stats, pricesRows],
  );
  const groups = useMemo(
    () => (isCrypto ? [] : sectorGroups(pricesRows, COMMODITY_TABLE_TABS)),
    [isCrypto, pricesRows],
  );

  const sentimentTopics = useMemo(buildSentimentTopics, []);
  const whales = useMemo(buildWhaleEvents, []);

  const newsItems = useMemo(() => {
    const source = isCrypto ? CRYPTO_NEWS : COMM_NEWS;
    return source.map((n) => ({
      time: n.time || 'N/A',
      topic: deriveTopic(n.title),
      title: n.title,
      source: n.source,
    }));
  }, [isCrypto]);

  const handleExport = () => {
    const rows = pricesRows.map((r) => ({
      rank: r.rank,
      asset: r.name,
      price: r.price,
      '24h_pct': r.chg24h,
      '7d_pct': r.chg7d == null ? 'N/A' : r.chg7d,
      mcap: r.mcap,
    }));
    // Quote + escape every cell (asset names can contain commas) and
    // neutralize spreadsheet formula injection.
    const esc = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      Object.keys(rows[0] || {}).join(','),
      ...rows.map((r) => Object.values(r).map(esc).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alternative-markets-${assetClass}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pick = (r) => setPicked(r.ticker);

  return (
    <div className="am2-page">
      <div className={cx('am2-content', k.page)}>
        <AmPageHeader assetClass={assetClass} onAssetClassChange={switchClass} />

        <div className="am2-context">
          <MarqueeTicker items={marqueeItems} />
          <AmMetricsGrid
            key={assetClass}
            assetClass={assetClass}
            options={overview}
            defaults={stats.map((m) => m.id)}
          />
          <div className="am2-disclosure">
            <p className={k.note} role="note">
              <i className="bi bi-info-circle" aria-hidden="true" /> Illustrative market data. These
              are not live prices or verified market activity.
            </p>
            <div className={k.pageActions}>
              <ActionButton size="sm" icon="bi-download" onClick={handleExport}>
                Export
              </ActionButton>
              <ActionButton size="sm" icon="bi-star" href="/watchlist">
                Watchlist
              </ActionButton>
            </div>
          </div>
        </div>

        {councilReady && (
          <CouncilWorkspace
            council={council}
            mode={assetClass}
            rowTickers={rowTickers}
            councilName={orgData?.org?.name || null}
          />
        )}

        <div className={cx(k.row2, 'am2-row')}>
          {selectedRow && (
            <AmPriceChart
              assetName={selectedRow.name}
              assetTicker={selectedRow.ticker}
              currentPrice={selectedRow.price}
              delta={selectedRow.chg24h}
              deltaAbs={changeInDollars(selectedRow.price, selectedRow.chg24h)}
              rows={chartRows}
              assets={pricesRows}
              onAssetSelect={setPicked}
              actions={
                councilReady ? (
                  <CouncilChartActions
                    council={council}
                    asset={{ ticker: selectedRow.ticker, name: selectedRow.name }}
                    canSendToTeam={hasPermission('send_to_team')}
                  />
                ) : null
              }
            />
          )}
          <div className="am2-side">
            <AmSnapshot
              rows={snapshot}
              note={
                isCrypto
                  ? "Dominance is a coin's market cap over the total market cap above. Illustrative."
                  : 'Worked out from the illustrative figures on this page.'
              }
            />
            <AmMovers
              key={assetClass}
              winners={winners}
              losers={losers}
              total={pricesRows.length}
              selected={selectedRow?.ticker}
              onRowClick={pick}
            />
          </div>
        </div>

        {councilReady && <CouncilContext council={council} />}

        <div className={cx(k.row2, 'am2-row')}>
          <AmPricesTable
            key={assetClass}
            rows={pricesRows}
            title={isCrypto ? 'Crypto prices' : 'Commodity prices'}
            tabs={isCrypto ? CRYPTO_TABLE_TABS : COMMODITY_TABLE_TABS}
            selected={selectedRow?.ticker}
            onRowClick={pick}
          />
          <div className={cx('am2-side', !isCrypto && 'am2-side--stack')}>
            {isCrypto ? (
              <>
                <AmOnchain
                  btcStats={onchainRows(ONCHAIN.btc)}
                  ethStats={onchainRows(ONCHAIN.eth)}
                />
                <AmWhales whales={whales} />
              </>
            ) : (
              <AmSectors groups={groups} />
            )}
            <AmSentiment topics={sentimentTopics} />
          </div>
        </div>

        <AmNews items={newsItems} />

        <AmPageFooter />
      </div>
    </div>
  );
}

function deriveTopic(title) {
  const t = String(title).toLowerCase();
  if (/etf|sec|approv|regul/.test(t)) return 'Policy';
  if (/protocol|chain|stake|staking|merge|fork/.test(t)) return 'Protocol';
  if (/stable|usdc|usdt|tether/.test(t)) return 'Stables';
  if (/on-chain|whale|wallet|address|flow/.test(t)) return 'On-chain';
  return 'Markets';
}

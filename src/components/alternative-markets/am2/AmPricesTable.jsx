'use client';

import { useMemo, useState } from 'react';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ds';
import { Card, Pager, Segmented, cx, k } from '@/components/dashboard/kit';
import { AmPct } from './AmPct';
import { AmSpark } from './AmSpark';

const PAGE = 10;

export function AmPricesTable({ rows, title, tabs, selected, onRowClick, starOf }) {
  const filters = useMemo(() => tabs.map((t) => ({ value: t.id, label: t.label })), [tabs]);
  const [tab, setTab] = useState('all');
  const [sort, setSort] = useState(null); // null | 'desc' | 'asc'
  const [page, setPage] = useState(0);
  const hasCap = rows.some((r) => r.mcap !== 'N/A');

  const shown = useMemo(() => {
    const list = tab === 'all' ? rows : rows.filter((r) => r.tier === tab);
    if (!sort) return list;
    return [...list].sort((a, b) => (sort === 'desc' ? b.chg24h - a.chg24h : a.chg24h - b.chg24h));
  }, [rows, tab, sort]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const from = current * PAGE;
  const visible = shown.slice(from, from + PAGE);

  return (
    <Card
      title={title}
      tools={
        <Segmented
          options={filters}
          value={tab}
          onChange={(t) => {
            setTab(t);
            setPage(0);
          }}
          label="Asset filter"
          words
        />
      }
    >
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scroll area must be reachable by keyboard */}
      <div className={k.scrollX} role="region" aria-label={`${title} table`} tabIndex={0}>
        <Table variant="finance" className="am2-prices">
          <caption className={k.srOnly}>{title}, illustrative figures</caption>
          <THead>
            <TR>
              <TH scope="col">#</TH>
              <TH scope="col">Asset</TH>
              <TH scope="col" numeric>
                Price
              </TH>
              <TH
                scope="col"
                numeric
                aria-sort={sort ? (sort === 'desc' ? 'descending' : 'ascending') : 'none'}
              >
                <button
                  type="button"
                  className="am2-sort"
                  onClick={() => {
                    setSort((d) => (d === 'desc' ? 'asc' : 'desc'));
                    setPage(0);
                  }}
                >
                  24h
                  <i
                    className={`bi ${sort === 'asc' ? 'bi-caret-up-fill' : sort ? 'bi-caret-down-fill' : 'bi-chevron-expand'}`}
                    aria-hidden="true"
                  />
                </button>
              </TH>
              <TH scope="col" numeric>
                7d
              </TH>
              {hasCap ? (
                <TH scope="col" numeric>
                  Market cap
                </TH>
              ) : null}
              <TH scope="col" className={k.r} title="Illustrative line, not price history">
                Chart (24h)
              </TH>
            </TR>
          </THead>
          <TBody>
            {visible.map((row) => (
              <TR
                key={row.ticker}
                className="am2-pick"
                data-selected={selected === row.ticker || undefined}
                onClick={() => onRowClick?.(row)}
              >
                <TD className="am2-rank">{row.rank}</TD>
                <TD>
                  <span className="am2-named">
                    <button
                      type="button"
                      className="am2-asset"
                      aria-pressed={selected === row.ticker}
                      aria-label={`Show ${row.name} in the chart`}
                    >
                      <span className="am2-tile" aria-hidden="true">
                        {row.ticker.slice(0, 3)}
                      </span>
                      <span className="am2-pick-name">{row.name}</span>
                      {row.name.toUpperCase() === row.ticker ? null : (
                        <span className="am2-asset-sym">{row.ticker}</span>
                      )}
                    </button>
                    {starOf?.(row)}
                  </span>
                </TD>
                <TD numeric className={k.strong}>
                  {row.price}
                </TD>
                <TD numeric>
                  <AmPct ch={row.chg24h} />
                </TD>
                <TD numeric>
                  <AmPct ch={row.chg7d} />
                </TD>
                {hasCap ? <TD numeric>{row.mcap}</TD> : null}
                <TD className={k.r}>
                  <AmSpark values={row.sparkline} positive={row.positive} label={row.name} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <div className={k.tableFoot}>
        <span>
          {shown.length ? `${from + 1} to ${from + visible.length} of ${shown.length}` : 'None'}.
          Illustrative figures.
        </span>
        <Pager page={current} count={pages} onPage={setPage} label={`${title} pages`} />
      </div>
    </Card>
  );
}

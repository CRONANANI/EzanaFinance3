'use client';

import { useState } from 'react';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ds';
import { Card, Segmented, cx, k } from '@/components/dashboard/kit';
import { AmPct } from './AmPct';

/*
 * Biggest gainers and losers by 24 hour change, from the same illustrative rows as the prices
 * table, and only those rows: the card says how many. Picking one shows it in the chart.
 */
export function AmMovers({ winners = [], losers = [], total, selected, onRowClick, starOf }) {
  const [side, setSide] = useState('Gainers');
  const rows = (side === 'Gainers' ? winners : losers).slice(0, 5);
  return (
    <Card
      title="Market movers"
      tools={
        <Segmented
          options={['Gainers', 'Losers']}
          value={side}
          onChange={setSide}
          label="Movers"
          words
        />
      }
    >
      {rows.length === 0 ? (
        <p className={k.note}>None in this view.</p>
      ) : (
        <Table variant="finance" className="am2-movers">
          <caption className={k.srOnly}>{side} by 24 hour change, sample figures</caption>
          <THead>
            <TR>
              <TH scope="col">#</TH>
              <TH scope="col">Asset</TH>
              <TH scope="col" numeric>
                Price
              </TH>
              <TH scope="col" numeric>
                24h
              </TH>
            </TR>
          </THead>
          <TBody>
            {rows.map((row) => (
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
                      className={cx(k.ticker, 'am2-pick-name')}
                      aria-pressed={selected === row.ticker}
                      aria-label={`Show ${row.name} in the chart`}
                    >
                      {row.ticker}
                    </button>
                    {starOf?.(row)}
                  </span>
                </TD>
                <TD numeric>{row.price}</TD>
                <TD numeric>
                  <AmPct ch={row.chg24h} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <p className={cx(k.note, 'am2-foot')}>24h change among the {total} assets listed here.</p>
    </Card>
  );
}

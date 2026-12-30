'use client';

import { useState } from 'react';
import { Card, InfoTip, Segmented, cx, k } from '@/components/dashboard/kit';
import { FactRows } from './AmSnapshot';

export function AmOnchain({ btcStats = [], ethStats = [] }) {
  const [chain, setChain] = useState('Bitcoin');
  return (
    <Card
      title="On-chain snapshot"
      tools={
        <Segmented
          options={[
            { value: 'Bitcoin', label: 'BTC' },
            { value: 'Ethereum', label: 'ETH' },
          ]}
          value={chain}
          onChange={setChain}
          label="Chain"
          words
        />
      }
    >
      <FactRows rows={chain === 'Bitcoin' ? btcStats : ethStats} />
      <p className={cx(k.note, 'am2-foot')}>Illustrative figures, not blockchain readings.</p>
    </Card>
  );
}

/** Sample transfers. The wallets are made up, so nothing here links to a block explorer. */
export function AmWhales({ whales = [] }) {
  return (
    <Card
      title="Whale activity"
      titleExtra={
        <InfoTip
          label="whale activity"
          text="Sample events that show what this feed looks like. The wallets and transfers are not real."
        />
      }
    >
      <ul className="am2-whales">
        {whales.map((w) => (
          <li key={w.addr}>
            <span className="am2-whale-head">
              <span className="am2-whale-addr">{w.addr}</span>
              <span className="am2-muted">Sample, {w.age}</span>
            </span>
            <span>
              {w.action} <b>{w.amount}</b> {w.target ? `to ${w.target}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className={cx(k.note, 'am2-foot')}>Illustrative events, not verified transactions.</p>
    </Card>
  );
}

'use client';

import { Alert } from '@/components/ds';
import { when } from './client';

const names = (list) =>
  list.length > 6 ? `${list.slice(0, 6).join(', ')} and ${list.length - 6} more` : list.join(', ');

/**
 * Says when prices behind a page are late or missing. `audience` picks the
 * wording: a player's own desk, the standings, or the host console.
 */
export function PriceNotice({ unpriced = [], delayed = [], audience = 'desk' }) {
  if (!unpriced.length && !delayed.length) return null;
  const oldest = delayed.map((d) => d.asOf).sort()[0];
  return (
    <Alert
      tone="warning"
      title={unpriced.length ? 'Some prices are missing' : 'Some prices are late'}
    >
      {delayed.length ? (
        <p>
          {names(delayed.map((d) => d.symbol))}: using the last price we have, from as far back as{' '}
          {when(oldest)}.
        </p>
      ) : null}
      {unpriced.length ? (
        <p>{names(unpriced)}: no price right now, so shown at purchase cost.</p>
      ) : null}
      {audience === 'desk' ? (
        <p>
          Orders in these stocks wait until a live price is back. Your trades and cash are not
          affected.
        </p>
      ) : null}
      {audience === 'standings' ? (
        <p>
          Players who hold these stocks are marked, and their rank can change once live prices
          return.
        </p>
      ) : null}
      {audience === 'host' ? (
        <p>
          Daily results wait for live prices, and the game will not be finalized on a late or
          missing one.
        </p>
      ) : null}
    </Alert>
  );
}

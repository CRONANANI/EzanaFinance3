'use client';

import { ActionButton } from '@/components/ds';
import { Card, cx, k } from '@/components/dashboard/kit';

export function AmSentiment({ topics = [] }) {
  return (
    <Card
      title="Community sentiment"
      className="am2-sentiment-card"
      tools={
        <ActionButton size="sm" href="/community">
          Open Community
        </ActionButton>
      }
    >
      <ul className="am2-sentiment">
        {topics.map((t) => {
          const bear = 100 - t.bull;
          return (
            <li key={t.id}>
              <span className="am2-sentiment-head">
                <span>{t.title}</span>
                <span className="am2-muted">{t.posts.toLocaleString('en-US')} in sample</span>
              </span>
              <span className="am2-bar" aria-hidden="true">
                <span className="am2-bar-bull" style={{ width: `${t.bull}%` }} />
                <span className="am2-bar-bear" />
              </span>
              <span className="am2-sentiment-foot">
                <span className={k.up}>Bullish {t.bull}%</span>
                <span className={k.down}>Bearish {bear}%</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className={cx(k.note, 'am2-foot')}>
        Illustrative topics and counts, not activity from the Ezana community.
      </p>
    </Card>
  );
}

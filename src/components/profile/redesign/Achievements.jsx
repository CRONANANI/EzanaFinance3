'use client';

/** Achievements, at the top of the page: earned first, then the closest ones, then the rest. */
import { useState } from 'react';
import { ActionButton } from '@/components/ds';
import { Card, Skeleton, k } from '@/components/dashboard/kit';
import s from './profile.module.css';

const FIRST = 8;

const day = (iso) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function status(a) {
  if (a.earned) return a.earnedAt ? `Earned ${day(a.earnedAt)}` : 'Earned';
  return a.progress > 0 ? `${Math.round(a.progress * 100)}% there` : 'Not started';
}

export function Achievements({ achievements, loading }) {
  const [all, setAll] = useState(false);
  const list = [...achievements].sort(
    (a, b) => Number(b.earned) - Number(a.earned) || b.progress - a.progress,
  );
  const earned = list.filter((a) => a.earned).length;
  return (
    <Card
      title="Achievements"
      titleExtra={
        loading ? null : (
          <span className={k.count}>
            ({earned} of {list.length} earned)
          </span>
        )
      }
      tools={
        list.length > FIRST ? (
          <ActionButton size="sm" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : 'Show all'}
          </ActionButton>
        ) : null
      }
    >
      {loading ? (
        <Skeleton rows={2} height={36} gap={14} />
      ) : (
        <ul className={s.achGrid}>
          {list.slice(0, all ? undefined : FIRST).map((a) => (
            <li
              key={a.key}
              className={s.ach}
              data-state={a.earned ? 'earned' : a.progress > 0 ? 'progress' : 'locked'}
              title={a.description || undefined}
            >
              <span className={s.achIcon} aria-hidden="true">
                <i className={`bi ${a.icon}`} />
              </span>
              <span className={s.achText}>
                <span className={s.achName}>{a.name}</span>
                <span className={s.achState}>{status(a)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

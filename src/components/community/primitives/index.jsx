'use client';

/**
 * Community page primitives: Avatar, VerifiedBadge, TickerChip and TopicMark. Styles in
 * src/app/(dashboard)/community/community.module.css.
 */
import Link from 'next/link';
import s from '@/app/(dashboard)/community/community.module.css';
import { initials } from '@/lib/community/redesign';

export function Avatar({ src, name, size = 40 }) {
  return (
    <span
      className={s.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <i
      className={`bi bi-patch-check-fill ${s.verified}`}
      role="img"
      aria-label="Verified partner"
    />
  );
}

export function TickerChip({ ticker, href = true }) {
  if (!ticker) return null;
  const t = String(ticker).toUpperCase();
  return href ? (
    <Link href={`/company-research?q=${encodeURIComponent(t)}`} className={s.ticker}>
      {t}
    </Link>
  ) : (
    <span className={s.ticker}>{t}</span>
  );
}

/** A topic's small colour square. Colours follow the topic's place in the list. */
export function TopicMark({ index = 0 }) {
  return (
    <span className={s.topicMark} data-tone={(Math.max(0, index) % 6) + 1} aria-hidden="true" />
  );
}

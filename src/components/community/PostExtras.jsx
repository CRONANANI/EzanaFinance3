'use client';

/**
 * Community v3 post extras (Nov 23 2026):
 *   PostAttachment  the safe public preview of a shared Sonar report or an
 *                   Echo article (built on the server from the share page or
 *                   the published article; never the private source row).
 *   PostChart       a compact price chart for a ticker the author attached,
 *                   drawn from real daily closes (stock-candles). If there is
 *                   no data the chart is omitted: no placeholder curve.
 */
import { EchoImage } from '@/components/echo/EchoImage';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import s from '@/app/(dashboard)/community/community.module.css';
import { Sparkline } from '@/components/charts/Sparkline';

const RANGE = { '1D': '1M', '1W': '1M', '1M': '1M', '3M': '3M', '6M': '6M', '1Y': '1Y' };
const CACHE = new Map();
const NONE = { closes: [], asOf: null };

export function PostAttachment({ attachment }) {
  if (!attachment?.url) return null;
  if (attachment.kind === 'echo') {
    return (
      <Link href={attachment.url} className={s.cv3Attach}>
        {attachment.image ? (
          <span className={s.cv3AttachMedia}>
            <EchoImage placement="thumbnail" src={attachment.image} />
          </span>
        ) : null}
        <span className={s.cv3AttachText}>
          <span className={s.cv3AttachKind}>
            <i className="bi bi-broadcast" aria-hidden="true" /> Ezana Echo
            {attachment.read_minutes ? ` · ${attachment.read_minutes} min read` : ''}
          </span>
          <span className={s.cv3AttachTitle}>{attachment.title}</span>
          {attachment.excerpt ? <span className={s.cv3AttachSub}>{attachment.excerpt}</span> : null}
        </span>
      </Link>
    );
  }
  return (
    <Link href={attachment.url} className={s.cv3Attach}>
      <span className={s.cv3AttachIcon} aria-hidden="true">
        <i className="bi bi-radar" />
      </span>
      <span className={s.cv3AttachText}>
        <span className={s.cv3AttachKind}>
          Sonar research{attachment.depth ? ` · ${attachment.depth}` : ''}
          {attachment.ticker ? ` · ${attachment.ticker}` : ''}
        </span>
        <span className={s.cv3AttachTitle}>{attachment.title || attachment.question}</span>
        {attachment.question && attachment.question !== attachment.title ? (
          <span className={s.cv3AttachSub}>{attachment.question}</span>
        ) : null}
      </span>
      <span className={s.cv3AttachGo}>
        View build <i className="bi bi-arrow-right" aria-hidden="true" />
      </span>
    </Link>
  );
}

export function PostChart({ symbol, period = '1M' }) {
  const range = RANGE[period] || '1M';
  const key = `${symbol}:${range}`;
  const [series, setSeries] = useState(() => CACHE.get(key) || null);
  useEffect(() => {
    if (!symbol || CACHE.has(key)) {
      setSeries(CACHE.get(key) || null);
      return undefined;
    }
    let alive = true;
    fetch(`/api/market-data/stock-candles?symbol=${encodeURIComponent(symbol)}&range=${range}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : { candles: [] }))
      .then((d) => {
        const list = (d.candles || []).filter((c) => Number.isFinite(Number(c.price ?? c.close)));
        const t = Number(list[list.length - 1]?.t);
        const v = {
          closes: list.map((c) => Number(c.price ?? c.close)),
          asOf: Number.isFinite(t)
            ? new Date(t * 1000).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                timeZone: 'UTC',
              })
            : null,
        };
        CACHE.set(key, v);
        if (alive) setSeries(v);
      })
      .catch(() => {
        CACHE.set(key, NONE);
        if (alive) setSeries(NONE);
      });
    return () => {
      alive = false;
    };
  }, [symbol, range, key]);

  const closes = series?.closes || [];
  if (closes.length < 2) return null;
  const first = closes[0];
  const last = closes[closes.length - 1];
  const pct = ((last - first) / first) * 100;
  const up = pct >= 0;
  return (
    <figure className={s.cv3Chart}>
      <figcaption className={s.cv3ChartCap}>
        <span className={`${s.num} ${s.strong}`}>{symbol}</span>
        <span className={s.muted}>{range}</span>
        <span className={`${s.num} ${up ? s.up : s.down}`}>
          {up ? '+' : '-'}
          {Math.abs(pct).toFixed(1)}%
        </span>
      </figcaption>
      <Sparkline
        fluid
        points={closes}
        width={260}
        height={92}
        label={`${symbol} closing price over ${range}: ${first.toFixed(2)} to ${last.toFixed(2)}, ${up ? 'up' : 'down'} ${Math.abs(pct).toFixed(1)}%`}
      />
      <p className={s.cv3Note}>Daily closes{series.asOf ? ` to ${series.asOf}` : ''}</p>
    </figure>
  );
}

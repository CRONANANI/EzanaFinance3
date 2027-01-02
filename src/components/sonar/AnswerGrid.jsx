'use client';

/**
 * AnswerGrid (Jan 2 2027): the one grid every full-page Sonar answer puts its cards on.
 *
 * A board hands over its cards in reading order with the width each prefers, the least it can be read at and an
 * estimate of its height. lib/sonar/dashboard/layout.js decides which share a row. Cards in one column of a row are a
 * real stack, so a tall neighbour leaves no hole between them. Twelve columns when there is room, six below that
 * and one on a phone; the order on the page is the order in the document at every width.
 *
 *   cells   [{ id, node, span, min, mid?, h?, flow?, anchor?, cellId?, title?, data? }]
 *   places  a placement the composer already worked out ([{ id, span, mid, row, stack }]), else packed here
 *   Wrap    wraps each card (an error boundary)
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { packDetailRows } from '@/lib/sonar/country-intel-view';
import { packRows, repack } from '@/lib/sonar/dashboard/layout';
import './sonar-shell.css';

const midSpans = (cells) =>
  new Map(
    packDetailRows(
      cells.map((c) => {
        const mid = c.mid || (c.span > 6 || c.min > 6 ? 6 : Math.max(3, Math.round(c.span / 2)));
        return { id: c.id, span: mid, min: Math.min(mid, 3) };
      }),
      6,
    ).map((c) => [c.id, c.span]),
  );

/* A card can turn out to have nothing to show once its data has loaded. It is then left out and the rest are
   packed again, so it leaves no hole. The check waits for the first load, and a card that comes and goes more than
   twice stays out, so the page settles. */
const SETTLE_MS = 1500;
const QUIET_MS = 250;
function useEmptyCards(ref) {
  const [empty, setEmpty] = useState('');
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof MutationObserver === 'undefined') return undefined;
    const went = new Map();
    let before = new Set();
    const read = () => {
      const now = new Set();
      for (const el of root.querySelectorAll('.sag-cell')) {
        const id = el.dataset.card;
        const bare = !el.querySelector(':scope > :not(.sag-anchor)');
        if (bare && !before.has(id)) went.set(id, (went.get(id) || 0) + 1);
        if (bare || (went.get(id) || 0) > 2) now.add(id);
      }
      before = now;
      setEmpty([...now].sort().join('|'));
    };
    let timer = setTimeout(read, SETTLE_MS);
    const seen = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(read, before.size ? QUIET_MS : SETTLE_MS);
    });
    seen.observe(root, { childList: true, subtree: true });
    return () => {
      clearTimeout(timer);
      seen.disconnect();
    };
  }, [ref]);
  return empty;
}

/* The estimates above are checked against the page once for each set of cards, before the browser paints them, and
   only where there are twelve columns. Nothing is watched afterwards: a chart that loads later, a window that is
   dragged or a list that is opened never moves a card. */
const WIDE = 1040;
const MOST_READS = 6;
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
function useDrawnHeights(ref, cells, placed, key) {
  const [fit, setFit] = useState(null);
  const reads = useRef(new Set());
  useBeforePaint(() => {
    const root = ref.current;
    if (!root || reads.current.has(key) || reads.current.size >= MOST_READS) return;
    if (root.clientWidth < WIDE) return;
    reads.current.add(key);
    const drawn = new Map();
    for (const el of root.querySelectorAll('.sag-cell')) {
      const p = placed.get(el.dataset.card);
      if (p && el.offsetHeight) drawn.set(el.dataset.card, { h: el.offsetHeight, span: p.span });
    }
    const shown = cells.filter((c) => placed.has(c.id));
    const next = repack(
      shown,
      shown.map((c) => placed.get(c.id)),
      drawn,
    );
    if (next) setFit({ key, places: next.map((p) => ({ ...p, mid: placed.get(p.id).mid })) });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return fit?.key === key ? fit.places : null;
}

export function placesOf(cells) {
  const mid = midSpans(cells);
  return packRows(cells).map((p) => ({ ...p, mid: mid.get(p.id) || 6 }));
}

export function AnswerGrid({ cells, places = null, className = '', cellClass = '', Wrap = null }) {
  const key = cells
    .map((c) => `${c.id}:${c.span}:${c.min}:${c.h || ''}:${c.hidden ? 1 : ''}`)
    .join('|');
  const ref = useRef(null);
  const empty = useEmptyCards(ref);
  const first = useMemo(() => {
    const out = new Set(empty ? empty.split('|') : []);
    const gone = cells.some((c) => out.has(c.id) || c.hidden);
    const list = gone
      ? placesOf(cells.filter((c) => !out.has(c.id) && !c.hidden))
      : places || placesOf(cells);
    return new Map(list.map((p) => [p.id, p]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, key, empty]);
  const fitted = useDrawnHeights(ref, cells, first, `${key}#${empty}`);
  const placed = useMemo(
    () => (fitted ? new Map(fitted.map((p) => [p.id, p])) : first),
    [fitted, first],
  );
  const cell = (c, p) => (
    <div
      key={c.id}
      id={c.cellId || undefined}
      className={`sag-cell ${cellClass} ${c.className || ''}`.trim()}
      data-card={c.id}
      hidden={!p || undefined}
      {...(c.data || {})}
      style={{ '--sag': p?.stack ? 12 : p?.span || 12, '--sag-mid': p?.mid || 6 }}
    >
      {/* Where a link in the list beside the answer lands, for the first card of a part. */}
      {c.anchor ? <span id={c.anchor} className="sag-anchor" aria-hidden="true" /> : null}
      {Wrap ? (
        <Wrap cardId={c.id} title={c.title}>
          {c.node}
        </Wrap>
      ) : (
        c.node
      )}
    </div>
  );
  const out = [];
  for (let i = 0; i < cells.length; i += 1) {
    const p = placed.get(cells[i].id);
    if (!p?.stack) {
      out.push(cell(cells[i], p));
      continue;
    }
    const mates = [cells[i]];
    while (i + 1 < cells.length && placed.get(cells[i + 1].id)?.stack === p.stack)
      mates.push(cells[(i += 1)]);
    out.push(
      <div key={p.stack} className="sag-stack" style={{ '--sag': p.span }}>
        {mates.map((c) => cell(c, placed.get(c.id)))}
      </div>,
    );
  }
  return (
    <div className="sag-box" ref={ref}>
      <div className={`sag ${className}`.trim()}>{out}</div>
    </div>
  );
}

export default AnswerGrid;

'use client';

/* How US sectors moved when each labelled shock hit (Dec 16 2026): the table
   beside the global chart, and the per-event breakdown inside EventPanel.
   Figures come from /api/datasets/gpr/sectors (Ken French daily industry
   returns); nothing here is estimated. */
import { useEffect, useState } from 'react';
import { GPR_EVENTS } from '@/lib/lighthouse/gpr-events';
import { signed } from '@/lib/lighthouse/gpr-model';

export function useSectorMoves() {
  const [state, setState] = useState({ status: 'loading', data: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: 'loading', data: null });
    fetch('/api/datasets/gpr/sectors', { signal: ctrl.signal })
      .then((r) => r.json().catch(() => null))
      .then((d) =>
        setState(d?.status === 'ok' ? { status: 'ok', data: d } : { status: 'error', data: null }),
      )
      .catch((e) => {
        if (e?.name !== 'AbortError') setState({ status: 'error', data: null });
      });
    return () => ctrl.abort();
  }, [attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

export const dayLabel = (iso, withYear = true) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
};

export function Pct({ value, digits = 1 }) {
  if (value == null) return <span className="gpr-na">N/A</span>;
  const shown = Number(Number(value).toFixed(digits));
  const dir = shown > 0 ? 'up' : shown < 0 ? 'down' : 'flat';
  return <span className={`gpr-mono gpr-pct gpr-pct--${dir}`}>{`${signed(value, digits)}%`}</span>;
}

function Move({ hit, showDate = false }) {
  if (!hit) return <span className="gpr-na">N/A</span>;
  return (
    <span className="gpr-smove">
      <span className="gpr-smove__name">{hit.name}</span>
      <span className="gpr-smove__val">
        <Pct value={hit.ret} />
        {showDate && hit.date ? (
          <span className="gpr-smove__date">{dayLabel(hit.date, false)}</span>
        ) : null}
      </span>
    </span>
  );
}

/** The table to the right of the global chart. */
export function SectorTable({ moves, onOpen, activeEvent }) {
  const byMonth = new Map((moves.data?.events || []).map((e) => [e.month, e]));
  const summary = moves.data?.summary || [];
  const top = summary.slice(0, 2);
  const bottom = summary.slice(-2).reverse();

  return (
    <aside className="gpr-sectors" aria-labelledby="gpr-sectors-h">
      <h3 id="gpr-sectors-h" className="gpr-sectors__title">
        How sectors moved when the news hit
      </h3>
      <p className="gpr-sectors__sub">
        US industries on the first trading session after each event, and the largest one-day rise
        and fall in the ten sessions from it.
      </p>

      {moves.status === 'loading' && (
        <p className="gpr-sectors__state" role="status">
          Loading sector returns…
        </p>
      )}
      {moves.status === 'error' && (
        <p className="gpr-sectors__state" role="alert">
          Sector returns could not be loaded.{' '}
          <button type="button" className="gpr-textbtn" onClick={moves.retry}>
            Retry
          </button>
        </p>
      )}

      {moves.status === 'ok' && (
        <>
          {summary.length > 0 && (
            <dl className="gpr-sectors__gist">
              <div>
                <dt>Usually best on the day</dt>
                <dd>
                  {top.map((s) => (
                    <span key={s.code} className="gpr-sectors__gistitem">
                      {s.name} <Pct value={s.avg} />
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt>Usually worst on the day</dt>
                <dd>
                  {bottom.map((s) => (
                    <span key={s.code} className="gpr-sectors__gistitem">
                      {s.name} <Pct value={s.avg} />
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          )}
          <div className="gpr-sectors__scroll">
            <table className="gpr-sectors__table">
              <caption className="sr-only">
                Best and worst US industry on the first trading day after each event, and the
                largest single-day rise and fall of any industry in the ten sessions from that day.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Best on the day</th>
                  <th scope="col">Worst on the day</th>
                  <th scope="col">Biggest 1-day rise</th>
                  <th scope="col">Biggest 1-day drop</th>
                </tr>
              </thead>
              <tbody>
                {GPR_EVENTS.map((ev) => {
                  const m = byMonth.get(ev.month);
                  const pending = !m || m.status === 'pending';
                  return (
                    <tr key={ev.month} data-on={activeEvent === ev.month || undefined}>
                      <th scope="row">
                        <button
                          type="button"
                          className="gpr-sectors__ev"
                          onClick={() => onOpen(ev.month)}
                        >
                          <span className="gpr-sectors__evname">{ev.short}</span>
                          <span className="gpr-sectors__evdate gpr-mono">
                            {dayLabel(m?.tradingDay || ev.newsDate)}
                          </span>
                        </button>
                      </th>
                      {pending ? (
                        <td colSpan={4} className="gpr-na">
                          Not in the data yet
                        </td>
                      ) : (
                        <>
                          <td>
                            <Move hit={m.best} />
                          </td>
                          <td>
                            <Move hit={m.worst} />
                          </td>
                          <td>
                            <Move hit={m.spike} showDate />
                          </td>
                          <td>
                            <Move hit={m.drop} showDate />
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="gpr-fine">
            Daily value-weighted returns of twelve US industry groups (all NYSE, AMEX and NASDAQ
            stocks), from the{' '}
            <a href={moves.data.source.url} target="_blank" rel="noopener noreferrer">
              Kenneth R. French Data Library
            </a>
            , through {dayLabel(moves.data.dataThrough)}. Usually best and worst: the average
            news-day return across the six events. Past moves are not a forecast.
          </p>
        </>
      )}
    </aside>
  );
}

/** One event's news day, every industry, as a diverging bar list. */
export function EventSectorBars({ move }) {
  if (!move?.day?.length) return null;
  const max = Math.max(...move.day.map((s) => Math.abs(s.ret)), 0.5);
  return (
    <ul className="gpr-sbars" aria-label="Every industry's return on the news day">
      {move.day.map((s) => {
        const w = `${(Math.abs(s.ret) / max) * 50}%`;
        return (
          <li key={s.code}>
            <span className="gpr-sbars__name">{s.name}</span>
            <span className="gpr-sbars__track" aria-hidden="true">
              <span
                className={`gpr-sbars__bar gpr-sbars__bar--${s.ret >= 0 ? 'up' : 'down'}`}
                style={s.ret >= 0 ? { left: '50%', width: w } : { right: '50%', width: w }}
              />
            </span>
            <Pct value={s.ret} digits={2} />
          </li>
        );
      })}
    </ul>
  );
}

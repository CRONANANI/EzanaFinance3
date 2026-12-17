'use client';

/* The event panel (side drawer, ?event=YYYY-MM, Dec 16 2026): opened from a
   pulsing dot on the global chart or a row of the sector table. What
   happened, the index reading, and how US sectors moved when the news hit. */
import { Modal } from '@/components/ds';
import { monthLabel, num } from '@/lib/lighthouse/gpr-model';
import { EventSectorBars, Pct, dayLabel } from './SectorMoves';

export default function EventPanel({ event: ev, reading, baseline, moves, onClose }) {
  const move = moves.data?.events?.find((e) => e.month === ev.month) || null;
  const times = reading != null && baseline ? reading / baseline : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={ev.title}
      placement="side"
      size={520}
      className="gpr-panel"
    >
      <p className="gpr-panel__meta gpr-mono">
        {dayLabel(ev.eventDate)} · index peak {monthLabel(ev.month)}
      </p>
      <dl className="gpr-panel__figs">
        <div>
          <dt>Index, {monthLabel(ev.month)}</dt>
          <dd className="gpr-mono">{num(reading, 1)}</dd>
        </div>
        <div>
          <dt>Vs 1985 to 2019 avg</dt>
          <dd className="gpr-mono">{times == null ? 'N/A' : `${num(times, 1)}×`}</dd>
        </div>
        <div>
          <dt>Best sector, news day</dt>
          <dd className="gpr-mono">{move?.best ? <Pct value={move.best.ret} /> : 'N/A'}</dd>
          {move?.best ? <dd className="gpr-panel__figname">{move.best.name}</dd> : null}
        </div>
        <div>
          <dt>Worst sector, news day</dt>
          <dd className="gpr-mono">{move?.worst ? <Pct value={move.worst.ret} /> : 'N/A'}</dd>
          {move?.worst ? <dd className="gpr-panel__figname">{move.worst.name}</dd> : null}
        </div>
      </dl>

      <p className="gpr-panel__line">{ev.summary}</p>
      <ul className="gpr-evtags" aria-label="Themes">
        {ev.themes.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>

      <h3 className="gpr-panel__h">When the news hit</h3>
      <p className="gpr-panel__note">
        {move?.tradingDay ? `${dayLabel(move.tradingDay)}. ` : ''}
        {ev.newsNote}
      </p>

      {moves.status === 'loading' && <p className="gpr-panel__note">Loading sector returns…</p>}
      {moves.status === 'error' && (
        <p className="gpr-panel__note" role="alert">
          Sector returns could not be loaded.
        </p>
      )}
      {moves.status === 'ok' && (!move || move.status === 'pending') && (
        <p className="gpr-panel__note">This date is past the latest sector data.</p>
      )}
      {move?.day?.length > 0 && (
        <>
          <EventSectorBars move={move} />
          <h3 className="gpr-panel__h">Biggest single-day moves, ten sessions from the news</h3>
          <dl className="gpr-panel__moves">
            <div>
              <dt>Largest rise</dt>
              <dd>
                <span>{move.spike?.name}</span> <Pct value={move.spike?.ret} digits={2} />{' '}
                <span className="gpr-panel__when">{dayLabel(move.spike?.date)}</span>
              </dd>
            </div>
            <div>
              <dt>Largest drop</dt>
              <dd>
                <span>{move.drop?.name}</span> <Pct value={move.drop?.ret} digits={2} />{' '}
                <span className="gpr-panel__when">{dayLabel(move.drop?.date)}</span>
              </dd>
            </div>
          </dl>
          {move.status === 'partial' && (
            <p className="gpr-panel__note">Only {move.sessions} sessions are in the data so far.</p>
          )}
        </>
      )}
      <p className="gpr-fine">
        Sector returns: Kenneth R. French Data Library, twelve US industry groups, daily and
        value-weighted. Index: Caldara and Iacoviello. A description of past moves, not a forecast.
      </p>
    </Modal>
  );
}

'use client';

/**
 * PriceLevelsCard (Sonar 6.7 release remediation, benchmark 04): the nearest swing-pivot
 * levels above and below the last close (lib/sonar/dashboard/technical-levels.js). Where the
 * history cannot support levels (closes only, too few bars, no confirmed pivot) the card says
 * so; a side with no pivot shows none. Levels describe where the price turned; they are not a
 * forecast.
 */
import { priceLevels } from '@/lib/sonar/dashboard/technical-levels';
import './price-levels-card.css';

const px = (v) => (v == null ? 'n/a' : `$${v.toFixed(2)}`);
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`;

function Rows({ list, side, close }) {
  if (!list.length)
    return (
      <tr>
        <th scope="row">{side === 'resistance' ? 'Resistance' : 'Support'}</th>
        <td colSpan={4} className="spl-none">
          None: no swing high or low in the period sits {side === 'resistance' ? 'above' : 'below'}{' '}
          the last close ({px(close)}).
        </td>
      </tr>
    );
  return list.map((l) => (
    <tr key={`${side}-${l.price}`}>
      <th scope="row">
        {side === 'resistance' ? 'Resistance' : 'Support'} {l.rank}
      </th>
      <td>{px(l.price)}</td>
      <td>{pct(l.distance)}</td>
      <td>
        {l.touches} {l.touches === 1 ? 'touch' : 'touches'}
      </td>
      <td>{l.lastTouch}</td>
    </tr>
  ));
}

export default function PriceLevelsCard({ section, ohlc = null }) {
  const r = priceLevels(section, { ohlc });
  return (
    <section className="srb-card spl" data-visual="price-levels">
      <h3 className="spl-title">
        <i className="bi bi-rulers" aria-hidden="true" /> Price levels
      </h3>
      {r.status !== 'ok' ? (
        <p className="spl-sub" role="status">
          {r.reason}
        </p>
      ) : (
        <>
          <p className="spl-sub">
            Swing highs and lows ({r.from} to {r.closeDate}) grouped within one average true range (
            {px(r.atr)}). Where the price turned, not a forecast.
          </p>
          <div className="spl-wrap">
            <table className="spl-table">
              <thead>
                <tr>
                  <th scope="col">Level</th>
                  <th scope="col">Price</th>
                  <th scope="col">From close</th>
                  <th scope="col">Pivots</th>
                  <th scope="col">Last touch</th>
                </tr>
              </thead>
              <tbody>
                {/* Highest first, so prices read top to bottom; each keeps its rank by distance from
                    the close (1 is the nearest). */}
                <Rows
                  list={r.resistance.map((l, i) => ({ ...l, rank: i + 1 })).reverse()}
                  side="resistance"
                  close={r.close}
                />
                <tr className="spl-close">
                  <th scope="row">Last close</th>
                  <td>{px(r.close)}</td>
                  <td colSpan={3}>{r.closeDate}</td>
                </tr>
                <Rows
                  list={r.support.map((l, i) => ({ ...l, rank: i + 1 }))}
                  side="support"
                  close={r.close}
                />
              </tbody>
            </table>
          </div>
          <p className="spl-foot">
            Period high {px(r.periodHigh)}, low {px(r.periodLow)}. A pivot needs {r.wing} bars on
            each side, so the last {r.wing} sessions are not yet counted.
          </p>
        </>
      )}
    </section>
  );
}

'use client';

/**
 * SonarYieldTile (Sonar 6.7, Nov 29 2026). A position that pays a rate: the rate, what it pays
 * per year on the stated amount, what has accrued, and progress to the next payment. Adapted
 * from the staking card of the Web3 dashboard (amount staked, APR, rewards earned, time to the
 * next epoch). Fits staking yield, dividend yield and the next dividend, a bond coupon, or a
 * money-market rate.
 *
 * Annual income is a stated transformation (amount times rate); accrued and the payment dates
 * are shown only when the source reports them. Nothing is projected beyond that.
 *
 * payload.data = { rate (percent), amount?, amountLabel?, accrued?, perPayment?,
 *                  lastDate?, nextDate?, asOf?, rateLabel?, history?: [{ x, y }] }
 */
import { formatFigure, num } from '@/lib/sonar/presentation/contracts';
import { extent, fmtAmount, linePath, shortDate } from './dashboard-chart-kit';
import './sonar-dashboard-cards.css';

/** Fraction of the way from the last payment to the next one, at asOf. */
export function payoutProgress(lastDate, nextDate, asOf) {
  const a = Date.parse(lastDate);
  const b = Date.parse(nextDate);
  const t = Date.parse(asOf);
  if (![a, b, t].every(Number.isFinite) || !(b > a)) return null;
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

export function SonarYieldTile({ payload }) {
  const d = payload?.data || {};
  const rate = num(d.rate);
  if (rate === null) return null;
  const currency = payload?.currency || null;
  const unit = payload?.unit || 'USD';
  const money = (v) => fmtAmount(v, unit, formatFigure, { currency });
  const amount = num(d.amount);
  const annual = amount !== null ? (amount * rate) / 100 : null;
  const prog = payoutProgress(d.lastDate, d.nextDate, d.asOf);
  const hist = (d.history || []).filter((p) => num(p.y) !== null);
  const days =
    d.nextDate && d.asOf
      ? Math.max(0, Math.round((Date.parse(d.nextDate) - Date.parse(d.asOf)) / 86400000))
      : null;

  return (
    <div className="sdc sdc-tile-body">
      <div className="sdc-yield-head">
        <div>
          <span className="sdc-eyebrow">{d.rateLabel || 'Yield'}</span>
          <b className="sdc-yield-rate sdc-mono">{rate.toFixed(2)}%</b>
        </div>
        {hist.length >= 2 ? (
          <svg
            className="sdc-yield-spark"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={linePath(
                hist.map((p) => p.y),
                extent(
                  hist.map((p) => p.y),
                  0.15,
                ),
              )}
              fill="none"
              stroke="var(--sdc-primary)"
              strokeWidth="1.5"
            />
          </svg>
        ) : null}
      </div>
      <dl className="sdc-stats">
        {amount !== null ? (
          <div>
            <dt>{d.amountLabel || 'Amount'}</dt>
            <dd>{money(amount)}</dd>
          </div>
        ) : null}
        {annual !== null ? (
          <div>
            <dt>Per year</dt>
            <dd>{money(annual)}</dd>
          </div>
        ) : null}
        {num(d.accrued) !== null ? (
          <div>
            <dt>Accrued</dt>
            <dd>{money(num(d.accrued))}</dd>
          </div>
        ) : num(d.perPayment) !== null ? (
          <div>
            <dt>Per payment</dt>
            <dd>{money(num(d.perPayment))}</dd>
          </div>
        ) : null}
      </dl>
      {prog !== null ? (
        <div className="sdc-progress-wrap">
          <div className="sdc-readout">
            <span>
              Next payment <b>{shortDate(d.nextDate)}</b>
            </span>
            {days !== null ? <span className="sdc-note">in {days} days</span> : null}
          </div>
          <div
            className="sdc-progress"
            role="progressbar"
            aria-label="Progress to the next payment"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(prog * 100)}
          >
            <span style={{ width: `${prog * 100}%` }} />
          </div>
        </div>
      ) : null}
      <p className="sdc-note">
        {annual !== null ? 'Per year is the amount times the stated rate. ' : ''}
        {d.asOf ? `As of ${shortDate(d.asOf)}.` : ''}
      </p>
    </div>
  );
}

export default SonarYieldTile;

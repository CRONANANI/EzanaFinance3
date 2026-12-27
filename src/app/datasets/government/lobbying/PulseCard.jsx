'use client';

/**
 * Card 1, Influence Pulse: five compact KPI tiles with YoY vs the same period
 * last year. Dec 26 2026: each tile is two lines (label, then the value with
 * its change beside it), 40% of its former height; the spend definition moved
 * from inside the first tile to the card's foot, word for word.
 */
import { gatedYoy } from '@/lib/lobbying/page-model';
import { fmtCount, fmtPriorPeriod, fmtSpend } from '@/lib/lobbying/page-format';
import { Card, Skel, YoyPill } from './ui';

const SPEND_NOTE =
  'Sum of reported amounts on activity reports. Registrations carry no dollar figure.';

const TILES = [
  {
    key: 'spend',
    kicker: 'Disclosed spend',
    fmt: fmtSpend,
  },
  { key: 'filings', kicker: 'Filings', fmt: fmtCount },
  { key: 'clients', kicker: 'Distinct clients', fmt: fmtCount },
  { key: 'firms', kicker: 'Distinct firms', fmt: fmtCount },
  { key: 'doorLobbyists', kicker: 'Revolving-door lobbyists', fmt: fmtCount },
];

export default function PulseCard({
  view,
  filters,
  nowMs,
  sub,
  partial,
  empty,
  onReset,
  coverage,
  priorCoverage,
}) {
  const now = view.data?.now || null;
  const prior = view.data?.prior || null;
  const priorLabel = fmtPriorPeriod(filters.period, nowMs);
  const isEmpty = view.status === 'ready' && (!now || !Number(now.filings));
  return (
    <Card
      id="lbx-pulse"
      className="lbx-card--pulse"
      title="Influence pulse"
      sub={sub}
      status={view.status}
      refreshing={view.refreshing}
      onRetry={view.retry}
      empty={isEmpty ? empty : null}
      onReset={onReset}
      partial={partial}
      footer={
        <>
          <p className="lbx-notes-line">Disclosed spend: {SPEND_NOTE}</p>
          {gatedYoy(1, 1, coverage, priorCoverage).reason === 'coverage' ? (
            <p className="lbx-notes-line">
              Year-over-year change appears once both periods are fully loaded (
              {[
                coverage?.pct != null ? `this period ${coverage.pct}%` : null,
                priorCoverage?.pct != null
                  ? `prior ${priorCoverage.pct}%`
                  : 'prior period not loaded',
              ]
                .filter(Boolean)
                .join(', ')}
              ).
            </p>
          ) : null}
        </>
      }
      skeleton={
        <div className="lbx-pulse-grid">
          {TILES.map((t) => (
            <div key={t.key} className="lbx-tile lbx-tile--kpi">
              <Skel w="60%" h={10} />
              <Skel w="80%" h={20} style={{ marginTop: 8 }} />
            </div>
          ))}
        </div>
      }
    >
      <div className="lbx-pulse-grid">
        {TILES.map((t) => {
          const yoy = gatedYoy(now?.[t.key], prior?.[t.key], coverage, priorCoverage);
          return (
            <div key={t.key} className="lbx-tile lbx-tile--kpi">
              <p className="lbx-kicker lbx-kicker--sm">{t.kicker}</p>
              <div className="lbx-kpi-line">
                <p className="lbx-kpi lbx-mono">{t.fmt(now?.[t.key])}</p>
                <p className="lbx-kpi-yoy">
                  <YoyPill value={yoy.value} reason={yoy.reason} prior={priorLabel} />
                  <span className="lbx-faint lbx-mono">{priorLabel}</span>
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import ResearchBoard from '@/components/sonar/research/ResearchBoard';
import CompositionReport from '@/components/sonar/research/CompositionReport';
import { DASHBOARD_FIXTURES, fixtureByKey } from '@/lib/sonar/dashboard/fixtures';
import { buildValuationModel } from '@/lib/sonar/valuation/model';
import '@/components/sonar/deep-research.css';
import '@/components/sonar/research/research-report.css';

/* The Microsoft fixture's model comes from the real deterministic engine (Sonar 6.6), fed an
   illustrative trailing-twelve-month history; nothing in it is hand-written. */
function msftModel(question = "What is Microsoft's intrinsic value?", ticker = 'MSFT') {
  const history = {
    asOf: '2026-11-29',
    lookbackYears: 5,
    metrics: [],
    coverage: {},
    ttm: { revenue: 281.7e9, operatingIncome: 128e9, da: 34e9, capex: 64e9, netIncome: 101e9 },
    current: { sharesDiluted: 7.47e9, debt: 60e9, cash: 94e9, marketCap: 3.6e12, price: 482 },
    growth: { revenue3y: 0.14 },
    capexHistory: [
      /* Illustrative fiscal-year capex windows (fixture), oldest last as history.js emits. */
      { period: 'FY2026', capexPct: 0.227, daPct: 0.121 },
      { period: 'FY2025', capexPct: 0.19, daPct: 0.105 },
      { period: 'FY2024', capexPct: 0.142, daPct: 0.093 },
      { period: 'FY2023', capexPct: 0.13, daPct: 0.09 },
    ],
  };
  return buildValuationModel({
    history,
    market: { beta: 0.9, riskFree: 0.042 },
    meta: {
      currency: 'USD',
      industry: 'Software - Infrastructure',
      sector: 'Technology',
      ticker,
    },
    subject: { industry: 'Software - Infrastructure' },
    question,
  });
}

export default function DashboardsClient() {
  const params = useSearchParams();
  const key = params.get('case') || DASHBOARD_FIXTURES[0].key;
  const fixture = fixtureByKey(key) || DASHBOARD_FIXTURES[0];
  const state = useMemo(
    () =>
      fixture.build(
        fixture.needsValuation
          ? msftModel(fixture.valuationQuestion, fixture.valuationTicker)
          : null,
      ),
    [fixture],
  );
  return (
    <div
      className="sdr-run force-dark-theme"
      /* As in production, where the run sits on the dark /sonar ground (dso-ground): the
         harness paints that ground itself, so a light-mode account is reproduced faithfully. */
      style={{ minHeight: '100vh', padding: '16px 24px', background: 'var(--bg-primary)' }}
    >
      <nav
        aria-label="Fixtures"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}
      >
        {DASHBOARD_FIXTURES.map((f) => (
          <a
            key={f.key}
            href={`?case=${f.key}`}
            aria-current={f.key === fixture.key ? 'page' : undefined}
            style={{
              color: f.key === fixture.key ? 'var(--emerald-text)' : 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
            }}
          >
            {f.label}
          </a>
        ))}
      </nav>
      <div className="sdr-report">
        <ResearchBoard
          key={fixture.key}
          state={state}
          /* As ResearchReport passes it: the composed analysis (a screen's ScreenDashboard). */
          composition={
            state.composition ? <CompositionReport composition={state.composition} /> : null
          }
          team={null}
          /* QA only: a no-op runner so the follow-up chips render as on a live answer. */
          onRun={() => {}}
          limitations={
            fixture.key === 'pltr-government'
              ? [
                  'Award-level contract coverage is partial; absence of an award is unknown, not zero.',
                ]
              : []
          }
          /* Deep sections open (as on a deep run), except Palantir, which shows the free
             answer's visible data-gaps card. */
          access={{ unlocked: fixture.key !== 'pltr-government' }}
        />
      </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { buildCatalystAnalysis } from '@/lib/sonar/catalysts/analysis';
import { CompanionCatalystAnswer } from '@/components/sonar/companion/CompanionCatalystAnswer';
import { PortfolioAnswer } from '@/components/sonar/portfolio/PortfolioAnswer';
import { portfolioIntent } from '@/lib/sonar/portfolio/intent';
import { buildPortfolioAnswer } from '@/lib/sonar/portfolio/answer';
import { PORTFOLIOS, REFERENCE } from '@/lib/sonar/dev/portfolio-fixtures';
import '@/components/sonar/companion/sonar-companion.css';

/* SYNTHETIC fixture for layout QA only: "Testco" (TCO), invented closes and events. It is
   never shown to readers and never stands in for a real company's catalysts. */
function sessions(from, to) {
  const out = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (d <= end) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
function synth(start, jumps = {}, drift = 0, wobble = 0) {
  let p = start;
  return sessions('2026-08-24', '2026-11-27').map((date, i) => {
    p *= 1 + drift + (jumps[date] || 0) + wobble * Math.sin(i * 1.7);
    return { date, close: Number(p.toFixed(2)) };
  });
}

function fixture() {
  return buildCatalystAnalysis({
    ticker: 'TCO',
    company: 'Testco Holdings Inc',
    window: { from: '2026-08-27', to: '2026-11-30', label: '3 months' },
    statedReturn: 0.1996,
    bars: synth(
      106.8,
      { '2026-11-16': 0.055, '2026-10-16': 0.03, '2026-09-11': 0.018, '2026-10-01': 0.025 },
      0.0006,
      0.006,
    ),
    benchmarkBars: synth(500, {}, 0.0004, 0.002),
    earnings: [
      {
        date: '2026-11-13',
        epsActual: 1.31,
        epsEstimated: 1.12,
        revenueActual: 24.1e9,
        revenueEstimated: 23.6e9,
      },
    ],
    filings: [{ form: '8-K', date: '2026-10-15', url: null, filer: 'Testco Holdings Inc' }],
    news: [
      {
        date: '2026-09-10',
        title: 'Testco signs a multiyear streaming distribution agreement',
        publisher: 'Example Wire',
        url: null,
      },
    ],
    count: 3,
    coverage: { newsFrom: '2026-10-02', priceSource: 'synthetic' },
  });
}

/* ?portfolio=<fixture> draws a portfolio answer, built by the real engine from a SYNTHETIC
   portfolio (lib/sonar/dev/portfolio-fixtures.js). ?q= asks another question; ?mode=full is
   the workspace layout; ?plan=free leaves out holding-level risk. */
function portfolioFixture(name, question, free) {
  const a = (PORTFOLIOS[name] || REFERENCE)();
  const page = { portfolio: { source: a.book.source, benchmark: 'SPY', period: '6M' } };
  const intent = portfolioIntent(question, page);
  return intent
    ? buildPortfolioAnswer({
        question,
        intent,
        book: a.book,
        closes: a.closes,
        access: { risk: !free },
        fundHoldings: a.fundHoldings || {},
        readAt: '2026-12-26T12:00:00Z',
      })
    : null;
}

export default function WidgetClient() {
  const sp = useSearchParams();
  const theme = sp.get('theme') === 'light' ? 'light' : 'dark';
  const width = Math.max(280, Math.min(1600, Number(sp.get('w')) || 400));
  const data = useMemo(fixture, []);
  const pf = sp.get('portfolio');
  const question = sp.get('q') || 'How could I diversify my portfolio?';
  const free = sp.get('plan') === 'free';
  const portfolio = useMemo(
    () => (pf ? portfolioFixture(pf, question, free) : null),
    [pf, question, free],
  );
  useEffect(() => {
    document.body.classList.toggle('light-mode', theme === 'light');
    document.body.classList.toggle('dark-mode', theme !== 'light');
  }, [theme]);
  return (
    <main
      style={{ minHeight: '100vh', padding: '96px 16px 16px', background: 'var(--bg-secondary)' }}
    >
      <div
        className="scc-window"
        data-qa="widget"
        style={{
          position: 'static',
          width,
          maxWidth: '100%',
          padding: 16,
          borderRadius: 'var(--radius-lg)',
          background: 'var(--scc-bg)',
          color: 'var(--scc-text)',
        }}
      >
        {pf ? (
          <PortfolioAnswer
            p={portfolio}
            mode={sp.get('mode') || 'compact'}
            onAsk={() => {}}
            onOpenFull={sp.get('mode') === 'full' ? null : () => {}}
          />
        ) : (
          <CompanionCatalystAnswer data={data} onAsk={() => {}} onOpenFull={() => {}} />
        )}
      </div>
    </main>
  );
}

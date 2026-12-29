'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { buildCatalystAnalysis } from '@/lib/sonar/catalysts/analysis';
import { CompanionCatalystAnswer } from '@/components/sonar/companion/CompanionCatalystAnswer';
import { PortfolioAnswer } from '@/components/sonar/portfolio/PortfolioAnswer';
import { runSynthetic } from '@/lib/sonar/dev/portfolio-run';
import { PORTFOLIOS, REFERENCE } from '@/lib/sonar/dev/portfolio-fixtures';
import { SonarCompanionWindow } from '@/components/sonar/companion/SonarCompanionWindow';
import { CompanionCtx } from '@/components/sonar/companion/SonarCompanionContext';
import { ANSWER_FIXTURES } from '@/lib/sonar/dev/answer-fixtures';
import { viewFromResearch } from '@/lib/sonar/companion/view';
import { DEFAULT_PREFS } from '@/lib/sonar/companion/prefs';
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
  return runSynthetic(question, (PORTFOLIOS[name] || REFERENCE)(), { risk: !free }).payload;
}

/* ?window=compact|sidebar draws the real window (header, context, composer) around a SYNTHETIC
   answer: ?answer=<fixture> or ?portfolio=<fixture>. Nothing is sent: asking only counts. */
function WindowClient({ sp, portfolio, question }) {
  const [mode, setMode] = useState(sp.get('window') === 'sidebar' ? 'sidebar' : 'compact');
  const [asked, setAsked] = useState([]);
  const [removed, setRemoved] = useState([]);
  const view = useMemo(() => {
    if (portfolio)
      return viewFromResearch({
        status: 'done',
        runId: '00000000-0000-4000-8000-000000000001',
        plan: { spec: { question } },
        panels: { portfolio },
      });
    const make = ANSWER_FIXTURES[sp.get('answer')];
    return make ? viewFromResearch(make()) : null;
  }, [portfolio, question, sp]);
  const none = () => {};
  const api = {
    ctx: {
      workspace: 'personal',
      pageType: 'portfolio',
      portfolio: portfolio?.context
        ? {
            source: 'mock',
            benchmark: portfolio.context.benchmark,
            period: portfolio.context.period,
          }
        : null,
    },
    facts: null,
    prefs: { ...DEFAULT_PREFS, suggestions: false, width: Number(sp.get('w')) || 480 },
    ui: { open: true, mode, prefsOpen: false },
    view,
    activeId: 'qa',
    entries: [{ id: 'qa', kind: 'research', status: 'done', question }],
    streaming: false,
    removed,
    removeContext: (k) => setRemoved([k]),
    restoreContext: () => setRemoved([]),
    ask: (q) => {
      setAsked((l) => [...l, q]);
      return { ok: true };
    },
    permissions: [],
    setMode,
    setPrefs: none,
    togglePrefs: none,
    goFull: none,
    minimize: none,
    newConversation: none,
    openEntry: none,
    regenerate: none,
    rateSuggested: none,
  };
  return (
    <CompanionCtx.Provider value={api}>
      <output data-qa="asked" hidden>
        {JSON.stringify(asked)}
      </output>
      <SonarCompanionWindow />
    </CompanionCtx.Provider>
  );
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
    document.documentElement.classList.toggle('light-mode', theme === 'light');
    document.documentElement.classList.toggle('dark', theme !== 'light');
    document.body.classList.toggle('light-mode', theme === 'light');
    document.body.classList.toggle('dark-mode', theme !== 'light');
  }, [theme]);
  if (sp.get('window'))
    return (
      <main style={{ minHeight: '100vh', background: 'var(--bg-secondary)' }}>
        <WindowClient sp={sp} portfolio={portfolio} question={question} />
      </main>
    );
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

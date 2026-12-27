'use client';

/**
 * SonarCompanionRenderer (Nov 28 2026): draws the active answer for the compact or the
 * sidebar mode from the one normalized view (lib/sonar/companion/view.js). The compact mode
 * shows a Desk Summary preview, three findings, two metrics and three sources; the sidebar
 * adds the research library's components (SonarAdaptiveVisual, code-split) and the actions.
 * Both read the same objects, so a figure never differs between modes or from the full
 * report. Nothing here calculates a value.
 */
import { useSonarCompanion } from './SonarCompanionContext';
import { forMode } from '@/lib/sonar/companion/view';
import { relevantView } from '@/lib/sonar/companion/relevance';
import { wantsCatalysts } from '@/lib/sonar/catalysts/intent';
import { CompanionCatalystAnswer } from './CompanionCatalystAnswer';
import { PortfolioAnswer } from '@/components/sonar/portfolio/PortfolioAnswer';
import { availableActions } from '@/lib/sonar/companion/actions';
import { planPresentation } from '@/lib/sonar/presentation/planner';
import { SonarAdaptiveVisual } from '@/components/sonar/layout/SonarAdaptiveVisual';
import Link from 'next/link';
import { ThinkingLoader } from '@/components/ui/ThinkingLoader';
import { SonarMessageActions } from '@/components/sonar/message-actions/SonarMessageActions';
import { companionText } from '@/lib/sonar/message-actions';

export function SonarCompanionRenderer({ mode = 'compact' }) {
  const c = useSonarCompanion();
  const v = relevantView(forMode(c?.view, mode), c?.view?.question);
  if (!v) {
    const interrupted = c?.entries.find((e) => e.id === c.activeId && e.status === 'interrupted');
    if (interrupted)
      return (
        <p className="scc-muted">
          This run was still in progress when the page reloaded. It was not started again; if it
          finished, it is in{' '}
          <Link href="/sonar/history" className="scc-link">
            Research history
          </Link>
          .
        </p>
      );
    return c?.streaming ? (
      <div className="scc-loading">
        <LoadingStages stage={null} catalyst={wantsCatalysts(c?.view?.question)} />
        <p className="scc-muted">You can keep browsing; the answer will be here.</p>
      </div>
    ) : null;
  }
  const catalysts = v.catalysts?.status === 'ok' ? v.catalysts : null;
  const catalystQuestion = wantsCatalysts(v.question);
  const portfolio = v.portfolio || null;
  const actions = availableActions(v, c.ctx, {
    orgMember: c.orgMember,
    permissions: c.permissions,
  });
  const plan =
    mode === 'sidebar' && v.visuals.length
      ? planPresentation(v.visuals, { depth: 'standard' })
      : null;
  const running = v.status === 'running';
  /* Dec 6: the message actions bar. Versions are this scope's finished research answers to
     the same question, in the order they were asked; picking one opens it from memory. */
  const active = c.entries.find((e) => e.id === c.activeId) || null;
  const question = active?.question || v.question || '';
  const versionPool = c.entries
    .map((e, i) => ({ ...e, at: i }))
    .filter((e) => e.kind === 'research' && (e.status === 'done' || e.id === c.activeId));

  return (
    <article className="scc-answer" aria-busy={running} data-ui-message="">
      {v.error && v.status !== 'running' ? (
        <p className="scc-error" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> {v.error}
          {v.gated ? ' Your plan or today’s quota does not cover this run.' : ''}
        </p>
      ) : null}
      {running && !catalysts && !portfolio ? (
        <LoadingStages stage={v.stage} catalyst={catalystQuestion} />
      ) : null}
      {catalysts ? (
        <CompanionCatalystAnswer
          data={catalysts}
          onAsk={running ? null : c.ask}
          onOpenFull={c.goFull}
        />
      ) : null}
      {portfolio ? (
        <PortfolioAnswer
          p={portfolio}
          mode={mode}
          current={c.ctx?.portfolio || null}
          onAsk={running ? null : c.ask}
          onOpenFull={portfolio.status === 'ok' && v.runId ? c.goFull : null}
        />
      ) : null}
      {v.catalysts?.status === 'unavailable' && !running ? (
        <p className="scc-cat-note" role="status">
          Catalyst analysis unavailable: {v.catalysts.reason}
        </p>
      ) : null}
      {!catalysts && !portfolio && (v.headline || v.summary) ? (
        <div className="scc-desk">
          <p className="scc-eyebrow">
            {v.kind === 'council' ? 'Council records' : running ? 'Researching' : 'Desk summary'}
          </p>
          {v.headline ? <h3 className="scc-headline">{v.headline}</h3> : null}
          {v.summary ? <p className="scc-summary">{v.summary}</p> : null}
          {v.hypothetical ? <p className="scc-flag">Hypothetical, no trade executed.</p> : null}
          {v.qualification ? <p className="scc-muted">{v.qualification}</p> : null}
        </div>
      ) : null}
      {v.metrics.length ? (
        <dl className="scc-metrics">
          {v.metrics.map((m) => (
            <div key={m.id}>
              <dt>{m.label}</dt>
              <dd>{m.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {!catalysts && v.findings.length ? (
        <ol className="scc-findings" aria-label="Key findings">
          {v.findings.map((f) => (
            <li key={f.id || f.text}>{f.text}</li>
          ))}
        </ol>
      ) : null}
      {plan?.items.length ? (
        <div className="scc-visuals">
          {plan.items
            .filter((i) => i.componentId)
            .map((item) => (
              <SonarAdaptiveVisual key={item.id} item={item} />
            ))}
        </div>
      ) : null}
      {mode === 'sidebar' && v.limitations?.length ? (
        <ul className="scc-findings" aria-label="Limitations">
          {v.limitations.map((l) => (
            <li key={l.measure}>
              {l.measure}: {l.reason}
            </li>
          ))}
        </ul>
      ) : null}
      {!catalysts && v.suppressed > 0 && mode === 'sidebar' ? (
        <p className="scc-muted">
          {v.suppressed} card{v.suppressed === 1 ? '' : 's'} unrelated to this question{' '}
          {v.suppressed === 1 ? 'is' : 'are'} hidden here; Full Sonar shows the whole run.
        </p>
      ) : null}
      {!catalysts && !portfolio && v.citations.length ? (
        <details className="scc-cat-fold">
          <summary>
            View {v.citations.length} source{v.citations.length === 1 ? '' : 's'}
          </summary>
          <ul className="scc-cat-sources">
            {v.citations.map((s) => (
              <li key={s.id || s.title}>
                <span className="scc-cat-src-label">
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.title}
                    </a>
                  ) : (
                    s.title
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {v.more && mode === 'compact' ? (
        <button type="button" className="scc-link" onClick={() => c.setMode('sidebar')}>
          Show more in the sidebar
        </button>
      ) : null}
      {actions.length ? (
        <p className="scc-actions">
          {actions.map((a) =>
            a.key === 'open_full' && (catalysts || portfolio) ? null : a.key === 'open_full' ? (
              <button key={a.key} type="button" className="scc-link" onClick={c.goFull}>
                {a.label}
              </button>
            ) : a.key === 'open_history' ? (
              <Link key={a.key} href="/sonar/history" className="scc-link">
                {a.label}
              </Link>
            ) : a.key === 'open_company' ? (
              <Link
                key={a.key}
                href={`/company-research?ticker=${encodeURIComponent(c.ctx.entity.symbol)}`}
                className="scc-link"
              >
                {a.label}
              </Link>
            ) : a.key === 'open_council' ? (
              <Link key={a.key} href="/org-team-hub/sonar?tab=intelligence" className="scc-link">
                {a.label}
              </Link>
            ) : a.key === 'save_to_org' ? (
              <Link key={a.key} href={`/org-team-hub/sonar?tab=research`} className="scc-link">
                {a.label}
              </Link>
            ) : a.key === 'copy_citation' ? (
              <button
                key={a.key}
                type="button"
                className="scc-link"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(v.citations.map((s) => s.title).join('\n'))
                    .catch(() => {})
                }
              >
                {a.label}
              </button>
            ) : null,
          )}
        </p>
      ) : null}
      {running && c.streaming && v.kind !== 'council' ? (
        <button
          type="button"
          data-native-button
          className="ui-mac-stop"
          onClick={c.cancel}
          aria-label="Stop this research run"
        >
          <i className="bi bi-stop-fill" aria-hidden="true" /> Stop
        </button>
      ) : null}
      {!running && question ? (
        <SonarMessageActions
          key={c.activeId || question}
          question={question}
          entryId={c.activeId}
          text={companionText(v)}
          runId={v.kind === 'council' ? null : v.runId}
          entries={versionPool}
          onRegenerate={v.kind === 'research' ? c.regenerate : null}
          regenerating={c.streaming}
          onRated={c.rateSuggested}
          onShow={(e) => c.openEntry(e.id)}
        />
      ) : null}
    </article>
  );
}

/* The run's real stages, from the stream (engine stage events), not a timer: the loader is
   driven by `phase`, so its label only changes when the engine moves to the next stage. */
const STAGES = [
  ['understanding', 'Reading the question'],
  ['retrieving', 'Loading prices, filings and news'],
  ['verifying_evidence', 'Checking the evidence'],
  ['analyzing', 'Measuring the move and ranking events'],
  ['synthesizing', 'Writing the answer'],
];
function LoadingStages({ stage, catalyst }) {
  const at = Math.max(
    0,
    STAGES.findIndex(([k]) => k === stage),
  );
  const phases = STAGES.map(([, label], i) =>
    i === 1 && catalyst ? 'Loading closes, earnings, 8-Ks and news' : label,
  );
  return (
    <div className="scc-thinking">
      <ThinkingLoader phases={phases} phase={at} size="sm" />
    </div>
  );
}

export default SonarCompanionRenderer;

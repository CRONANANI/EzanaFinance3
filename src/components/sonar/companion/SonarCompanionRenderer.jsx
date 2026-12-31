'use client';

/**
 * SonarCompanionRenderer (Nov 28 2026): draws the active answer for the compact or the
 * sidebar mode from the one normalized view (lib/sonar/companion/view.js). The compact mode
 * and the sidebar draw the same dashboard (components/sonar/answer); the sidebar holds more of
 * each list. Both read the same objects, so a figure never differs between modes or from the full
 * report. Nothing here calculates a value.
 */
import { useSonarCompanion } from './SonarCompanionContext';
import { forMode } from '@/lib/sonar/companion/view';
import { relevantView } from '@/lib/sonar/companion/relevance';
import { wantsCatalysts } from '@/lib/sonar/catalysts/intent';
import { CompanionCatalystAnswer } from './CompanionCatalystAnswer';
import { PortfolioAnswer } from '@/components/sonar/portfolio/PortfolioAnswer';
import { availableActions } from '@/lib/sonar/companion/actions';
import { ResearchAnswer } from '@/components/sonar/answer/ResearchAnswer';
import { useSonarExperience } from './useSonarExperience';
import { useAuth } from '@/components/auth-context';
import Link from 'next/link';
import { ThinkingLoader } from '@/components/ui/ThinkingLoader';
import { SonarMessageActions } from '@/components/sonar/message-actions/SonarMessageActions';
import { companionText } from '@/lib/sonar/message-actions';

export function SonarCompanionRenderer({ mode = 'compact' }) {
  const c = useSonarCompanion();
  const { user } = useAuth();
  /* The reader's own Elo tier, already loaded for the suggested questions: how much opens at
     once, never what is true or which risks are shown. */
  const { level } = useSonarExperience(user?.id || null, Boolean(c?.view));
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
      {/* The price-move card answers "why did it move". Any other part of the question, and what
          the written research found, follow it. */}
      {catalysts && !running && (v.findings.length || v.objectives?.length > 1) ? (
        <ResearchAnswer key={`rest-${c.activeId}`} v={v} level={level} under />
      ) : null}
      {portfolio ? (
        <PortfolioAnswer
          key={`answer-${c.activeId}`}
          p={portfolio}
          mode={mode}
          current={c.ctx?.portfolio || null}
          level={level}
          onAsk={running ? null : c.ask}
          onOpenFull={portfolio.status === 'ok' && v.runId ? c.goFull : null}
        />
      ) : null}
      {v.catalysts?.status === 'unavailable' && !running ? (
        <p className="scc-cat-note" role="status">
          Catalyst analysis unavailable: {v.catalysts.reason}
        </p>
      ) : null}
      {!catalysts &&
      !portfolio &&
      (v.headline || v.summary || v.metrics.length || v.visuals.length || v.technical) ? (
        <ResearchAnswer
          key={`answer-${c.activeId}`}
          v={v}
          level={level}
          running={running}
          onAsk={running ? null : c.ask}
        />
      ) : null}
      {!catalysts && v.suppressed > 0 && mode === 'sidebar' ? (
        <p className="scc-muted">
          {v.suppressed} card{v.suppressed === 1 ? '' : 's'} unrelated to this question{' '}
          {v.suppressed === 1 ? 'is' : 'are'} hidden here; Full Sonar shows the whole run.
        </p>
      ) : null}
      {v.more && mode === 'compact' && !running ? (
        <button type="button" className="scc-link" onClick={() => c.setMode('sidebar')}>
          Show more in the sidebar
        </button>
      ) : null}
      {actions.length && !running ? (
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
  ['understanding', 'Understanding your question'],
  ['retrieving', 'Retrieving financial data'],
  ['verifying_evidence', 'Checking the evidence'],
  ['analyzing', 'Running the calculations'],
  ['specialists', 'Comparing the evidence'],
  ['synthesizing', 'Preparing the findings'],
  ['validating', 'Checking the findings'],
];
/* Later checks the engine names separately. Unknown to the list, they used to send the label
   back to the first stage. */
const SAME_STAGE = { auditing: 'validating', red_team: 'validating' };
const CATALYST_STAGE = {
  retrieving: 'Loading closes, earnings, 8-Ks and news',
  analyzing: 'Measuring the move and ranking events',
};
function LoadingStages({ stage, catalyst }) {
  const at = Math.max(
    0,
    STAGES.findIndex(([k]) => k === (SAME_STAGE[stage] || stage)),
  );
  const phases = STAGES.map(([k, label]) => (catalyst && CATALYST_STAGE[k]) || label);
  return (
    <div className="scc-thinking">
      <ThinkingLoader phases={phases} phase={at} size="sm" />
      {/* From the reading of the records on, the shape an answer opens with. No figure, no
          chart axis: whether there will be one is not known yet. */}
      {at > 0 ? (
        <span className="scc-shape" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      ) : null}
    </div>
  );
}

export default SonarCompanionRenderer;

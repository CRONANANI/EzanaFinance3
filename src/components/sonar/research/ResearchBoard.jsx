'use client';

/**
 * ResearchBoard (Nov 2026): a standard or deep research report laid out as one dashboard
 * ("Which countries produce the most crude oil?"), in place of the long single column:
 *
 *   sources belt (every resource the run used)
 *   1. Executive answer (headline, summary, bullets, deep research) | Top snapshot (top 5)
 *   2. KPI strip: the lead metric, confidence, what was ranked or screened, checks passed
 *   3. Key findings and evidence (findings, interpretation, supporting records)
 *                                  | Research team and confidence + Methodology and sources
 *   4. Key data visualizations: the planned charts (lib/sonar/insight/viz-plan.js), each with
 *      its takeaway; a ranking is one module with a chart and a table view, never two cards
 *   5. Methodology and limitations
 *   6. Evidence and sources (one chip per evidence category; opens the full evidence)
 *
 * The full evidence explorer, relationships and the methodology in full stay below, in a
 * disclosure the host renders (ResearchReport). Every row is packed edge to edge
 * (AnswerGrid), 12 columns wide, 6 at mid width, 1 on a phone (container queries).
 *
 * Sonar card rule: no outlines and no borders; cards are a panel surface with a soft shadow.
 * Tokens only, mono for numbers, Bootstrap Icons. Data: src/lib/sonar/research-board.js.
 */

import { useId, useMemo, useState } from 'react';
import { VisuallyHidden } from '@/components/ds';
import { EVIDENCE_CATEGORIES } from '@/lib/sonar/engine/domains';
import { AnswerGrid } from '@/components/sonar/AnswerGrid';
import { AnswerFigures } from '@/components/sonar/AnswerFigures';
import { KeyPoints } from '@/components/sonar/KeyPoints';
import {
  rankingOf,
  rankingRows,
  boardHeadline,
  boardSummary,
  boardBullets,
  boardKpis,
  informativeTiles,
  kpiQuartet,
  metricTone,
  methodologyLines,
  evidenceGroups,
  citedEvidence,
  researchResources,
  lineGeometry,
  fmtNum,
  fmtMetric,
  execMeta,
  boardFindings,
  contractCoverage,
  correlationKpis,
  correlationDeskReport,
  correlationEvidence,
  contractYearStates,
} from '@/lib/sonar/research-board';
import { placeRanking, dotMapGeometry, WORLD_COLS, WORLD_ROWS } from '@/lib/sonar/dot-map';
import { planPresentation } from '@/lib/sonar/presentation/planner';
import {
  SonarAdaptiveVisual,
  SonarUnavailableAnalyses,
} from '@/components/sonar/layout/SonarAdaptiveVisual';
import { SonarSelectionProvider } from '@/components/sonar/layout/SonarSelectionContext';
import { sendFeedback } from './useResearchStream';
import { SonarAnswerFrame } from '@/components/sonar/SonarAnswerFrame';
import { SonarDeskSummary, SonarRelatedQuestions } from '@/components/sonar/SonarDeskSummary';
import {
  CATEGORY_SOURCE_TYPE,
  SOURCE_BADGE,
  deskSourceRows,
  deskTakeaways,
  summaryParas,
} from '@/lib/sonar/desk-summary';
import { benchmarkFor } from '@/lib/sonar/market-context';
import { workspaceTools } from '@/components/sonar/SonarToolsRow';
import {
  relatedFromEvidence,
  runWorkspaceStep,
  runnableSteps,
  researchMenu,
  mergeRelated,
} from '@/components/sonar/workspace-rail-helpers';
import { SonarSaveActions } from '@/components/sonar/SonarSaveActions';
import { SonarFollowUp } from '@/components/sonar/SonarFollowUp';
import { nextSteps, followUpContext } from '@/lib/sonar/workspace';
import { controlsLabel } from '@/lib/sonar/research-controls';
import { useSonarPlan } from '@/components/sonar/useSonarPlan';
import { useSavedRelated } from '@/components/sonar/useSavedRelated';
import { deskFields, fitSnapshot } from '@/lib/sonar/saved';
import { snapshotFromState } from '@/lib/org-sonar/reports';
import { ValuationSnapshot } from '@/components/sonar/valuation/ValuationSnapshot';
import { ValuationSection } from '@/components/sonar/valuation/ValuationSection';
import { snapshotFromModel } from '@/lib/sonar/valuation/history';
import { exploreValuationAction } from '@/lib/sonar/ping-board';
import { anchorCells, canRender, sectionId } from '@/lib/sonar/answer-sections';
import { composeDashboard, validateDashboardSpec } from '@/lib/sonar/dashboard/compose';
import {
  bandsOf,
  inReadingOrder,
  pageRegions,
  regionId,
  regionsOf,
} from '@/lib/sonar/dashboard/skeleton';
import { componentHeight, componentSpan, findingsHeight } from '@/lib/sonar/dashboard/layout';
import { distinctLines } from '@/lib/sonar/presentation/emphasis';
import { LEADING_FIGURES, boardOrder, boardPanels } from '@/lib/sonar/presentation/board-panels';
import { AnswerComponent } from '@/components/sonar/answer/AnswerParts';
import { SonarCardBoundary } from '@/components/sonar/dashboard/SonarCardBoundary';
import { SonarCompositionInspector } from '@/components/sonar/dashboard/SonarCompositionInspector';
import { ValuationPartCard } from '@/components/sonar/dashboard/ValuationPartCard';
import { WorkbenchProvider } from '@/components/sonar/valuation/ModellingWorkbench';
import { valuationCandidates } from '@/lib/sonar/dashboard/valuation-parts';
import { technicalCandidate, validateTechnicalSection } from '@/lib/sonar/dashboard/technical';
import { suggestFollowUps, valuationFacts } from '@/lib/sonar/dashboard/followups';
import { plainMethod } from '@/lib/sonar/plain-method';
import { compositionCoverage, subNavFor, valuationGap } from '@/lib/sonar/dashboard/coverage';
import {
  screenKpis,
  screenFollowUps,
  screenDesk,
  screenSources,
} from '@/lib/sonar/dashboard/screen-charts';
import { withUnits } from '@/lib/sonar/dashboard/units';
import { fillStops, leadColor, toneIcon } from '@/lib/sonar/chart-system';
import {
  answerEvidence,
  compositionOwner,
  ownerOf,
  relevanceOf,
  visualDomain,
} from '@/lib/sonar/dashboard/ownership';
import { composeSuggestion, queryFamilies } from '@/lib/sonar/answer-contract';
import CorrelationDashboard from './CorrelationDashboard';
import SonarBubbleScatter from '@/components/sonar/charts/SonarBubbleScatter';
import ContractYearsChart from './ContractYearsChart';
import dynamic from 'next/dynamic';
import { Cites } from './Cites';
import { congressActivityCells } from './CongressActivityBoard';
import { isActivityPanel } from '@/lib/sonar/congress-activity-board';
import '@/components/sonar/sonar-tokens.css';
import '@/components/sonar/sonar-card-colors.css';
import './research-board.css';
import '../sonar-white.css';

/* Sonar 6.7 refinement: the price, volume and RSI chart loads only when a run carries a
   validated technical section and the composer selects it. */
const SonarMarketContext = dynamic(() => import('@/components/sonar/SonarMarketContext'), {
  ssr: false,
  loading: () => null,
});
const TechnicalCard = dynamic(() => import('@/components/sonar/dashboard/TechnicalCard'));
const PriceLevelsCard = dynamic(() => import('@/components/sonar/dashboard/PriceLevelsCard'));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateLabel = (x) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(x || ''));
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : String(x || '');
};

/* The reader sees what kind of claim each finding is (select.js findingKind). An
   interpretation is never labelled verified because its inputs were. */
const KIND_ICON = {
  observation: 'bi-check-circle-fill',
  calculated: 'bi-calculator',
  interpretation: 'bi-lightbulb',
  hypothesis: 'bi-question-circle',
  unavailable: 'bi-dash-circle',
};

/* Dec 1 2026 (Sonar card colour system): a card's role is carried by its header only, a 28px
   tinted icon tile and the eyebrow in the role ink (sonar-card-colors.css). Roles: answer
   (emerald), evidence (blue), method (slate), caveat (amber), explore (violet). */
const ROLE_ICON = {
  answer: 'bi-check2-circle',
  evidence: 'bi-database',
  method: 'bi-sliders',
  caveat: 'bi-exclamation-triangle',
  explore: 'bi-compass',
};
function Eyebrow({ id, icon, role = 'answer', children }) {
  return (
    <h2 id={id} className={`srb-eyebrow role-${role}`}>
      <span className="sonar-card__icon" aria-hidden="true">
        <i className={`bi ${icon || ROLE_ICON[role]}`} />
      </span>
      <span className="sonar-card__eyebrow">{children}</span>
    </h2>
  );
}

/* ── 1a. executive answer ─────────────────────────────────────────────── */

/* Nov 7: the answer itself is the card's title. Eyebrow and the deep research action on one
   line, the headline across the card, a meta line (data date, lead source, sources used),
   the summary, then the key points in two columns on a wide card. */
function Executive({
  report,
  run,
  rank,
  onCite,
  meta = [],
  depth,
  sources,
  actions = null,
  notices = [],
  /* Sonar 6.7 repair: a facts-first summary from the owning computation (screenDesk). Its
     headline, paragraphs and takeaways replace the model's, which cannot contradict it. */
  desk = null,
}) {
  const headline =
    desk?.headline || run?.headline || report?.headline || boardHeadline(report, rank);
  const summary = desk ? null : boardSummary(report, rank);
  const paras = desk ? desk.summary : summaryParas(run?.summary || report?.summary);
  /* An older run has no answeredAt: it was produced when it finished (start + duration). */
  const started = Date.parse(run?.researchMetadata?.startedAt || '');
  const answeredAt =
    run?.answeredAt ||
    (Number.isFinite(started) && Number.isFinite(run?.researchMetadata?.durationMs)
      ? new Date(started + run.researchMetadata.durationMs).toISOString()
      : null);
  return (
    <SonarDeskSummary
      mode={depth === 'deep' ? 'deep' : 'standard'}
      answeredAt={answeredAt}
      actions={actions}
      /* Nov 13: read from the run itself, never from the current selects. */
      meta={[
        controlsLabel(run?.controls),
        run?.attachmentName ? `Used your file: ${run.attachmentName}` : null,
      ].filter(Boolean)}
      notice={
        notices.length ? (
          <p className="srb-limits" role="status">
            <i className="bi bi-info-circle" aria-hidden="true" />
            <span>{notices.join(' ')}</span>
          </p>
        ) : null
      }
      subhead={
        meta.length || run?.followUpTo ? (
          <>
            {run?.followUpTo ? (
              <p className="srb-followup">Follow-up to: {run.followUpTo}</p>
            ) : null}
            {meta.length ? (
              <ul className="srb-exec-meta" aria-label="About this answer">
                {meta.map((m) => (
                  <li key={m.id}>
                    <i className={`bi ${m.icon}`} aria-hidden="true" />
                    {m.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null
      }
      headline={headline || null}
      question="Research answer"
      summary={paras.slice(0, 2)}
      more={paras.slice(2)}
      body={
        paras.length ? null : summary ? (
          <p className="srb-lede">
            {summary}{' '}
            {report?.executiveConclusion?.markers?.length ? (
              <Cites markers={report.executiveConclusion.markers} onCite={onCite} />
            ) : null}
          </p>
        ) : null
      }
      after={
        !desk && report?.conclusionLimits ? (
          <p className="srb-limits">
            <i className="bi bi-exclamation-circle" aria-hidden="true" />
            <span>
              <span className="srb-limits-label">Not established: </span>
              {report.conclusionLimits}
            </span>
          </p>
        ) : null
      }
      sources={deskSourceRows(sources, 8)}
      sourceCount={sources.length}
    />
  );
}

/* ── 1b. top snapshot ─────────────────────────────────────────────────── */

/* Nov 7: a country ranking's top five on a dotted world map, each ranked country lit in
   emerald (deeper for a higher rank) with its rank marker, and the five listed under it.
   A ranking that is not of countries keeps the bar list. */
function Snapshot({ rank }) {
  const id = useId();
  const rows = rankingRows(rank, 5);
  const placed = placeRanking(rows);
  const sub = (
    <p className="srb-sub">
      {rank.title}
      {rank.unit ? ` (${rank.unit})` : ''}
      {rank.period ? `, ${rank.period}` : ''}
    </p>
  );
  if (!placed.isCountries) {
    return (
      <section className="srb-card" aria-labelledby={id}>
        <Eyebrow id={id} icon="bi-list-ol">
          Top {rows.length} snapshot
        </Eyebrow>
        {sub}
        <ol className="srb-snap">
          {rows.map((r) => (
            <li key={r.label} className="srb-snap-row">
              <span className="srb-snap-rank" aria-hidden="true">
                #{r.rank}
              </span>
              <span className="srb-snap-body">
                <span className="srb-snap-name">
                  <VisuallyHidden>Rank {r.rank}: </VisuallyHidden>
                  {r.label}
                </span>
                <span className="srb-snap-bar" aria-hidden="true">
                  <span style={{ width: `${r.width}%` }} />
                </span>
              </span>
              <span className="srb-snap-val">{r.display}</span>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  return (
    <section className="srb-card srb-mapcard" aria-labelledby={id}>
      <Eyebrow id={id} icon="bi-globe-americas">
        Top {rows.length} snapshot
      </Eyebrow>
      {sub}
      <DotMap rows={placed.rows} label={`${rank.title}: top ${rows.length} on a world map`} />
      <ol className="srb-maplist">
        {placed.rows.map((r) => (
          <li key={r.label} className={`srb-maplist-row is-r${r.rank}`}>
            <span className="srb-maplist-rank" aria-hidden="true">
              {r.rank}
            </span>
            <span className="srb-maplist-name">
              <VisuallyHidden>Rank {r.rank}: </VisuallyHidden>
              {r.label}
            </span>
            <span className="srb-maplist-val">{r.display}</span>
            <span className="srb-maplist-share" aria-hidden="true">
              <span style={{ width: `${r.width}%` }} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function DotMap({ rows, label }) {
  const geo = useMemo(() => dotMapGeometry(rows), [rows]);
  const names = new Map(rows.map((r) => [r.iso3, r.label]));
  return (
    <div className="srb-map" role="img" aria-label={`${label}. The list below gives each value.`}>
      <svg
        viewBox={`0 0 ${WORLD_COLS} ${WORLD_ROWS}`}
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <path d={geo.base} className="srb-map-land" />
        {geo.ranked.map((g) => (
          <path key={g.iso3} d={g.d} className={`srb-map-hit is-r${g.rank}`} />
        ))}
        {geo.markers
          .filter((m) => m.moved)
          .map((m) => (
            <line key={m.iso3} x1={m.ax} y1={m.ay} x2={m.x} y2={m.y} className="srb-map-leader" />
          ))}
      </svg>
      {geo.markers.map((m) => (
        <span
          key={m.iso3}
          className={`srb-map-pin is-r${m.rank}`}
          style={{
            left: `${(m.x / WORLD_COLS) * 100}%`,
            top: `${(m.y / WORLD_ROWS) * 100}%`,
          }}
          title={names.get(m.iso3) || m.iso3}
          aria-hidden="true"
        >
          {m.rank}
        </span>
      ))}
    </div>
  );
}

/* ── 2. KPI strip ─────────────────────────────────────────────────────── */

/* Dec 31 2026: the app's own summary metrics (components/ds), under the answer. Only figures that
   bear on the question come here (informativeTiles): the confidence class, the checks and "one
   company screened" are about the run, and stand with the method. */
function Kpis({ tiles }) {
  return <AnswerFigures tiles={tiles.map((t) => ({ ...t, tone: metricTone(t) }))} />;
}

/* ── 3a. key findings and evidence ────────────────────────────────────── */

function FindingFlags({ f, runId }) {
  const [sent, setSent] = useState(null);
  const flag = async (kind) =>
    setSent((await sendFeedback({ runId, findingId: f.id, kind })) ? kind : 'failed');
  if (sent)
    return (
      <p className="srb-flags srb-muted" role="status">
        {sent === 'failed' ? 'Not sent. Try again.' : 'Thanks. We review every report.'}
      </p>
    );
  return (
    <details className="srb-flags">
      <summary>Report a problem</summary>
      <button type="button" className="srb-textbtn" onClick={() => flag('incorrect_finding')}>
        Incorrect
      </button>
      <button type="button" className="srb-textbtn" onClick={() => flag('incorrect_calculation')}>
        Calculation wrong
      </button>
      <button type="button" className="srb-textbtn" onClick={() => flag('outdated_evidence')}>
        Outdated
      </button>
    </details>
  );
}

/** The records the written answer cites, once each, in the order it cites them. */
function citedRecords(report, evidence, rank) {
  const out = new Map();
  for (const f of [
    report?.executiveConclusion,
    ...boardFindings(report, rank),
    ...(report?.analysis || []).filter((a) => a?.text),
  ].filter(Boolean))
    for (const e of citedEvidence(f, evidence)) if (!out.has(e.marker)) out.set(e.marker, e);
  return [...out.values()];
}

function Findings({ report, runId, onCite, title = 'Key findings', rank = null }) {
  const id = useId();
  const findings = boardFindings(report, rank);
  const interp = (report?.analysis || []).filter((a) => a?.text);
  if (!findings.length && !interp.length) return null;
  return (
    <section className="srb-card" aria-labelledby={id}>
      <Eyebrow id={id} icon="bi-lightbulb">
        {title}
      </Eyebrow>
      {/* A finding is a headline and what explains it, on the page itself. */}
      <div className="srb-findings">
        {findings.map((f) => (
          <article key={f.id} className="srb-finding">
            <h3 className="srb-finding-title">{f.title}</h3>
            <p className="srb-finding-text">
              {f.explanation} <Cites markers={f.markers} onCite={onCite} />
            </p>
            {f.comparison ? <p className="srb-finding-calc">{f.comparison}</p> : null}
            {f.implication || f.caveat ? (
              <dl className="srb-finding-notes">
                {f.implication ? (
                  <div>
                    <dt>Why it matters</dt>
                    <dd>{f.implication}</dd>
                  </div>
                ) : null}
                {f.caveat ? (
                  <div>
                    <dt>Qualification</dt>
                    <dd>{f.caveat}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            <footer className="srb-finding-foot">
              <span className={`srb-status is-${f.kind.id}`}>
                <i className={`bi ${KIND_ICON[f.kind.id]}`} aria-hidden="true" />
                {f.kind.label}
                {f.validation?.action === 'downgraded' ? ', qualified' : ''}
              </span>
              <FindingFlags f={f} runId={runId} />
            </footer>
          </article>
        ))}
      </div>
      {interp.map((a) => (
        <p key={a.id} className="srb-interp">
          <span className="srb-tag is-interp">Interpretation</span> {a.text}{' '}
          <Cites markers={a.markers} onCite={onCite} />
        </p>
      ))}
    </section>
  );
}

/* ── 3b. team, confidence and methodology ─────────────────────────────── */

function Team({ people }) {
  const id = useId();
  return (
    <section className="srb-card" aria-labelledby={id}>
      <Eyebrow id={id} role="method" icon="bi-people">
        Research team
      </Eyebrow>
      <ul className="srb-team">
        {people.map((p) => (
          <li key={p.id} className="srb-person">
            <span className="srb-person-title">{p.title}</span>
            <span className="srb-person-role">
              {p.role === 'lead' ? 'Lead analyst' : 'Supporting analyst'}
            </span>
            {p.status === 'missing' ? (
              <span className="srb-person-note">
                Did not report in time; the answer was written without this view.
              </span>
            ) : p.conclusion ? (
              <span className="srb-person-note">{p.conclusion}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── 4. charts ────────────────────────────────────────────────────────── */

function LineChart({ vis, takeaway = null }) {
  const gid = useId().replace(/:/g, '');
  const g = lineGeometry(vis.series);
  if (!g) return null;
  /* Nov 30 2026 (homepage design system, chart-system.js): the lead line is emerald, negative
     when the window is down, over a gradient that fades from 0.25 to 0 of its own colour. */
  /* A price that fell is bad news; a yield, a rate, an index or a share count that fell is not. */
  const judged = /\b(price|return|performance|close)\b/i.test(
    `${vis.title || ''} ${vis.metric || ''}`,
  );
  const tone = judged && g.changePct != null && g.changePct < 0 ? 'down' : 'up';
  /* A rate moves by points: 4.12% to 3.66% is down 0.46 points, not 11%. */
  const inPoints = /percent|%/i.test(vis.unit || '') && !judged;
  const span = Math.abs((g.ticks.at(-1)?.value ?? 0) - (g.ticks[0]?.value ?? 0));
  const tickDecimals = span > 0 && span / Math.max(1, g.ticks.length - 1) < 1 ? 2 : 0;
  const stroke = leadColor(tone);
  const desc = `${vis.title}, ${dateLabel(g.from)} to ${dateLabel(g.to)}: from ${fmtNum(g.first, { decimals: 2 })} to ${fmtNum(g.last, { decimals: 2 })}, low ${fmtNum(g.low, { decimals: 2 })}, high ${fmtNum(g.high, { decimals: 2 })}.`;
  const up = g.changePct != null && g.changePct >= 0;
  return (
    <figure className="srb-card srb-chart">
      <div className="srb-chart-head">
        <figcaption className="srb-chart-title">
          {vis.title}
          <span className="srb-chart-sub">
            {[vis.unit, plainMethod(vis.method || '')].filter(Boolean).join(', ')}
          </span>
        </figcaption>
        {g.changePct != null ? (
          <span className="srb-chart-delta">
            <span className={`srb-chip ${judged ? (up ? 'is-up' : 'is-down') : ''}`}>
              <i className={`bi ${toneIcon(up ? 'up' : 'down')}`} aria-hidden="true" />
              {up ? '+' : '−'}
              {inPoints
                ? `${fmtNum(Math.abs(g.last - g.first), { decimals: 2 })} points`
                : `${fmtNum(Math.abs(g.changePct))}%`}
            </span>
            <span className="srb-mono srb-muted">
              {fmtNum(g.first, { decimals: 2, compact: true })} to{' '}
              {fmtNum(g.last, { decimals: 2, compact: true })}
            </span>
          </span>
        ) : null}
      </div>
      <div className="srb-plot" role="img" aria-label={desc}>
        <div className="srb-plot-y" aria-hidden="true">
          {g.ticks.map((t) => (
            <span key={t.value} style={{ top: `${t.y}%` }}>
              {fmtNum(t.value, { decimals: tickDecimals, compact: true })}
            </span>
          ))}
        </div>
        <svg
          className="srb-plot-svg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {g.ticks.map((t) => (
            <line
              key={t.value}
              x1="0"
              x2="100"
              y1={t.y}
              y2={t.y}
              className="srb-gridline"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <defs>
            <linearGradient id={`srbFill${gid}`} x1="0" y1="0" x2="0" y2="1">
              {fillStops(stroke).map((st) => (
                <stop
                  key={st.offset}
                  offset={st.offset}
                  stopColor={st.color}
                  stopOpacity={st.opacity}
                />
              ))}
            </linearGradient>
          </defs>
          <path d={g.area} className="srb-area" style={{ fill: `url(#srbFill${gid})` }} />
          <path
            d={g.line}
            className="srb-linepath"
            style={{ stroke }}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="srb-plot-x" aria-hidden="true">
          {g.xLabels.map((l) => (
            <span key={l.x} style={{ left: `${l.x}%` }}>
              {dateLabel(l.label)}
            </span>
          ))}
        </div>
      </div>
      {takeaway ? <p className="srb-takeaway">{takeaway}</p> : null}
      <p className="srb-cap">
        {[
          vis.source ? `Source: ${vis.source}.` : null,
          `Period: ${
            vis.period?.label ||
            [vis.period?.from, vis.period?.to].filter(Boolean).join(' to ') ||
            `${dateLabel(g.from)} to ${dateLabel(g.to)}`
          }.`,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
    </figure>
  );
}

/* A ranking is drawn once: the bars and, in the same module, the exact figures as a table
   (value and share of the listed). The reader switches views; no second card repeats it. */
/* Points of a generic scatter or bubble visualization: { x, y, z?, label }, from `points`
   (or `series`), with `size`/`value` read as the bubble value. Points missing x or y are
   left out (never drawn at zero). */
function scatterPoints(vis) {
  const raw = Array.isArray(vis?.points)
    ? vis.points
    : Array.isArray(vis?.series)
      ? vis.series
      : [];
  return raw
    .map((p, i) => ({
      key: p.key ?? p.ticker ?? p.label ?? p.name ?? i,
      label: String(p.label ?? p.ticker ?? p.name ?? ''),
      x: Number(p.x),
      y: Number(p.y),
      z: p.z ?? p.size ?? null,
      tone: p.tone || (p.match === false ? 'muted' : 'match'),
    }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

/* An axis or tooltip value in its declared unit: fractions ('pct', 'ratio', 'share of
   revenue') as percent, 'percent' as is, USD scaled, anything else compact. */
function scatterValue(v, unit) {
  const u = String(unit || '').toLowerCase();
  if (u === 'pct' || u === 'fraction' || u === 'ratio' || u === 'share of revenue')
    return fmtMetric({ value: v, unit: 'ratio' });
  if (u === 'percent') return fmtMetric({ value: v, unit: 'percent' });
  if (u === 'usd') return fmtMetric({ value: v, unit: 'USD' });
  return fmtNum(v, { compact: true });
}

function ScatterModule({ vis, takeaway = null }) {
  const pts = scatterPoints(vis);
  const axis = (a) => (typeof a === 'string' ? { label: a } : a || {});
  const xa = axis(vis.x ?? vis.xAxis);
  const ya = axis(vis.y ?? vis.yAxis);
  const fmtAxis = (a) => (v) => scatterValue(v, a.unit);
  const zLabel = pts.some((p) => p.z > 0) ? vis.sizeLabel || vis.zLabel || 'Size' : null;
  return (
    <figure className="srb-card srb-chart">
      <div className="srb-chart-head">
        <figcaption className="srb-chart-title">{vis.title}</figcaption>
      </div>
      <SonarBubbleScatter
        points={pts.map((p) => ({
          ...p,
          title: `${p.label}: ${scatterValue(p.x, xa.unit)}, ${scatterValue(p.y, ya.unit)}`,
        }))}
        xLabel={xa.label || 'x'}
        yLabel={ya.label || 'y'}
        zLabel={zLabel}
        xFormat={fmtAxis(xa)}
        yFormat={fmtAxis(ya)}
        xThreshold={vis.xThreshold ?? null}
        yThreshold={vis.yThreshold ?? null}
        zoneLabel={vis.zoneLabel || null}
      />
      {takeaway ? <p className="srb-takeaway">{takeaway}</p> : null}
      {vis.source ? (
        <p className="srb-chart-source srb-mono srb-muted">Source: {vis.source}</p>
      ) : null}
    </figure>
  );
}

function RankingModule({ vis, takeaway = null }) {
  const id = useId();
  const [view, setView] = useState('chart');
  const rank = rankingOf([vis]);
  if (!rank) return null;
  /* Nov 30 2026: money and shares read as the homepage figures ($812.0M, 44.6%), never as a
     raw 812,000,000. Other units keep the grouped figure. */
  const unitOf = /usd|dollar/i.test(rank.unit || vis.unit || '')
    ? 'USD'
    : /^(ratio|share of revenue|percent)$/i.test(rank.unit || vis.unit || '')
      ? String(rank.unit || vis.unit).toLowerCase()
      : null;
  const rows = rankingRows(rank, 10).map((r) =>
    unitOf ? { ...r, display: fmtMetric({ value: r.value, unit: unitOf }) } : r,
  );
  return (
    <figure className="srb-card srb-chart" aria-labelledby={id}>
      <div className="srb-chart-head">
        <figcaption id={id} className="srb-chart-title">
          {rank.title}
          <span className="srb-chart-sub">
            {[rank.unit, rank.period].filter(Boolean).join(', ')}
          </span>
        </figcaption>
        <div className="srb-views" role="group" aria-label="Show as">
          {['chart', 'table'].map((v) => (
            <button
              key={v}
              type="button"
              className={`srb-view${view === v ? ' is-on' : ''}`}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              <i
                className={`bi ${v === 'chart' ? 'bi-bar-chart-line' : 'bi-table'}`}
                aria-hidden="true"
              />
              {v === 'chart' ? 'Chart' : 'Table'}
            </button>
          ))}
        </div>
      </div>
      {view === 'chart' ? (
        <ol className="srb-bars">
          {rows.map((r) => (
            <li key={r.label} className="srb-bars-row">
              <span className="srb-bars-name">{r.label}</span>
              <span className="srb-bars-track" aria-hidden="true">
                <span style={{ width: `${r.width}%` }} />
              </span>
              <span className="srb-bars-val">{r.display}</span>
            </li>
          ))}
        </ol>
      ) : (
        <div
          className="srb-tablewrap"
          role="region"
          aria-label={`${rank.title}, table`}
          tabIndex={0}
        >
          <table className="srb-table">
            <caption className="srb-sr">
              {rank.title}: the top {rows.length}, each value and its share of the {rows.length}{' '}
              listed
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Name</th>
                <th scope="col" className="is-num">
                  Value
                </th>
                <th scope="col" className="is-num">
                  Share (top {rows.length})
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="srb-mono">{r.rank}</td>
                  <th scope="row">
                    {r.label}
                    {r.note && r.note !== rank.rows[0].note ? (
                      <span className="srb-muted"> ({r.note})</span>
                    ) : null}
                  </th>
                  <td className="is-num">{r.display}</td>
                  <td className="is-num">{fmtNum(r.share, { fixed: true })}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {takeaway ? <p className="srb-takeaway">{takeaway}</p> : null}
      <p className="srb-cap">
        {[
          vis.source ? `Source: ${vis.source}.` : null,
          vis.method ? `Method: ${plainMethod(vis.method)}.` : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
    </figure>
  );
}

/* Sonar 6.7: one planned chart as its own node, so the dashboard composer can place each
   chart in its own bento cell. Same renderers as Charts. */
function chartNode(item, { Fallback = null, onAsk = null, now = null } = {}) {
  const { vis: v, spec } = item;
  const takeaway = spec?.takeaway || null;
  /* A fiscal-year history of federal contract obligations draws each year's record state
     (recorded, recorded zero, no record, in progress, outside coverage) in the chart. */
  const years = contractYearStates(v, { now: now || new Date() });
  if (years) return <ContractYearsChart title={v.title} states={years} takeaway={takeaway} />;
  /* Nov 30 2026: any scatter or bubble visualization draws with SonarBubbleScatter, the Echo
     bubble field's design (the benchmark for every Sonar scatter). */
  if ((v.type === 'scatter' || v.type === 'bubble') && scatterPoints(v).length >= 2)
    return <ScatterModule vis={v} takeaway={takeaway} />;
  if (item.componentId) return <SonarAdaptiveVisual item={item} onAsk={onAsk} />;
  if (v.type === 'line') return <LineChart vis={v} takeaway={takeaway} />;
  if (v.type === 'bars' || v.type === 'leaderboard')
    return <RankingModule vis={v} takeaway={takeaway} />;
  return Fallback ? (
    <div className="srb-card srb-chart">
      <Fallback vis={v} />
    </div>
  ) : null;
}

/* Sonar 6.7: board cell id -> dashboard card type (lib/sonar/dashboard/cards.js). */
const CARD_TYPE_OF = {
  exec: 'desk_summary',
  lead: 'lead',
  composition: 'composition_result',
  correlation: 'composition_result',
  snapshot: 'ranking_snapshot',
  vsnapshot: 'valuation_snapshot',
  kpis: 'kpi_strip',
  findings: 'findings',
  team: 'research_team',
  valuation: 'valuation_model',
  unavailable: 'unavailable',
  'valuation-gap': 'valuation_gap',
  limits: 'methodology',
  strip: 'sources',
  gaps: 'gaps',
};

/** The earlier layout in the same order of parts, for an answer the composer did not lay out. */
function withRegions(cells) {
  const of = regionsOf(cells);
  return inReadingOrder(cells).map((c) => ({ ...c, region: of.get(c.id) }));
}

/* The planned charts (viz-plan.js): each says what it shows, none repeats another. */
function Charts({ items: planned, unavailable = [], Fallback, onAsk = null }) {
  const id = useId();
  const items = planned
    .map((item) => {
      const { id: key, vis: v, spec } = item;
      const takeaway = spec?.takeaway || null;
      /* Nov 28: a result the component registry matched (presentation/planner.js) draws with
         its library component; the board's mature line chart and ranking module keep theirs. */
      if (item.componentId)
        return {
          id: key,
          wide: (item.span?.wide || 0) >= 12,
          node: <SonarAdaptiveVisual item={item} onAsk={onAsk} />,
        };
      if (v.type === 'line') return { id: key, node: <LineChart vis={v} takeaway={takeaway} /> };
      if (v.type === 'bars' || v.type === 'leaderboard')
        return { id: key, node: <RankingModule vis={v} takeaway={takeaway} /> };
      return Fallback
        ? {
            id: key,
            node: (
              <div className="srb-card srb-chart">
                <Fallback vis={v} />
              </div>
            ),
          }
        : null;
    })
    .filter(Boolean);
  if (!items.length && !unavailable.length) return null;
  return (
    <section id="srr-charts-h" className="srb-section" aria-labelledby={id}>
      <Eyebrow id={id} icon="bi-bar-chart">
        Key data visualizations
      </Eyebrow>
      {items.length ? (
        <div
          className={`srb-charts${items.length % 2 ? ' is-odd' : ''}`}
          style={{ '--srb-charts': Math.min(items.length, 2) }}
        >
          {items.map((c) => (
            <div
              key={c.id}
              className="srb-chart-cell"
              style={c.wide ? { gridColumn: '1 / -1' } : undefined}
            >
              {c.node}
            </div>
          ))}
        </div>
      ) : null}
      <SonarUnavailableAnalyses items={unavailable} />
    </section>
  );
}

/* ── 5b. methodology and limitations ──────────────────────────────────── */

function Limits({ lines, limitations, confidence = null, audit = null }) {
  const id = useId();
  const total = Number(audit?.total) || audit?.checks?.length || 0;
  const failed = (audit?.checks || []).filter((c) => !c.pass).map((c) => c.label || c.id);
  if (!lines.length && !limitations.length) return null;
  return (
    <section className="srb-card" aria-labelledby={id}>
      <Eyebrow id={id} role="method">
        Methodology and limitations
      </Eyebrow>
      <dl className="srb-lines">
        {lines
          .filter((l) => l.id !== 'caveat')
          .map((l) => (
            <div key={l.id} className="srb-line">
              <dt>
                <i className={`bi ${l.icon}`} aria-hidden="true" />
                {l.label}
              </dt>
              <dd>{l.text}</dd>
            </div>
          ))}
        {confidence ? (
          <div className="srb-line">
            <dt>
              <i className="bi bi-shield-check" aria-hidden="true" />
              Confidence
            </dt>
            <dd>
              {`${String(confidence)[0].toUpperCase()}${String(confidence).slice(1)}, as the research rated its own evidence`}
            </dd>
          </div>
        ) : null}
        {total ? (
          <div className="srb-line">
            <dt>
              <i className="bi bi-clipboard-check" aria-hidden="true" />
              Checks
            </dt>
            <dd>
              {`${total - failed.length} of ${total} passed${failed.length ? `. Not passed: ${failed.join(', ')}` : ''}`}
            </dd>
          </div>
        ) : null}
        {limitations.length ? (
          <div className="srb-line">
            <dt>
              <i className="bi bi-exclamation-triangle" aria-hidden="true" />
              Data gaps
            </dt>
            <dd>
              <ul className="srb-gaps">
                {limitations.slice(0, 4).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}

/* ── 6. evidence and sources strip ────────────────────────────────────── */

/* Dec 1 2026: each evidence kind carries its source-type badge (E Ezana datasets, S filings,
   R supporting research; lib/sonar/desk-summary CATEGORY_SOURCE_TYPE). */

/* Nov 30 2026: the strip states what each number counts. Sources are the distinct datasets
   and publishers the answer used (the registry the Desk Summary lists and counts); records
   are the retrieved evidence items behind them, grouped by kind; citations are the records
   the written answer points to. The pills count records, and say so. */
function SourcesStrip({ groups, onPick, sourceCount = 0, cited = 0, rows = [], onCite = null }) {
  const id = useId();
  if (!groups.length) return null;
  const records = groups.reduce((n, g) => n + (g.count || 0), 0);
  return (
    <section className="srb-card srb-strip" aria-labelledby={id}>
      <Eyebrow id={id} role="evidence">
        Evidence and sources
      </Eyebrow>
      <p className="srb-strip-counts">
        <span>
          <b className="srb-mono">{sourceCount}</b> {sourceCount === 1 ? 'source' : 'sources'}
        </span>
        <span>
          <b className="srb-mono">{records}</b> evidence {records === 1 ? 'record' : 'records'}
        </span>
        {cited ? (
          <span>
            <b className="srb-mono">{cited}</b> cited in the answer
          </span>
        ) : null}
      </p>
      <ul className="srb-strip-list" aria-label="Evidence records by kind">
        {groups.map((g) => (
          <li key={g.id}>
            <button type="button" className="srb-pill" onClick={() => onPick?.(g.id)}>
              <span
                className={`source-badge source-badge--${CATEGORY_SOURCE_TYPE[g.id] || 'ezana'}`}
                aria-hidden="true"
              >
                {SOURCE_BADGE[CATEGORY_SOURCE_TYPE[g.id] || 'ezana']}
              </span>
              {g.label}
              <span className="srb-mono srb-muted">
                {g.count}
                <span className="srb-sr"> {g.count === 1 ? 'record' : 'records'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {/* What the answer rests on, apart from everything that was retrieved. A citation opens the list on its row
          (evs-<marker>); nothing else on the page repeats it. */}
      {rows.length ? (
        <details className="srb-cited" id="srb-cited">
          <summary>Records cited in the answer ({rows.length})</summary>
          <ul className="srb-cited-list">
            {rows.map((e) => (
              <li key={e.marker} id={`evs-${e.marker}`} tabIndex={-1}>
                <button type="button" className="srb-cited-row" onClick={() => onCite?.(e.marker)}>
                  <span className="srb-support-marker">{e.marker}</span>
                  <span className="srb-cited-title">{e.title}</span>
                  <span className="srb-cited-text">{e.text}</span>
                  <VisuallyHidden>Open record {e.marker} in the full evidence</VisuallyHidden>
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

/* ── data gaps (free answers) ─────────────────────────────────────────── */

function Gaps({ limitations }) {
  const id = useId();
  return (
    <section className="srb-card srb-gapsrow" aria-labelledby={id}>
      <Eyebrow id={id} role="caveat" icon="bi-exclamation-triangle">
        Data gaps
      </Eyebrow>
      <ul className="srb-gaps">
        {limitations.slice(0, 3).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </section>
  );
}

/* ── the board ────────────────────────────────────────────────────────── */

/**
 * state       the research stream state (plan, run, report, analysis)
 * team        selectTeam(state)
 * limitations the merged limitations list the report already builds
 * sourceLabels SOURCE_LABELS from ResearchReport
 * onCite      opens the full evidence and moves focus to a record
 * onPickCategory  opens the full evidence on one category
 * deepAction  the host's inline deep research action (standard research only)
 * ChartFallback   ResearchChart, for chart types the board does not draw itself
 */
export default function ResearchBoard({
  state,
  team,
  limitations = [],
  sourceLabels = {},
  onCite,
  onPickCategory,
  deepAction = null,
  ChartFallback = null,
  /* Nov 6: the side navigation's access (sectionAccess), its deep research action, and the
     deep blocks the host renders under the board when unlocked ([{ key, node }]). */
  access = null,
  onDeep = null,
  deepBlocks = [],
  /* Nov 7: Back and the ping bar, at the top of the sections column (the run passes them). */
  navTop = null,
  /* Nov 13: Next steps run new questions through the run's own ping bar handler; the deep
     research cost and quota line goes to the left rail's card. */
  onRun = null,
  deepNote = null,
  /* Nov 13: the workspace's query bar (the run's ping bar), for the top of the centre column. */
  queryBar = null,
  /* Nov 27 2026: content that leads the answer (a composed analysis such as the
     institutional ownership ranking, the memory note). It sits inside the frame, beside the
     contents menu, instead of above the whole frame where it pushed the menu down. */
  lead = null,
  /* Nov 28: a composed analysis (Research Composer, institutional ownership ranking). It is
     the direct composite result, so it sits right under the Desk Summary, never above it. */
  composition = null,
  /* Nov 13: Save, Share and More (a live run only; a saved or org copy passes false). */
  saveable = false,
  /* Nov 13: the follow-up composer under the board, and the session thread's restore. */
  onAskFollowUp = null,
  onRestore = null,
  /* Dec 6: the message actions bar (ResearchReport builds it), the answer's last row. */
  messageActions = null,
  /* Nov 29 repair: an investment memo's own body (financial statements, ranked risks, the
     analysis by angle) as supporting detail under the dashboard. `supportingRisks` are the
     high-priority risks that stay visible above the disclosure. */
  supporting = null,
  supportingTitle = 'Supporting analysis',
  supportingRisks = [],
  supportingOpen = false,
}) {
  const unlocked = Boolean(access?.unlocked);
  const sonarPlan = useSonarPlan();
  const signedIn = !sonarPlan.isGuest;
  const report = state.report;
  const run = state.run;
  const runId = run?.runId || state.plan?.runId;
  /* Sonar 6.7 repair (Nov 30 2026): one analytical owner per answer (ownership.js). A
     computed screen or ownership ranking owns the board: retrieval unrelated to it is not
     evidence for this answer, so it is not listed, counted or drawn. One evidence registry
     (the filtered list) feeds the Desk Summary count, its source list, the Evidence and
     sources panel and the methodology. No owner: everything the run retrieved, as before. */
  /* Sonar 6.7 final (benchmark 02): a computed return correlation owns a co-movement
     answer when no composed analysis does (correlation-panel.js). */
  const corrSection = state.panels?.correlation || null;
  const corrOk = Boolean(
    corrSection && !corrSection.unavailable && corrSection.tickers?.length >= 2,
  );
  const owner = compositionOwner(state.composition) || (corrOk ? ownerOf('correlation') : null);
  const screenA = (state.composition?.analyses || []).find(
    (a) => a?.capability === 'financial-screen' && a.status === 'done' && a.screenDetail,
  );
  const corrDesk =
    owner?.family === 'correlation'
      ? correlationDeskReport(corrSection, { modelSummary: run?.summary || '' })
      : null;
  const desk =
    owner?.providesSummary && screenA
      ? screenDesk(screenA.screenDetail)
      : corrDesk
        ? { headline: corrDesk.headline, summary: corrDesk.paras, takeaways: corrDesk.takeaways }
        : null;
  /* A computed correlation's price data and method are evidence like any retrieved record. */
  const evidence = [
    ...(corrOk ? correlationEvidence(corrSection) : []),
    ...answerEvidence(run?.evidence || [], owner),
  ];
  const metrics = state.analysis?.metrics || [];
  /* Sonar 6.7 repair: every chart carries its unit and format (units.js). */
  const vis = withUnits(state.analysis?.visualizations || []);
  /* Sonar 6.7 final: a government-contracts answer leads with what the warehouse covers;
     missing fiscal years are stated as missing, never zero. */
  const govCoverage = queryFamilies(
    run?.researchQuestion || state.plan?.spec?.question || '',
  ).includes('government')
    ? contractCoverage(vis)?.text || null
    : null;
  const rank = rankingOf(vis);
  /* Nov 2026: the charts are planned (what each answers, no two alike); the plan reads the
     run's intent and the key findings, so a saved or cached run plans the same way. */
  /* Nov 28: the presentation planner extends the visualization plan: the same dedupe, caps
     and ordering, then each result is matched to an approved registry component, checked for
     data sufficiency and ordered by the report family's template. */
  const vizPlan = planPresentation(vis, {
    intent: state.analysis?.intent || run?.intent || null,
    findings: report?.keyFindings || [],
    depth: state.plan?.spec?.depth || 'standard',
    spec: state.plan?.spec || null,
    composition: Boolean(state.composition),
  });
  const kpis = boardKpis({
    metrics,
    run,
    plan: state.plan,
    team,
    rank,
    intent: state.analysis?.intent || run?.intent || null,
  });
  /* Nov 29 2026: the technical panel's own limits (bars unavailable, a stale last session)
     are stated with the answer's limitations, never dropped. */
  const techPanel = state.panels?.technical || run?.technical || null;
  const techNotes = [techPanel?.unavailable ? techPanel.reason : null, techPanel?.staleNote || null]
    .filter(Boolean)
    .filter((n) => !limitations.includes(n));
  const boardLimits = distinctLines([...techNotes, ...limitations], [], (l) =>
    typeof l === 'string' ? l : l?.text || l?.reason || '',
  );
  const lines = methodologyLines({ rank, metrics, run, limitations: boardLimits, sourceLabels });
  const groups = evidenceGroups(evidence, EVIDENCE_CATEGORIES);
  /* Records the written answer cites: key findings' evidence and the summary's markers. */
  const citedCount = (() => {
    const ids = new Set();
    for (const f of report?.keyFindings || []) for (const e of f?.evidenceIds || []) ids.add(e);
    const markers = new Set(report?.executiveConclusion?.markers || []);
    for (const e of evidence) if (e?.marker && markers.has(e.marker)) ids.add(e.id);
    return evidence.filter((e) => ids.has(e.id)).length;
  })();
  const scopedState = owner
    ? {
        ...state,
        run: state.run ? { ...state.run, evidence } : state.run,
        analysis: state.analysis
          ? {
              ...state.analysis,
              visualizations: vis.filter(
                (v) => relevanceOf(visualDomain(v), owner) !== 'unrelated',
              ),
            }
          : state.analysis,
      }
    : state;
  /* Nov 13: every resource the run used, for the Desk Summary's true sources count. */
  /* A screen's own datasets lead the registry (SEC XBRL for the margin, SEC Form 13F for the
     breadth), and generic 13F entries the retrieval also listed are not repeated. */
  const ownSources = screenA ? screenSources(screenA.screenDetail) : [];
  const withOwn = (list) =>
    ownSources.length
      ? [
          ...ownSources,
          ...list.filter(
            (r) =>
              !(
                ownSources.some((o) => /13F/.test(o.label)) && /13F/i.test(`${r.label} ${r.sub}`)
              ) &&
              /* the screen itself is the computation, not a source of it */
              !/research[_ ]composer/i.test(String(r.label)),
          ),
        ]
      : list;
  const allResources = withOwn(researchResources(scopedState, { sourceLabels, max: Infinity }));
  /* The meta line names the lead source only when the ranking is part of the answer. */
  const metaRank =
    owner && rank && relevanceOf(visualDomain(rank), owner) !== 'direct' ? null : rank;
  /* The count beside the answer is the registry's own count (allResources), the same list the
     Desk Summary and the Evidence and sources panel show. */
  const meta = execMeta({ rank: metaRank, resources: allResources, evidence });
  /* Nov 7: a congressional activity run ("How has disclosed congressional trading changed?")
     carries Ezana's computed counts as a panel. Its board leads with them (executive answer,
     takeaways, KPI strip, three charts, key findings, reporting limitations); the model's
     findings, team, methodology and evidence follow. */
  const activity = isActivityPanel(state.panels?.congressActivity)
    ? state.panels.congressActivity
    : null;
  /* Nov 2026: an answer about one listed company lists Valuation; a deep run fills it and
     shows the snapshot beside the answer (a ranking keeps its own snapshot there). */
  const valuationModel = state.panels?.valuation || run?.valuation || null;
  /* Nov 29 2026: a question asking for the model when the answer has none says why. */
  const vGap = activity
    ? null
    : valuationGap({
        question: state.run?.researchQuestion || state.plan?.spec?.question || '',
        hasModel: Boolean(valuationModel?.modelling?.dcf?.result || valuationModel?.dcf),
        origin: state.origin || null,
        status: state.panels?.valuationStatus || null,
        depth: state.plan?.spec?.depth || 'standard',
      });
  const equity = Boolean(run?.equity || state.plan?.spec?.equity || valuationModel);
  const vSnap = !rank && valuationModel ? snapshotFromModel(valuationModel) : null;
  /* Nov 13: Save, Share and More, on a live run the reader owns (not a saved or org copy). */
  const runQuestion = run?.researchQuestion || state.plan?.spec?.question || '';
  const getSave = () => {
    const snap = snapshotFromState(state);
    const depthKey = state.plan?.spec?.depth === 'deep' ? 'deep' : 'standard';
    const fit = fitSnapshot(
      snap
        ? {
            ...snap,
            ...deskFields({
              question: runQuestion,
              headline: run?.headline || report?.headline || boardHeadline(report, rank) || null,
              summary: run?.summary || report?.summary || boardSummary(report, rank) || null,
              takeaways: deskTakeaways(
                run?.takeaways || report?.takeaways,
                boardBullets(report, rank).map((b) => b.text),
              ),
              sources: deskSourceRows(allResources, 40),
              depth: depthKey,
              answeredAt: run?.answeredAt || null,
            }),
          }
        : null,
    );
    if (!fit || !runId) return null;
    return {
      kind: 'research',
      runId,
      question: runQuestion,
      subject: state.plan?.spec?.subject?.label || null,
      ticker:
        state.plan?.spec?.subject?.kind === 'company'
          ? state.plan?.spec?.subject?.id || null
          : null,
      depth: depthKey,
      controls: run?.controls || {},
      snapshot: fit.snapshot,
    };
  };
  const saveActions =
    saveable && run && state.status === 'done' ? (
      <SonarSaveActions getSave={getSave} question={runQuestion} />
    ) : null;
  /* Nov 13: Market Context for an answer about one listed company. */
  const subjectSpec = state.plan?.spec?.subject || null;
  const marketTicker =
    equity && subjectSpec?.kind === 'company' && subjectSpec?.id ? String(subjectSpec.id) : null;
  const market = marketTicker
    ? { symbol: marketTicker, benchmark: benchmarkFor({ ticker: marketTicker }) }
    : null;

  /* Without named analysts there is no team to show; confidence and checks are in the method. */
  const people = (team?.specialists || []).filter((p) => p?.title);
  const generic = [
    /* Nov 13: the Desk Summary takes the full row; the snapshot moves to the row under it. */
    {
      id: 'exec',
      section: 'answer',
      span: 12,
      min: 12,
      node: (
        <Executive
          report={report}
          run={run}
          rank={rank}
          onCite={onCite}
          meta={meta}
          depth={state.plan?.spec?.depth}
          sources={allResources}
          actions={saveActions}
          notices={govCoverage ? [govCoverage, ...(state.notices || [])] : state.notices || []}
          desk={desk}
        />
      ),
    },
    rank
      ? { id: 'snapshot', section: 'answer', span: 5, min: 5, node: <Snapshot rank={rank} /> }
      : null,
    vSnap
      ? {
          id: 'vsnapshot',
          section: 'answer',
          span: 5,
          min: 5,
          node: (
            <div className="srb-card srb-vsn">
              <ValuationSnapshot
                snapshot={vSnap}
                identity={null}
                action={exploreValuationAction(access, { hasSection: true })}
                onDeep={onDeep}
              />
            </div>
          ),
        }
      : null,
    /* Nov 29 2026: the KPI row sits above the Desk Summary (kpiQuartet), outside the
       composed grid, so it is never a second strip below the answer. */
    false
      ? { id: 'kpis', section: 'metrics', span: 12, min: 12, node: <Kpis tiles={kpis} /> }
      : null,
    (report?.keyFindings || []).length || (report?.analysis || []).length
      ? {
          id: 'findings',
          section: 'findings',
          span: 7,
          min: 6,
          node: <Findings report={report} runId={runId} onCite={onCite} rank={rank} />,
        }
      : null,
    people.length
      ? { id: 'team', section: 'team', span: 5, min: 5, node: <Team people={people} /> }
      : null,
    vizPlan.items.length || vizPlan.unavailable.length
      ? {
          id: 'charts',
          section: 'charts',
          span: 12,
          min: 12,
          node: (
            <Charts
              items={vizPlan.items}
              unavailable={vizPlan.unavailable}
              Fallback={ChartFallback}
              onAsk={onRun}
            />
          ),
        }
      : null,
    valuationModel
      ? {
          id: 'valuation',
          section: 'valuation',
          span: 12,
          min: 12,
          node: <ValuationSection model={valuationModel} />,
        }
      : null,
    {
      id: 'limits',
      section: 'methodology',
      span: 12,
      min: 5,
      mid: 6,
      node: (
        <Limits
          lines={lines}
          limitations={boardLimits}
          confidence={run?.confidence || null}
          audit={team?.audit || null}
        />
      ),
    },
    groups.length
      ? {
          id: 'strip',
          section: 'sources',
          span: 12,
          min: 12,
          node: (
            <SourcesStrip
              groups={groups}
              onPick={onPickCategory}
              sourceCount={allResources.length}
              cited={citedCount}
              rows={citedRecords(report, evidence, rank)}
              onCite={onCite}
            />
          ),
        }
      : null,
    /* Locked answers keep their data gaps in view (honesty is not a paid feature): a
       compact card in the free Evidence and sources section. The activity board's
       Reporting limitations card already does this. */
    !unlocked && limitations.length && !activity
      ? {
          id: 'gaps',
          section: 'sources',
          span: 12,
          min: 12,
          node: <Gaps limitations={boardLimits} />,
        }
      : null,
  ].filter(Boolean);
  /* What the writer found beyond the summary, when no finding card says it. */
  const rawPoints =
    (report?.keyFindings || []).length || (report?.analysis || []).length
      ? []
      : desk
        ? desk.takeaways || []
        : deskTakeaways(
            run?.takeaways || report?.takeaways,
            boardBullets(report, rank).map((b) => b.text),
          );
  /* A point the written answer already makes is not listed under it again. */
  const points = distinctLines(rawPoints, [
    run?.headline || report?.headline,
    run?.summary || report?.summary,
  ]);
  const replaced = new Set(['exec', 'snapshot', 'kpis', 'charts']);
  const baseCells = (
    activity
      ? [
          ...congressActivityCells(activity, { deepAction }),
          ...generic
            .filter((c) => !replaced.has(c.id))
            .map((c) =>
              c.id === 'findings'
                ? {
                    ...c,
                    node: (
                      <Findings
                        report={report}
                        runId={runId}
                        onCite={onCite}
                        title="Analyst findings"
                        rank={rank}
                      />
                    ),
                  }
                : c,
            ),
        ]
      : generic
  ).filter((c) => canRender(c.section, unlocked));
  /* Nov 28: the Desk Summary always opens the answer, directly under the composer and the
     suggested follow-ups. Notes (memory, a challenge) and a composed result follow it. */
  const leadCells = [
    lead
      ? {
          id: 'lead',
          section: 'answer',
          span: 12,
          min: 12,
          node: <div className="srb-lead">{lead}</div>,
        }
      : null,
    composition
      ? { id: 'composition', section: 'charts', span: 12, min: 12, node: composition }
      : null,
    /* The correlation answer's body, or why it could not be computed. */
    corrSection
      ? {
          id: 'correlation',
          section: 'charts',
          span: 12,
          min: 12,
          node: <CorrelationDashboard section={corrSection} />,
        }
      : null,
  ].filter(Boolean);
  const firstAnswer = baseCells.findIndex((c) => c.section === 'answer');
  const legacyCells = leadCells.length
    ? [...baseCells.slice(0, firstAnswer + 1), ...leadCells, ...baseCells.slice(firstAnswer + 1)]
    : baseCells;

  /* Sonar 6.7: the intelligent dashboard composer (lib/sonar/dashboard/compose.js). Every
     card the research produced is a candidate; each chart is its own cell. The composer reads
     the question's analytical tasks and each result's data shape, selects and orders the
     cards, sizes them on the 12-column grid and says why it rejected the rest. A spec that
     fails validation is not used: the board keeps its previous layout. A congressional
     activity run keeps its own specialized layout. */
  const chartItems = activity ? [] : vizPlan.items;
  /* Sonar 6.7 refinement: with a 6.6 DCF result, the valuation section is offered as its
     parts (valuation-parts.js); they share one WorkbenchProvider state below, so there is
     one model and one set of assumptions on the page. Otherwise the single card stays. */
  const vCands = activity ? [] : valuationCandidates(valuationModel);
  const splitValuation = vCands.length > 0 && vCands[0].type !== 'valuation_model';
  const partCells = splitValuation
    ? vCands.map((cand) => ({
        id: cand.id,
        section: 'valuation',
        span: 12,
        min: 8,
        renderNode: (spec) => (
          <ValuationPartCard
            type={cand.type}
            model={valuationModel}
            drivers={Boolean(spec?.cards?.some((k) => k.type === 'valuation_drivers'))}
          />
        ),
        candidate: cand,
      }))
    : [];
  /* A validated technical section (bars with server-computed RSI and averages, the adaptive
     ohlcv_technical contract) becomes a price, volume and RSI card. No section, no card: the
     plan's candlestick (real OHLC) or close-price line stays. */
  const techSection = activity ? null : state.panels?.technical || run?.technical || null;
  const techCheck = techSection ? validateTechnicalSection(techSection) : null;
  const techCand = techCheck?.ok ? technicalCandidate(techSection, techCheck) : null;
  const techCell = techCand
    ? {
        id: techCand.id,
        section: 'charts',
        /* Sonar 6.7 final: the price chart is the lead of a technical answer, full width. */
        span: 12,
        min: 8,
        /* Benchmark 04: the price levels card sits under the price chart (swing pivots from
           the same bars; an explicit unavailable state when the bars cannot support it). */
        node: (
          <>
            <TechnicalCard section={techSection} />
            <PriceLevelsCard section={techSection} ohlc={techCheck?.ohlc ?? null} />
          </>
        ),
        candidate: { ...techCand, preferSpan: { wide: 12, min: 8, mid: 6, minHeight: 360 } },
      }
    : null;
  /* Dec 28 2026: the components the side widget draws, for what this board does not chart itself
     (presentation/board-panels.js). A screen or a correlation answer has its own cards. */
  const boardParts =
    activity || screenA || corrSection
      ? []
      : boardPanels(state, {
          drawn: [...(state.analysis?.visualizations || []), ...chartItems.map((i) => i.vis)]
            .map((v) => v?.id)
            .filter(Boolean),
          price: Boolean(techCell),
          valuation: Boolean(valuationModel),
        });
  const order = boardParts.length ? boardOrder(state, boardParts) : { lead: null, repeats: [] };
  /* What the market pays is the row of figures under the answer, not one more card. */
  const paid =
    boardParts.find((c) => LEADING_FIGURES.includes(c.id) || LEADING_FIGURES.includes(c.of)) ||
    null;
  const panelCells = boardParts
    .filter((c) => c !== paid)
    .map((c) => ({
      id: `panel:${c.id}`,
      section: 'charts',
      span: 6,
      min: 4,
      node: (
        <div className="srb-card">
          <div className="sda">
            <AnswerComponent c={c} />
          </div>
        </div>
      ),
      candidate: {
        type: 'answer_panel',
        title: c.title || null,
        leads:
          c.id === order.lead ||
          /^(?:valuation|shock)_/.test(c.id) ||
          /* The second part of a question about a market stands where the selection put it. */
          (/^universe_/.test(c.id) && boardParts.some((x) => /^shock_/.test(x.id))) ||
          c.id === 'forward_assumptions',
        tier: c.tier || null,
        estHeight: componentHeight(c).h,
        flow: componentHeight(c).flow,
        span: componentSpan(c),
      },
    }));
  const composedPool = activity
    ? []
    : [
        ...leadCells,
        /* Limits renders nothing without lines or limitations: no empty cell for it. */
        ...baseCells.filter(
          (c) =>
            c.id !== 'charts' &&
            !(splitValuation && c.id === 'valuation') &&
            !(
              c.id === 'limits' &&
              !lines.filter((l) => l.id !== 'caveat').length &&
              !limitations.length
            ),
        ),
        ...partCells,
        techCell,
        ...panelCells,
        /* The shares against their benchmark, when no price chart of this answer shows them. */
        market && !techCell
          ? {
              id: 'market',
              section: 'charts',
              span: 6,
              min: 4,
              node: <SonarMarketContext symbol={market.symbol} benchmark={market.benchmark} />,
              candidate: {
                type: 'answer_panel',
                title: 'Market context',
                leads: false,
                estHeight: 300,
              },
            }
          : null,
        points.length
          ? {
              id: 'points',
              section: 'findings',
              span: 12,
              min: 4,
              node: <KeyPoints items={points} />,
              candidate: { type: 'findings', estHeight: 50 + 34 * points.length },
            }
          : null,
        ...chartItems.map((item) => ({
          id: `chart:${item.id}`,
          section: 'charts',
          span: 6,
          min: 4,
          node: chartNode(item, {
            Fallback: ChartFallback,
            onAsk: onRun,
            now: run?.answeredAt ? new Date(run.answeredAt) : null,
          }),
          candidate: {
            type: 'visual',
            vis: item.vis,
            componentId: item.componentId || null,
            role: item.role || null,
            state: item.state || 'ready',
            views: item.views || [],
            title: item.title || item.vis?.title || null,
            sources: item.vis?.source ? [item.vis.source] : [],
            evidenceIds: item.vis?.evidenceIds || [],
          },
        })),
        vGap
          ? {
              id: 'valuation-gap',
              section: 'answer',
              span: 12,
              min: 12,
              node: (
                <div className="srb-card srb-vgap" role="note">
                  <h2 className="srb-eyebrow-h role-caveat">
                    <span className="sonar-card__icon" aria-hidden="true">
                      <i className="bi bi-exclamation-triangle" />
                    </span>
                    <span className="sonar-card__eyebrow">{vGap.title}</span>
                  </h2>
                  <p className="srb-vgap-reason">{vGap.reason}</p>
                  <p className="srb-vgap-dims">Asked for and not shown: {vGap.dims.join(', ')}.</p>
                  {vGap.deep && deepAction ? (
                    <div className="srb-vgap-act">{deepAction}</div>
                  ) : null}
                </div>
              ),
            }
          : null,
        vizPlan.unavailable.length
          ? {
              id: 'unavailable',
              section: 'charts',
              span: 12,
              min: 12,
              node: (
                <div className="srb-card">
                  <SonarUnavailableAnalyses items={vizPlan.unavailable} />
                </div>
              ),
            }
          : null,
      ]
        .filter(Boolean)
        .filter((c) => canRender(c.section, unlocked));
  const dashSpec = composedPool.length
    ? composeDashboard({
        question: runQuestion,
        intent: state.analysis?.intent || run?.intent || null,
        spec: state.plan?.spec || null,
        depth: state.plan?.spec?.depth === 'deep' ? 'deep' : 'standard',
        owner,
        lead: order.lead,
        repeats: order.repeats,
        candidates: composedPool.map((c) => ({
          id: c.id,
          type: c.candidate?.type || CARD_TYPE_OF[c.id] || 'unregistered',
          ...(c.id === 'snapshot' && rank ? { sourceVisId: rank.id || null } : {}),
          ...(c.id === 'kpis' ? { tiles: kpis.length } : {}),
          ...(c.id === 'findings'
            ? { estHeight: findingsHeight(boardFindings(report, rank)) }
            : {}),
          ...(c.candidate || {}),
        })),
      })
    : null;
  const dashCheck = dashSpec ? validateDashboardSpec(dashSpec) : null;
  const useComposed = Boolean(dashSpec && dashCheck?.ok);
  const poolById = new Map(composedPool.map((c) => [c.id, c]));
  const cells = useComposed
    ? dashSpec.cards.map((card) => {
        const cell = poolById.get(card.id);
        const node = cell?.renderNode ? cell.renderNode(dashSpec) : cell?.node;
        return {
          ...cell,
          /* Nov 29 repair: a card the composer demoted to supporting detail (the Research
             Composer narrative when the valuation cards answer the question) is collapsed. */
          node: card.supporting ? (
            <details className="srb-card srb-disclose">
              <summary className="srb-disclose-sum">
                <i className="bi bi-chevron-right" aria-hidden="true" />
                {card.type === 'composition_result'
                  ? 'Research Composer detail'
                  : `Model detail: ${card.title}`}
                <span className="srb-disclose-why">{card.reason}</span>
              </summary>
              {node}
            </details>
          ) : (
            node
          ),
          title: card.title,
          layout: card.layout,
          region: card.region,
          ...card.fit,
        };
      })
    : withRegions(legacyCells);
  /* Sonar 6.7 repair: related results that are not the answer, collapsed at the end of the
     analytical body under "Additional context" (closed by default, never a primary card). */
  const contextCells = useComposed
    ? (dashSpec.context || [])
        .map((id) => poolById.get(id))
        .filter((c) => c && (c.node || c.renderNode))
    : [];
  if (contextCells.length) {
    const at = cells.findIndex((c) => ['interpretation', 'evidence'].includes(c.region));
    const cell = {
      region: 'supporting',
      id: 'additional-context',
      section: 'charts',
      span: 12,
      min: 12,
      node: (
        <details className="srb-card srb-disclose" data-card="additional-context">
          <summary className="srb-disclose-sum">
            <i className="bi bi-chevron-right" aria-hidden="true" />
            Additional context
            <span className="srb-disclose-why">
              Related to the question but not part of the answer ({contextCells.length})
            </span>
          </summary>
          <div className="srb-context-list">
            {contextCells.map((c) => (
              <div key={c.id}>{c.renderNode ? c.renderNode(dashSpec) : c.node}</div>
            ))}
          </div>
        </details>
      ),
    };
    if (at >= 0) cells.splice(at, 0, cell);
    else cells.push(cell);
  }
  const places = useComposed
    ? [
        ...dashSpec.cards.map((card) => ({
          id: card.id,
          span: card.span.wide,
          mid: card.span.mid,
          row: card.row,
          stack: card.stack,
        })),
        ...(contextCells.length
          ? [{ id: 'additional-context', span: 12, mid: 6, stack: null }]
          : []),
      ]
    : null;
  const anchors = anchorCells(cells);
  /* P1 (Nov 30 2026): a screen's own quartet (matches, the median of each condition, the
     comparable filers) replaces the generic one; built from the screen record only. */
  const screenQuartet = screenA
    ? screenKpis(screenA.screenDetail)
    : corrOk
      ? correlationKpis(corrSection)
      : null;
  const quartet = informativeTiles(
    paid
      ? paid.items
          .slice(0, 5)
          .map((i) => ({ id: i.id, icon: 'bi-tag', value: i.text, label: i.label, sub: i.sub }))
      : screenQuartet && screenQuartet.length >= 2
        ? screenQuartet
        : kpiQuartet({
            kpis,
            spec: state.plan?.spec || null,
            evidenceCount: evidence.length,
            audit: team?.audit || null,
            metrics,
          }),
  );
  const readAs = (() => {
    try {
      return composeSuggestion(runQuestion);
    } catch {
      return null;
    }
  })();
  const blocks = unlocked ? (deepBlocks || []).filter((b) => b && b.node) : [];
  const present = [
    ...new Set([
      ...(quartet.length ? ['metrics'] : []),
      ...cells.map((c) => c.section),
      ...blocks.map((b) => b.key).filter(Boolean),
    ]),
  ];
  const seenKeys = new Set(cells.map((c) => c.section));
  /* Nov 13: the workspace's right rail, from the run's resolved subject and Echo evidence. */
  const subject = state.plan?.spec?.subject || null;
  const steps = runnableSteps(
    nextSteps({
      kind: subject?.kind || null,
      name: subject?.label || null,
      ticker: subject?.kind === 'company' ? subject?.id || null : null,
      depth: state.plan?.spec?.depth === 'deep' ? 'deep' : 'standard',
      unlocked,
      present,
      canDeep: Boolean(onDeep),
    }),
    { onRun },
  );
  const subjectForSaved = state.plan?.spec?.subject || null;
  const savedRelated = useSavedRelated({
    ticker: subjectForSaved?.kind === 'company' ? subjectForSaved?.id || null : null,
    subject: subjectForSaved?.label || null,
    enabled: signedIn,
  });
  const related = mergeRelated(relatedFromEvidence(evidence), savedRelated);
  /* Nov 13: related questions from the run itself (none on an older run). */
  const relatedQs = (run?.related?.length ? run.related : report?.related) || [];
  /* Nov 21: the tools row replaces the right rail (SonarToolsRow). */
  const tools = workspaceTools({
    steps,
    onStep: (st) => runWorkspaceStep(st, { onDeep, onRun }),
    related,
    moreHref: signedIn ? '/sonar/saved' : null,
    /* Sonar 6.7 repair: the same registry the Desk Summary counts, so the panel can never
       say "No source was cited" beside "12 sources". */
    sources: deskSourceRows(allResources, Infinity),
    sourceCount: allResources.length,
  });

  /* Nov 29 repair: deterministic, query-aware follow-ups (followups.js): model changes go to
     the follow-up path so the saved DCF snapshot is reused; others run as new research. */
  const fuContext = followUpContext({
    question: runQuestion,
    headline: run?.headline || report?.headline || boardHeadline(report, rank) || '',
    summary: run?.summary || report?.summary || boardSummary(report, rank) || '',
    subject: state.plan?.spec?.subject?.label || '',
    ticker:
      state.plan?.spec?.subject?.kind === 'company' ? state.plan?.spec?.subject?.id || '' : '',
  });
  const suggestions = suggestFollowUps({
    question: runQuestion,
    theme: dashSpec?.researchIntent || 'general',
    subject: state.plan?.spec?.subject || null,
    valuation: valuationFacts(valuationModel),
    /* The run's own related questions already sit under the query bar (top three). */
    related: relatedQs.slice(3),
  })
    .filter((sug) => !relatedQs.slice(0, 3).includes(sug.q))
    /* P1: a screen's follow-ups come from its own record (screen-charts.js), first. */
    .reduce(
      (acc, sug) => (acc.some((x) => x.q === sug.q) ? acc : [...acc, sug]),
      screenA ? screenFollowUps(screenA.screenDetail).slice(0, 5) : [],
    )
    .slice(0, screenA ? 5 : 4);
  const askSuggestion = (sug) => {
    if ((sug.kind === 'model' || sug.kind === 'ask') && onAskFollowUp)
      onAskFollowUp(sug.q, {
        followUp: { ...(runId ? { parentRunId: runId } : {}), context: fuContext },
      });
    else if (onRun) onRun(sug.q);
  };
  const subnav = useComposed ? subNavFor(cells, dashSpec, anchors) : [];
  const followup = Boolean(
    (suggestions.length && (onRun || onAskFollowUp)) || (onAskFollowUp && run) || deepAction,
  );
  const regions = pageRegions({ cells, metrics: quartet.length > 0, followup });
  /* One grid for the answer, one for the analysis and what it means, one for the evidence. */
  const partOf = new Map(regions.map((r) => [r.id, r]));
  const byRegion = new Map(cells.map((c) => [c.id, c.region]));
  const bands = [];
  for (const group of bandsOf(cells, byRegion)) {
    const parts = [...new Set(group.map((c) => c.region))]
      .map((id) => partOf.get(id))
      .filter(Boolean);
    const seen = new Set([parts[0]?.id]);
    bands.push({
      id: parts[0].id,
      parts,
      cells: group.map((c) => ({
        ...c,
        h: c.h ?? c.candidate?.estHeight ?? 300,
        flow: c.flow ?? c.candidate?.flow ?? 0,
        className: `srb-cell--${c.id.replace(/[^a-z0-9_-]/gi, '-')}`,
        cellId:
          anchors.get(c.id) ||
          (subnav.some((n) => n.cardId === c.id)
            ? `sa-card-${c.id.replace(/[^a-z0-9_-]/gi, '-')}`
            : undefined),
        /* The link to a later part of the same grid lands on its first card. */
        anchor: !seen.has(c.region) && seen.add(c.region) ? regionId(c.region) : null,
        data: { 'data-layout': c.layout || undefined, 'data-part': c.region },
      })),
    });
  }
  if (partOf.has('metrics') && !bands.some((b) => b.id === 'metrics'))
    bands.splice(bands[0]?.id === 'answer' ? 1 : 0, 0, {
      id: 'metrics',
      parts: [partOf.get('metrics')],
      cells: [],
    });
  const coverage = dashSpec
    ? compositionCoverage({
        question: runQuestion,
        spec: dashSpec,
        rendered: cells.map((c) => c.id),
        gap: vGap,
      })
    : null;

  return (
    <SonarAnswerFrame
      present={present}
      access={access}
      onDeep={onDeep}
      actions={messageActions}
      navTop={navTop}
      equity={equity}
      tools={tools}
      deepNote={deepNote}
      research={researchMenu({ signedIn })}
      queryBar={queryBar}
      followUps={<SonarRelatedQuestions questions={relatedQs} onAsk={onRun} />}
      subnav={subnav
        .map((n) => ({ ...n, parent: cells.find((c) => c.id === n.cardId)?.region }))
        .filter((n) => n.parent === 'supporting')}
      report={regions.map((r) => ({ key: r.id, label: r.label, id: r.anchor }))}
    >
      <SonarSelectionProvider>
        <div
          className="srb"
          role="region"
          aria-label="Research answer"
          data-dashboard={useComposed ? dashSpec.researchIntent : 'legacy'}
        >
          <WorkbenchProvider modelling={valuationModel?.modelling || null}>
            {/* P1 (Nov 30 2026): how Sonar read the question (Subject, Instruction and any
                reading that changes meaning), above the measures, with Edit to the query bar. */}
            {readAs ? (
              <p className="srb-readas" aria-label="How Sonar read the question">
                <span className="srb-readas-k">Read as</span>
                <span>
                  <b>Subject</b> {readAs.subject}
                </span>
                <span>
                  <b>Instruction</b> {readAs.instruction}
                </span>
                {readAs.notes.slice(0, 1).map((n) => (
                  <span key={n} className="srb-readas-note">
                    <i className="bi bi-info-circle" aria-hidden="true" /> {n}
                  </span>
                ))}
                <button
                  type="button"
                  className="srb-readas-edit"
                  onClick={() => {
                    if (typeof document === 'undefined') return;
                    const input = document.querySelector('.sqb-input');
                    input?.focus();
                    input?.select?.();
                  }}
                >
                  Edit
                </button>
              </p>
            ) : null}
            {bands.map((b) => (
              <section
                key={b.id}
                id={regionId(b.parts[0].id)}
                className="srb-region"
                data-region={b.id}
                aria-label={b.parts.map((r) => r.label).join(', ')}
              >
                {b.id === 'metrics' ? (
                  <div className="srb-kpi-row" id={sectionId('metrics')}>
                    <Kpis tiles={quartet} />
                  </div>
                ) : null}
                {b.cells.length ? (
                  <AnswerGrid
                    places={places}
                    cellClass="srb-cell"
                    Wrap={SonarCardBoundary}
                    cells={b.cells}
                  />
                ) : null}
              </section>
            ))}
          </WorkbenchProvider>
          {supporting ? (
            <section className="srb-support" id="sa-risks-summary" aria-label={supportingTitle}>
              {supportingRisks.length ? (
                <div className="srb-card srb-risks-top">
                  <h2 className="srb-eyebrow-h role-caveat">
                    <span className="sonar-card__icon" aria-hidden="true">
                      <i className="bi bi-exclamation-triangle" />
                    </span>
                    <span className="sonar-card__eyebrow">Material risks to watch</span>
                  </h2>
                  <ul className="srb-risks-list">
                    {supportingRisks.map((r) => (
                      <li key={r.id}>
                        <span className={`srb-risk-pri is-${r.priority}`}>{r.priority}</span>
                        {r.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <details className="srb-card srb-disclose" open={supportingOpen || undefined}>
                <summary className="srb-disclose-sum">
                  <i className="bi bi-chevron-right" aria-hidden="true" />
                  {supportingTitle}
                </summary>
                <div className="srb-support-body">{supporting}</div>
              </details>
            </section>
          ) : null}
          {dashSpec ? (
            <SonarCompositionInspector
              spec={dashSpec}
              validation={dashCheck}
              plannerDropped={vizPlan.dropped || []}
              coverage={coverage}
            />
          ) : null}
          {followup ? (
            <section
              className="srb-region"
              data-region="followup"
              id={regionId('followup')}
              aria-label="Follow-up"
            >
              {/* More depth is offered after the answer, never between the conclusion and its chart. */}
              {deepAction ? <div className="srb-exec-deep">{deepAction}</div> : null}
              {suggestions.length && (onRun || onAskFollowUp) ? (
                <section className="srb-card srb-suggest" aria-labelledby="srb-suggest-h">
                  <h2 id="srb-suggest-h" className="srb-eyebrow-h role-explore">
                    <span className="sonar-card__icon" aria-hidden="true">
                      <i className="bi bi-compass" />
                    </span>
                    <span className="sonar-card__eyebrow">Suggested follow-ups</span>
                  </h2>
                  <ul className="srb-suggest-list">
                    {suggestions.map((sug) => (
                      <li key={sug.q}>
                        <button
                          type="button"
                          className="srb-suggest-q"
                          data-kind={sug.kind}
                          onClick={() => askSuggestion(sug)}
                        >
                          <span>{sug.q}</span>
                          <span className="srb-suggest-kind">
                            {sug.kind === 'model'
                              ? 'Recalculates this model'
                              : sug.kind === 'ask'
                                ? 'Follow-up on this research'
                                : 'New research'}
                          </span>
                          <i className="bi bi-arrow-right" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {onAskFollowUp && run ? (
                <SonarFollowUp
                  context={fuContext}
                  parentRunId={runId || null}
                  onAsk={onAskFollowUp}
                  onRestore={onRestore}
                  currentId={runId ? `research:${runId}` : null}
                />
              ) : null}
            </section>
          ) : null}
          {blocks.map((b, i) => {
            const first = b.key && !seenKeys.has(b.key);
            if (b.key) seenKeys.add(b.key);
            return (
              <div
                key={b.key || `block-${i}`}
                id={first ? `sa-${b.key}` : undefined}
                className="srb-block"
              >
                {b.node}
              </div>
            );
          })}
        </div>
      </SonarSelectionProvider>
    </SonarAnswerFrame>
  );
}

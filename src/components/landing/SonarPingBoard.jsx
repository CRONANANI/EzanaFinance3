'use client';

/**
 * SonarPingBoard (Nov 2026): the shared answer board for every quick ping on /datasets that
 * is not a country intelligence answer (a company, a member of Congress, a sector, an
 * industry, flows, sanctions, a commodity, an open question). The same rows as the country
 * board and the research board (docs/sonar/answer-templates), filled from the ping:
 *
 *   Nov 9, 2026: an answer whose chart is the answer (leadsWithVisual: the insider-buying
 *   race) opens on row 4, full width, in place of row 1; its brief stays readable to screen
 *   readers and its notice, deep research action and free pings sit with the chart.
 *
 *   1. Executive answer (the brief). One listed company: an equity research brief (identity,
 *      headline, summary). What else the brief found is a card of its own (KeyPoints.jsx).
 *   2. KPI strip (a company's valuation; nothing when there is none, Nov 9)
 *   3. Evidence from Ezana datasets | Source coverage
 *   4. Charts and data: the ping's own cards (price chart, portfolio, value chain, news),
 *      laid two across
 *   5. Web pages the brief read
 *
 * with the side navigation (SonarAnswerFrame): five free sections, seven locked ones and
 * their call to action. Which cards share a row follows from what they hold (AnswerGrid.jsx). Sonar card rule: no
 * outlines, no borders. Styles: sonar-country-board.css (snr-bd-) and sonar-ping-board.css.
 */

import { useId } from 'react';
import dynamic from 'next/dynamic';
import { VisuallyHidden } from '@/components/ds';
import { SonarAnswerFrame } from '@/components/sonar/SonarAnswerFrame';
import { workspaceTools } from '@/components/sonar/SonarToolsRow';
import {
  relatedFromDossierEcho,
  runWorkspaceStep,
  runnableSteps,
  researchMenu,
  mergeRelated,
} from '@/components/sonar/workspace-rail-helpers';
import { SonarSaveActions } from '@/components/sonar/SonarSaveActions';
import { SonarFollowUp } from '@/components/sonar/SonarFollowUp';
import { useSonarPlan } from '@/components/sonar/useSonarPlan';
import { useSavedRelated } from '@/components/sonar/useSavedRelated';
import { deskFields } from '@/lib/sonar/saved';
import { nextSteps, followUpContext } from '@/lib/sonar/workspace';
import { sourceCoverage, datasetEvidence, hostOf, pingResources } from '@/lib/sonar/country-board';
import {
  pingKpis,
  answerParagraphs,
  companyBrief,
  companyIdentity,
  briefFooter,
  exploreValuationAction,
  leadsWithVisual,
} from '@/lib/sonar/ping-board';
import { SonarDeskSummary, SonarRelatedQuestions } from '@/components/sonar/SonarDeskSummary';
import { deskSourceRows, deskTakeaways, summaryParas } from '@/lib/sonar/desk-summary';
import { benchmarkFor } from '@/lib/sonar/market-context';
import { inReadingOrder } from '@/lib/sonar/dashboard/skeleton';
import { AnswerGrid } from '@/components/sonar/AnswerGrid';
import { AnswerFigures } from '@/components/sonar/AnswerFigures';
import { KeyPoints } from '@/components/sonar/KeyPoints';
import { anchorCells, isEquityAnswer } from '@/lib/sonar/answer-sections';
import { ValuationSnapshot } from '@/components/sonar/valuation/ValuationSnapshot';
import { CongressProfileReport } from '@/components/sonar/congress/CongressProfileReport';
import { briefFindings, congressSections, politicianFollowUps } from '@/lib/sonar/congress-profile';
import { exemplaryLayoutFor } from '@/lib/sonar/exemplary/layouts';
import { Eyebrow, Coverage, Evidence } from './SonarCountryBoard';
import './country-intel.css';
import './sonar-country-board.css';
import './sonar-ping-board.css';

/* Below the answer: loaded on demand. */
const SonarMarketContext = dynamic(() => import('@/components/sonar/SonarMarketContext'), {
  ssr: false,
  loading: () => null,
});

const VISUAL_ID = 'snr-pb-visual';

/* Nov 13 (research workspace): the answer is the shared Desk Summary. A new answer carries
   its own headline, summary, takeaways and related questions; an older cached one keeps the
   board's reading of the brief (the question as the title, the paragraphs, the lead first). */
function Executive({ live, answer, notice, sources, actions = null }) {
  const paras = answerParagraphs(live?.answer, 12);
  const summary = summaryParas(live?.summary);
  const headline = live?.headline || null;
  return (
    <SonarDeskSummary
      mode="quick"
      answeredAt={live?.answeredAt || null}
      actions={actions}
      notice={notice}
      headline={headline}
      question={live?.query}
      leadFirst={!headline}
      /* The host's paragraphs keep their commodity figure buttons. */
      body={answer || null}
      summary={answer ? [] : headline && summary.length ? summary.slice(0, 2) : paras.slice(0, 2)}
      more={answer ? [] : headline && summary.length ? paras.slice(summary.length) : paras.slice(2)}
      sources={deskSourceRows(sources, 8)}
      sourceCount={sources.length}
    />
  );
}

/* Nov 2026: the executive answer for one listed company, as an equity research brief. The
   headline, summary and takeaways are the brief's own text (lib/sonar/ping-board
   companyBrief); an older brief without a headline shows its summary and keeps the rest
   behind "More from the brief", never relabelled. Nov 13: rendered as the Desk Summary, with
   Market Context against the company's sector benchmark. */
function CompanyExecutive({ live, identity, notice, sources, actions = null }) {
  const brief = companyBrief(live?.answer);
  const foot = briefFooter(live);
  const summary = summaryParas(live?.summary);
  const headline = live?.headline || brief.headline || null;
  return (
    <SonarDeskSummary
      mode="quick"
      answeredAt={live?.answeredAt || null}
      dataAsOf={identity.asOf}
      actions={actions}
      notice={notice}
      subhead={
        <p className="snr-pb-co-id">
          <span className="snr-pb-co-name">
            {identity.name} <span className="snr-pb-co-ticker">({identity.ticker})</span>
          </span>
          {identity.meta.length ? (
            <span className="snr-pb-co-meta"> · {identity.meta.join(' · ')}</span>
          ) : null}
        </p>
      }
      headline={headline}
      question={`${identity.name} (${identity.ticker})`}
      summary={summary.length ? summary.slice(0, 2) : brief.summary ? [brief.summary] : []}
      more={brief.more}
      footer={foot.status ? <span className="snr-bd-cite">{foot.status}</span> : null}
      sources={deskSourceRows(sources, 8)}
      sourceCount={sources.length}
    />
  );
}

/* Nov 13: what Save stores for a quick ping: the Desk Summary as the reader saw it (an older
   answer's own reading where the payload has no fields). Private fields never go in. */
function pingSave(live, sources, identity) {
  const question = live?.rawQuery || live?.query || '';
  const brief = identity ? companyBrief(live?.answer) : null;
  const paras = answerParagraphs(live?.answer, 12);
  const summary =
    live?.summary || (brief?.summary ? brief.summary : paras.slice(0, 3).join('\n\n'));
  return {
    kind: 'ping',
    question,
    subject: live?.dossier?.name || null,
    ticker: live?.dossier?.ticker || null,
    depth: 'quick',
    snapshot: {
      v: 1,
      kind: 'ping',
      ...deskFields({
        question,
        headline: live?.headline || brief?.headline || null,
        summary: summary || null,
        takeaways: deskTakeaways(
          live?.takeaways,
          brief ? brief.takeaways.map((t) => `${t.label}: ${t.text}`) : [],
        ),
        sources: deskSourceRows(sources, 40),
        depth: 'quick',
        answeredAt: live?.answeredAt || null,
      }),
      subject: live?.dossier?.name || null,
      ticker: live?.dossier?.ticker || null,
      dataAsOf: identity?.asOf || null,
      related: live?.related || [],
    },
  };
}

/* Nov 9, 2026: `lead` is the chart-first layout. The answer's question stays the section's
   accessible heading, the brief stays readable to screen readers, and the notice sits above
   the chart with the deep research action and free pings below it. Until the cards land
   (the band's stage 2), a quiet placeholder holds the chart's place so the desk summary
   never flashes in first. */
function Visual({ visual, lead = false, live = null, notice = null, deepAction = null }) {
  const id = useId();
  const paras = lead ? answerParagraphs(live?.answer) : [];
  return (
    <section
      id={VISUAL_ID}
      tabIndex={-1}
      className={`snr-bd-section snr-pb-visual${lead ? ' snr-pb-visual--lead' : ''}`}
      aria-labelledby={id}
    >
      <Eyebrow icon="bi-bar-chart-line" id={id}>
        Charts and data
      </Eyebrow>
      {lead ? (
        <VisuallyHidden as="div">
          <h2>{live?.query}</h2>
          {paras.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </VisuallyHidden>
      ) : null}
      {lead ? notice : null}
      <div className="snr-pb-visual-body">
        {visual || (lead ? <div className="snr-pb-lead-wait" aria-hidden="true" /> : null)}
      </div>
      {lead && deepAction ? (
        <div className="snr-bd-actions snr-pb-lead-actions">{deepAction}</div>
      ) : null}
    </section>
  );
}

function WebSources({ live }) {
  const id = useId();
  const web = (live?.webSources || []).filter((w) => w?.url);
  if (!web.length) return null;
  return (
    <section className="snr-bd-card snr-pb-web" aria-labelledby={id}>
      <Eyebrow icon="bi-globe2" id={id}>
        Web pages the brief read
      </Eyebrow>
      <ul className="snr-pb-weblist">
        {web.map((w) => (
          <li key={w.url}>
            <a href={w.url} target="_blank" rel="noopener noreferrer" className="snr-pb-webchip">
              <i className="bi bi-link-45deg" aria-hidden="true" />
              <span>{w.title || hostOf(w.url)}</span>
              <span className="snr-pb-host">{hostOf(w.url)}</span>
              <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * live        the ping response
 * answer      the host's rendered answer paragraphs (optional; plain paragraphs otherwise)
 * visual      the ping's own cards (the host's right-hand stack content)
 * deepAction  inline deep research action
 * notice      the "showing results for" notice
 * access, onDeep  the side navigation's lock state and its deep research action
 * onRun       sends a new question through the host's ping path (Next steps, related questions)
 * deepNote    the deep research cost and quota line for the left rail's card
 * queryBar    the workspace's query bar, for the top of the centre column
 */
export function SonarPingBoard({
  live,
  answer = null,
  visual = null,
  deepAction = null,
  notice = null,
  access = null,
  onDeep = null,
  onRun = null,
  deepNote = null,
  queryBar = null,
  /* Nov 13: "Ask a follow-up question" (the host runs standard research with the context)
     and the session thread's restore. */
  onFollowUp = null,
  onRestore = null,
  sessionId = null,
  /* Dec 6: the message actions bar for this answer (SonarMessageActions), or null. */
  messageActions = null,
}) {
  /* Nov 13: who is reading (the Research menu and Save), and their own saved research on
     this subject for the right rail. Hooks before the early return. */
  const sonarPlan = useSonarPlan();
  const signedIn = !sonarPlan.isGuest;
  const savedRelated = useSavedRelated({
    ticker: live?.dossier?.ticker || null,
    subject: live?.dossier?.name || null,
    enabled: signedIn && Boolean(live),
  });
  if (!live) return null;
  const matches = datasetEvidence(live).length;
  /* Nov 2026: one listed company gets the equity brief and the Valuation snapshot. */
  const identity = companyIdentity(live);
  const equity = isEquityAnswer({ ticker: live?.dossier?.ticker, kind: live?.dossier?.kind });
  const snapshot = identity ? live.dossier.valuation : null;
  /* Nov 9, 2026: chart-first answers drop the desk summary. */
  const lead = leadsWithVisual(live);
  const kpiTiles = pingKpis(live);
  /* Nov 13: every resource the answer used (the Desk Summary's true count) and Market
     Context for one listed company, against its sector benchmark from the dossier profile. */
  const sources = pingResources(live, { max: Infinity });
  const saveActions = (
    <SonarSaveActions
      shareable={false}
      getSave={() => pingSave(live, sources, identity)}
      question={live?.rawQuery || live?.query || ''}
    />
  );
  const profile = live?.dossier?.profile || {};
  const market =
    identity && equity
      ? {
          symbol: identity.ticker,
          benchmark: benchmarkFor({
            ticker: identity.ticker,
            sector: profile.sector || '',
            industry: profile.industry || live?.dossier?.industry?.name || '',
          }),
        }
      : null;
  /* What the brief found beyond its summary: one card beside the charts (KeyPoints.jsx). */
  const points = lead
    ? []
    : deskTakeaways(
        live?.takeaways,
        identity ? companyBrief(live?.answer).takeaways.map((t) => `${t.label}: ${t.text}`) : [],
      );
  const cells = inReadingOrder(
    [
      lead
        ? {
            id: 'visual',
            section: 'charts',
            span: 12,
            min: 12,
            node: (
              <Visual visual={visual} lead live={live} notice={notice} deepAction={deepAction} />
            ),
          }
        : /* Nov 13: the Desk Summary takes the full row; the snapshot moves under it. */
          {
            id: 'exec',
            section: 'answer',
            span: 12,
            min: 12,
            node: identity ? (
              <CompanyExecutive
                live={live}
                identity={identity}
                notice={notice}
                sources={sources}
                actions={saveActions}
              />
            ) : (
              <Executive
                live={live}
                answer={answer}
                notice={notice}
                sources={sources}
                actions={saveActions}
              />
            ),
          },
      points.length > 1
        ? {
            id: 'points',
            section: 'findings',
            span: 12,
            min: 4,
            h: 50 + 34 * points.length,
            flow: 0.7,
            node: <KeyPoints items={points} />,
          }
        : null,
      market
        ? {
            id: 'market',
            section: 'charts',
            span: 6,
            min: 5,
            h: 320,
            node: <SonarMarketContext symbol={market.symbol} benchmark={market.benchmark} />,
          }
        : null,
      !lead && snapshot?.rows?.length
        ? {
            id: 'valuation',
            section: 'charts',
            span: 6,
            min: 5,
            h: 90 + 44 * snapshot.rows.length,
            node: (
              <div className="snr-bd-card snr-pb-vsn">
                <ValuationSnapshot
                  snapshot={snapshot}
                  identity={identity}
                  action={exploreValuationAction(access, { hasSection: false })}
                  onDeep={onDeep}
                />
              </div>
            ),
          }
        : null,
      /* Nov 9: only when there are measures to show (no empty row, no "Key metrics" nav item). */
      kpiTiles.length
        ? {
            id: 'kpis',
            section: 'metrics',
            span: 12,
            min: 12,
            h: 90,
            node: <AnswerFigures tiles={kpiTiles} />,
          }
        : null,
      matches
        ? {
            id: 'evidence',
            section: 'findings',
            span: 8,
            min: 6,
            h: 60 + 64 * matches,
            flow: 0.4,
            node: <Evidence live={live} />,
          }
        : null,
      sourceCoverage(live).length
        ? {
            id: 'coverage',
            section: 'sources',
            span: 6,
            min: 4,
            h: 190,
            flow: 0.5,
            node: <Coverage live={live} />,
          }
        : null,
      visual && !lead
        ? {
            id: 'visual',
            section: 'charts',
            span: 12,
            min: 12,
            h: 600,
            node: <Visual visual={visual} />,
          }
        : null,
      (live.webSources || []).length
        ? {
            id: 'web',
            section: 'sources',
            span: 6,
            min: 4,
            h: 190,
            flow: 0.5,
            node: <WebSources live={live} />,
          }
        : null,
    ].filter(Boolean),
  );
  const anchors = anchorCells(cells);
  /* Nov 21: the content inside the shell comes from the exemplary layout for this kind of
     question (lib/sonar/exemplary/layouts). A member of Congress gets the congressional
     profile, its rows in the layout's order, its evidence in the tools row and follow-ups
     the member's own datasets can answer. */
  const layout = lead ? null : exemplaryLayoutFor(live);
  const congress = layout?.slug === 'congress-member-profile';
  /* The desk summary is one short paragraph; Key findings carry what the full brief says
     beyond it, as bullets (no "Read the full brief" repeat). */
  const fullBrief = answerParagraphs(live?.answer, 12);
  const congressSummary = summaryParas(live?.summary);
  const congressParas = congressSummary.length
    ? congressSummary.slice(0, 1)
    : fullBrief.slice(0, 1);
  const congressFindings = congress
    ? briefFindings(fullBrief, congressParas, deskTakeaways(live?.takeaways))
    : [];
  const present = congress
    ? congressSections({
        dossier: live.dossier,
        takeaways: congressFindings,
        sourceCount: sources.length,
      })
    : [...new Set(cells.map((c) => c.section))];
  /* Nov 13: the workspace's right rail, from this answer's own subject and Echo matches. */
  const steps = runnableSteps(
    nextSteps({
      kind: live?.dossier?.kind || null,
      name: live?.dossier?.name || null,
      ticker: live?.dossier?.ticker || null,
      depth: 'quick',
      unlocked: Boolean(access?.unlocked),
      present,
      canDeep: Boolean(onDeep),
    }),
    { onRun },
  );
  const related = mergeRelated(relatedFromDossierEcho(live?.dossier?.echo), savedRelated);
  /* Nov 21: the tools row (Research controls, Evidence and sources, Next steps) replaces the
     right rail: one line under the follow-ups, each opening over the page. */
  const tools = workspaceTools({
    steps,
    onStep: (st) => runWorkspaceStep(st, { onDeep, onRun }),
    related,
    moreHref: signedIn ? '/sonar/saved' : null,
    sources: deskSourceRows(sources, Infinity),
    sourceCount: sources.length,
    anchorSources: congress,
  });
  const followUps = congress ? politicianFollowUps(live.dossier, live?.related) : live?.related;
  return (
    <SonarAnswerFrame
      present={present}
      access={access}
      onDeep={onDeep}
      actions={messageActions}
      equity={equity}
      tools={tools}
      deepNote={deepNote}
      research={researchMenu({ signedIn })}
      queryBar={queryBar}
      followUps={<SonarRelatedQuestions questions={followUps} onAsk={onRun} />}
    >
      {congress ? (
        <div className="snr-cii snr-pb snr-pb--congress">
          <CongressProfileReport
            live={live}
            rows={layout.rows}
            headline={live.headline || null}
            paragraphs={congressParas}
            findings={congressFindings}
            notice={notice}
            actions={saveActions}
            onTicker={onRun ? (t) => onRun(t) : null}
          />
          {deepAction ? <div className="snr-bd-actions">{deepAction}</div> : null}
          {onFollowUp ? (
            <SonarFollowUp
              context={followUpContext({
                question: live.rawQuery || live.query,
                headline: live.headline || '',
                summary: live.summary || fullBrief.slice(0, 3).join(' '),
                subject: live.dossier?.name || '',
                ticker: '',
              })}
              onAsk={onFollowUp}
              onRestore={onRestore}
              currentId={sessionId}
            />
          ) : null}
        </div>
      ) : (
        <div
          className="snr-cii snr-board snr-pb"
          role="region"
          aria-label={`${live.query}: answer`}
        >
          <AnswerGrid
            cells={cells.map((c) => ({
              ...c,
              cellId: anchors.get(c.id),
              className: `snr-bd-cell snr-bd-cell--${c.id}`,
            }))}
          />
          {/* More depth is offered after the answer, not between the conclusion and its chart. */}
          {!lead && deepAction ? <div className="snr-bd-actions">{deepAction}</div> : null}
          {onFollowUp ? (
            <SonarFollowUp
              context={followUpContext({
                question: live.rawQuery || live.query,
                headline: live.headline || companyBrief(live.answer).headline || '',
                summary: live.summary || answerParagraphs(live.answer, 3).join(' '),
                subject: live.dossier?.name || '',
                ticker: live.dossier?.ticker || '',
              })}
              onAsk={onFollowUp}
              onRestore={onRestore}
              currentId={sessionId}
            />
          ) : null}
        </div>
      )}
    </SonarAnswerFrame>
  );
}

export default SonarPingBoard;

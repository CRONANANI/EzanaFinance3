'use client';

/**
 * The cards a member can place on the Command Center, grouped by the Team Hub
 * page they come from. Every card is the page's own section component, fed by
 * that page's own data hook (see sources.jsx), so a card on the Command Center
 * shows exactly what it shows on its page, scoped the same way by the server.
 *
 * `allow(ctx)` is the client-side display rule for who may place a card. It
 * mirrors the page's existing checks (analytics access for the attention map
 * and fund data health, a manager role for the workload board). The server
 * checks every request again, and a card whose data comes back forbidden says
 * so instead of showing an empty council.
 */
import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useOrg } from '@/contexts/OrgContext';
import { TEAM_HUB_NAV } from '@/components/org/team-hub-nav';
import { benchmarkInfo, fmtDate } from '@/lib/org-command-center';
import { headlineOf } from '@/lib/org-fund-analytics-model';
import { changeRows, flagRoutingRows, buildStructure, successionRows } from '@/lib/org-chart-model';
import { STATUS_LABEL, fmtDay, todayOf } from '@/lib/org-assignments-model';
import { workSummary } from '@/lib/org-assignments-board';
import { Section, SectionError, Skel } from '../parts';
import { FundPerformance } from '../FundPerformance';
import { AttentionList } from '../AttentionList';
import {
  CouncilSnapshot,
  FundDataHealth,
  KpiStrips,
  SectorTeams,
  SetupChecklist,
  SevenDayDigest,
  UpcomingDates,
} from '../Sections';
import { RelevantResearchSection } from '@/components/org/dossiers/RelevantResearchSection';
import { Performance } from '@/components/org/fund-analytics/Performance';
import { ScorecardDialog } from '@/components/org/fund-analytics/ScorecardDialog';
import {
  AttentionMap,
  CouncilStanding,
  CoverageGaps,
  HoldingAttribution,
  Leaderboard,
  PitchFunnel,
  PitchOutcomes,
  SectorTable,
  SinceLastMeeting,
} from '@/components/org/fund-analytics/Sections';
import { Workload } from '@/components/org/assignments/Workload';
import { MiniCalendar } from '@/components/org/assignments/Calendars';
import { FlagRouting, RecentChanges, Succession } from '@/components/org/org-chart/Sections';
import { useSource } from './sources';

/* ── Shared bits ─────────────────────────────────────────────────────────── */

const slug = (t) =>
  String(t)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

/** Shown in place of a card whose page data has not been requested yet (the
 *  source switches on as soon as the card is placed, so this is brief). */
function Waiting({ title }) {
  return (
    <Section id={`occ-wait-${slug(title)}`} title={title}>
      <div aria-busy="true">
        <Skel w="70%" />
        <Skel w="45%" />
      </div>
    </Section>
  );
}

function Forbidden({ title }) {
  return (
    <Section id={`occ-forbidden-${slug(title)}`} title={title}>
      <p className="tcc-state">
        <i className="bi bi-lock" aria-hidden="true" />
        <span>Your role does not include this card&apos;s data.</span>
      </p>
    </Section>
  );
}

/* ── Command Center ──────────────────────────────────────────────────────── */

function useCc() {
  return useSource('cc');
}

function CcKpis() {
  const cc = useCc();
  const { canManage } = useOrg();
  if (!cc) return <Waiting title="Council figures" />;
  const r = cc.resource;
  return (
    <KpiStrips
      summary={r('summary')}
      tasks={r('tasks')}
      meetings={r('meetings')}
      assignments={r('assignments')}
      showBreaches={canManage}
    />
  );
}

function CcFundPerformance() {
  const cc = useCc();
  if (!cc) return <Waiting title="Fund performance" />;
  return <FundPerformance summary={cc.resource('summary')} onRetry={() => cc.retry('summary')} />;
}

function CcAttention() {
  const cc = useCc();
  const { orgRole, orgData, canManage } = useOrg();
  if (!cc) return <Waiting title="Needs your attention" />;
  const r = cc.resource;
  const tasks = r('tasks');
  const member = orgData?.member || null;
  return (
    <AttentionList
      role={orgRole}
      userId={tasks.data?.viewer?.userId || member?.user_id || null}
      teamId={member?.team_id || null}
      canManage={canManage}
      tasks={tasks}
      assignments={r('assignments')}
      meetings={r('meetings')}
      summary={r('summary')}
      onRetry={() => cc.retry('tasks')}
      onStatusChange={cc.changeTaskStatus}
      taskError={cc.taskError}
      onDismissError={cc.clearTaskError}
    />
  );
}

function CcUpcoming() {
  const cc = useCc();
  if (!cc) return <Waiting title="Upcoming dates" />;
  const r = cc.resource;
  return (
    <UpcomingDates
      summary={r('summary')}
      tasks={r('tasks')}
      meetings={r('meetings')}
      assignments={r('assignments')}
      onRetry={() => cc.retry('tasks', 'meetings', 'assignments')}
    />
  );
}

function CcDigest() {
  const cc = useCc();
  if (!cc) return <Waiting title="Seven-day digest" />;
  return <SevenDayDigest digest={cc.resource('digest')} onRetry={() => cc.retry('digest')} />;
}

function CcSectorTeams() {
  const cc = useCc();
  if (!cc) return <Waiting title="Sector teams" />;
  return <SectorTeams summary={cc.resource('summary')} onRetry={() => cc.retry('summary')} />;
}

function CcSetup() {
  const cc = useCc();
  const { canManage } = useOrg();
  if (!cc) return <Waiting title="Setup checklist" />;
  return (
    <SetupChecklist
      setup={cc.resource('setup')}
      canAct={canManage}
      onRetry={() => cc.retry('setup')}
    />
  );
}

function CcSnapshot() {
  const cc = useCc();
  const { orgRole } = useOrg();
  if (!cc) return <Waiting title="Council snapshot" />;
  return (
    <CouncilSnapshot
      summary={cc.resource('summary')}
      role={orgRole}
      onRetry={() => cc.retry('summary')}
    />
  );
}

function CcHealth() {
  const cc = useCc();
  if (!cc) return <Waiting title="Fund data health" />;
  const health = cc.resource('health');
  if (health.status === 'forbidden') return <Forbidden title="Fund data health" />;
  return <FundDataHealth health={health} onRetry={() => cc.retry('health')} />;
}

function CcResearch() {
  return <RelevantResearchSection />;
}

/* ── Fund Analytics ──────────────────────────────────────────────────────── */

function useFund() {
  return useSource('fund');
}

function FundPerformanceCard() {
  const fa = useFund();
  if (!fa) return <Waiting title="Performance" />;
  const fund = fa.resource('fund');
  const d = fund.data;
  const headline = headlineOf(d);
  const bench = benchmarkInfo(d?.performance);
  const rangeText =
    headline.source === 'records' ? `${fmtDate(headline.start)} to ${fmtDate(headline.end)}` : null;
  return (
    <Performance
      fund={fund}
      bench={bench}
      headline={headline}
      rangeText={rangeText}
      onRetry={() => fa.retry('fund')}
    />
  );
}

/** A Fund Analytics section that takes `fund` and `onRetry`. */
function fundCard(Component, title) {
  function FundCard() {
    const fa = useFund();
    if (!fa) return <Waiting title={title} />;
    return <Component fund={fa.resource('fund')} onRetry={() => fa.retry('fund')} />;
  }
  FundCard.displayName = `FundCard(${title})`;
  return FundCard;
}

function FundLeaderboard() {
  const fa = useFund();
  const [scoreFor, setScoreFor] = useState(null);
  if (!fa) return <Waiting title="Analyst leaderboard" />;
  return (
    <>
      <Leaderboard
        fund={fa.resource('fund')}
        onOpen={setScoreFor}
        onRetry={() => fa.retry('fund')}
      />
      <ScorecardDialog
        member={scoreFor}
        sample={scoreFor ? fa.sampleScorecard?.(scoreFor.member_id) : undefined}
        onClose={() => setScoreFor(null)}
      />
    </>
  );
}

function FundAttentionMap() {
  const fa = useFund();
  if (!fa) return <Waiting title="Team attention map" />;
  const attention = fa.resource('attention');
  if (attention.status === 'forbidden') return <Forbidden title="Team attention map" />;
  return <AttentionMap attention={attention} onRetry={() => fa.retry('attention')} />;
}

function FundStanding() {
  const fa = useFund();
  if (!fa) return <Waiting title="Council standing" />;
  return (
    <CouncilStanding standing={fa.resource('standing')} onRetry={() => fa.retry('standing')} />
  );
}

/* ── Assignments ─────────────────────────────────────────────────────────── */

function useBoard(title) {
  const src = useSource('assignments');
  if (!src) return { node: <Waiting title={title} /> };
  const { board } = src;
  if (board.status === 'loading' && !board.data) return { node: <Waiting title={title} /> };
  if (board.status === 'forbidden') return { node: <Forbidden title={title} /> };
  if (board.status === 'error')
    return {
      node: (
        <Section id={`occ-err-${slug(title)}`} title={title}>
          <SectionError message="Assignments did not load." onRetry={() => src.retry()} />
        </Section>
      ),
    };
  return { board: board.data };
}

function AssignmentsWorkload() {
  const { node, board } = useBoard('Workload by team and cohort');
  const refs = useMemo(
    () => ({
      roster: board?.roster || [],
      teams: board?.teams || [],
      cohorts: board?.cohorts || [],
    }),
    [board],
  );
  if (node) return node;
  if (!board?.viewer?.canAssign) return <Forbidden title="Workload by team and cohort" />;
  return <Workload assignments={board.assignments || []} refs={refs} />;
}

function AssignmentsCalendar() {
  const router = useRouter();
  const [cursor, setCursor] = useState(() => todayOf().cursor);
  const { node, board } = useBoard('Assignment calendar');
  const open = useCallback(
    (a) => router.push(`/org-team-hub/assignments?a=${encodeURIComponent(a.id)}`),
    [router],
  );
  if (node) return node;
  return (
    <Section id="occ-assign-cal" title="Assignment calendar">
      <MiniCalendar
        assignments={board.assignments || []}
        cursor={cursor}
        onCursor={setCursor}
        onOpen={open}
      />
    </Section>
  );
}

/* The Command Center's work summary: counts from the same assignment records the
   Assignments page shows, and a way into its Board. No tasks of its own. */
const BOARD_HREF = '/org-team-hub/assignments?view=board';

function AssignmentsWorkSummary() {
  const title = 'My work';
  const { node, board } = useBoard(title);
  const sum = useMemo(() => workSummary(board?.assignments || [], board?.viewer || {}), [board]);
  if (node) return node;
  const tiles = [
    {
      key: 'assigned',
      label: 'Assigned',
      full: 'Assigned to you',
      icon: 'bi-person-check',
      count: sum.assigned.length,
      href: `${BOARD_HREF}&tab=mine`,
    },
    {
      key: 'review',
      label: sum.reviewer ? 'To review' : 'In review',
      full: sum.reviewer ? 'Awaiting your review' : 'Your work awaiting review',
      icon: 'bi-eye',
      count: sum.review.length,
      href: sum.reviewer ? BOARD_HREF : `${BOARD_HREF}&tab=mine`,
    },
    {
      key: 'overdue',
      label: 'Overdue',
      full: 'Overdue',
      icon: 'bi-exclamation-circle',
      count: sum.overdue.length,
      href: sum.reviewer ? BOARD_HREF : `${BOARD_HREF}&tab=mine`,
      tone: sum.overdue.length ? 'neg' : null,
    },
    {
      key: 'upcoming',
      label: 'Due in 7 days',
      full: 'Due in the next 7 days',
      icon: 'bi-calendar-event',
      count: sum.upcoming.length,
      href: sum.reviewer ? BOARD_HREF : `${BOARD_HREF}&tab=mine`,
    },
  ];
  const overdueIds = new Set(sum.overdue.map((a) => a.id));
  return (
    <Section
      id="occ-work-summary"
      title={title}
      aside={
        <Link href={BOARD_HREF} className="occ-work__open">
          Open Task Board
          <i className="bi bi-arrow-right" aria-hidden="true" />
        </Link>
      }
    >
      <ul className="occ-work__tiles">
        {tiles.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              className="occ-work__tile"
              aria-label={`${t.full}: ${t.count}. Open in the task board`}
            >
              <i className={`bi ${t.icon}`} aria-hidden="true" />
              <span className="occ-work__label">{t.label}</span>
              <span className={`occ-work__count${t.tone ? ` tcc-${t.tone}` : ''}`}>{t.count}</span>
            </Link>
          </li>
        ))}
      </ul>
      {sum.next.length ? (
        <ul className="occ-work__list" aria-label="Overdue and upcoming deadlines">
          {sum.next.map((a) => {
            const late = overdueIds.has(a.id);
            return (
              <li key={a.id}>
                <Link
                  href={`${BOARD_HREF}&a=${encodeURIComponent(a.id)}`}
                  className="occ-work__row"
                >
                  <span className="occ-work__title">{a.title}</span>
                  <span className="occ-work__status">{STATUS_LABEL[a.status] || a.status}</span>
                  <span className={`occ-work__due${late ? ' tcc-neg' : ''}`}>
                    {late ? (
                      <>
                        <i className="bi bi-exclamation-circle" aria-hidden="true" /> Overdue,{' '}
                      </>
                    ) : (
                      'Due '
                    )}
                    {fmtDay(a.due_date)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="tcc-state">
          <i className="bi bi-check2-circle" aria-hidden="true" />
          <span>Nothing overdue or due in the next 7 days.</span>
        </p>
      )}
    </Section>
  );
}

/* ── Org Chart ───────────────────────────────────────────────────────────── */

function useChartModel() {
  const src = useSource('chart');
  const chart = src ? src.resource('chart') : null;
  const model = useMemo(() => {
    const members = chart?.data?.members || [];
    const structure = buildStructure({ members, teams: chart?.data?.teams || [] });
    return {
      routing: flagRoutingRows(members, structure),
      succession: successionRows(members),
      changes: changeRows(chart?.data?.changes, members),
    };
  }, [chart?.data]);
  return { src, chart, model };
}

function useOpenOrgChart() {
  const router = useRouter();
  return useCallback(() => router.push('/org-team-hub/org-chart'), [router]);
}

function ChartRouting() {
  const { src, chart, model } = useChartModel();
  const open = useOpenOrgChart();
  if (!src) return <Waiting title="Flag routing" />;
  return (
    <FlagRouting
      chart={chart}
      rows={model.routing}
      onOpen={open}
      onRetry={() => src.retry('chart')}
    />
  );
}

function ChartSuccession() {
  const { src, chart, model } = useChartModel();
  const { canManage } = useOrg();
  const open = useOpenOrgChart();
  if (!src) return <Waiting title="Succession" />;
  return (
    <Succession
      chart={chart}
      rows={model.succession}
      canManage={canManage}
      onOpen={open}
      onRetry={() => src.retry('chart')}
    />
  );
}

function ChartChanges() {
  const { src, chart, model } = useChartModel();
  if (!src) return <Waiting title="Recent rank changes" />;
  return (
    <RecentChanges
      chart={chart}
      rows={model.changes}
      logFailed={chart.status === 'ready' && chart.data?.changes === null}
      onRetry={() => src.retry('chart')}
    />
  );
}

/* ── Registry ────────────────────────────────────────────────────────────── */

const everyone = () => true;
const analytics = (ctx) => ctx.canSeeAnalytics;
const managers = (ctx) => ctx.canManage;

const navOf = (key) => TEAM_HUB_NAV.find((n) => n.key === key) || {};

/** Pages in the picker, in Team Hub sidebar order, labels from the sidebar. */
export const CANVAS_PAGES = [
  { id: 'command-center', nav: 'commandCenter' },
  { id: 'fund-analytics', nav: 'fundAnalytics' },
  { id: 'assignments', nav: 'assignments' },
  { id: 'org-chart', nav: 'orgChart' },
].map((p) => ({
  ...p,
  label: navOf(p.nav).label,
  icon: navOf(p.nav).icon,
  href: navOf(p.nav).href,
}));

/**
 * id      stable id, stored in the member's layout
 * page    CANVAS_PAGES id
 * source  the data source the card reads (sources.jsx), or null
 * w/minW  default and minimum span on the 12-column canvas
 */
export const CANVAS_CARDS = [
  // Command Center
  {
    id: 'cc-kpis',
    page: 'command-center',
    source: 'cc',
    title: 'Council figures',
    blurb:
      'Fund value, return, excess return, open tasks, items due this week and team members, in one strip.',
    icon: 'bi-speedometer2',
    w: 12,
    minW: 6,
    allow: everyone,
    Card: CcKpis,
  },
  {
    id: 'cc-performance',
    page: 'command-center',
    source: 'cc',
    title: 'Fund performance',
    blurb: 'The fund’s value over time against the same cost in its benchmark.',
    icon: 'bi-graph-up-arrow',
    w: 7,
    minW: 5,
    allow: everyone,
    Card: CcFundPerformance,
  },
  {
    id: 'cc-attention',
    page: 'command-center',
    source: 'cc',
    title: 'Needs your attention',
    blurb: 'Tasks, assignments and meetings that need you, scoped to your role.',
    icon: 'bi-bell',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: CcAttention,
  },
  {
    id: 'cc-upcoming',
    page: 'command-center',
    source: 'cc',
    title: 'Upcoming dates',
    blurb: 'Deadlines and meetings coming up across the council.',
    icon: 'bi-calendar3',
    w: 7,
    minW: 4,
    allow: everyone,
    Card: CcUpcoming,
  },
  {
    id: 'cc-digest',
    page: 'command-center',
    source: 'cc',
    title: 'Seven-day digest',
    blurb: 'What changed in the council over the last week.',
    icon: 'bi-journal-text',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: CcDigest,
  },
  {
    id: 'cc-research',
    page: 'command-center',
    source: null,
    title: 'Research needing attention',
    blurb: 'Research dossiers that need you.',
    icon: 'bi-archive',
    w: 12,
    minW: 6,
    allow: everyone,
    Card: CcResearch,
  },
  {
    id: 'cc-sector-teams',
    page: 'command-center',
    source: 'cc',
    title: 'Sector teams',
    blurb: 'Sector teams ranked by return.',
    icon: 'bi-people',
    w: 7,
    minW: 5,
    allow: everyone,
    Card: CcSectorTeams,
  },
  {
    id: 'cc-setup',
    page: 'command-center',
    source: 'cc',
    title: 'Setup checklist',
    blurb: 'The steps left to finish setting up the council.',
    icon: 'bi-list-check',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: CcSetup,
  },
  {
    id: 'cc-snapshot',
    page: 'command-center',
    source: 'cc',
    title: 'Council snapshot',
    blurb: 'The council’s key facts at a glance.',
    icon: 'bi-building',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: CcSnapshot,
  },
  {
    id: 'cc-health',
    page: 'command-center',
    source: 'cc',
    title: 'Fund data health',
    blurb: 'How fresh and complete the fund records are.',
    icon: 'bi-heart-pulse',
    w: 6,
    minW: 4,
    allow: analytics,
    Card: CcHealth,
  },
  // Fund Analytics
  {
    id: 'fa-performance',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Performance',
    blurb: 'Fund return against the benchmark, with the excess return.',
    icon: 'bi-graph-up',
    w: 7,
    minW: 5,
    allow: everyone,
    Card: FundPerformanceCard,
  },
  {
    id: 'fa-sectors',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Current holdings by sector',
    blurb: 'Holdings by sector, with each sector’s gain or loss and its portfolio manager.',
    icon: 'bi-pie-chart',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: fundCard(SectorTable, 'Current holdings by sector'),
  },
  {
    id: 'fa-leaderboard',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Analyst leaderboard',
    blurb: 'Analysts ranked by contribution, with each analyst’s scorecard.',
    icon: 'bi-trophy',
    w: 7,
    minW: 5,
    allow: everyone,
    Card: FundLeaderboard,
  },
  {
    id: 'fa-coverage',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Coverage gaps',
    blurb: 'Current holdings with no analyst pitch on file.',
    icon: 'bi-binoculars',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: fundCard(CoverageGaps, 'Coverage gaps'),
  },
  {
    id: 'fa-funnel',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Pitch funnel',
    blurb: 'Every pitch the council has received, stage by stage.',
    icon: 'bi-funnel',
    w: 5,
    minW: 4,
    allow: everyone,
    Card: fundCard(PitchFunnel, 'Pitch funnel'),
  },
  {
    id: 'fa-attribution',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Holding attribution',
    blurb: 'The top contributors and detractors among the fund’s holdings.',
    icon: 'bi-bar-chart-line',
    w: 12,
    minW: 6,
    allow: everyone,
    Card: fundCard(HoldingAttribution, 'Holding attribution'),
  },
  {
    id: 'fa-outcomes',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Pitch outcomes',
    blurb: 'Each pitch’s price change since the decision, against the benchmark.',
    icon: 'bi-check2-square',
    w: 12,
    minW: 6,
    allow: everyone,
    Card: fundCard(PitchOutcomes, 'Pitch outcomes'),
  },
  {
    id: 'fa-attention',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Team attention map',
    blurb: 'Where each team’s attention is going.',
    icon: 'bi-grid-3x3',
    w: 12,
    minW: 6,
    allow: analytics,
    Card: FundAttentionMap,
  },
  {
    id: 'fa-standing',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Council standing',
    blurb: 'The council’s rank and return in its open competition.',
    icon: 'bi-bar-chart-steps',
    w: 4,
    minW: 3,
    allow: everyone,
    Card: FundStanding,
  },
  {
    id: 'fa-since-meeting',
    page: 'fund-analytics',
    source: 'fund',
    title: 'Since last meeting',
    blurb: 'What changed in the fund since the council last met.',
    icon: 'bi-clock-history',
    w: 4,
    minW: 3,
    allow: everyone,
    Card: fundCard(SinceLastMeeting, 'Since last meeting'),
  },
  // Assignments
  {
    id: 'as-work-summary',
    page: 'assignments',
    source: 'assignments',
    title: 'My work',
    blurb: 'Your assigned, in-review, overdue and upcoming work, with a link to the task board.',
    icon: 'bi-list-check',
    w: 6,
    minW: 4,
    allow: everyone,
    Card: AssignmentsWorkSummary,
  },
  {
    id: 'as-calendar',
    page: 'assignments',
    source: 'assignments',
    title: 'Assignment calendar',
    blurb: 'This month’s assignment due dates. Pick one to open it.',
    icon: 'bi-calendar-week',
    w: 6,
    minW: 4,
    allow: everyone,
    Card: AssignmentsCalendar,
  },
  {
    id: 'as-workload',
    page: 'assignments',
    source: 'assignments',
    title: 'Workload by team and cohort',
    blurb: 'Open and overdue work per sector team and cohort.',
    icon: 'bi-kanban',
    w: 6,
    minW: 4,
    allow: managers,
    Card: AssignmentsWorkload,
  },
  // Org Chart
  {
    id: 'oc-routing',
    page: 'org-chart',
    source: 'chart',
    title: 'Flag routing',
    blurb: 'Who a flag on a holding goes to, team by team.',
    icon: 'bi-signpost-split',
    w: 6,
    minW: 4,
    allow: everyone,
    Card: ChartRouting,
  },
  {
    id: 'oc-succession',
    page: 'org-chart',
    source: 'chart',
    title: 'Succession',
    blurb: 'Term end dates and graduating members.',
    icon: 'bi-arrow-repeat',
    w: 6,
    minW: 4,
    allow: everyone,
    Card: ChartSuccession,
  },
  {
    id: 'oc-changes',
    page: 'org-chart',
    source: 'chart',
    title: 'Recent rank changes',
    blurb: 'The latest rank changes in the council.',
    icon: 'bi-clock',
    w: 6,
    minW: 4,
    allow: everyone,
    Card: ChartChanges,
  },
];

/** The cards this member may place. */
export function allowedCards(ctx) {
  return CANVAS_CARDS.filter((c) => c.allow(ctx));
}

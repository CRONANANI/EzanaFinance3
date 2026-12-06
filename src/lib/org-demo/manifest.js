/**
 * The demonstration council's manifest: every org page's sample bundle,
 * built for one viewer, with the counts each page shows.
 *
 * Used by scripts/check-org-demo-consistency.mjs (the cross-page checks) and
 * by docs/org/COMPLETE_INTERCONNECTED_DEMO_COUNCIL.md (the published counts),
 * so the numbers in the documentation are computed, never typed in.
 *
 * Server or script use only: it imports every sample generator. Nothing here
 * reads or writes the database.
 */
import { DEMO_COUNCIL, DEMO_VERSION } from './council.js';
import { DEMO_ALUMNI, DEMO_FORMER, DEMO_MEMBERS } from './people.js';
import { buildAlternativeMarketsSample } from '../org-alternative-markets-sample.js';
import { buildAssignmentsSample } from '../org-assignments-sample.js';
import { buildOrgChartSample } from '../org-chart-sample.js';
import { buildCohortsSample } from '../org-cohorts-sample.js';
import { buildCommandCenterSample } from '../org-command-center-sample.js';
import { buildCommunitySample } from '../org-community-sample.js';
import { buildCompanyResearchSample } from '../org-company-research-sample.js';
import { buildCompetitionsSample } from '../org-competitions-sample.js';
import { buildComplianceSample } from '../org-compliance-sample.js';
import { buildCouncilRankingsSample } from '../org-council-rankings-sample.js';
import { buildEzanaEchoSample } from '../org-ezana-echo-sample.js';
import { buildFundAnalyticsSample } from '../org-fund-analytics-sample.js';
import { buildGlobalMarketSample } from '../org-global-market-sample.js';
import { buildGradesSample } from '../org-grades-sample.js';
import { buildLearningCouncilSample } from '../org-learning-sample.js';
import { buildMeetingsSample } from '../org-meetings-sample.js';
import { buildMockPortfolioSample } from '../org-mock-portfolio-sample.js';
import { buildPermissionsSample } from '../org-permissions-sample.js';
import { buildPitchPipelineSample } from '../org-pitch-pipeline-sample.js';
import { buildQuantLabSample } from '../org-quant-lab-sample.js';
import { buildRecognitionSample } from '../org-recognition-sample.js';
import { buildReportsSample } from '../org-reports-sample.js';
import { buildResearchLibrarySample } from '../org-research-library-sample.js';
import { buildSonarResearchSample } from '../org-sonar-research-sample.js';
import { buildTradingDeskSample } from '../org-trading-desk-sample.js';
import { buildWatchlistSample } from '../org-watchlist-sample.js';

/** Every org page with a sample mode: [page, route, builder]. */
export const DEMO_PAGES = [
  ['Command Center', '/org-team-hub', buildCommandCenterSample],
  ['Trading Desk', '/org-trading', buildTradingDeskSample],
  ['Fund Analytics', '/org-team-hub/fund-analytics', buildFundAnalyticsSample],
  ['Org Chart', '/org-team-hub/org-chart', buildOrgChartSample],
  ['Pitch Pipeline', '/org-team-hub/pitches', buildPitchPipelineSample],
  ['Research Library', '/org-team-hub/research-library', buildResearchLibrarySample],
  ['Assignments', '/org-team-hub/assignments', buildAssignmentsSample],
  ['Meetings', '/org-team-hub/meetings', buildMeetingsSample],
  ['Grades', '/org-team-hub/grades', buildGradesSample],
  ['Team Permissions', '/org-team-hub/permissions', buildPermissionsSample],
  ['Compliance', '/org-team-hub/compliance', buildComplianceSample],
  ['Cohorts', '/org-team-hub/cohorts', buildCohortsSample],
  ['Recognition', '/org-team-hub/recognition', buildRecognitionSample],
  ['Competitions', '/org-competitions', buildCompetitionsSample],
  ['Council Rankings', '/council-rankings', buildCouncilRankingsSample],
  ['Reports', '/org-team-hub/reports', buildReportsSample],
  ['Sonar Research', '/org-team-hub/sonar', buildSonarResearchSample],
  ['Council Watch (Watchlist)', '/watchlist', buildWatchlistSample],
  ['Community', '/community', buildCommunitySample],
  ['Company Research', '/company-research', buildCompanyResearchSample],
  ['Ezana Echo (council)', '/ezana-echo', buildEzanaEchoSample],
  ['Global Market', '/market-analysis', buildGlobalMarketSample],
  ['Alternative Markets', '/alternative-markets', buildAlternativeMarketsSample],
  ['Learning Center (council)', '/learning-center', buildLearningCouncilSample],
  ['Mock Portfolio', '/trading/mock', buildMockPortfolioSample],
  ['Quant Lab', '/for-the-quants', buildQuantLabSample],
];

const len = (x) => (Array.isArray(x) ? x.length : 0);

/** The headline counts a presenter can quote, computed from the bundles. */
export function demoCounts(bundles) {
  const b = bundles;
  const desk = b['Trading Desk'];
  const pipe = b['Pitch Pipeline'].raw;
  const lib = b['Research Library'];
  const work = b.Assignments.board;
  const meet = b.Meetings.list;
  const grades = b.Grades;
  const coh = b.Cohorts;
  const comp = b.Competitions;
  return {
    activeMembers: len(desk.roster.members),
    executives: desk.roster.members.filter((m) => m.role === 'executive').length,
    portfolioManagers: desk.roster.members.filter((m) => m.role === 'portfolio_manager').length,
    analysts: desk.roster.members.filter((m) => m.role === 'analyst').length,
    sectorTeams: len(desk.roster.teams),
    sectorsCovered: new Set(DEMO_MEMBERS.flatMap((p) => p.coverage)).size,
    formerMembers: DEMO_FORMER.length,
    alumni: DEMO_ALUMNI.length,
    holdings: len(desk.book.positions),
    fundValue: desk.summary.performance.total_value,
    flags: len(desk.flags),
    pitches: len(pipe.pitches),
    researchDocuments: len(lib.notes),
    researchComments: len(lib.comments),
    researchAttachments: len(lib.attachments),
    assignments: len(work.assignments),
    meetings: len(meet.meetings),
    gradeEntries: len(grades.grades),
    gradedRoster: len(grades.roster),
    complianceRules: len(b.Compliance.rules),
    complianceBreachesOpen: len(b.Compliance.violations),
    cohorts: len(coh.cohorts),
    applicants: len(coh.applicants),
    recognitions: len(b.Recognition.recognitions),
    competitionsEntered: len(comp.entered),
    competitionsHosted: len(comp.hosted),
    rankingRows: len(b['Council Rankings'].rows),
    savedReports: len(b.Reports.reports),
    sonarReports: len(b['Sonar Research'].raw.reports),
  };
}

/**
 * Build every page's bundle for one viewer.
 *
 * @param {{ userId?: string, memberId?: string, role?: string, tier?: string,
 *           displayName?: string, now?: number }} [viewer]
 */
export function buildDemoManifest(viewer = {}) {
  const who = {
    userId: viewer.userId || 'sample-user-me',
    memberId: viewer.memberId || 'sample-member-me',
    role: viewer.role || 'executive',
    tier: viewer.tier,
    displayName: viewer.displayName || 'Presenter',
    title: viewer.title,
    subRole: viewer.subRole,
    now: viewer.now ?? Date.now(),
  };
  const bundles = {};
  for (const [page, , build] of DEMO_PAGES) bundles[page] = build(who);
  return {
    council: DEMO_COUNCIL,
    version: DEMO_VERSION,
    viewer: who,
    pages: DEMO_PAGES.map(([page, route]) => ({ page, route })),
    bundles,
    counts: demoCounts(bundles),
  };
}

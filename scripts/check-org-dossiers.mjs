/**
 * Research Dossiers (org Research Library + Quant Lab), Nov 2026.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-org-dossiers.mjs
 *
 * The pure model decides visibility mirrors, capabilities, lifecycle,
 * completeness, the cover, relevance and quant provenance, so most of the
 * acceptance list is tested here deterministically. Source checks pin the
 * security shape of the migration and the routes (read-only RLS, private
 * bucket, entitlement gate, no model calls).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const M = await import('@/lib/org-dossiers-model');

const ORG_A = '11111111-1111-1111-1111-111111111111';
const ORG_B = '22222222-2222-2222-2222-222222222222';
const U_ANALYST = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const U_PM = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const U_EXEC = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const U_OTHER = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
const M_ANALYST = 'a0000000-0000-0000-0000-000000000001';
const M_PM = 'b0000000-0000-0000-0000-000000000002';
const M_EXEC = 'c0000000-0000-0000-0000-000000000003';
const M_OTHER = 'd0000000-0000-0000-0000-000000000004';
const T_METALS = 'e0000000-0000-0000-0000-000000000001';
const T_ENERGY = 'e0000000-0000-0000-0000-000000000002';

const ctx = (userId, memberId, role, teamId, extra = {}) => ({
  orgId: ORG_A,
  userId,
  memberId,
  role,
  teamId,
  memberships: [],
  perms: { upload: true, approve: false },
  ...extra,
});
const ANALYST = ctx(U_ANALYST, M_ANALYST, 'analyst', T_METALS);
const PM = ctx(U_PM, M_PM, 'portfolio_manager', T_METALS, {
  perms: { upload: true, approve: true },
});
const EXEC = ctx(U_EXEC, M_EXEC, 'executive', null);
const OTHER = ctx(U_OTHER, M_OTHER, 'analyst', T_ENERGY);

const dossier = (over = {}) => ({
  id: 'f0000000-0000-0000-0000-000000000001',
  org_id: ORG_A,
  scope: 'org',
  workspace: 'research',
  team_id: T_METALS,
  title: 'Copper Sector Investment Thesis (sample)',
  dossier_type: 'investment_pitch',
  sector: 'Metals & Mining',
  tickers: ['FCX', 'SCCO'],
  created_by: U_ANALYST,
  owner_member_id: M_ANALYST,
  responsible_pm_member_id: M_PM,
  reviewer_member_id: null,
  status: 'draft',
  visibility: 'team',
  revision: 1,
  snapshot_revision: null,
  approved_revision: null,
  updated_at: '2026-11-20T12:00:00Z',
  created_at: '2026-11-01T12:00:00Z',
  ...over,
});
const deliv = (id, type, over = {}) => ({
  id,
  title: M.deliverableTypeOf(type).label,
  deliverable_type: type,
  source_kind: 'file',
  original_filename: `${type}.pdf`,
  completion_status: 'uploaded',
  review_status: 'not_reviewed',
  sort_order: 0,
  version: 1,
  ...over,
});

/* ── Visibility mirrors and cross-org ─────────────────────────────────── */

test('team dossier: desk member reads, other desk analyst does not, managers do', () => {
  const d = dossier();
  assert.equal(M.canReadDossier(d, ANALYST), true);
  assert.equal(M.canReadDossier(d, OTHER), false);
  assert.equal(M.canReadDossier(d, PM), true);
  assert.equal(M.canReadDossier(d, EXEC), true);
});

test('cross-organization access is denied even for an executive', () => {
  const d = dossier({ org_id: ORG_B, visibility: 'org' });
  assert.equal(M.canReadDossier(d, EXEC), false);
  assert.deepEqual(M.capabilitiesFor(d, EXEC).canEdit, false);
});

test('organization-visible dossier is readable across desks (cross-desk research)', () => {
  assert.equal(M.canReadDossier(dossier({ visibility: 'org' }), OTHER), true);
});

test('private draft and collaborators: executives do not see them unless named', () => {
  const priv = dossier({ visibility: 'private', responsible_pm_member_id: null });
  assert.equal(M.canReadDossier(priv, EXEC), false);
  const collab = dossier({ visibility: 'collaborators', responsible_pm_member_id: null });
  assert.equal(M.canReadDossier(collab, EXEC), false);
  assert.equal(
    M.canReadDossier(collab, {
      ...OTHER,
      memberships: [{ user_id: U_OTHER, member_role: 'viewer' }],
    }),
    true,
  );
});

test('personal dossiers are private to their owner, whatever the org role', () => {
  const p = dossier({ scope: 'personal', org_id: null, team_id: null, visibility: 'private' });
  assert.equal(M.canReadDossier(p, ANALYST), true);
  assert.equal(M.canReadDossier(p, EXEC), false);
  assert.equal(M.canReadDossier(p, PM), false);
  const caps = M.capabilitiesFor(p, ANALYST);
  assert.equal(caps.canEdit, true);
  assert.equal(caps.canApprove, false);
  assert.equal(caps.canSubmit, false);
  assert.equal(caps.canShare, true);
  assert.equal(M.capabilitiesFor(p, EXEC).canEdit, false);
});

test('personalizeInput strips every organizational seat and forces private', () => {
  const out = M.personalizeInput({
    visibility: 'org',
    team_id: T_METALS,
    pitch_id: T_METALS,
    reviewer_member_id: M_PM,
    assignment_ids: [T_METALS],
  });
  assert.equal(out.visibility, 'private');
  assert.equal(out.team_id, null);
  assert.equal(out.reviewer_member_id, null);
  assert.deepEqual(out.assignment_ids, []);
});

/* ── Capabilities: actions follow permissions, not role names ─────────── */

test('a PM without the approve right cannot approve; with it they can, never as author', () => {
  const d = dossier({ status: 'under_review' });
  const pmNoRight = { ...PM, perms: { upload: true, approve: false } };
  assert.equal(M.capabilitiesFor(d, pmNoRight).canApprove, false);
  assert.equal(M.capabilitiesFor(d, PM).canApprove, true);
  const authored = dossier({ status: 'under_review', created_by: U_PM, owner_member_id: M_PM });
  assert.equal(M.capabilitiesFor(authored, PM).canApprove, false);
  assert.equal(M.capabilitiesFor(authored, EXEC).canApprove, true);
});

test('analysts cannot approve organizational research', () => {
  const d = dossier({
    status: 'under_review',
    created_by: U_OTHER,
    owner_member_id: M_OTHER,
    visibility: 'org',
  });
  assert.equal(M.capabilitiesFor(d, ANALYST).canApprove, false);
});

test('upload needs the upload_deliverables grant', () => {
  const noUpload = { ...ANALYST, perms: { upload: false, approve: false } };
  assert.equal(M.capabilitiesFor(dossier(), noUpload).canUpload, false);
  assert.equal(M.capabilitiesFor(dossier(), ANALYST).canUpload, true);
});

/* ── Lifecycle ─────────────────────────────────────────────────────────── */

test('draft submission goes to ready_for_review, or under_review with a reviewer', () => {
  const comp = { deliverableCount: 2, requiredMissing: 0 };
  const caps = M.capabilitiesFor(dossier(), ANALYST);
  assert.equal(
    M.transition('submit', dossier(), caps, { completeness: comp }).to,
    'ready_for_review',
  );
  const withRev = dossier({ reviewer_member_id: M_PM });
  assert.equal(M.transition('submit', withRev, caps, { completeness: comp }).to, 'under_review');
  const empty = M.transition('submit', dossier(), caps, { completeness: { deliverableCount: 0 } });
  assert.equal(empty.ok, false);
});

test('approval is blocked while a required deliverable is missing', () => {
  const d = dossier({ status: 'under_review' });
  const caps = M.capabilitiesFor(d, PM);
  const r = M.transition('approve', d, caps, {
    completeness: { requiredMissing: 1, deliverableCount: 2 },
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
  assert.equal(
    M.transition('approve', d, caps, { completeness: { requiredMissing: 0, deliverableCount: 4 } })
      .to,
    'approved',
  );
});

test('unauthorized review and approval are denied with 403', () => {
  const d = dossier({ status: 'under_review', visibility: 'org' });
  const caps = M.capabilitiesFor(d, OTHER);
  assert.equal(M.transition('request_revisions', d, caps).status, 403);
  assert.equal(M.transition('approve', d, caps).status, 403);
});

test('a change after approval opens a new revision that does not inherit the approval', () => {
  const approved = dossier({
    status: 'approved',
    revision: 2,
    snapshot_revision: 2,
    approved_revision: 2,
  });
  const patch = M.materialChange(approved);
  assert.equal(patch.revision, 3);
  assert.equal(patch.status, 'in_progress');
  const after = { ...approved, ...patch };
  assert.equal(after.approved_revision, 2);
  assert.equal(M.approvalIsStale(after), true);
});

test('editing a draft before any snapshot keeps the revision', () => {
  assert.deepEqual(M.materialChange(dossier()), { status: 'in_progress' });
});

test('dossier status and pitch stage are independent', () => {
  const src = fs.readFileSync('src/lib/org-dossiers-server.js', 'utf8');
  assert.equal(/from\('org_pitches'\)\s*\.update/.test(src), false);
});

/* ── Manifest, completeness, cover ────────────────────────────────────── */

const SIX = [
  deliv('d1', 'pitch_presentation', { sort_order: 0 }),
  deliv('d2', 'dcf_model', { sort_order: 1 }),
  deliv('d3', 'comparable_companies', { sort_order: 2 }),
  deliv('d4', 'sensitivity_analysis', { sort_order: 3 }),
  deliv('d5', 'investment_thesis', { sort_order: 4 }),
  deliv('d6', 'risk_assessment', { sort_order: 5 }),
];

test('cover lists the real contents in saved order with +N more', () => {
  const c = M.coverModel(dossier(), SIX, { capacity: 4 });
  assert.equal(c.items.length, 4);
  assert.equal(c.items[0].n, '01');
  assert.equal(c.items[0].label, 'Pitch Presentation');
  assert.equal(c.more, 2);
  assert.equal(c.countLabel, '6 Deliverables');
  assert.equal(c.eyebrow, 'METALS & MINING');
});

test('restricted deliverables appear without their names', () => {
  const c = M.coverModel(dossier(), SIX.slice(0, 2), { capacity: 6, restrictedCount: 1 });
  assert.equal(c.total, 3);
  assert.equal(c.items[2].label, 'Restricted deliverable');
  assert.equal(c.items[2].restricted, true);
  assert.equal(JSON.stringify(c).includes('secret'), false);
});

test('zero, one and twenty deliverables', () => {
  assert.equal(M.coverModel(dossier(), []).empty, true);
  assert.equal(M.coverModel(dossier(), SIX.slice(0, 1)).countLabel, '1 Deliverable');
  const twenty = Array.from({ length: 20 }, (_, i) => deliv(`x${i}`, 'other', { sort_order: i }));
  const c = M.coverModel(dossier(), twenty, { capacity: 6 });
  assert.equal(c.more, 14);
  assert.equal(M.previewSheets(twenty).length, 4);
});

test('reorder plan applies the client order and keeps unknown ids out', () => {
  const plan = M.reorderPlan(SIX, ['d6', 'd1', 'zzz']);
  assert.equal(plan[0].id, 'd6');
  assert.equal(plan[1].id, 'd1');
  assert.equal(plan.length, 6);
  assert.equal(
    plan.some((p) => p.id === 'zzz'),
    false,
  );
});

test('incomplete pitch package: two files present is not complete', () => {
  const reqs = M.DEFAULT_REQUIREMENTS.investment_pitch;
  const c = M.completeness(reqs, [deliv('a', 'pitch_presentation'), deliv('b', 'dcf_model')]);
  assert.equal(c.requiredTotal, 4);
  assert.equal(c.requiredPresent, 2);
  assert.equal(c.requiredMissing, 2);
  const risk = c.required.find((r) => r.key === 'risk');
  assert.equal(risk.state, 'missing');
});

test('uploaded, complete, reviewed and approved are separate states', () => {
  const reqs = [
    { key: 'deck', label: 'Deck', deliverable_type: 'pitch_presentation', required: true },
  ];
  const s = (over) =>
    M.completeness(reqs, [deliv('a', 'pitch_presentation', over)]).required[0].state;
  assert.equal(s({}), 'uploaded');
  assert.equal(s({ completion_status: 'complete' }), 'complete');
  assert.equal(s({ completion_status: 'complete', review_status: 'reviewed' }), 'reviewed');
  assert.equal(s({ review_status: 'approved' }), 'approved');
});

test('requirements are configurable and validated', () => {
  const ok = M.sanitizeRequirements([
    { label: 'Thesis', deliverable_type: 'investment_thesis', required: true },
  ]);
  assert.equal(ok.ok, true);
  assert.equal(ok.value[0].key, 'thesis');
  assert.equal(M.sanitizeRequirements([{ label: '' }]).ok, false);
  const orgSet = [{ dossier_type: 'investment_pitch', items: ok.value }];
  assert.equal(M.requirementsFor('investment_pitch', orgSet).length, 1);
});

/* ── Relevance: explainable, verified, never access ───────────────────── */

const RANK_CTX = {
  ...ANALYST,
  sectors: ['Metals & Mining'],
  coveredTickers: [],
  pitchIds: [],
  holdings: [],
  upcomingMeetings: {},
  memberships: {},
  viewerState: {},
};

test('Metals & Mining analyst sees desk research with an honest reason', () => {
  const d = dossier({
    created_by: U_OTHER,
    owner_member_id: M_OTHER,
    responsible_pm_member_id: null,
  });
  const r = M.scoreDossier(d, RANK_CTX);
  const keys = r.reasons.map((x) => x.key);
  assert.ok(keys.includes('desk'));
  assert.ok(keys.includes('sector'));
  assert.ok(r.score > 0);
});

test('an unrelated analyst gets no invented reason, and the view falls back to recent', () => {
  const d = dossier({
    visibility: 'org',
    created_by: U_PM,
    owner_member_id: M_PM,
    responsible_pm_member_id: null,
  });
  const otherCtx = {
    ...OTHER,
    sectors: [],
    coveredTickers: [],
    pitchIds: [],
    holdings: [],
    upcomingMeetings: {},
    memberships: {},
    viewerState: {},
  };
  assert.deepEqual(M.scoreDossier(d, otherCtx).reasons, []);
  const { rows, fallback } = M.applyView('relevant', M.rankDossiers([d], otherCtx), otherCtx);
  assert.equal(fallback, true);
  assert.equal(rows.length, 1);
});

test('PM sees research for assigned company coverage without being a contributor', () => {
  const d = dossier({
    tickers: ['NVDA'],
    team_id: T_ENERGY,
    sector: 'Technology',
    responsible_pm_member_id: null,
    created_by: U_OTHER,
    owner_member_id: M_OTHER,
  });
  const pmCtx = {
    ...PM,
    teamId: T_ENERGY === d.team_id ? null : PM.teamId,
    sectors: [],
    coveredTickers: ['NVDA'],
    pitchIds: [],
    holdings: [],
    upcomingMeetings: {},
    memberships: {},
    viewerState: {},
  };
  const keys = M.scoreDossier(d, pmCtx).reasons.map((x) => x.key);
  assert.ok(keys.includes('covered_ticker'));
});

test('executive sees committee research; reviewer sees "awaiting your review"', () => {
  const MEET = '90000000-0000-0000-0000-000000000009';
  const d = dossier({ meeting_id: MEET, dossier_type: 'ic_package' });
  const execCtx = {
    ...EXEC,
    sectors: [],
    coveredTickers: [],
    pitchIds: [],
    holdings: [],
    upcomingMeetings: { [MEET]: { category: 'ic' } },
    memberships: {},
    viewerState: {},
  };
  assert.ok(M.scoreDossier(d, execCtx).reasons.some((r) => r.key === 'meeting'));
  const inReview = dossier({ status: 'under_review', reviewer_member_id: M_PM });
  const pmCtx = {
    ...PM,
    sectors: [],
    coveredTickers: [],
    pitchIds: [],
    holdings: [],
    upcomingMeetings: {},
    memberships: {},
    viewerState: {},
  };
  assert.equal(M.scoreDossier(inReview, pmCtx).reasons[0].key, 'awaiting_review');
});

test('relevance only ranks the list it is given (it cannot add rows)', () => {
  const ranked = M.rankDossiers([dossier()], RANK_CTX);
  assert.equal(ranked.length, 1);
});

test('search covers metadata and visible deliverable titles only', () => {
  const d = dossier();
  assert.equal(M.applyFilters([d], {}, { q: 'copper' }).length, 1);
  assert.equal(M.applyFilters([d], {}, { q: 'secret memo', titlesByDossier: {} }).length, 0);
  assert.equal(
    M.applyFilters([d], {}, { q: 'secret memo', titlesByDossier: { [d.id]: ['Secret memo'] } })
      .length,
    1,
  );
});

/* ── Uploads ───────────────────────────────────────────────────────────── */

test('server-side file validation', () => {
  assert.equal(M.validateUpload('model.xlsx', 'application/octet-stream', 1000).ok, true);
  assert.equal(M.validateUpload('evil.exe', 'application/octet-stream', 1000).status, 415);
  assert.equal(M.validateUpload('fake.pdf', 'image/png', 1000).status, 415);
  assert.equal(M.validateUpload('big.pdf', 'application/pdf', 26 * 1024 * 1024).status, 413);
  assert.equal(M.validateUpload('empty.pdf', 'application/pdf', 0).status, 400);
  assert.equal(M.validateUpload('nb.ipynb', 'application/json', 10).ok, true);
  assert.equal(M.safeFileName('../../etc/passwd'), 'passwd');
  assert.equal(M.safeFileName('..hidden'), 'hidden');
});

/* ── Quant Lab ─────────────────────────────────────────────────────────── */

const RUN = {
  id: '70000000-0000-0000-0000-000000000007',
  strategy_id: '60000000-0000-0000-0000-000000000006',
  version_id: '50000000-0000-0000-0000-000000000005',
  status: 'completed',
  config: { startDate: '2015-01-01', endDate: '2024-12-31', commissionBps: 5 },
  engine_version: 'bt-2.3',
  metrics: { sharpe: 0.91 },
  completed_at: '2026-11-20T10:00:00Z',
};
const VERSION = {
  id: RUN.version_id,
  strategy_id: RUN.strategy_id,
  version: 3,
  spec_hash: 'abc123',
  spec: { universe: ['SPY', 'QQQ'], benchmark: 'SPY' },
};

test('backtest provenance copies stored facts and lists what is missing', () => {
  const p = M.buildProvenance('backtest_run', RUN, VERSION, {
    id: RUN.strategy_id,
    name: 'Momentum',
  });
  assert.equal(p.run_id, RUN.id);
  assert.equal(p.strategy_version, 3);
  assert.equal(p.period, '2015-01-01 to 2024-12-31');
  assert.equal(p.transaction_costs, 5);
  assert.equal(p.engine_version, 'bt-2.3');
  assert.deepEqual(p.metrics, { sharpe: 0.91 });
  const missing = M.missingProvenance(p);
  assert.ok(missing.includes('Slippage'));
  assert.ok(missing.includes('Risk-free rate'));
});

test('no metric is invented when the run stored none', () => {
  const p = M.buildProvenance('backtest_run', { ...RUN, metrics: null }, VERSION, null);
  assert.equal(p.metrics, null);
  const src = fs.readFileSync('src/lib/org-dossiers-model.js', 'utf8');
  assert.equal(/Math\.random/.test(src), false);
});

test('a later strategy version flags the frozen result instead of rewriting it', () => {
  const p = M.buildProvenance('backtest_run', RUN, VERSION, null);
  assert.equal(M.provenanceIsStale(p, 4), true);
  assert.equal(M.provenanceIsStale(p, 3), false);
  const snap = M.snapshotManifest([
    {
      id: 'q1',
      title: 'Run',
      deliverable_type: 'backtest_report',
      source_kind: 'backtest_run',
      version: 1,
      provenance: p,
    },
  ]);
  assert.equal(snap[0].provenance.strategy_version, 3);
});

test('quant cover: Quant Lab category, version, no desk on personal folders', () => {
  const p = dossier({
    scope: 'personal',
    org_id: null,
    workspace: 'quant',
    team_id: null,
    sector: null,
    quant_category: 'strategy_research',
    revision: 2,
    title: 'Multi-Factor Equity Strategy (sample)',
  });
  const c = M.coverModel(p, [deliv('m', 'strategy_methodology'), deliv('b', 'backtest_report')]);
  assert.equal(c.eyebrow, 'QUANT LAB · STRATEGY RESEARCH');
  assert.ok(c.subtitle.includes('Version 2'));
  assert.equal(c.desk, 'Personal research');
});

test('quant relevance: linked strategy and recent backtest, from verified ids only', () => {
  const p = dossier({
    scope: 'personal',
    org_id: null,
    workspace: 'quant',
    strategy_id: RUN.strategy_id,
  });
  const qctx = {
    ...ANALYST,
    strategyIds: [RUN.strategy_id],
    recentRunStrategyIds: [RUN.strategy_id],
    memberships: {},
    viewerState: {},
  };
  const keys = M.scoreDossier(p, qctx).reasons.map((r) => r.key);
  assert.ok(keys.includes('linked_strategy'));
  assert.ok(keys.includes('recent_backtest'));
  const none = M.scoreDossier(p, {
    ...qctx,
    strategyIds: [],
    recentRunStrategyIds: [],
  }).reasons.map((r) => r.key);
  assert.equal(none.includes('linked_strategy'), false);
});

test('quant categories pick their own checklist', () => {
  assert.equal(
    M.requirementsFor('company_research', [], 'strategy_research')[0].deliverable_type,
    'strategy_methodology',
  );
});

/* ── Security shape (source checks) ───────────────────────────────────── */

const MIG = fs.readFileSync('supabase/migrations/20261201090000_org_research_dossiers.sql', 'utf8');

test('migration: RLS on every table, read policies only, private bucket', () => {
  for (const t of [
    'org_research_dossiers',
    'org_dossier_members',
    'org_dossier_deliverables',
    'org_dossier_deliverable_versions',
    'org_dossier_revisions',
    'org_dossier_reviews',
    'org_dossier_requirement_sets',
    'org_dossier_viewer_state',
  ]) {
    assert.ok(
      MIG.includes(`alter table public.${t}`) && MIG.includes('enable row level security'),
      t,
    );
  }
  assert.equal(/for (insert|update|delete|all)\b/i.test(MIG), false, 'no client write policies');
  assert.ok(/'org-dossiers', 'org-dossiers', false/.test(MIG), 'bucket is private');
  assert.equal(/on storage\.objects/i.test(MIG), false, 'no storage client policies');
  assert.ok(MIG.includes("d.scope = 'personal' and d.created_by = auth.uid()"));
  assert.ok(MIG.includes('append-only'));
});

test('routes: Quant Lab entitlement gate and server-derived principal', () => {
  const ctxSrc = fs.readFileSync('src/app/api/quants/dossiers/_ctx.js', 'utf8');
  assert.ok(ctxSrc.includes("requireFeature(user, 'quant-lab')"));
  assert.ok(ctxSrc.includes('principalForDossier'));
  const orgCtx = fs.readFileSync('src/app/api/org/dossiers/_ctx.js', 'utf8');
  assert.ok(orgCtx.includes('getCurrentOrgMember'));
  assert.equal(/body\.org_id|searchParams\.get\('org/.test(orgCtx + ctxSrc), false);
});

test('no paid model calls and no public file URLs in the dossier code', () => {
  const files = [
    'src/lib/org-dossiers-server.js',
    'src/lib/org-dossiers-model.js',
    'src/components/ui/research-dossier-folder.jsx',
    'src/components/org/dossiers/DossierWorkspace.jsx',
    'src/components/org/dossiers/DossierDocumentViewer.jsx',
  ].map((f) => fs.readFileSync(f, 'utf8'));
  for (const src of files) {
    assert.equal(/anthropic|callCentaur|\/api\/centaur|\/api\/sonar\/ping/i.test(src), false);
    assert.equal(/getPublicUrl/.test(src), false);
    assert.equal(/kedhar-components|\.webp"/.test(src), false);
  }
});

test('folder component respects reduced motion and has keyboard paths', () => {
  const src = fs.readFileSync('src/components/ui/research-dossier-folder.jsx', 'utf8');
  assert.ok(src.includes('prefers-reduced-motion: reduce'));
  assert.ok(src.includes('aria-expanded'));
  assert.ok(src.includes("e.key !== 'Escape'"));
  assert.ok(src.includes('dialogOpen()'));
  const css = fs.readFileSync('src/components/ui/research-dossier-folder.css', 'utf8');
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
});

test('no em dashes in dossier UI copy', () => {
  for (const f of [
    'src/lib/org-dossiers-model.js',
    'src/components/org/dossiers/DossierWorkspace.jsx',
    'src/components/org/dossiers/DossierBrowser.jsx',
    'src/components/org/dossiers/DossierDialogs.jsx',
    'src/components/ui/research-dossier-cover.jsx',
  ]) {
    assert.equal(fs.readFileSync(f, 'utf8').includes('—'), false, f);
  }
});

/* ── Sample content (admin and demo accounts only) ────────────────────── */

const S = await import('@/lib/org-dossiers-sample');

test('sample dossiers: only the review account, admins and demo accounts see them', () => {
  assert.equal(S.isDossierSampleViewer({ email: 'noah@raymondleigh.com' }), true);
  assert.equal(S.isDossierSampleViewer({ email: 'NOAH@RaymondLeigh.com' }), true);
  assert.equal(S.isDossierSampleViewer({ email: 'someone@example.com' }), false);
  assert.equal(S.isDossierSampleViewer({ email: 'x@y.z', app_metadata: { role: 'admin' } }), true);
  assert.equal(
    S.isDossierSampleViewer({ email: 'x@y.z', user_metadata: { role: 'admin' } }),
    false,
  );
  assert.equal(S.isDossierSampleViewer(null), false);
});

test('sample files all exist and are stamped as sample content', () => {
  const list = S.sampleFiles();
  assert.ok(list.length >= 40);
  for (const f of list) assert.ok(fs.existsSync(`public/samples/dossiers/${f}`), f);
  const csvHead = fs
    .readFileSync('public/samples/dossiers/nvda-trading-comps.csv', 'utf8')
    .split('\n')[0];
  assert.ok(csvHead.includes('SAMPLE CONTENT'));
});

test('sample lists: org samples in the library, quant samples in Quant Lab, pitch filter', () => {
  const org = S.sampleListRows({ workspace: null });
  const quant = S.sampleListRows({ workspace: 'quant', viewerUserId: U_ANALYST });
  assert.ok(org.length >= 5 && org.every((d) => d.workspace === 'research' && d.sample));
  assert.ok(
    quant.length >= 5 && quant.every((d) => d.scope === 'personal' && d.created_by === U_ANALYST),
  );
  const nvda = S.sampleListRows({ workspace: null, pitch: 'sample-pitch-007' });
  assert.equal(nvda.length, 1);
  assert.equal(nvda[0].relevance.reasons[0].label, 'Sample content');
  assert.ok(
    org.some((d) => d.deliverables.length > 4),
    'a sample with more than four files',
  );
  assert.ok(
    org.every((d) => d.deliverables.every((x) => !('file' in x) && !('storage_path' in x))),
  );
});

test('sample detail is read-only; sample files open from the sample folder', () => {
  const id = S.sampleListRows({ workspace: null })[0].id;
  assert.equal(S.isSampleDossierId(id), true);
  const d = S.sampleDetail(id);
  assert.equal(d.sample, true);
  assert.equal(Object.entries(d.caps).filter(([k, v]) => k !== 'insider' && v).length, 0);
  const o = S.sampleOpen(id, d.deliverables[0].id);
  assert.ok(o.url.startsWith('/samples/dossiers/'));
  assert.equal(S.sampleDetail('00000000-0000-4000-a000-000000009999').status, 404);
  assert.equal(S.SAMPLE_READ_ONLY.status, 409);
});

test('the server answers sample ids only for sample viewers and blocks writes', () => {
  const src = fs.readFileSync('src/lib/org-dossiers-server.js', 'utf8');
  assert.ok((src.match(/return SAMPLE_READ_ONLY/g) || []).length >= 9);
  assert.ok(src.includes('member.sampleViewer\n      ? sampleDetail'));
  const quantCtx = fs.readFileSync('src/app/api/quants/dossiers/_ctx.js', 'utf8');
  assert.ok(quantCtx.includes('if (!c.sampleViewer)'));
});

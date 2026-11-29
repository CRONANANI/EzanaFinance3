/**
 * Research Dossiers: server module (shared by the Research Library and
 * Quant Lab).
 *
 * Every function takes a principal: an org membership row (scope 'org') or
 * a personal principal from personalPrincipal(user) (scope 'personal',
 * org_id null). Personal dossiers are readable and writable by their owner
 * only; org dossiers follow the org's membership rules.
 *
 * Reads go through the member's own client, so row policies decide what is
 * visible (public.org_dossier_readable / org_dossier_insider). Writes are
 * checked here (capabilitiesFor + transition from the pure model, plus the
 * permission grants in org_member_permissions) and then made with the service
 * role, because the dossier tables carry no client write policies. Every
 * service-role query is scoped to the member's org_id.
 *
 * Files live in the private org-dossiers bucket, which has no client policies:
 * only this module uploads, and it signs five-minute URLs after the read check.
 */

import { memberHasPermission } from '@/lib/org-permissions-server';
import {
  SAMPLE_READ_ONLY,
  isSampleDossierId,
  sampleDetail,
  sampleListRows,
  sampleOpen,
} from '@/lib/org-dossiers-sample';
import { logOrgAction } from '@/lib/org-audit';
import {
  QUANT_SOURCE_KINDS,
  buildProvenance,
  personalizeInput,
  DELIVERABLE_TYPE_KEYS,
  LIBRARY_VIEW_KEYS,
  DOSSIER_FILTER_KEYS,
  applyFilters,
  applyView,
  capabilitiesFor,
  completeness,
  facetCounts,
  formatOf,
  isUuid,
  materialChange,
  nextSortOrder,
  orderManifest,
  rankDossiers,
  reorderPlan,
  requirementsFor,
  safeFileName,
  sanitizeDeliverableInput,
  sanitizeDossierInput,
  sanitizeRequirements,
  snapshotManifest,
  transition,
  validateUpload,
  DOSSIER_TYPE_KEYS,
} from '@/lib/org-dossiers-model';

export const DOSSIER_BUCKET = 'org-dossiers';
const SIGN_TTL = 300;
const LIST_LIMIT = 500;

/** A principal for personal (non-org) dossiers. */
export function personalPrincipal(user) {
  return {
    personal: true,
    org_id: null,
    user_id: user.id,
    id: null,
    role: null,
    team_id: null,
    display_name: null,
    is_active: true,
  };
}

/** Chain-friendly org scope: org_id = the org, or org_id is null for personal rows. */
const orgOp = (p) => ['org_id', p.org_id ? 'eq' : 'is', p.org_id || null];

const audit = (admin, p, entry) =>
  p.org_id ? logOrgAction(admin, { orgId: p.org_id, actorId: p.user_id, ...entry }) : null;

const DOSSIER_COLS =
  'id, org_id, team_id, title, description, dossier_type, sector, tickers, created_by, ' +
  'owner_member_id, responsible_pm_member_id, reviewer_member_id, status, visibility, revision, ' +
  'snapshot_revision, approved_revision, approved_at, approved_by, submitted_at, pitch_id, ' +
  'meeting_id, assignment_ids, created_at, updated_at, archived_at, scope, workspace, ' +
  'quant_category, asset_class, methodology, strategy_id, shared_from_dossier_id';

const DELIVERABLE_COLS =
  'id, dossier_id, org_id, title, deliverable_type, description, source_kind, research_note_id, ' +
  'sonar_report_id, quant_ref_id, provenance, mime_type, original_filename, file_size, version, ' +
  'contributor_user_id, ' +
  'completion_status, review_status, sort_order, visibility, requirement_key, created_at, ' +
  'updated_at, archived_at';

/** Strip storage paths before anything reaches the browser. */
function publicDeliverable(row) {
  if (!row) return row;
  const { storage_path, ...rest } = row;
  return { ...rest, format: formatOf(row) };
}

function getMulti(sp, key) {
  return [
    ...new Set(
      [...sp.getAll(key)]
        .flatMap((v) => String(v).split(','))
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 20);
}

/* ── Viewer context (relevance signals + permission grants) ─────────────── */

async function loadQuantSignals(supabase, userId) {
  // The member's own client: RLS scopes quant tables to their owner.
  const since = new Date(Date.now() - 14 * 86400000).toISOString();
  const [strats, runs] = await Promise.all([
    supabase
      .from('quant_strategies')
      .select('id, name, latest_version')
      .eq('user_id', userId)
      .limit(100),
    supabase
      .from('quant_backtest_runs')
      .select('strategy_id')
      .eq('user_id', userId)
      .gte('created_at', since)
      .limit(200),
  ]);
  const strategies = strats.error ? [] : strats.data || [];
  return {
    strategyIds: strategies.map((x) => x.id),
    strategies: Object.fromEntries(strategies.map((x) => [x.id, x])),
    recentRunStrategyIds: runs.error
      ? []
      : [...new Set((runs.data || []).map((r) => r.strategy_id).filter(Boolean))],
  };
}

export async function loadViewerContext(supabase, member, { quant = false } = {}) {
  const quantSignals = quant
    ? await loadQuantSignals(supabase, member.user_id)
    : { strategyIds: [], strategies: {}, recentRunStrategyIds: [] };
  if (member.personal) {
    const { data: vstate } = await supabase
      .from('org_dossier_viewer_state')
      .select('dossier_id, last_viewed_at, followed')
      .eq('user_id', member.user_id)
      .is('org_id', null);
    const viewerState = {};
    for (const v of vstate || []) viewerState[v.dossier_id] = v;
    return {
      orgId: null,
      userId: member.user_id,
      memberId: null,
      role: null,
      teamId: null,
      sectors: [],
      coveredTickers: [],
      pitchIds: [],
      holdings: [],
      upcomingMeetings: {},
      memberships: {},
      viewerState,
      perms: { upload: true, approve: false },
      ...quantSignals,
    };
  }
  const orgId = member.org_id;
  const now = new Date();
  const horizon = new Date(now.getTime() + 21 * 86400000).toISOString();
  const [cov, pitches, holdings, meetings, mships, vstate, perms] = await Promise.all([
    supabase
      .from('org_sector_coverage')
      .select('sector')
      .eq('org_id', orgId)
      .eq('member_id', member.id),
    supabase
      .from('org_pitches')
      .select('id, ticker, analyst_member_id, approving_pm_member_id')
      .eq('org_id', orgId)
      .or(`analyst_member_id.eq.${member.id},approving_pm_member_id.eq.${member.id}`)
      .limit(200),
    supabase
      .from('org_positions')
      .select('ticker')
      .eq('org_id', orgId)
      .eq('is_active', true)
      .limit(500),
    supabase
      .from('org_meetings')
      .select('id, category, scheduled_at, status')
      .eq('org_id', orgId)
      .gte('scheduled_at', now.toISOString())
      .lte('scheduled_at', horizon)
      .limit(100),
    supabase
      .from('org_dossier_members')
      .select('dossier_id, member_role')
      .eq('user_id', member.user_id)
      .eq('org_id', orgId),
    supabase
      .from('org_dossier_viewer_state')
      .select('dossier_id, last_viewed_at, followed')
      .eq('user_id', member.user_id)
      .eq('org_id', orgId),
    Promise.all([
      memberHasPermission(supabase, member, 'upload_deliverables').catch(() => false),
      memberHasPermission(supabase, member, 'approve_deliverables').catch(() => false),
    ]),
  ]);
  const memberships = {};
  for (const m of mships.data || []) memberships[m.dossier_id] = m.member_role;
  const viewerState = {};
  for (const v of vstate.data || []) viewerState[v.dossier_id] = v;
  const upcomingMeetings = {};
  for (const m of meetings.data || [])
    if (m.status !== 'closed') upcomingMeetings[m.id] = { category: m.category || 'general' };
  return {
    orgId,
    userId: member.user_id,
    memberId: member.id,
    role: member.role,
    teamId: member.team_id || null,
    sectors: (cov.data || []).map((r) => r.sector).filter(Boolean),
    coveredTickers: [...new Set((pitches.data || []).map((p) => p.ticker).filter(Boolean))],
    pitchIds: (pitches.data || []).map((p) => p.id),
    holdings: [...new Set((holdings.data || []).map((p) => p.ticker).filter(Boolean))],
    upcomingMeetings,
    memberships,
    viewerState,
    perms: { upload: Boolean(perms[0]), approve: Boolean(perms[1]) },
    ...quantSignals,
  };
}

/** The capability context for one dossier (membership rows of that dossier). */
function capCtx(ctx, dossierId) {
  const role = ctx.memberships?.[dossierId];
  return {
    ...ctx,
    memberships: role ? [{ user_id: ctx.userId, member_role: role }] : [],
  };
}

async function namesFor(supabase, orgId, memberIds) {
  const ids = [...new Set((memberIds || []).filter(Boolean))];
  if (!ids.length || !orgId) return {};
  const { data } = await supabase
    .from('org_members')
    .select('id, user_id, display_name, role')
    .eq('org_id', orgId)
    .in('id', ids);
  const out = {};
  for (const m of data || [])
    out[m.id] = { name: m.display_name || 'Member', role: m.role, userId: m.user_id };
  return out;
}

async function loadRequirementSets(supabase, orgId) {
  if (!orgId) return [];
  const { data } = await supabase
    .from('org_dossier_requirement_sets')
    .select('dossier_type, items')
    .eq('org_id', orgId);
  return data || [];
}

/** Count deliverables the viewer cannot see (restricted), per readable dossier. */
async function restrictedCounts(admin, member, dossierIds, visibleByDossier) {
  const out = {};
  if (!dossierIds.length) return out;
  const { data } = await admin
    .from('org_dossier_deliverables')
    .select('id, dossier_id')
    .filter(...orgOp(member))
    .in('dossier_id', dossierIds)
    .is('archived_at', null)
    .limit(20000);
  const total = {};
  for (const r of data || []) total[r.dossier_id] = (total[r.dossier_id] || 0) + 1;
  for (const id of dossierIds) {
    out[id] = Math.max(0, (total[id] || 0) - (visibleByDossier[id] || 0));
  }
  return out;
}

/* ── List ─────────────────────────────────────────────────────────────────── */

/**
 * The Dossiers view of the Research Library. Every row here passed the read
 * policy; relevance only orders them.
 */
export async function listDossiers(supabase, admin, member, searchParams) {
  const sp = searchParams instanceof URLSearchParams ? searchParams : new URLSearchParams();
  const view = LIBRARY_VIEW_KEYS.includes(sp.get('view')) ? sp.get('view') : 'relevant';
  const q = String(sp.get('q') || '').slice(0, 200);
  const limit = Math.max(1, Math.min(200, Number(sp.get('limit')) || 200));
  const filters = Object.fromEntries(DOSSIER_FILTER_KEYS.map((k) => [k, getMulti(sp, k)]));
  const pitch = sp.get('pitch');
  const meeting = sp.get('meeting');
  const assignment = sp.get('assignment');
  const workspace = ['research', 'quant'].includes(sp.get('workspace'))
    ? sp.get('workspace')
    : null;
  const quant = workspace === 'quant';
  // Sample content (admin and demo viewers only): never mixed into another
  // member's results, and for Quant Lab only on the personal side.
  const withSamples =
    Boolean(member.sampleViewer) && (quant ? Boolean(member.personal) : !member.personal);
  const samplePitch = typeof pitch === 'string' && pitch.startsWith('sample-pitch-') ? pitch : null;
  if (samplePitch) {
    const rows = withSamples ? sampleListRows({ workspace, pitch: samplePitch }) : [];
    return {
      view,
      fallback: false,
      dossiers: rows,
      total: rows.length,
      facets: facetCounts(rows),
      teams: {},
      viewer: { userId: member.user_id, sample: true },
    };
  }

  let query = supabase
    .from('org_research_dossiers')
    .select(DOSSIER_COLS)
    .filter(...orgOp(member))
    .eq('scope', member.org_id ? 'org' : 'personal')
    .order('updated_at', { ascending: false })
    .limit(LIST_LIMIT);
  if (isUuid(pitch)) query = query.eq('pitch_id', pitch);
  if (isUuid(meeting)) query = query.eq('meeting_id', meeting);
  if (isUuid(assignment)) query = query.contains('assignment_ids', [assignment]);
  if (workspace) query = query.eq('workspace', workspace);
  if (isUuid(sp.get('strategy'))) query = query.eq('strategy_id', sp.get('strategy'));
  const { data: rows, error } = await query;
  if (error) {
    // Before the dossier migration is applied, sample viewers still get the samples.
    if (!withSamples) return { error: error.message, status: 500 };
    const all = applyFilters(sampleListRows({ workspace, viewerUserId: member.user_id }), filters, {
      q,
    });
    return {
      view,
      fallback: false,
      dossiers: all,
      total: all.length,
      facets: facetCounts(all),
      teams: {},
      viewer: { userId: member.user_id, memberId: member.id, role: member.role, sample: true },
    };
  }

  const dossiers = rows || [];
  const ids = dossiers.map((d) => d.id);
  const [ctx, delivRes, teamsRes, reqSets] = await Promise.all([
    loadViewerContext(supabase, member, { quant }),
    ids.length
      ? supabase
          .from('org_dossier_deliverables')
          .select(DELIVERABLE_COLS)
          .filter(...orgOp(member))
          .in('dossier_id', ids)
          .is('archived_at', null)
          .limit(20000)
      : Promise.resolve({ data: [] }),
    member.org_id
      ? supabase.from('org_teams').select('id, name').eq('org_id', member.org_id)
      : Promise.resolve({ data: [] }),
    loadRequirementSets(supabase, member.org_id),
  ]);
  const byDossier = {};
  for (const d of delivRes.data || []) (byDossier[d.dossier_id] ||= []).push(d);
  const visibleCount = Object.fromEntries(Object.entries(byDossier).map(([k, v]) => [k, v.length]));
  const restricted = await restrictedCounts(admin, member, ids, visibleCount);
  const teams = Object.fromEntries((teamsRes.data || []).map((t) => [t.id, t.name]));
  const titlesByDossier = Object.fromEntries(
    Object.entries(byDossier).map(([k, v]) => [k, v.map((x) => x.title)]),
  );

  // Completeness first: "required research is missing" is a relevance signal.
  const compById = {};
  for (const d of dossiers) {
    compById[d.id] = completeness(
      requirementsFor(d.dossier_type, reqSets, d.quant_category),
      byDossier[d.id] || [],
      { restrictedCount: restricted[d.id] || 0 },
    );
  }
  const ranked = rankDossiers(
    dossiers.map((d) => ({ ...d, requiredMissing: compById[d.id].requiredMissing })),
    ctx,
  );
  const filtered = applyFilters(ranked, filters, { q, titlesByDossier });
  const { rows: viewRows, fallback } = applyView(view, filtered, ctx);
  const names = await namesFor(
    supabase,
    member.org_id,
    viewRows.flatMap((d) => [d.owner_member_id, d.reviewer_member_id, d.responsible_pm_member_id]),
  );

  const shaped = viewRows.slice(0, limit).map((d) => {
    const items = orderManifest(byDossier[d.id] || []);
    const comp = compById[d.id];
    const caps = capabilitiesFor(d, capCtx(ctx, d.id));
    return {
      ...d,
      strategyName: d.strategy_id ? ctx.strategies?.[d.strategy_id]?.name || null : null,
      desk: d.team_id ? teams[d.team_id] || null : null,
      owner: names[d.owner_member_id] || null,
      reviewer: names[d.reviewer_member_id] || null,
      responsiblePm: names[d.responsible_pm_member_id] || null,
      deliverables: items.slice(0, 8).map(publicDeliverable),
      restrictedCount: restricted[d.id] || 0,
      completeness: {
        requiredTotal: comp.requiredTotal,
        requiredPresent: comp.requiredPresent,
        requiredMissing: comp.requiredMissing,
        deliverableCount: comp.deliverableCount,
        needsRevision: comp.needsRevision,
      },
      relevance: d.relevance,
      caps: { canEdit: caps.canEdit, canReview: caps.canReview, canApprove: caps.canApprove },
    };
  });

  let sampleRows = [];
  if (withSamples && !pitch && !meeting && !assignment && !sp.get('strategy')) {
    const all = sampleListRows({ workspace, viewerUserId: member.user_id });
    const f = applyFilters(all, filters, { q });
    sampleRows = applyView(view === 'relevant' ? 'all' : view, f, { ...ctx, memberships: {} }).rows;
  }
  const merged = [...shaped, ...sampleRows];

  return {
    view,
    fallback: Boolean(fallback) && !sampleRows.length,
    dossiers: merged,
    total: viewRows.length + sampleRows.length,
    facets: facetCounts([...filtered, ...sampleRows]),
    teams,
    viewer: {
      userId: member.user_id,
      memberId: member.id,
      role: member.role,
      teamId: member.team_id || null,
      canCreate: true,
      personal: Boolean(member.personal),
      canUpload: ctx.perms.upload,
      canApprove:
        member.role === 'executive' || (member.role === 'portfolio_manager' && ctx.perms.approve),
    },
  };
}

/* ── Detail ───────────────────────────────────────────────────────────────── */

async function readDossier(supabase, member, id) {
  if (!isUuid(id)) return null;
  const { data } = await supabase
    .from('org_research_dossiers')
    .select(DOSSIER_COLS)
    .filter(...orgOp(member))
    .eq('scope', member.org_id ? 'org' : 'personal')
    .eq('id', id)
    .maybeSingle();
  return data || null;
}

/**
 * Which principal governs a dossier id: read it with the caller's client
 * (row policies decide), then use the owner (personal) or the caller's
 * membership in THAT org (so a member of several councils never acts in
 * the wrong one). Null when the caller cannot read it.
 */
export async function principalForDossier(supabase, user, id, getMember) {
  if (!isUuid(id)) return null;
  const { data } = await supabase
    .from('org_research_dossiers')
    .select('id, scope, org_id, created_by')
    .eq('id', id)
    .maybeSingle();
  if (!data) return null;
  if (data.scope === 'personal')
    return data.created_by === user.id ? personalPrincipal(user) : null;
  const member = await getMember(supabase, data.org_id);
  return member && member.org_id === data.org_id && member.is_active !== false ? member : null;
}

export async function loadDossierDetail(supabase, admin, member, id, { touch = true } = {}) {
  if (isSampleDossierId(id))
    return member.sampleViewer
      ? sampleDetail(id, { viewerUserId: member.user_id })
      : { error: 'Not found', status: 404 };
  const dossier = await readDossier(supabase, member, id);
  if (!dossier) return { error: 'Not found', status: 404 };

  const [ctx, delivRes, membersRes, reviewsRes, revisionsRes, reqSets, teamRes] = await Promise.all(
    [
      loadViewerContext(supabase, member, { quant: dossier.workspace === 'quant' }),
      supabase
        .from('org_dossier_deliverables')
        .select(DELIVERABLE_COLS)
        .filter(...orgOp(member))
        .eq('dossier_id', id)
        .is('archived_at', null),
      supabase
        .from('org_dossier_members')
        .select('id, member_id, user_id, member_role, created_at')
        .filter(...orgOp(member))
        .eq('dossier_id', id),
      supabase
        .from('org_dossier_reviews')
        .select('id, revision, actor_user_id, action, body, deliverable_id, created_at')
        .filter(...orgOp(member))
        .eq('dossier_id', id)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('org_dossier_revisions')
        .select('id, revision, reason, manifest, created_by, created_at')
        .filter(...orgOp(member))
        .eq('dossier_id', id)
        .order('revision', { ascending: false })
        .limit(50),
      loadRequirementSets(supabase, member.org_id),
      dossier.team_id && member.org_id
        ? supabase
            .from('org_teams')
            .select('id, name')
            .eq('org_id', member.org_id)
            .eq('id', dossier.team_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ],
  );

  const deliverables = orderManifest(delivRes.data || []);
  const restricted =
    (await restrictedCounts(admin, member, [id], { [id]: deliverables.length }))[id] || 0;
  const members = membersRes.data || [];
  const fullCtx = { ...ctx, memberships: members };
  const caps = capabilitiesFor(dossier, fullCtx);
  const requirements = requirementsFor(dossier.dossier_type, reqSets, dossier.quant_category);
  const comp = completeness(requirements, deliverables, { restrictedCount: restricted });
  // The linked strategy, read with the caller's client (its owner only); for
  // anyone else the frozen provenance on each deliverable is the record.
  const strategy = dossier.strategy_id ? ctx.strategies?.[dossier.strategy_id] || null : null;

  // Display names: members of the dossier, the assigned seats, review actors.
  const userIds = [
    ...new Set(
      [
        ...(reviewsRes.data || []).map((r) => r.actor_user_id),
        ...deliverables.map((d) => d.contributor_user_id),
        dossier.created_by,
      ].filter(Boolean),
    ),
  ];
  const [seatNames, userNamesRes] = await Promise.all([
    namesFor(supabase, member.org_id, [
      dossier.owner_member_id,
      dossier.reviewer_member_id,
      dossier.responsible_pm_member_id,
      ...members.map((m) => m.member_id),
    ]),
    userIds.length && member.org_id
      ? supabase
          .from('org_members')
          .select('user_id, display_name')
          .eq('org_id', member.org_id)
          .in('user_id', userIds)
      : Promise.resolve({ data: [] }),
  ]);
  const userNames = Object.fromEntries(
    (userNamesRes.data || []).map((m) => [m.user_id, m.display_name || 'Member']),
  );

  // Linked context: each read goes through the member's own client, so a pitch,
  // meeting or assignment the viewer cannot read simply does not appear.
  const [pitchRes, meetingRes, assignRes] = await Promise.all([
    dossier.pitch_id && member.org_id
      ? supabase
          .from('org_pitches')
          .select('id, ticker, company_name, stage, status')
          .eq('org_id', member.org_id)
          .eq('id', dossier.pitch_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    dossier.meeting_id && member.org_id
      ? supabase
          .from('org_meetings')
          .select('id, title, category, scheduled_at, status')
          .eq('org_id', member.org_id)
          .eq('id', dossier.meeting_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    (dossier.assignment_ids || []).length && member.org_id
      ? supabase
          .from('org_assignments')
          .select('id, title, due_date, status')
          .eq('org_id', member.org_id)
          .in('id', dossier.assignment_ids)
      : Promise.resolve({ data: [] }),
  ]);

  if (touch) {
    await admin
      .from('org_dossier_viewer_state')
      .upsert(
        {
          dossier_id: id,
          user_id: member.user_id,
          org_id: member.org_id,
          last_viewed_at: new Date().toISOString(),
          followed: Boolean(ctx.viewerState?.[id]?.followed),
        },
        { onConflict: 'dossier_id,user_id' },
      )
      .then(
        () => null,
        () => null,
      );
  }

  return {
    dossier: {
      ...dossier,
      desk: teamRes.data?.name || null,
      owner: seatNames[dossier.owner_member_id] || null,
      reviewer: seatNames[dossier.reviewer_member_id] || null,
      responsiblePm: seatNames[dossier.responsible_pm_member_id] || null,
      creatorName: member.personal ? 'You' : userNames[dossier.created_by] || null,
      strategyName: strategy?.name || null,
      strategyLatestVersion: strategy?.latest_version ?? null,
      relevance: rankDossiers([dossier], { ...ctx })[0].relevance,
      followed: Boolean(ctx.viewerState?.[id]?.followed),
    },
    deliverables: deliverables.map((d) => ({
      ...publicDeliverable(d),
      contributorName: userNames[d.contributor_user_id] || null,
    })),
    restrictedCount: restricted,
    members: members.map((m) => ({
      ...m,
      name: seatNames[m.member_id]?.name || 'Member',
      role: seatNames[m.member_id]?.role || null,
    })),
    reviews: (reviewsRes.data || []).map((r) => ({
      ...r,
      actorName: userNames[r.actor_user_id] || 'Member',
    })),
    revisions: (revisionsRes.data || []).map((r) => ({
      ...r,
      manifest: (r.manifest || []).map(({ storage_path, ...x }) => x),
    })),
    requirements,
    completeness: comp,
    linked: {
      pitch: pitchRes.data || null,
      meeting: meetingRes.data || null,
      assignments: assignRes.data || [],
    },
    caps,
    viewer: { userId: member.user_id, memberId: member.id, role: member.role },
  };
}

/* ── Notifications (existing channel: org_direct_messages) ──────────────── */

/**
 * Workflow events only (never per upload), deduplicated per recipient and
 * subject for ten minutes, and sent only to people who can already read the
 * dossier (its seats and members), so a restricted title never leaks.
 */
async function notify(admin, orgId, recipientMemberIds, subject, body, actorMemberId) {
  if (!orgId) return;
  const ids = [...new Set((recipientMemberIds || []).filter(Boolean))].filter(
    (id) => id !== actorMemberId,
  );
  if (!ids.length) return;
  const since = new Date(Date.now() - 10 * 60000).toISOString();
  try {
    const { data: recent } = await admin
      .from('org_direct_messages')
      .select('recipient_member_id')
      .eq('org_id', orgId)
      .eq('subject', subject)
      .in('recipient_member_id', ids)
      .gte('created_at', since);
    const skip = new Set((recent || []).map((r) => r.recipient_member_id));
    const rows = ids
      .filter((id) => !skip.has(id))
      .map((id) => ({
        org_id: orgId,
        sender_member_id: id,
        recipient_member_id: id,
        subject,
        body,
        attachment_kind: 'document',
        attachment_ref: 'research_dossier',
        attachment_label: subject,
      }));
    if (rows.length) await admin.from('org_direct_messages').insert(rows);
  } catch (e) {
    console.warn('[dossier-notify]', e?.message || e);
  }
}

async function memberIdsByRole(admin, orgId, dossierId, roles) {
  if (!orgId) return [];
  const { data } = await admin
    .from('org_dossier_members')
    .select('member_id, member_role')
    .eq('org_id', orgId)
    .eq('dossier_id', dossierId);
  return (data || []).filter((m) => roles.includes(m.member_role)).map((m) => m.member_id);
}

/* ── Validation of referenced rows (all scoped to the member's org) ──────── */

async function assertOrgRefs(admin, orgId, input) {
  const checks = [];
  const one = (table, id, label) =>
    checks.push(
      admin
        .from(table)
        .select('id')
        .eq('org_id', orgId)
        .eq('id', id)
        .maybeSingle()
        .then(({ data }) => (data ? null : `Unknown ${label}.`)),
    );
  if (input.team_id) one('org_teams', input.team_id, 'research desk');
  if (input.pitch_id) one('org_pitches', input.pitch_id, 'pitch');
  if (input.meeting_id) one('org_meetings', input.meeting_id, 'meeting');
  for (const k of ['owner_member_id', 'responsible_pm_member_id', 'reviewer_member_id'])
    if (input[k]) one('org_members', input[k], k.replace(/_member_id$/, '').replace(/_/g, ' '));
  if ((input.assignment_ids || []).length) {
    checks.push(
      admin
        .from('org_assignments')
        .select('id')
        .eq('org_id', orgId)
        .in('id', input.assignment_ids)
        .then(({ data }) =>
          (data || []).length === input.assignment_ids.length ? null : 'Unknown assignment.',
        ),
    );
  }
  const errs = (await Promise.all(checks)).filter(Boolean);
  return errs[0] || null;
}

/** A linked strategy must be one of the caller's own (their client; RLS by owner). */
async function assertStrategy(supabase, userId, strategyId) {
  if (!strategyId) return null;
  const { data } = await supabase
    .from('quant_strategies')
    .select('id')
    .eq('user_id', userId)
    .eq('id', strategyId)
    .maybeSingle();
  return data ? null : 'That strategy was not found.';
}

async function upsertSeatMember(admin, orgId, dossierId, memberId, role, actorUserId) {
  if (!memberId || !orgId) return;
  const { data: m } = await admin
    .from('org_members')
    .select('id, user_id')
    .eq('org_id', orgId)
    .eq('id', memberId)
    .eq('is_active', true)
    .maybeSingle();
  if (!m) return;
  await admin.from('org_dossier_members').upsert(
    {
      dossier_id: dossierId,
      org_id: orgId,
      member_id: m.id,
      user_id: m.user_id,
      member_role: role,
      added_by: actorUserId,
    },
    { onConflict: 'dossier_id,member_id' },
  );
}

/* ── Create / update ──────────────────────────────────────────────────────── */

export async function createDossier(supabase, admin, member, body) {
  const parsed = sanitizeDossierInput(body);
  if (!parsed.ok) return { error: parsed.error, status: 400 };
  let input = parsed.value;
  const workspace = body?.workspace === 'quant' ? 'quant' : 'research';
  if (member.personal) input = personalizeInput(input);
  else if (!('team_id' in input)) input.team_id = member.team_id || null;
  const refErr =
    (member.org_id ? await assertOrgRefs(admin, member.org_id, input) : null) ||
    (await assertStrategy(supabase, member.user_id, input.strategy_id));
  if (refErr) return { error: refErr, status: 400 };

  const row = {
    ...input,
    org_id: member.org_id,
    scope: member.personal ? 'personal' : 'org',
    workspace,
    created_by: member.user_id,
    owner_member_id: member.id || null,
    status: 'draft',
    revision: 1,
  };
  const { data, error } = await admin
    .from('org_research_dossiers')
    .insert(row)
    .select(DOSSIER_COLS)
    .single();
  if (error) return { error: error.message, status: 500 };

  await upsertSeatMember(admin, member.org_id, data.id, member.id, 'contributor', member.user_id);
  if (data.reviewer_member_id && data.reviewer_member_id !== member.id) {
    await upsertSeatMember(
      admin,
      member.org_id,
      data.id,
      data.reviewer_member_id,
      'reviewer',
      member.user_id,
    );
    await notify(
      admin,
      member.org_id,
      [data.reviewer_member_id],
      `Reviewer on dossier: ${data.title}`,
      `${member.display_name || 'A member'} named you reviewer of the research dossier "${data.title}".`,
      member.id,
    );
  }
  for (const contributor of Array.isArray(body?.contributor_member_ids)
    ? body.contributor_member_ids.slice(0, 20)
    : []) {
    if (isUuid(contributor) && contributor !== member.id)
      await upsertSeatMember(
        admin,
        member.org_id,
        data.id,
        contributor,
        'contributor',
        member.user_id,
      );
  }
  await audit(admin, member, {
    action: 'dossier.create',
    targetType: 'research_dossier',
    targetId: data.id,
    detail: { title: data.title, visibility: data.visibility, type: data.dossier_type },
  });
  return { dossier: data };
}

export async function updateDossier(supabase, admin, member, id, body) {
  if (isSampleDossierId(id)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, id);
  if (!dossier) return { error: 'Not found', status: 404 };
  const ctx = await loadViewerContext(supabase, member);
  const { data: members } = await supabase
    .from('org_dossier_members')
    .select('user_id, member_role')
    .filter(...orgOp(member))
    .eq('dossier_id', id);
  const caps = capabilitiesFor(dossier, { ...ctx, memberships: members || [] });
  if (!caps.canEdit) return { error: 'You cannot edit this dossier.', status: 403 };

  const parsed = sanitizeDossierInput(body, { partial: true });
  if (!parsed.ok) return { error: parsed.error, status: 400 };
  let patch = parsed.value;
  if (member.personal) patch = personalizeInput(patch);
  // Ownership context is fixed at creation: never moved by an edit.
  const seatKeys = ['owner_member_id', 'responsible_pm_member_id', 'reviewer_member_id'];
  const touchesSeats = seatKeys.some((k) => k in patch && patch[k] !== dossier[k]);
  if (!member.personal && (touchesSeats || 'visibility' in patch) && !caps.canManageMembers)
    return {
      error: 'Only the owner, the responsible PM or an executive changes seats or visibility.',
      status: 403,
    };
  const refErr =
    (member.org_id ? await assertOrgRefs(admin, member.org_id, patch) : null) ||
    ('strategy_id' in patch
      ? await assertStrategy(supabase, member.user_id, patch.strategy_id)
      : null);
  if (refErr) return { error: refErr, status: 400 };

  const { data, error } = await admin
    .from('org_research_dossiers')
    .update(patch)
    .filter(...orgOp(member))
    .eq('id', id)
    .select(DOSSIER_COLS)
    .single();
  if (error) return { error: error.message, status: 500 };

  if (
    member.org_id &&
    'reviewer_member_id' in patch &&
    patch.reviewer_member_id &&
    patch.reviewer_member_id !== dossier.reviewer_member_id
  ) {
    await upsertSeatMember(
      admin,
      member.org_id,
      id,
      patch.reviewer_member_id,
      'reviewer',
      member.user_id,
    );
    await admin.from('org_dossier_reviews').insert({
      dossier_id: id,
      org_id: member.org_id,
      revision: data.revision,
      actor_user_id: member.user_id,
      action: 'reviewer_assigned',
    });
    await notify(
      admin,
      member.org_id,
      [patch.reviewer_member_id],
      `Reviewer on dossier: ${data.title}`,
      `You were named reviewer of the research dossier "${data.title}".`,
      member.id,
    );
  }
  // Contributor list changes (add / remove), managed seats only.
  if (member.org_id && Array.isArray(body?.contributor_member_ids) && caps.canManageMembers) {
    const want = new Set(body.contributor_member_ids.filter(isUuid).slice(0, 20));
    const { data: current } = await admin
      .from('org_dossier_members')
      .select('member_id, member_role')
      .filter(...orgOp(member))
      .eq('dossier_id', id);
    const have = new Set(
      (current || []).filter((m) => m.member_role === 'contributor').map((m) => m.member_id),
    );
    for (const mid of want)
      if (!have.has(mid))
        await upsertSeatMember(admin, member.org_id, id, mid, 'contributor', member.user_id);
    const drop = [...have].filter((mid) => !want.has(mid) && mid !== data.owner_member_id);
    if (drop.length)
      await admin
        .from('org_dossier_members')
        .delete()
        .filter(...orgOp(member))
        .eq('dossier_id', id)
        .in('member_id', drop);
    const added = [...want].filter((mid) => !have.has(mid));
    if (added.length)
      await notify(
        admin,
        member.org_id,
        added,
        `Added to dossier: ${data.title}`,
        `You were added as a contributor to the research dossier "${data.title}".`,
        member.id,
      );
  }
  await audit(admin, member, {
    action: 'dossier.update',
    targetType: 'research_dossier',
    targetId: id,
    detail: { fields: Object.keys(patch) },
  });
  return { dossier: data };
}

/* ── Follow ───────────────────────────────────────────────────────────────── */

export async function setFollow(supabase, admin, member, id, followed) {
  if (isSampleDossierId(id)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, id);
  if (!dossier) return { error: 'Not found', status: 404 };
  const { error } = await admin.from('org_dossier_viewer_state').upsert(
    {
      dossier_id: id,
      user_id: member.user_id,
      org_id: member.org_id,
      followed: Boolean(followed),
    },
    { onConflict: 'dossier_id,user_id' },
  );
  if (error) return { error: error.message, status: 500 };
  return { followed: Boolean(followed) };
}

/* ── Deliverables ─────────────────────────────────────────────────────────── */

async function capsFor(supabase, member, dossier) {
  const ctx = await loadViewerContext(supabase, member);
  if (member.personal) return capabilitiesFor(dossier, ctx);
  const { data: members } = await supabase
    .from('org_dossier_members')
    .select('user_id, member_role')
    .filter(...orgOp(member))
    .eq('dossier_id', dossier.id);
  return capabilitiesFor(dossier, { ...ctx, memberships: members || [] });
}

async function applyMaterialChange(admin, member, dossier, reason) {
  const patch = materialChange(dossier);
  if (!Object.keys(patch).length) return dossier;
  const { data } = await admin
    .from('org_research_dossiers')
    .update(patch)
    .filter(...orgOp(member))
    .eq('id', dossier.id)
    .select(DOSSIER_COLS)
    .single();
  if (dossier.status === 'approved' && patch.status) {
    await admin.from('org_dossier_reviews').insert({
      dossier_id: dossier.id,
      org_id: member.org_id,
      revision: patch.revision || dossier.revision,
      actor_user_id: member.user_id,
      action: 'reopened',
      body: `Revision ${patch.revision || dossier.revision} opened after an approved revision changed (${reason}). The earlier approval does not carry over.`,
    });
    // Material revision of approved research: tell the people who signed off.
    await notify(
      admin,
      member.org_id,
      [dossier.reviewer_member_id, dossier.responsible_pm_member_id],
      `Approved dossier changed: ${dossier.title}`,
      `A new revision of "${dossier.title}" was opened after approval. It needs review again.`,
      member.id,
    );
  }
  return data || dossier;
}

/** Upload a new file deliverable, or a new version of an existing one. */
export async function uploadDeliverableFile(
  supabase,
  admin,
  member,
  dossierId,
  form,
  { deliverableId = null } = {},
) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const caps = await capsFor(supabase, member, dossier);
  if (!caps.canUpload) return { error: 'You cannot add files to this dossier.', status: 403 };

  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function')
    return { error: 'No file provided.', status: 400 };
  const check = validateUpload(file.name, file.type, file.size ?? 0);
  if (!check.ok) return { error: check.error, status: check.status };

  let existing = null;
  if (deliverableId) {
    const { data } = await supabase
      .from('org_dossier_deliverables')
      .select(DELIVERABLE_COLS + ', storage_path')
      .filter(...orgOp(member))
      .eq('dossier_id', dossierId)
      .eq('id', deliverableId)
      .is('archived_at', null)
      .maybeSingle();
    if (!data) return { error: 'Not found', status: 404 };
    if (data.source_kind !== 'file')
      return { error: 'Only file deliverables take a new file version.', status: 409 };
    existing = data;
  }

  const safeName = safeFileName(file.name);
  const prefix = member.org_id || `personal/${member.user_id}`;
  const path = `${prefix}/${dossierId}/${crypto.randomUUID()}-${safeName}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await admin.storage.from(DOSSIER_BUCKET).upload(path, bytes, {
    contentType: check.mime,
    upsert: false,
  });
  if (upErr) return { error: 'The file could not be stored.', status: 500 };

  let row;
  if (existing) {
    const version = (existing.version || 1) + 1;
    const { data, error } = await admin
      .from('org_dossier_deliverables')
      .update({
        storage_path: path,
        mime_type: check.mime,
        original_filename: safeName,
        file_size: file.size,
        version,
        contributor_user_id: member.user_id,
        completion_status: 'uploaded',
        review_status: 'not_reviewed',
      })
      .filter(...orgOp(member))
      .eq('id', existing.id)
      .select(DELIVERABLE_COLS)
      .single();
    if (error) {
      await admin.storage.from(DOSSIER_BUCKET).remove([path]);
      return { error: error.message, status: 500 };
    }
    row = data;
    await admin.from('org_dossier_deliverable_versions').insert({
      deliverable_id: existing.id,
      dossier_id: dossierId,
      org_id: member.org_id,
      version,
      storage_path: path,
      original_filename: safeName,
      mime_type: check.mime,
      file_size: file.size,
      uploaded_by: member.user_id,
    });
  } else {
    const meta = sanitizeDeliverableInput({
      title: form.get('title') || safeName.replace(/\.[a-z0-9]+$/i, ''),
      deliverable_type: form.get('deliverable_type'),
      description: form.get('description'),
      visibility: form.get('visibility'),
      requirement_key: form.get('requirement_key'),
    });
    if (!meta.ok) {
      await admin.storage.from(DOSSIER_BUCKET).remove([path]);
      return { error: meta.error, status: 400 };
    }
    const { data: siblings } = await admin
      .from('org_dossier_deliverables')
      .select('id, sort_order, archived_at')
      .filter(...orgOp(member))
      .eq('dossier_id', dossierId);
    const { data, error } = await admin
      .from('org_dossier_deliverables')
      .insert({
        ...meta.value,
        dossier_id: dossierId,
        org_id: member.org_id,
        source_kind: 'file',
        storage_path: path,
        mime_type: check.mime,
        original_filename: safeName,
        file_size: file.size,
        version: 1,
        contributor_user_id: member.user_id,
        sort_order: nextSortOrder(siblings || []),
      })
      .select(DELIVERABLE_COLS)
      .single();
    if (error) {
      await admin.storage.from(DOSSIER_BUCKET).remove([path]);
      return { error: error.message, status: 500 };
    }
    row = data;
    await admin.from('org_dossier_deliverable_versions').insert({
      deliverable_id: row.id,
      dossier_id: dossierId,
      org_id: member.org_id,
      version: 1,
      storage_path: path,
      original_filename: safeName,
      mime_type: check.mime,
      file_size: file.size,
      uploaded_by: member.user_id,
    });
  }
  const next = await applyMaterialChange(
    admin,
    member,
    dossier,
    existing ? 'file replaced' : 'file added',
  );
  await audit(admin, member, {
    action: existing ? 'dossier.deliverable.version' : 'dossier.deliverable.add',
    targetType: 'research_dossier',
    targetId: dossierId,
    detail: { deliverable_id: row.id, version: row.version },
  });
  return { deliverable: publicDeliverable(row), dossier: next };
}

/**
 * Read one of the caller's own Quant Lab results and freeze its facts.
 * Only what the stored rows say is kept (buildProvenance); a run that is not
 * finished cannot be attached as evidence.
 */
async function loadQuantArtifact(supabase, userId, kind, refId) {
  if (kind === 'strategy_version') {
    const { data: version } = await supabase
      .from('quant_strategy_versions')
      .select('id, strategy_id, version, spec, spec_hash, created_at')
      .eq('user_id', userId)
      .eq('id', refId)
      .maybeSingle();
    if (!version) return { error: 'That strategy version was not found.', status: 404 };
    const { data: strategy } = await supabase
      .from('quant_strategies')
      .select('id, name')
      .eq('id', version.strategy_id)
      .maybeSingle();
    return {
      title: `${strategy?.name || 'Strategy'} v${version.version} configuration`,
      provenance: buildProvenance('strategy_version', null, version, strategy),
    };
  }
  const table = kind === 'validation_run' ? 'quant_validation_runs' : 'quant_backtest_runs';
  const { data: run } = await supabase
    .from(table)
    .select('*')
    .eq('user_id', userId)
    .eq('id', refId)
    .maybeSingle();
  if (!run) return { error: 'That saved result was not found.', status: 404 };
  if (run.status && !['completed', 'succeeded', 'done', 'complete'].includes(run.status))
    return { error: 'Only a finished run can be attached.', status: 409 };
  const [{ data: version }, { data: strategy }] = await Promise.all([
    supabase
      .from('quant_strategy_versions')
      .select('id, strategy_id, version, spec, spec_hash, created_at')
      .eq('id', run.version_id)
      .maybeSingle(),
    supabase.from('quant_strategies').select('id, name').eq('id', run.strategy_id).maybeSingle(),
  ]);
  const label = kind === 'validation_run' ? 'validation' : 'backtest';
  const day = String(run.completed_at || run.created_at || '').slice(0, 10);
  return {
    title: `${strategy?.name || 'Strategy'} ${label}${day ? ` (${day})` : ''}`,
    provenance: buildProvenance(kind, run, version, strategy),
  };
}

/** Reference an existing document or a saved Quant Lab result (no copy). */
export async function linkDeliverable(supabase, admin, member, dossierId, body) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const caps = await capsFor(supabase, member, dossier);
  if (!caps.canEdit) return { error: 'You cannot change this dossier.', status: 403 };
  const kind = body?.source_kind;
  const refId = body?.ref_id;
  const allowedKinds = member.personal
    ? QUANT_SOURCE_KINDS
    : ['research_note', 'sonar_report', ...QUANT_SOURCE_KINDS];
  if (!allowedKinds.includes(kind) || !isUuid(refId))
    return { error: 'Choose a document or a saved Quant Lab result to link.', status: 400 };

  // The caller must be able to read what they attach (their own client).
  let title = null;
  let provenance = null;
  let defaultType = 'investment_memorandum';
  if (kind === 'research_note') {
    const { data } = await supabase
      .from('org_research_notes')
      .select('id, title')
      .eq('org_id', member.org_id)
      .eq('id', refId)
      .maybeSingle();
    if (!data) return { error: 'That document was not found.', status: 404 };
    title = data.title;
  } else if (kind === 'sonar_report') {
    const { data } = await supabase
      .from('org_sonar_reports')
      .select('id, title')
      .eq('org_id', member.org_id)
      .eq('id', refId)
      .maybeSingle();
    if (!data) return { error: 'That Sonar report was not found.', status: 404 };
    title = data.title;
    defaultType = 'sonar_research';
  } else {
    const q = await loadQuantArtifact(supabase, member.user_id, kind, refId);
    if (q.error) return q;
    title = q.title;
    provenance = { ...q.provenance, captured_at: new Date().toISOString() };
    defaultType =
      kind === 'strategy_version'
        ? 'strategy_methodology'
        : kind === 'validation_run'
          ? 'statistical_analysis'
          : 'backtest_report';
  }
  const meta = sanitizeDeliverableInput({
    title: body?.title || title,
    deliverable_type: body?.deliverable_type || defaultType,
    description: body?.description,
    visibility: body?.visibility,
    requirement_key: body?.requirement_key,
  });
  if (!meta.ok) return { error: meta.error, status: 400 };
  const { data: siblings } = await admin
    .from('org_dossier_deliverables')
    .select('id, sort_order, archived_at')
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId);
  const { data, error } = await admin
    .from('org_dossier_deliverables')
    .insert({
      ...meta.value,
      dossier_id: dossierId,
      org_id: member.org_id,
      source_kind: kind,
      research_note_id: kind === 'research_note' ? refId : null,
      sonar_report_id: kind === 'sonar_report' ? refId : null,
      quant_ref_id: QUANT_SOURCE_KINDS.includes(kind) ? refId : null,
      provenance,
      contributor_user_id: member.user_id,
      sort_order: nextSortOrder(siblings || []),
    })
    .select(DELIVERABLE_COLS)
    .single();
  if (error) return { error: error.message, status: 500 };
  const next = await applyMaterialChange(admin, member, dossier, 'document linked');
  await audit(admin, member, {
    action: 'dossier.deliverable.link',
    targetType: 'research_dossier',
    targetId: dossierId,
    detail: { deliverable_id: data.id, kind },
  });
  return { deliverable: publicDeliverable(data), dossier: next };
}

export async function reorderDeliverables(supabase, admin, member, dossierId, orderedIds) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const caps = await capsFor(supabase, member, dossier);
  if (!caps.canEdit) return { error: 'You cannot change this dossier.', status: 403 };
  const { data: rows } = await admin
    .from('org_dossier_deliverables')
    .select('id, sort_order, deliverable_type, created_at, archived_at')
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId)
    .is('archived_at', null);
  const plan = reorderPlan(rows || [], (orderedIds || []).filter(isUuid));
  for (const p of plan) {
    await admin
      .from('org_dossier_deliverables')
      .update({ sort_order: p.sort_order })
      .filter(...orgOp(member))
      .eq('dossier_id', dossierId)
      .eq('id', p.id);
  }
  return { order: plan.map((p) => p.id) };
}

/**
 * Metadata edits, "mark complete" by an author, and the per-deliverable
 * review state by a reviewer. Separate states, separate rights.
 */
export async function updateDeliverable(supabase, admin, member, dossierId, deliverableId, body) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const { data: row } = await supabase
    .from('org_dossier_deliverables')
    .select(DELIVERABLE_COLS)
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId)
    .eq('id', deliverableId)
    .is('archived_at', null)
    .maybeSingle();
  if (!row) return { error: 'Not found', status: 404 };
  const caps = await capsFor(supabase, member, dossier);

  const patch = {};
  const meta = sanitizeDeliverableInput(body, { partial: true });
  if (!meta.ok) return { error: meta.error, status: 400 };
  if (Object.keys(meta.value).length) {
    if (!caps.canEdit) return { error: 'You cannot change this deliverable.', status: 403 };
    if ('visibility' in meta.value && !caps.canManageMembers)
      return {
        error: 'Only the owner, the responsible PM or an executive restricts a deliverable.',
        status: 403,
      };
    Object.assign(patch, meta.value);
  }
  if ('completion_status' in (body || {})) {
    if (!caps.canEdit) return { error: 'You cannot change this deliverable.', status: 403 };
    patch.completion_status = body.completion_status === 'complete' ? 'complete' : 'uploaded';
  }
  if ('review_status' in (body || {})) {
    if (!caps.canReview && !caps.canApprove)
      return { error: 'Only a reviewer sets the review state of a deliverable.', status: 403 };
    const allowed = ['not_reviewed', 'changes_requested', 'reviewed', 'approved'];
    if (!allowed.includes(body.review_status))
      return { error: 'Invalid review state.', status: 400 };
    if (body.review_status === 'approved' && !caps.canApprove)
      return { error: 'Approving a deliverable needs the approval right.', status: 403 };
    patch.review_status = body.review_status;
  }
  if (!Object.keys(patch).length) return { error: 'Nothing to change.', status: 400 };
  const { data, error } = await admin
    .from('org_dossier_deliverables')
    .update(patch)
    .filter(...orgOp(member))
    .eq('id', deliverableId)
    .select(DELIVERABLE_COLS)
    .single();
  if (error) return { error: error.message, status: 500 };
  if (patch.review_status === 'changes_requested') {
    await admin.from('org_dossier_reviews').insert({
      dossier_id: dossierId,
      org_id: member.org_id,
      revision: dossier.revision,
      actor_user_id: member.user_id,
      action: 'changes_requested',
      body: body?.note ? String(body.note).slice(0, 4000) : `Changes requested on ${data.title}.`,
      deliverable_id: deliverableId,
    });
  }
  return { deliverable: publicDeliverable(data) };
}

/** Remove from the manifest. History rows and stored files are kept. */
export async function removeDeliverable(supabase, admin, member, dossierId, deliverableId) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const caps = await capsFor(supabase, member, dossier);
  if (!caps.canEdit) return { error: 'You cannot change this dossier.', status: 403 };
  const { data: row } = await supabase
    .from('org_dossier_deliverables')
    .select('id')
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId)
    .eq('id', deliverableId)
    .is('archived_at', null)
    .maybeSingle();
  if (!row) return { error: 'Not found', status: 404 };
  const { error } = await admin
    .from('org_dossier_deliverables')
    .update({ archived_at: new Date().toISOString() })
    .filter(...orgOp(member))
    .eq('id', deliverableId);
  if (error) return { error: error.message, status: 500 };
  const next = await applyMaterialChange(admin, member, dossier, 'deliverable removed');
  await audit(admin, member, {
    action: 'dossier.deliverable.remove',
    targetType: 'research_dossier',
    targetId: dossierId,
    detail: { deliverable_id: deliverableId },
  });
  return { ok: true, dossier: next };
}

/**
 * Open a deliverable: a five-minute signed URL for files (after the read
 * policy let the member see the row), or the internal route for a linked note
 * or Sonar report. `version` opens a historic file version.
 */
export async function openDeliverable(
  supabase,
  admin,
  member,
  dossierId,
  deliverableId,
  { version = null } = {},
) {
  if (isSampleDossierId(dossierId))
    return member.sampleViewer
      ? sampleOpen(dossierId, deliverableId, { viewerUserId: member.user_id })
      : { error: 'Not found', status: 404 };
  const { data: row } = await supabase
    .from('org_dossier_deliverables')
    .select(DELIVERABLE_COLS)
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId)
    .eq('id', deliverableId)
    .maybeSingle();
  if (!row) return { error: 'Not found', status: 404 };
  const format = formatOf(row);
  if (row.source_kind === 'research_note')
    return {
      kind: 'note',
      format,
      href: `/org-team-hub/research-library?d=${row.research_note_id}`,
      deliverable: publicDeliverable(row),
    };
  if (row.source_kind === 'sonar_report')
    return {
      kind: 'sonar',
      format,
      href: `/org-team-hub/sonar/${row.sonar_report_id}`,
      deliverable: publicDeliverable(row),
    };
  if (QUANT_SOURCE_KINDS.includes(row.source_kind)) {
    // The frozen provenance is the record for everyone who can read the
    // dossier; the live run opens only for its owner (Quant Lab RLS).
    const p = row.provenance || {};
    const own = row.contributor_user_id === member.user_id;
    const href = !own
      ? null
      : row.source_kind === 'backtest_run'
        ? `/for-the-quants/backtesting?strategy=${p.strategy_id || ''}&run=${row.quant_ref_id}`
        : `/for-the-quants/strategy-lab?strategy=${p.strategy_id || ''}`;
    return { kind: 'quant', format, href, provenance: p, deliverable: publicDeliverable(row) };
  }

  // The storage path is read with the service role, scoped to the row the
  // member was just allowed to read.
  let pathQuery = admin
    .from('org_dossier_deliverable_versions')
    .select('version, storage_path, original_filename, mime_type')
    .filter(...orgOp(member))
    .eq('deliverable_id', deliverableId);
  pathQuery = version
    ? pathQuery.eq('version', Number(version))
    : pathQuery.order('version', { ascending: false }).limit(1);
  const { data: versions } = await pathQuery;
  const v = (versions || [])[0];
  if (!v) return { error: 'Not found', status: 404 };
  const filename = v.original_filename || 'file';
  const { data: signed, error } = await admin.storage
    .from(DOSSIER_BUCKET)
    .createSignedUrl(v.storage_path, SIGN_TTL, { download: false });
  const { data: dl } = await admin.storage
    .from(DOSSIER_BUCKET)
    .createSignedUrl(v.storage_path, SIGN_TTL, { download: filename });
  if (error || !signed?.signedUrl) return { error: 'The file is unavailable.', status: 500 };
  if (row.visibility === 'restricted') {
    await audit(admin, member, {
      action: 'dossier.deliverable.open_restricted',
      targetType: 'research_dossier',
      targetId: dossierId,
      detail: { deliverable_id: deliverableId, version: v.version },
    });
  }
  return {
    kind: 'file',
    format: formatOf({ ...row, original_filename: filename }),
    url: signed.signedUrl,
    downloadUrl: dl?.signedUrl || signed.signedUrl,
    filename,
    version: v.version,
    expiresIn: SIGN_TTL,
    deliverable: publicDeliverable(row),
  };
}

export async function listDeliverableVersions(supabase, admin, member, dossierId, deliverableId) {
  if (isSampleDossierId(dossierId)) return { versions: [] };
  const { data: row } = await supabase
    .from('org_dossier_deliverables')
    .select('id')
    .filter(...orgOp(member))
    .eq('dossier_id', dossierId)
    .eq('id', deliverableId)
    .maybeSingle();
  if (!row) return { error: 'Not found', status: 404 };
  const { data } = await supabase
    .from('org_dossier_deliverable_versions')
    .select('version, original_filename, mime_type, file_size, uploaded_by, created_at')
    .filter(...orgOp(member))
    .eq('deliverable_id', deliverableId)
    .order('version', { ascending: false });
  return { versions: data || [] };
}

/* ── Workflow ─────────────────────────────────────────────────────────────── */

async function freeze(admin, member, dossier, reason) {
  const { data: rows } = await admin
    .from('org_dossier_deliverables')
    .select(DELIVERABLE_COLS + ', storage_path')
    .filter(...orgOp(member))
    .eq('dossier_id', dossier.id)
    .is('archived_at', null);
  const manifest = snapshotManifest(rows || []);
  await admin.from('org_dossier_revisions').upsert(
    {
      dossier_id: dossier.id,
      org_id: member.org_id,
      revision: dossier.revision,
      manifest,
      reason,
      created_by: member.user_id,
    },
    { onConflict: 'dossier_id,revision,reason', ignoreDuplicates: true },
  );
  return manifest;
}

export async function runWorkflow(supabase, admin, member, dossierId, body) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  const dossier = await readDossier(supabase, member, dossierId);
  if (!dossier) return { error: 'Not found', status: 404 };
  const action = String(body?.action || '');
  const note = body?.note ? String(body.note).trim().slice(0, 4000) : null;
  const caps = await capsFor(supabase, member, dossier);

  const [delivRes, reqSets] = await Promise.all([
    admin
      .from('org_dossier_deliverables')
      .select(DELIVERABLE_COLS)
      .filter(...orgOp(member))
      .eq('dossier_id', dossierId)
      .is('archived_at', null),
    loadRequirementSets(admin, member.org_id),
  ]);
  const comp = completeness(
    requirementsFor(dossier.dossier_type, reqSets, dossier.quant_category),
    delivRes.data || [],
  );
  const t = transition(action, dossier, caps, { completeness: comp });
  if (!t.ok) return { error: t.error, status: t.status };
  if (action === 'comment' && !note) return { error: 'Write a comment first.', status: 400 };

  const now = new Date().toISOString();
  const patch = {};
  if (t.to !== dossier.status) patch.status = t.to;
  if (action === 'submit') {
    patch.submitted_at = now;
    patch.snapshot_revision = dossier.revision;
    await freeze(admin, member, dossier, 'submitted');
  }
  if (action === 'approve') {
    patch.approved_revision = dossier.revision;
    patch.approved_at = now;
    patch.approved_by = member.user_id;
    patch.snapshot_revision = dossier.revision;
    await freeze(admin, member, dossier, 'approved');
  }
  if (action === 'archive') patch.archived_at = now;
  if (action === 'reopen') patch.archived_at = null;

  let updated = dossier;
  if (Object.keys(patch).length) {
    const { data, error } = await admin
      .from('org_research_dossiers')
      .update(patch)
      .filter(...orgOp(member))
      .eq('id', dossierId)
      .eq('status', dossier.status) // optimistic: the status we checked is still current
      .select(DOSSIER_COLS)
      .maybeSingle();
    if (error) return { error: error.message, status: 500 };
    if (!data)
      return {
        error: 'The dossier changed while you were working. Reload and try again.',
        status: 409,
      };
    updated = data;
  }

  const historyAction = {
    submit: 'submitted',
    start_review: 'review_started',
    request_revisions: 'changes_requested',
    approve: 'approved',
    comment: 'comment',
    archive: 'archived',
    reopen: 'reopened',
  }[action];
  await admin.from('org_dossier_reviews').insert({
    dossier_id: dossierId,
    org_id: member.org_id,
    revision: dossier.revision,
    actor_user_id: member.user_id,
    action: historyAction,
    body: note,
  });

  const authors = [
    dossier.owner_member_id,
    ...(await memberIdsByRole(admin, member.org_id, dossierId, ['contributor'])),
  ];
  const title = dossier.title;
  if (action === 'submit') {
    await notify(
      admin,
      member.org_id,
      [
        dossier.reviewer_member_id,
        dossier.responsible_pm_member_id,
        ...(await memberIdsByRole(admin, member.org_id, dossierId, ['reviewer'])),
      ],
      `Ready for your review: ${title}`,
      `The research dossier "${title}" (revision ${dossier.revision}) was submitted for review.`,
      member.id,
    );
  } else if (action === 'request_revisions') {
    await notify(
      admin,
      member.org_id,
      authors,
      `Revisions requested: ${title}`,
      `A reviewer requested changes to "${title}".${note ? ` Note: ${note.slice(0, 280)}` : ''}`,
      member.id,
    );
  } else if (action === 'approve') {
    await notify(
      admin,
      member.org_id,
      [...authors, dossier.responsible_pm_member_id],
      `Approved: ${title}`,
      `Revision ${dossier.revision} of "${title}" was approved.`,
      member.id,
    );
  }
  await audit(admin, member, {
    action: `dossier.${action}`,
    targetType: 'research_dossier',
    targetId: dossierId,
    detail: { from: dossier.status, to: updated.status, revision: dossier.revision },
  });
  return { dossier: updated };
}

/* ── Requirement checklists (configurable per org) ──────────────────────── */

export async function getRequirements(supabase, member) {
  const sets = await loadRequirementSets(supabase, member.org_id);
  const canConfigure =
    member.role === 'executive' ||
    (member.role === 'portfolio_manager' &&
      (await memberHasPermission(supabase, member, 'approve_deliverables').catch(() => false)));
  return {
    types: DOSSIER_TYPE_KEYS.map((t) => ({
      dossier_type: t,
      items: requirementsFor(t, sets),
      custom: sets.some((s) => s.dossier_type === t),
    })),
    deliverableTypes: DELIVERABLE_TYPE_KEYS,
    canConfigure,
  };
}

export async function setRequirements(supabase, admin, member, body) {
  const canConfigure =
    member.role === 'executive' ||
    (member.role === 'portfolio_manager' &&
      (await memberHasPermission(supabase, member, 'approve_deliverables').catch(() => false)));
  if (!canConfigure)
    return { error: 'Only executives or approvers configure requirements.', status: 403 };
  if (!DOSSIER_TYPE_KEYS.includes(body?.dossier_type))
    return { error: 'Unknown dossier type.', status: 400 };
  const parsed = sanitizeRequirements(body?.items);
  if (!parsed.ok) return { error: parsed.error, status: 400 };
  const { error } = await admin.from('org_dossier_requirement_sets').upsert(
    {
      org_id: member.org_id,
      dossier_type: body.dossier_type,
      items: parsed.value,
      updated_by: member.user_id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'org_id,dossier_type' },
  );
  if (error) return { error: error.message, status: 500 };
  await audit(admin, member, {
    action: 'dossier.requirements.update',
    targetType: 'dossier_requirements',
    targetId: null,
    detail: { dossier_type: body.dossier_type, count: parsed.value.length },
  });
  return { dossier_type: body.dossier_type, items: parsed.value };
}

/* ── Pickers for the create dialog (org-scoped, member client) ──────────── */

export async function loadPickers(supabase, member) {
  const [teams, members, pitches, meetings, notes, reports, assignments] = await Promise.all([
    supabase.from('org_teams').select('id, name').eq('org_id', member.org_id).order('name'),
    supabase
      .from('org_members')
      .select('id, display_name, role, team_id')
      .eq('org_id', member.org_id)
      .eq('is_active', true)
      .order('display_name')
      .limit(500),
    supabase
      .from('org_pitches')
      .select('id, ticker, company_name, stage')
      .eq('org_id', member.org_id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('org_meetings')
      .select('id, title, category, scheduled_at')
      .eq('org_id', member.org_id)
      .gte('scheduled_at', new Date(Date.now() - 7 * 86400000).toISOString())
      .order('scheduled_at')
      .limit(50),
    supabase
      .from('org_research_notes')
      .select('id, title, ticker, status')
      .eq('org_id', member.org_id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('org_sonar_reports')
      .select('id, title, ticker, status')
      .eq('org_id', member.org_id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('org_assignments')
      .select('id, title, due_date')
      .eq('org_id', member.org_id)
      .order('due_date', { ascending: false })
      .limit(50),
  ]);
  return {
    teams: teams.data || [],
    members: (members.data || []).map((m) => ({
      id: m.id,
      name: m.display_name || 'Member',
      role: m.role,
      team_id: m.team_id,
    })),
    pitches: pitches.data || [],
    meetings: meetings.data || [],
    notes: notes.data || [],
    reports: reports.data || [],
    assignments: assignments.data || [],
  };
}

/* ── Quant Lab ────────────────────────────────────────────────────────────── */

/**
 * Quant Lab's list: the caller's personal quant dossiers plus, when they hold
 * an active membership, their org's quant dossiers they may read. The two
 * lists come from separate, separately scoped queries; nothing personal is
 * ever shown to the org and nothing from another org is reachable.
 */
export async function listQuantDossiers(supabase, admin, user, member, searchParams, opts = {}) {
  const sp = new URLSearchParams(searchParams);
  sp.set('workspace', 'quant');
  const scopeFilter = sp.get('scope');
  const wantPersonal = scopeFilter !== 'org';
  const wantOrg = Boolean(member) && scopeFilter !== 'personal';
  let [personal, org] = await Promise.all([
    wantPersonal
      ? listDossiers(
          supabase,
          admin,
          { ...personalPrincipal(user), sampleViewer: Boolean(opts.sampleViewer) },
          sp,
        )
      : null,
    wantOrg ? listDossiers(supabase, admin, member, sp) : null,
  ]);
  if (personal?.error) return personal;
  // The org side failing must not hide the caller's own research.
  if (org?.error && !personal) return org;
  if (org?.error) org = null;
  const rows = [...(personal?.dossiers || []), ...(org?.dossiers || [])].sort(
    (a, b) =>
      (b.relevance?.score || 0) - (a.relevance?.score || 0) ||
      String(b.updated_at || '').localeCompare(String(a.updated_at || '')),
  );
  const merge = (a = {}, b = {}) => {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) {
      out[k] = { ...(out[k] || {}) };
      for (const [kk, n] of Object.entries(v)) out[k][kk] = (out[k][kk] || 0) + n;
    }
    return out;
  };
  return {
    view: personal?.view || org?.view || 'relevant',
    fallback: Boolean((personal?.fallback ?? true) && (org?.fallback ?? true)),
    dossiers: rows,
    total: rows.length,
    facets: merge(personal?.facets, org?.facets),
    org: member ? { id: member.org_id, role: member.role } : null,
    viewer: {
      userId: user.id,
      memberId: member?.id || null,
      role: member?.role || null,
      personal: !member,
    },
  };
}

/** Strategies, versions and finished runs the caller owns, for the link dialog. */
export async function loadQuantPickers(supabase, user) {
  const [strategies, versions, runs, validations] = await Promise.all([
    supabase
      .from('quant_strategies')
      .select('id, name, latest_version, updated_at')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(100),
    supabase
      .from('quant_strategy_versions')
      .select('id, strategy_id, version, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('quant_backtest_runs')
      .select('id, strategy_id, version_id, status, engine_version, created_at, completed_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('quant_validation_runs')
      .select('id, strategy_id, version_id, status, created_at, completed_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  return {
    strategies: strategies.data || [],
    versions: versions.data || [],
    runs: runs.data || [],
    validations: validations.error ? [] : validations.data || [],
  };
}

/**
 * Share a personal dossier with the caller's active organization: an explicit
 * action that creates an org-scope COPY in Draft (team visibility, the
 * caller as owner). Files are copied server-side into the org's folder;
 * linked runs travel as their frozen provenance (org members cannot open the
 * owner's private run). The personal original is untouched and stays private.
 */
export async function shareToOrganization(supabase, admin, user, member, dossierId) {
  if (isSampleDossierId(dossierId)) return SAMPLE_READ_ONLY;
  if (!member) return { error: 'Join an organization to share research with it.', status: 403 };
  const me = personalPrincipal(user);
  const source = await readDossier(supabase, me, dossierId);
  if (!source) return { error: 'Not found', status: 404 };
  const ctx = await loadViewerContext(supabase, member);
  if (!ctx.perms.upload)
    return { error: 'Your role cannot add research to the organization.', status: 403 };

  const { data: items } = await supabase
    .from('org_dossier_deliverables')
    .select(DELIVERABLE_COLS)
    .is('org_id', null)
    .eq('dossier_id', dossierId)
    .is('archived_at', null);

  const { data: copy, error } = await admin
    .from('org_research_dossiers')
    .insert({
      org_id: member.org_id,
      scope: 'org',
      workspace: source.workspace,
      team_id: member.team_id || null,
      title: source.title,
      description: source.description,
      dossier_type: source.dossier_type,
      sector: source.sector,
      tickers: source.tickers || [],
      quant_category: source.quant_category,
      asset_class: source.asset_class,
      methodology: source.methodology,
      strategy_id: source.strategy_id,
      created_by: user.id,
      owner_member_id: member.id,
      visibility: 'team',
      status: 'draft',
      revision: 1,
      shared_from_dossier_id: source.id,
    })
    .select(DOSSIER_COLS)
    .single();
  if (error) return { error: error.message, status: 500 };
  await upsertSeatMember(admin, member.org_id, copy.id, member.id, 'contributor', user.id);

  for (const d of orderManifest(items || [])) {
    let storagePath = null;
    if (d.source_kind === 'file') {
      const { data: v } = await admin
        .from('org_dossier_deliverable_versions')
        .select('storage_path')
        .is('org_id', null)
        .eq('deliverable_id', d.id)
        .order('version', { ascending: false })
        .limit(1);
      const from = v?.[0]?.storage_path;
      if (!from) continue;
      storagePath = `${member.org_id}/${copy.id}/${crypto.randomUUID()}-${safeFileName(d.original_filename || 'file')}`;
      const { error: cpErr } = await admin.storage.from(DOSSIER_BUCKET).copy(from, storagePath);
      if (cpErr) continue;
    }
    const { data: row } = await admin
      .from('org_dossier_deliverables')
      .insert({
        dossier_id: copy.id,
        org_id: member.org_id,
        title: d.title,
        deliverable_type: d.deliverable_type,
        description: d.description,
        source_kind: d.source_kind,
        storage_path: storagePath,
        quant_ref_id: d.quant_ref_id,
        provenance: d.provenance,
        mime_type: d.mime_type,
        original_filename: d.original_filename,
        file_size: d.file_size,
        version: 1,
        contributor_user_id: user.id,
        sort_order: d.sort_order,
      })
      .select('id')
      .single();
    if (row && storagePath) {
      await admin.from('org_dossier_deliverable_versions').insert({
        deliverable_id: row.id,
        dossier_id: copy.id,
        org_id: member.org_id,
        version: 1,
        storage_path: storagePath,
        original_filename: d.original_filename,
        mime_type: d.mime_type,
        file_size: d.file_size,
        uploaded_by: user.id,
      });
    }
  }
  await audit(admin, member, {
    action: 'dossier.share_from_personal',
    targetType: 'research_dossier',
    targetId: copy.id,
    detail: { deliverables: (items || []).length },
  });
  return { dossier: copy };
}

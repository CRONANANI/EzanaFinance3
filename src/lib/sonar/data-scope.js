/**
 * Who a piece of Sonar data belongs to, and where it may go. One vocabulary for research runs,
 * remembered evidence, saved work and learning events. Pure.
 *
 *   public                  published data and research anyone may read
 *   global_learning         an approved, generalised lesson (sonar-learning/, never raw content)
 *   organization_private    a council's own: read only by its active members
 *   user_private            one person's own
 *   partner_private         a partner's unpublished work
 *   admin_restricted        operational records; no reader sees them
 *
 * Two doors, both here:
 *   in    mayEnterShared(): what a run may leave in memory everyone reads
 *   out   isSharedRow(): what of that memory may be used again
 * Each says no when it cannot tell. A summary, a calculation or a rewrite keeps the scope of what
 * it was made from: classifyRun() looks at where a run's inputs came from, never at its wording.
 */
export const SCOPES = [
  'public',
  'global_learning',
  'organization_private',
  'user_private',
  'partner_private',
  'admin_restricted',
];

/** Raised when the rule below changes, so older rows can be told apart. 2 (Dec 28 2026): a run
    says where it was made, and evidence from a source that is not public makes it private. */
export const SCOPE_RULE = 2;

/** The environment a run was made in, from the verified context of its request. */
export const MADE_IN = { member: 'personal', partner: 'partner', org: 'organization' };

/* Evidence made only of published data. A source that is not on this list is not public, so a
   new one stays out of shared memory until someone adds it here on purpose. Left out on purpose:
   research_composer (its inputs can include a reader's own saved queries), fund_mandate, portfolio
   and anything read from an attached file. */
export const PUBLIC_SOURCES = new Set([
  'activist_stakes',
  'analysts',
  'armed_conflict',
  'campaign_finance',
  'capex_monetization',
  'commodity_series',
  'company_financials',
  'company_guidance',
  'balance_sheet',
  'competitive_products',
  'congress_activity',
  'congress_company',
  'congress_sector',
  'contractor_exposure',
  'contracts_history',
  'contracts_profile',
  'consumer_spending',
  'corporate_events',
  'country_rankings',
  'crowd_forecasts',
  'customer_capex',
  'disclosures',
  'echo',
  'estimates',
  'executive_pay',
  'export_controls',
  'federal_rules',
  'filing_facts',
  'fund_holdings',
  'holder_positioning',
  'hyperscaler_capex',
  'industry_registry',
  'leadership_records',
  'legislation',
  'insider_trades',
  'institutional_13f',
  'ipo_filings',
  'lobbying_associations',
  'lobbying_company',
  'lobbying_leaders',
  'lobbying_profile',
  'macro_country',
  'macro_series',
  'market_snapshot',
  'news',
  'peer_financials',
  'politician_dossier',
  'prediction_markets',
  'price_performance',
  'product_segments',
  'property_market',
  'public_attention',
  'revenue_geo',
  'sanctions',
  'sec_filings',
  'shipping_activity',
  'value_chain',
]);
export const isPublicEvidence = (e) => PUBLIC_SOURCES.has(e?.source);
/* Worked out from public prices for one question: public, but not worth remembering for others. */
const PUBLIC_WORKINGS = new Set(['price_analysis']);

/**
 * The scope of a research run, from its inputs.
 * @param {object} run the finished run ({ private, orgId, evidence })
 * @param {{ orgId?: string|null, attachment?: boolean, partnerDraft?: boolean,
 *   parentScope?: string|null, parentReasons?: string[], context?: string|null,
 *   publicComposition?: boolean }} from what it was made from. parentScope is the scope of the run
 *   it follows, so an answer built on private work is private too, for all of that run's reasons as
 *   well as its own. context is the environment (MADE_IN). publicComposition says the attached
 *   analyses read published data only; without it their results count as private.
 * @returns {{ scope: string, orgId: string|null, reasons: string[], context: string, rule: number }}
 *   Every restriction is kept in reasons; scope is only the strictest of them.
 */
export function classifyRun(run, from = {}) {
  const orgId = from.orgId || run?.orgId || null;
  const reasons = [];
  if (orgId) reasons.push('council');
  if (from.attachment || run?.attachmentName) reasons.push('attached_file');
  if (run?.private) reasons.push('own_portfolio');
  if (from.partnerDraft) reasons.push('partner_draft');
  if (from.parentScope && !['public', 'global_learning'].includes(from.parentScope))
    reasons.push('follows_private_work', ...(from.parentReasons || []));
  const evidence = run?.evidence || [];
  if (!run || evidence.some((e) => !e?.source)) reasons.push('unknown_source');
  const open = (e) =>
    !e?.source ||
    isPublicEvidence(e) ||
    PUBLIC_WORKINGS.has(e.source) ||
    (from.publicComposition === true && e.source === 'research_composer');
  if (!evidence.every(open)) reasons.push('private_source');
  const said = (scope, org = null) => ({
    scope,
    orgId: org,
    reasons: [...new Set(reasons)],
    context: Object.values(MADE_IN).includes(from.context) ? from.context : 'unknown',
    rule: SCOPE_RULE,
  });
  if (!reasons.length) return said('public');
  if (orgId) return said('organization_private', orgId);
  return said(
    from.partnerDraft || from.parentScope === 'partner_private'
      ? 'partner_private'
      : 'user_private',
  );
}

/**
 * Whether a stored run may be published by its owner with a Personal link: made in Personal, from
 * public data only, and recorded by the current rule. What else the account may open (a council,
 * the partner program, administration) is not asked: it neither helps nor hinders. The database
 * checks the same again (sonar_run_publishable, docs/security/sql/7).
 */
export function isPublishable(row, userId) {
  const d = row?.report?.dataScope;
  return Boolean(
    userId &&
    row?.user_id === userId &&
    !row.org_id &&
    !row.attachment_name &&
    d?.rule >= SCOPE_RULE &&
    d.scope === 'public' &&
    d.context === 'personal' &&
    Array.isArray(d.reasons) &&
    !d.reasons.length,
  );
}

/** The scope a stored run carries, for whatever is built on it next. A run that does not say
    (from before this rule, or stored cut short) is 'unknown', which counts as private. */
export function scopeOfStoredRun(row) {
  if (row?.org_id) return 'organization_private';
  if (row?.attachment_name) return 'user_private';
  const said = row?.report?.dataScope?.scope;
  return SCOPES.includes(said) ? said : 'unknown';
}

/** Why a stored run is private, for the run that follows it. */
export const reasonsOfStoredRun = (row) => [
  ...(row?.org_id ? ['council'] : []),
  ...(row?.attachment_name ? ['attached_file'] : []),
  ...(Array.isArray(row?.report?.dataScope?.reasons) ? row.report.dataScope.reasons : []),
];

/** The evidence of a run that may be kept for everyone: none unless the whole run is public. */
export function mayEnterShared(run, from = {}) {
  if (classifyRun(run, from).scope !== 'public') return () => false;
  return isPublicEvidence;
}

/** Whether a remembered row may be used again for everyone. Rows from before the rule carry no
    provenance: they pass only on a source that is public. */
export const isSharedRow = (row) =>
  row?.scope === 'public' &&
  isPublicEvidence(row.evidence) &&
  (row.evidence.provenance == null || row.evidence.provenance.classification === 'public');

/** Written beside every remembered item. No question, no person, no council. */
export const provenanceOf = (run) => ({
  classification: 'public',
  rule: SCOPE_RULE,
  runId: run?.runId || null,
});

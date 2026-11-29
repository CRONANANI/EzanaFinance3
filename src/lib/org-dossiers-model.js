/**
 * Research Dossiers: the pure model.
 *
 * No database, no React, no network. The API routes, the server module
 * (src/lib/org-dossiers-server.js) and the components all read from here so
 * the folder cover, the contents manifest, the completeness checklist, the
 * relevance ranking and the lifecycle rules agree everywhere.
 *
 * Two systems that must never be mixed up:
 *   * relevance (role family, desk, coverage, assignments) decides ORDER and
 *     the "why you see this" line, over dossiers the viewer can already read;
 *   * capabilities (membership rows, permission grants) decide ACTIONS. The
 *     server computes them from trusted rows, never from client input.
 *
 * Tested by scripts/check-org-dossiers.mjs.
 */

/* ── Vocabularies ────────────────────────────────────────────────────────── */

export const DOSSIER_TYPES = [
  { key: 'investment_pitch', label: 'Investment Pitch', icon: 'bi-megaphone' },
  { key: 'sector_research', label: 'Sector Research', icon: 'bi-grid-3x3-gap' },
  { key: 'company_research', label: 'Company Research', icon: 'bi-building' },
  { key: 'valuation_package', label: 'Valuation Package', icon: 'bi-calculator' },
  { key: 'portfolio_review', label: 'Portfolio Review', icon: 'bi-pie-chart' },
  { key: 'ic_package', label: 'Investment Committee Package', icon: 'bi-bank' },
  { key: 'assignment_submission', label: 'Assignment Submission', icon: 'bi-journal-check' },
];
export const DOSSIER_TYPE_KEYS = DOSSIER_TYPES.map((t) => t.key);
export const dossierTypeOf = (key) => DOSSIER_TYPES.find((t) => t.key === key) || DOSSIER_TYPES[2];

/** Ordered as the default manifest order for an investment pitch. */
export const DELIVERABLE_TYPES = [
  { key: 'pitch_presentation', label: 'Pitch Presentation', icon: 'bi-easel' },
  { key: 'investment_thesis', label: 'Investment Thesis', icon: 'bi-lightbulb' },
  { key: 'dcf_model', label: 'DCF Valuation Model', icon: 'bi-calculator' },
  { key: 'comparable_companies', label: 'Trading Comparables', icon: 'bi-bar-chart-steps' },
  { key: 'precedent_transactions', label: 'Precedent Transactions', icon: 'bi-clock-history' },
  { key: 'sensitivity_analysis', label: 'Sensitivity Analysis', icon: 'bi-grid-3x3' },
  { key: 'financial_forecast', label: 'Financial Forecast', icon: 'bi-graph-up-arrow' },
  { key: 'investment_memorandum', label: 'Investment Memorandum', icon: 'bi-file-earmark-text' },
  { key: 'industry_report', label: 'Industry Report', icon: 'bi-globe2' },
  { key: 'risk_assessment', label: 'Risk Assessment', icon: 'bi-shield-exclamation' },
  {
    key: 'supporting_documentation',
    label: 'Supporting Documentation',
    icon: 'bi-folder2-open',
  },
  { key: 'sonar_research', label: 'Sonar Research', icon: 'bi-broadcast' },
  /* Quantitative research types (Quant Lab). One shared taxonomy: the general
     types above (sensitivity analysis, forecast, memo) serve quant dossiers too. */
  {
    key: 'strategy_methodology',
    label: 'Strategy Methodology',
    icon: 'bi-diagram-3',
    group: 'quant',
  },
  { key: 'quantitative_model', label: 'Quantitative Model', icon: 'bi-cpu', group: 'quant' },
  { key: 'backtest_report', label: 'Backtest Report', icon: 'bi-graph-up', group: 'quant' },
  {
    key: 'factor_exposure',
    label: 'Factor Exposure Analysis',
    icon: 'bi-bar-chart',
    group: 'quant',
  },
  {
    key: 'parameter_optimization',
    label: 'Parameter Optimization',
    icon: 'bi-sliders',
    group: 'quant',
  },
  {
    key: 'portfolio_optimization',
    label: 'Portfolio Optimization',
    icon: 'bi-pie-chart',
    group: 'quant',
  },
  { key: 'risk_attribution', label: 'Risk Attribution', icon: 'bi-shield-check', group: 'quant' },
  { key: 'stress_test', label: 'Stress Test', icon: 'bi-lightning', group: 'quant' },
  { key: 'monte_carlo', label: 'Monte Carlo Simulation', icon: 'bi-dice-5', group: 'quant' },
  {
    key: 'statistical_analysis',
    label: 'Statistical Analysis',
    icon: 'bi-calculator',
    group: 'quant',
  },
  { key: 'data_summary', label: 'Historical Data Summary', icon: 'bi-table', group: 'quant' },
  {
    key: 'execution_assumptions',
    label: 'Trade Execution Assumptions',
    icon: 'bi-arrow-left-right',
    group: 'quant',
  },
  {
    key: 'transaction_cost_analysis',
    label: 'Transaction Cost Analysis',
    icon: 'bi-receipt',
    group: 'quant',
  },
  { key: 'research_memo', label: 'Research Memo', icon: 'bi-journal-text', group: 'quant' },
  { key: 'python_notebook', label: 'Python Notebook', icon: 'bi-filetype-py', group: 'quant' },
  { key: 'dataset', label: 'CSV Dataset', icon: 'bi-filetype-csv', group: 'quant' },
  { key: 'other', label: 'Other', icon: 'bi-file-earmark' },
];

export const QUANT_CATEGORIES = [
  { key: 'strategy_research', label: 'Strategy Research' },
  { key: 'backtest_report', label: 'Backtest Reports' },
  { key: 'factor_research', label: 'Factor Research' },
  { key: 'risk_study', label: 'Risk Studies' },
  { key: 'statistical_arbitrage', label: 'Statistical Arbitrage' },
  { key: 'portfolio_optimization', label: 'Portfolio Optimization' },
];
export const QUANT_CATEGORY_KEYS = QUANT_CATEGORIES.map((c) => c.key);
export const quantCategoryOf = (key) => QUANT_CATEGORIES.find((c) => c.key === key) || null;

export const ASSET_CLASSES = [
  'Equities',
  'ETFs',
  'Fixed Income',
  'Commodities',
  'FX',
  'Crypto',
  'Multi-asset',
];

/** Deliverables that reference a real Quant Lab run instead of a file. */
export const QUANT_SOURCE_KINDS = ['backtest_run', 'validation_run', 'strategy_version'];
export const DELIVERABLE_TYPE_KEYS = DELIVERABLE_TYPES.map((t) => t.key);
export const deliverableTypeOf = (key) =>
  DELIVERABLE_TYPES.find((t) => t.key === key) || DELIVERABLE_TYPES[DELIVERABLE_TYPES.length - 1];

export const STATUSES = [
  { key: 'draft', label: 'Draft', tone: 'muted', icon: 'bi-pencil' },
  { key: 'in_progress', label: 'In Progress', tone: 'muted', icon: 'bi-hourglass' },
  { key: 'ready_for_review', label: 'Ready for Review', tone: 'info', icon: 'bi-send' },
  { key: 'under_review', label: 'Under Review', tone: 'warn', icon: 'bi-hourglass-split' },
  {
    key: 'revisions_requested',
    label: 'Revisions Requested',
    tone: 'warn',
    icon: 'bi-arrow-counterclockwise',
  },
  { key: 'approved', label: 'Approved', tone: 'pos', icon: 'bi-patch-check' },
  { key: 'archived', label: 'Archived', tone: 'muted', icon: 'bi-archive' },
];
export const STATUS_KEYS = STATUSES.map((s) => s.key);
export const statusOf = (key) => STATUSES.find((s) => s.key === key) || STATUSES[0];

export const VISIBILITIES = [
  { key: 'private', label: 'Private draft', hint: 'Only you' },
  { key: 'collaborators', label: 'Selected collaborators', hint: 'You and named members' },
  { key: 'reviewers', label: 'Assigned reviewers', hint: 'Collaborators, reviewer and PM' },
  { key: 'team', label: 'Research desk', hint: 'Your desk and portfolio managers' },
  { key: 'executives', label: 'Executives', hint: 'Collaborators and executives' },
  { key: 'org', label: 'Entire organization', hint: 'Every active member' },
];
export const VISIBILITY_KEYS = VISIBILITIES.map((v) => v.key);
export const visibilityOf = (key) => VISIBILITIES.find((v) => v.key === key) || VISIBILITIES[3];

export const LIBRARY_VIEWS = [
  { key: 'relevant', label: 'Relevant to Me' },
  { key: 'mine', label: 'My Research' },
  { key: 'team', label: 'My Team' },
  { key: 'review', label: 'Under Review' },
  { key: 'recent', label: 'Recently Updated' },
  { key: 'approved', label: 'Approved Research' },
  { key: 'all', label: 'All Accessible' },
];
/** Extra views (Quant Lab): shared with me, archived. */
export const EXTRA_VIEW_KEYS = ['shared', 'archived'];
export const LIBRARY_VIEW_KEYS = [...LIBRARY_VIEWS.map((v) => v.key), 'shared', 'archived'];

/* ── Requirements (configurable per org, defaults below) ─────────────────── */

const req = (key, label, deliverable_type, required) => ({
  key,
  label,
  deliverable_type,
  required,
});

/** Starting checklists. An org overrides them in org_dossier_requirement_sets. */
export const DEFAULT_REQUIREMENTS = {
  investment_pitch: [
    req('thesis', 'Investment thesis', 'investment_thesis', true),
    req('deck', 'Pitch presentation', 'pitch_presentation', true),
    req('valuation', 'Valuation model', 'dcf_model', true),
    req('risk', 'Risk assessment', 'risk_assessment', true),
    req('comps', 'Trading comparables', 'comparable_companies', false),
    req('precedents', 'Precedent transactions', 'precedent_transactions', false),
    req('sensitivity', 'Sensitivity analysis', 'sensitivity_analysis', false),
    req('industry', 'Industry research', 'industry_report', false),
    req('support', 'Supporting disclosures', 'supporting_documentation', false),
  ],
  valuation_package: [
    req('valuation', 'Valuation model', 'dcf_model', true),
    req('comps', 'Trading comparables', 'comparable_companies', true),
    req('sensitivity', 'Sensitivity analysis', 'sensitivity_analysis', true),
    req('forecast', 'Financial forecast', 'financial_forecast', false),
    req('precedents', 'Precedent transactions', 'precedent_transactions', false),
  ],
  sector_research: [
    req('industry', 'Industry report', 'industry_report', true),
    req('thesis', 'Sector thesis', 'investment_thesis', false),
    req('comps', 'Sector comparables', 'comparable_companies', false),
    req('risk', 'Risk assessment', 'risk_assessment', false),
  ],
  company_research: [
    req('memo', 'Investment memorandum', 'investment_memorandum', true),
    req('valuation', 'Valuation model', 'dcf_model', false),
    req('risk', 'Risk assessment', 'risk_assessment', false),
  ],
  portfolio_review: [
    req('memo', 'Review memorandum', 'investment_memorandum', true),
    req('risk', 'Risk assessment', 'risk_assessment', true),
    req('support', 'Supporting materials', 'supporting_documentation', false),
  ],
  ic_package: [
    req('deck', 'Pitch presentation', 'pitch_presentation', true),
    req('thesis', 'Investment thesis', 'investment_thesis', true),
    req('valuation', 'Valuation model', 'dcf_model', true),
    req('risk', 'Risk assessment', 'risk_assessment', true),
    req('sensitivity', 'Sensitivity analysis', 'sensitivity_analysis', false),
  ],
  assignment_submission: [req('submission', 'Submission', 'other', true)],
};

/** Quant Lab checklists, keyed by quant category (personal and org quant dossiers). */
export const QUANT_REQUIREMENTS = {
  strategy_research: [
    req('methodology', 'Strategy methodology', 'strategy_methodology', true),
    req('backtest', 'Backtest report', 'backtest_report', true),
    req('risk', 'Risk attribution', 'risk_attribution', false),
    req('sensitivity', 'Sensitivity analysis', 'sensitivity_analysis', false),
    req('costs', 'Transaction cost analysis', 'transaction_cost_analysis', false),
    req('params', 'Parameter configuration', 'parameter_optimization', false),
  ],
  backtest_report: [
    req('backtest', 'Backtest report', 'backtest_report', true),
    req('execution', 'Execution assumptions', 'execution_assumptions', false),
    req('costs', 'Transaction cost analysis', 'transaction_cost_analysis', false),
  ],
  factor_research: [
    req('methodology', 'Factor definitions', 'strategy_methodology', true),
    req('exposure', 'Factor exposure analysis', 'factor_exposure', true),
    req('stats', 'Statistical analysis', 'statistical_analysis', false),
  ],
  risk_study: [
    req('risk', 'Risk attribution', 'risk_attribution', true),
    req('stress', 'Stress test', 'stress_test', false),
    req('mc', 'Monte Carlo simulation', 'monte_carlo', false),
  ],
  statistical_arbitrage: [
    req('stats', 'Spread and stationarity tests', 'statistical_analysis', true),
    req('backtest', 'Backtest report', 'backtest_report', true),
    req('notebook', 'Research notebook', 'python_notebook', false),
  ],
  portfolio_optimization: [
    req('opt', 'Portfolio optimization', 'portfolio_optimization', true),
    req('stress', 'Stress test', 'stress_test', false),
    req('risk', 'Risk attribution', 'risk_attribution', false),
  ],
};

/** Validate an org's requirement list (from the API). */
export function sanitizeRequirements(items) {
  if (!Array.isArray(items)) return { ok: false, error: 'Requirements must be a list.' };
  if (items.length > 30) return { ok: false, error: 'At most 30 requirements per dossier type.' };
  const seen = new Set();
  const out = [];
  for (const raw of items) {
    const label = String(raw?.label || '')
      .trim()
      .slice(0, 80);
    if (!label) return { ok: false, error: 'Every requirement needs a label.' };
    const type = DELIVERABLE_TYPE_KEYS.includes(raw?.deliverable_type)
      ? raw.deliverable_type
      : 'other';
    let key = String(raw?.key || label)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40);
    if (!key) key = `item_${out.length + 1}`;
    if (seen.has(key)) return { ok: false, error: `Duplicate requirement: ${label}` };
    seen.add(key);
    out.push(req(key, label, type, Boolean(raw?.required)));
  }
  return { ok: true, value: out };
}

export function requirementsFor(dossierType, orgSets = [], quantCategory = null) {
  if (quantCategory && QUANT_REQUIREMENTS[quantCategory]) return QUANT_REQUIREMENTS[quantCategory];
  const set = (orgSets || []).find((s) => s.dossier_type === dossierType);
  if (set && Array.isArray(set.items)) return set.items;
  return DEFAULT_REQUIREMENTS[dossierType] || [];
}

/* ── Files ───────────────────────────────────────────────────────────────── */

const EXT_INFO = {
  pdf: { label: 'PDF', preview: 'pdf', icon: 'bi-file-earmark-pdf' },
  pptx: { label: 'PPTX', preview: 'office', icon: 'bi-file-earmark-slides' },
  xlsx: { label: 'XLSX', preview: 'office', icon: 'bi-file-earmark-spreadsheet' },
  xls: { label: 'XLS', preview: 'office', icon: 'bi-file-earmark-spreadsheet' },
  csv: { label: 'CSV', preview: 'csv', icon: 'bi-filetype-csv' },
  docx: { label: 'DOCX', preview: 'office', icon: 'bi-file-earmark-word' },
  doc: { label: 'DOC', preview: 'office', icon: 'bi-file-earmark-word' },
  png: { label: 'PNG', preview: 'image', icon: 'bi-file-earmark-image' },
  jpg: { label: 'JPG', preview: 'image', icon: 'bi-file-earmark-image' },
  jpeg: { label: 'JPG', preview: 'image', icon: 'bi-file-earmark-image' },
  webp: { label: 'WEBP', preview: 'image', icon: 'bi-file-earmark-image' },
  ipynb: { label: 'IPYNB', preview: 'none', icon: 'bi-filetype-py' },
};

/** Allowed uploads: extension → accepted MIME types (the browser MIME may be generic). */
export const UPLOAD_ALLOWED = {
  pdf: ['application/pdf'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  xls: ['application/vnd.ms-excel'],
  csv: ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  doc: ['application/msword'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  ipynb: ['application/x-ipynb+json', 'application/json'],
};
export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
const GENERIC_MIME = ['', 'application/octet-stream', 'binary/octet-stream'];

export function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

/** Accept when the extension is allowed AND the MIME matches it or is generic. */
export function validateUpload(fileName, contentType, size) {
  const ext = extOf(fileName);
  const allowed = UPLOAD_ALLOWED[ext];
  if (!allowed) {
    return {
      ok: false,
      status: 415,
      error:
        'Unsupported file type. Allowed: PDF, PowerPoint, Excel, CSV, Word, PNG, JPG, WEBP, Jupyter notebook.',
    };
  }
  const ct = String(contentType || '')
    .toLowerCase()
    .split(';')[0]
    .trim();
  if (!allowed.includes(ct) && !GENERIC_MIME.includes(ct)) {
    return { ok: false, status: 415, error: 'The file type does not match its extension.' };
  }
  if (!(size > 0)) return { ok: false, status: 400, error: 'The file is empty.' };
  if (size > UPLOAD_MAX_BYTES) {
    return { ok: false, status: 413, error: 'File exceeds the 25 MB limit.' };
  }
  // The canonical MIME for the extension (the storage bucket allowlists these).
  return { ok: true, ext, mime: allowed[0] };
}

/** Strip directories and unsafe characters so the storage key is well-formed. */
export function safeFileName(name) {
  const base =
    String(name || 'file')
      .split(/[\\/]/)
      .pop() || 'file';
  const cleaned = base
    .replace(/[^\w.\- ]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim();
  return (cleaned || 'file').slice(0, 180);
}

/** What the viewer can honestly do with a deliverable. */
export function formatOf(d) {
  if (!d) return { label: 'FILE', preview: 'none', icon: 'bi-file-earmark' };
  if (d.source_kind === 'research_note')
    return { label: 'NOTE', preview: 'note', icon: 'bi-journal-text' };
  if (d.source_kind === 'sonar_report')
    return { label: 'SONAR', preview: 'sonar', icon: 'bi-broadcast' };
  if (d.source_kind === 'backtest_run')
    return { label: 'BACKTEST', preview: 'quant', icon: 'bi-graph-up' };
  if (d.source_kind === 'validation_run')
    return { label: 'VALIDATION', preview: 'quant', icon: 'bi-check2-square' };
  if (d.source_kind === 'strategy_version')
    return { label: 'STRATEGY', preview: 'quant', icon: 'bi-diagram-3' };
  const info = EXT_INFO[extOf(d.original_filename || d.storage_path)];
  return info || { label: 'FILE', preview: 'none', icon: 'bi-file-earmark' };
}

export function fmtBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(0)} KB`;
  return `${(v / (1024 * 1024)).toFixed(1)} MB`;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export function fmtMonthYear(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function fmtShortDate(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/* ── Input validation ────────────────────────────────────────────────────── */

const cleanTicker = (v) =>
  String(v || '')
    .toUpperCase()
    .replace(/[^A-Z0-9.-]/g, '')
    .slice(0, 12);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

/**
 * Validate a create or update body. Only metadata fields are accepted here:
 * status, approval and revision fields move through workflow actions only,
 * and org_id / created_by come from the session, never the body.
 */
export function sanitizeDossierInput(body, { partial = false } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const out = {};
  if (!partial || 'title' in b) {
    const title = String(b.title || '').trim();
    if (!title) return { ok: false, error: 'A dossier needs a title.' };
    if (title.length > 160) return { ok: false, error: 'Title must be 160 characters or fewer.' };
    out.title = title;
  }
  if ('description' in b) {
    const d = b.description == null ? '' : String(b.description).trim();
    if (d.length > 4000) return { ok: false, error: 'Description is too long.' };
    out.description = d || null;
  }
  if (!partial || 'dossier_type' in b) {
    out.dossier_type = DOSSIER_TYPE_KEYS.includes(b.dossier_type)
      ? b.dossier_type
      : 'company_research';
  }
  if ('sector' in b) {
    const s = b.sector == null ? '' : String(b.sector).trim().slice(0, 80);
    out.sector = s || null;
  }
  if ('tickers' in b) {
    const list = Array.isArray(b.tickers) ? b.tickers : String(b.tickers || '').split(/[\s,]+/);
    out.tickers = [...new Set(list.map(cleanTicker).filter(Boolean))].slice(0, 20);
  }
  if (!partial || 'visibility' in b) {
    out.visibility = VISIBILITY_KEYS.includes(b.visibility) ? b.visibility : 'team';
  }
  for (const k of [
    'team_id',
    'pitch_id',
    'meeting_id',
    'responsible_pm_member_id',
    'reviewer_member_id',
    'owner_member_id',
  ]) {
    if (k in b) {
      if (b[k] == null || b[k] === '') out[k] = null;
      else if (isUuid(b[k])) out[k] = b[k];
      else return { ok: false, error: `Invalid ${k.replace(/_/g, ' ')}.` };
    }
  }
  if ('assignment_ids' in b) {
    const ids = Array.isArray(b.assignment_ids) ? b.assignment_ids : [];
    if (ids.some((x) => !isUuid(x))) return { ok: false, error: 'Invalid assignment id.' };
    out.assignment_ids = [...new Set(ids)].slice(0, 20);
  }
  if ('quant_category' in b) {
    out.quant_category = QUANT_CATEGORY_KEYS.includes(b.quant_category) ? b.quant_category : null;
  }
  if ('asset_class' in b) {
    out.asset_class = ASSET_CLASSES.includes(b.asset_class) ? b.asset_class : null;
  }
  if ('methodology' in b) {
    const m = b.methodology == null ? '' : String(b.methodology).trim().slice(0, 200);
    out.methodology = m || null;
  }
  if ('strategy_id' in b) {
    if (b.strategy_id == null || b.strategy_id === '') out.strategy_id = null;
    else if (isUuid(b.strategy_id)) out.strategy_id = b.strategy_id;
    else return { ok: false, error: 'Invalid strategy.' };
  }
  return { ok: true, value: out };
}

/**
 * Personal dossiers carry no organizational seats or links, and are always
 * private. Applied by the server after sanitizeDossierInput.
 */
export function personalizeInput(input) {
  const out = { ...input, visibility: 'private' };
  for (const k of [
    'team_id',
    'pitch_id',
    'meeting_id',
    'responsible_pm_member_id',
    'reviewer_member_id',
    'owner_member_id',
  ])
    if (k in out) out[k] = null;
  if ('assignment_ids' in out) out.assignment_ids = [];
  return out;
}

export function sanitizeDeliverableInput(body, { partial = false } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const out = {};
  if (!partial || 'title' in b) {
    const t = String(b.title || '').trim();
    if (!t) return { ok: false, error: 'A deliverable needs a title.' };
    out.title = t.slice(0, 200);
  }
  if (!partial || 'deliverable_type' in b) {
    out.deliverable_type = DELIVERABLE_TYPE_KEYS.includes(b.deliverable_type)
      ? b.deliverable_type
      : 'other';
  }
  if ('description' in b) {
    const d = b.description == null ? '' : String(b.description).trim();
    out.description = d.slice(0, 2000) || null;
  }
  if ('visibility' in b) out.visibility = b.visibility === 'restricted' ? 'restricted' : 'inherit';
  if ('requirement_key' in b) {
    const k = b.requirement_key == null ? '' : String(b.requirement_key).slice(0, 40);
    out.requirement_key = k || null;
  }
  return { ok: true, value: out };
}

/* ── Visibility (mirrors public.org_dossier_readable) ────────────────────── */

/**
 * Can this member read the dossier? The database policy is the authority;
 * this mirror exists for tests and for the sample content path.
 * `ctx`: { userId, memberId, role, teamId, memberships: [{ user_id, member_role }] }
 */
export function canReadDossier(d, ctx) {
  if (!d || !ctx) return false;
  // Personal: the owner only, whatever their org memberships.
  if (d.scope === 'personal') return Boolean(ctx.userId) && d.created_by === ctx.userId;
  if (!ctx.orgId || d.org_id !== ctx.orgId) return false;
  if (d.created_by === ctx.userId) return true;
  if (d.visibility === 'org') return true;
  const ids = [d.owner_member_id, d.responsible_pm_member_id, d.reviewer_member_id];
  if (ctx.memberId && ids.includes(ctx.memberId)) return true;
  if ((ctx.memberships || []).some((m) => m.user_id === ctx.userId)) return true;
  const manager = ctx.role === 'executive' || ctx.role === 'portfolio_manager';
  if (d.visibility === 'team' && (manager || (d.team_id && d.team_id === ctx.teamId))) return true;
  if (d.visibility === 'executives' && ctx.role === 'executive') return true;
  return false;
}

/** Insider: may see restricted deliverables (mirrors public.org_dossier_insider). */
export function isInsider(d, ctx) {
  if (!d || !ctx) return false;
  if (d.scope === 'personal') return d.created_by === ctx.userId;
  if (!ctx.orgId || d.org_id !== ctx.orgId) return false;
  if (d.created_by === ctx.userId || ctx.role === 'executive') return true;
  const ids = [d.owner_member_id, d.responsible_pm_member_id, d.reviewer_member_id];
  if (ctx.memberId && ids.includes(ctx.memberId)) return true;
  return (ctx.memberships || []).some(
    (m) =>
      m.user_id === ctx.userId && (m.member_role === 'contributor' || m.member_role === 'reviewer'),
  );
}

/* ── Capabilities (actions; computed on the server from trusted rows) ────── */

/**
 * @param {object} d dossier row
 * @param {object} ctx { userId, memberId, role, teamId, memberships, perms: { upload, approve } }
 */
export function capabilitiesFor(d, ctx) {
  const none = {
    canEdit: false,
    canUpload: false,
    canSubmit: false,
    canReview: false,
    canApprove: false,
    canArchive: false,
    canManageMembers: false,
    canReopen: false,
    canShare: false,
    insider: false,
  };
  if (!d || !ctx || !canReadDossier(d, ctx)) return none;
  if (d.scope === 'personal') {
    // One owner, no review chain: nothing in a personal dossier is "approved".
    const archivedP = d.status === 'archived';
    return {
      ...none,
      canEdit: !archivedP,
      canUpload: !archivedP,
      canArchive: !archivedP,
      canReopen: archivedP,
      canShare: !archivedP,
      insider: true,
    };
  }
  const mine = (ctx.memberships || []).find((m) => m.user_id === ctx.userId);
  const isCreator = d.created_by === ctx.userId;
  const isOwner = Boolean(ctx.memberId) && d.owner_member_id === ctx.memberId;
  const isContributor = mine?.member_role === 'contributor';
  const isPm = Boolean(ctx.memberId) && d.responsible_pm_member_id === ctx.memberId;
  const isReviewer =
    (Boolean(ctx.memberId) && d.reviewer_member_id === ctx.memberId) ||
    mine?.member_role === 'reviewer';
  const exec = ctx.role === 'executive';
  const teamManager =
    ctx.role === 'portfolio_manager' && Boolean(d.team_id) && d.team_id === ctx.teamId;
  const archived = d.status === 'archived';

  const author = isCreator || isOwner || isContributor;
  const canEdit = !archived && (author || isPm || exec);
  const canReview = !archived && (isReviewer || isPm || exec || teamManager);
  // Four eyes: the people who wrote the package never approve it.
  const canApprove =
    !archived &&
    !isCreator &&
    !isOwner &&
    !isContributor &&
    (exec || (ctx.role === 'portfolio_manager' && Boolean(ctx.perms?.approve)));
  return {
    canEdit,
    canUpload: canEdit && Boolean(ctx.perms?.upload),
    canSubmit: !archived && author,
    canReview,
    canApprove,
    canArchive: !archived && (isCreator || isOwner || exec),
    canManageMembers: !archived && (isCreator || isOwner || isPm || exec),
    canReopen: archived && (isCreator || isOwner || exec),
    insider: isInsider(d, ctx),
  };
}

/* ── Lifecycle ───────────────────────────────────────────────────────────── */

export const WORKFLOW_ACTIONS = [
  'submit',
  'start_review',
  'request_revisions',
  'approve',
  'comment',
  'archive',
  'reopen',
];

/**
 * The next status for a workflow action, or an error. The dossier status and
 * the linked pitch's pipeline stage are independent: nothing here reads or
 * writes the pitch stage.
 */
export function transition(action, d, caps, { completeness } = {}) {
  if (!d) return { ok: false, status: 404, error: 'Not found' };
  const s = d.status;
  const deny = (error) => ({ ok: false, status: 403, error });
  const bad = (error) => ({ ok: false, status: 409, error });
  switch (action) {
    case 'submit':
      if (!caps.canSubmit) return deny('Only the dossier owner or a contributor submits it.');
      if (!['draft', 'in_progress', 'revisions_requested'].includes(s))
        return bad('This dossier cannot be submitted from its current status.');
      if (completeness && completeness.deliverableCount === 0)
        return bad('Add at least one deliverable before submitting.');
      return { ok: true, to: d.reviewer_member_id ? 'under_review' : 'ready_for_review' };
    case 'start_review':
      if (!caps.canReview) return deny('You are not a reviewer of this dossier.');
      if (s !== 'ready_for_review') return bad('Only a dossier ready for review can be picked up.');
      return { ok: true, to: 'under_review' };
    case 'request_revisions':
      if (!caps.canReview && !caps.canApprove)
        return deny('You are not a reviewer of this dossier.');
      if (!['ready_for_review', 'under_review'].includes(s))
        return bad('Revisions are requested on a dossier that is in review.');
      return { ok: true, to: 'revisions_requested' };
    case 'approve':
      if (!caps.canApprove)
        return deny(
          'Approval needs an executive or the approve deliverables right, never an author.',
        );
      if (!['ready_for_review', 'under_review'].includes(s))
        return bad('Only a dossier in review can be approved.');
      if (completeness && completeness.requiredMissing > 0)
        return bad('Required deliverables are missing. They must be added before approval.');
      return { ok: true, to: 'approved' };
    case 'comment':
      if (!caps.canReview && !caps.canEdit && !caps.canApprove)
        return deny('You cannot comment on this dossier.');
      return { ok: true, to: s };
    case 'archive':
      if (!caps.canArchive) return deny('Only the owner or an executive archives a dossier.');
      if (s === 'archived') return bad('Already archived.');
      return { ok: true, to: 'archived' };
    case 'reopen':
      if (s !== 'archived') return bad('Only an archived dossier is reopened.');
      if (!caps.canReopen) return deny('Only the owner or an executive reopens a dossier.');
      return { ok: true, to: 'in_progress' };
    default:
      return { ok: false, status: 400, error: 'Unknown action.' };
  }
}

/**
 * A material change (a deliverable added, replaced or removed). Draft moves
 * to in progress. Once the current revision has been frozen (submitted or
 * approved), the change opens the next revision; an approved dossier drops
 * back to in progress and keeps approved_revision pointing at the revision
 * that was actually approved. The approval never carries over.
 */
export function materialChange(d) {
  if (!d) return {};
  const patch = {};
  const frozen = d.snapshot_revision != null && d.snapshot_revision >= d.revision;
  if (frozen) patch.revision = d.revision + 1;
  if (d.status === 'draft') patch.status = 'in_progress';
  if (['approved', 'ready_for_review', 'under_review'].includes(d.status))
    patch.status = 'in_progress';
  return patch;
}

/** True when the dossier changed after the approved revision. */
export function approvalIsStale(d) {
  return Boolean(d && d.approved_revision != null && d.revision > d.approved_revision);
}

/* ── Manifest, completeness, cover ───────────────────────────────────────── */

const TYPE_RANK = Object.fromEntries(DELIVERABLE_TYPE_KEYS.map((k, i) => [k, i]));

/** Saved order first, then the default type order, then creation time. */
export function orderManifest(items) {
  return [...(items || [])]
    .filter((d) => !d.archived_at)
    .sort(
      (a, b) =>
        (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
        (TYPE_RANK[a.deliverable_type] ?? 99) - (TYPE_RANK[b.deliverable_type] ?? 99) ||
        String(a.created_at || '').localeCompare(String(b.created_at || '')),
    );
}

/** Default sort_order for a new deliverable: after the existing items. */
export function nextSortOrder(items) {
  const list = (items || []).filter((d) => !d.archived_at);
  return list.length ? Math.max(...list.map((d) => d.sort_order ?? 0)) + 1 : 0;
}

/** Apply a client-supplied order (ids) to the existing rows; unknown ids are ignored. */
export function reorderPlan(items, orderedIds) {
  const known = new Set((items || []).map((d) => d.id));
  const ids = (orderedIds || []).filter((id) => known.has(id));
  const rest = orderManifest(items).filter((d) => !ids.includes(d.id));
  return [...ids, ...rest.map((d) => d.id)].map((id, i) => ({ id, sort_order: i }));
}

/**
 * Requirement checklist. Each requirement is satisfied by a deliverable with
 * the matching requirement_key, or else the first unclaimed deliverable of
 * the matching type. Uploaded, complete, reviewed and approved are separate
 * states, and a full checklist says nothing about committee approval.
 *
 * `restrictedCount`: deliverables the viewer cannot see; they are counted but
 * never matched to a named requirement.
 */
export function completeness(requirements, deliverables, { restrictedCount = 0 } = {}) {
  const items = orderManifest(deliverables);
  const claimed = new Set();
  const rows = (requirements || []).map((r) => {
    let d = items.find((x) => x.requirement_key === r.key && !claimed.has(x.id));
    if (!d)
      d = items.find(
        (x) =>
          !x.requirement_key && x.deliverable_type === r.deliverable_type && !claimed.has(x.id),
      );
    if (d) claimed.add(d.id);
    let state = 'missing';
    if (d) {
      if (d.review_status === 'approved') state = 'approved';
      else if (d.review_status === 'changes_requested') state = 'changes_requested';
      else if (d.review_status === 'reviewed') state = 'reviewed';
      else if (d.completion_status === 'complete') state = 'complete';
      else state = 'uploaded';
    }
    return { ...r, state, deliverableId: d?.id || null };
  });
  const required = rows.filter((r) => r.required);
  const optional = rows.filter((r) => !r.required);
  return {
    required,
    optional,
    requiredTotal: required.length,
    requiredPresent: required.filter((r) => r.state !== 'missing').length,
    requiredMissing: required.filter((r) => r.state === 'missing').length,
    awaitingReview: items.filter(
      (d) => d.completion_status === 'complete' && d.review_status === 'not_reviewed',
    ).length,
    needsRevision: items.filter((d) => d.review_status === 'changes_requested').length,
    deliverableCount: items.length + restrictedCount,
    extra: items.filter((d) => !claimed.has(d.id)).length,
  };
}

export const REQUIREMENT_STATE_LABEL = {
  missing: 'Missing',
  uploaded: 'File uploaded',
  complete: 'Marked complete',
  reviewed: 'Reviewed',
  changes_requested: 'Revision needed',
  approved: 'Approved',
};

/** How many manifest lines fit on a cover of this height (px). */
export function coverCapacity(height) {
  const h = Number(height) || 0;
  if (h >= 470) return 7;
  if (h >= 400) return 6;
  if (h >= 330) return 5;
  if (h >= 260) return 4;
  return 3;
}

/**
 * What the closed folder says. Restricted deliverables appear as a numbered
 * "Restricted deliverable" line with no title.
 */
export function coverModel(d, deliverables, { capacity = 6, restrictedCount = 0, desk } = {}) {
  const items = orderManifest(deliverables).map((x) => ({
    id: x.id,
    label: x.title || deliverableTypeOf(x.deliverable_type).label,
    restricted: false,
  }));
  for (let i = 0; i < restrictedCount; i += 1)
    items.push({ id: `restricted-${i}`, label: 'Restricted deliverable', restricted: true });
  const shown = items.slice(0, Math.max(1, capacity)).map((x, i) => ({
    ...x,
    n: String(i + 1).padStart(2, '0'),
  }));
  const total = items.length;
  const type = dossierTypeOf(d?.dossier_type);
  const quant = d?.workspace === 'quant';
  const personal = d?.scope === 'personal';
  // Personal folders carry no desk or council metadata.
  const deskLabel = personal ? null : desk || (quant ? null : d?.sector) || null;
  const qc = quantCategoryOf(d?.quant_category);
  const eyebrow = quant
    ? ['Quant Lab', qc?.label].filter(Boolean).join(' · ')
    : d?.sector || deskLabel || type.label;
  const subtitle = quant
    ? [
        'Research Dossier',
        d?.revision ? `Version ${d.revision}` : null,
        fmtMonthYear(d?.updated_at || d?.created_at),
      ]
    : [type.label, fmtMonthYear(d?.updated_at || d?.created_at)];
  return {
    eyebrow: String(eyebrow).toUpperCase(),
    title: d?.title || 'Untitled dossier',
    subtitle: subtitle.filter(Boolean).join(' · '),
    linked: quant && d?.strategyName ? `Strategy: ${d.strategyName}` : null,
    tickers: (d?.tickers || []).slice(0, 4),
    items: shown,
    more: Math.max(0, total - shown.length),
    total,
    countLabel: `${total} Deliverable${total === 1 ? '' : 's'}`,
    status: statusOf(d?.status),
    revisionLabel: d?.revision ? `Rev ${d.revision}` : null,
    desk: deskLabel
      ? /desk$/i.test(deskLabel)
        ? deskLabel
        : `${deskLabel} Desk`
      : personal
        ? 'Personal research'
        : null,
    empty: total === 0,
  };
}

/** The first few deliverables that slide out of the folder (curated by order). */
export function previewSheets(deliverables, max = 4) {
  return orderManifest(deliverables).slice(0, max);
}

/* ── Relevance (deterministic, explainable, never grants access) ─────────── */

export const RELEVANCE_WEIGHTS = {
  awaiting_review: 120,
  owner: 100,
  contributor: 90,
  revisions_requested: 45,
  responsible_pm: 70,
  reviewer: 55,
  pitch_owner: 60,
  meeting: 50,
  covered_ticker: 45,
  desk: 40,
  sector: 35,
  holding: 30,
  followed: 20,
  updated: 15,
  linked_strategy: 65,
  recent_backtest: 35,
  incomplete: 20,
};

export const RELEVANCE_LABEL = {
  awaiting_review: 'Awaiting your review',
  owner: 'You own this dossier',
  contributor: 'Assigned to you',
  revisions_requested: 'Revisions requested',
  responsible_pm: 'You are the responsible PM',
  reviewer: 'You are the reviewer',
  pitch_owner: 'Related to your pitch',
  meeting: 'Scheduled for investment committee',
  meeting_general: 'On an upcoming meeting agenda',
  covered_ticker: 'Related to your company coverage',
  desk: 'Relevant to your desk',
  sector: 'In your sector coverage',
  holding: 'Related to a fund holding',
  followed: 'You follow this dossier',
  updated: 'Updated since your last visit',
  linked_strategy: 'Linked to your strategy',
  recent_backtest: 'Your strategy ran a recent backtest',
  incomplete: 'Required research is missing',
};

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Score one readable dossier for one viewer.
 *
 * ctx: {
 *   userId, memberId, role, teamId,
 *   sectors: string[]              (org_sector_coverage for this member),
 *   coveredTickers: string[]       (pitches the member leads or approves),
 *   pitchIds: string[]             (pitches the member leads or approves),
 *   holdings: string[]             (active org_positions tickers),
 *   upcomingMeetings: { [id]: { category } }  (meetings in the next 21 days),
 *   memberships: { [dossierId]: member_role } (the viewer's own rows),
 *   viewerState: { [dossierId]: { last_viewed_at, followed } },
 * }
 * Missing context means no reason, never an invented one.
 */
export function scoreDossier(d, ctx) {
  const reasons = [];
  const add = (key, label = RELEVANCE_LABEL[key]) => {
    if (!reasons.some((r) => r.key === key)) reasons.push({ key, label });
  };
  if (!d || !ctx) return { score: 0, reasons };
  const active = d.status !== 'archived';
  const myRole = ctx.memberships?.[d.id] || null;
  const isOwner =
    (ctx.memberId && d.owner_member_id === ctx.memberId) || d.created_by === ctx.userId;
  const isReviewer =
    (ctx.memberId && d.reviewer_member_id === ctx.memberId) || myRole === 'reviewer';
  const isPm = ctx.memberId && d.responsible_pm_member_id === ctx.memberId;
  const inReview = d.status === 'under_review' || d.status === 'ready_for_review';

  if (active && inReview && (isReviewer || isPm)) add('awaiting_review');
  if (isOwner) add('owner');
  else if (myRole === 'contributor') add('contributor');
  if (active && d.status === 'revisions_requested' && (isOwner || myRole === 'contributor'))
    add('revisions_requested');
  if (isPm) add('responsible_pm');
  if (isReviewer && !inReview) add('reviewer');
  if (d.pitch_id && (ctx.pitchIds || []).includes(d.pitch_id)) add('pitch_owner');
  const meeting = d.meeting_id ? ctx.upcomingMeetings?.[d.meeting_id] : null;
  if (meeting && active) {
    if (meeting.category === 'ic') add('meeting');
    else add('meeting_general', RELEVANCE_LABEL.meeting_general);
  }
  const tickers = (d.tickers || []).map((t) => String(t).toUpperCase());
  const covered = new Set((ctx.coveredTickers || []).map((t) => String(t).toUpperCase()));
  if (tickers.some((t) => covered.has(t))) add('covered_ticker');
  if (d.team_id && ctx.teamId && d.team_id === ctx.teamId) add('desk');
  if (d.sector && (ctx.sectors || []).some((s) => norm(s) && norm(s) === norm(d.sector)))
    add('sector');
  const held = new Set((ctx.holdings || []).map((t) => String(t).toUpperCase()));
  if (
    (ctx.role === 'portfolio_manager' || ctx.role === 'executive') &&
    tickers.some((t) => held.has(t))
  )
    add('holding');
  // Quant Lab signals: the viewer's own saved strategies and recent runs.
  if (d.strategy_id && (ctx.strategyIds || []).includes(d.strategy_id)) {
    add('linked_strategy');
    if ((ctx.recentRunStrategyIds || []).includes(d.strategy_id)) add('recent_backtest');
  }
  if (
    active &&
    (isOwner || myRole === 'contributor') &&
    typeof d.requiredMissing === 'number' &&
    d.requiredMissing > 0
  )
    add('incomplete');
  const vs = ctx.viewerState?.[d.id];
  if (vs?.followed) add('followed');
  if (vs?.last_viewed_at && d.updated_at && new Date(d.updated_at) > new Date(vs.last_viewed_at))
    add('updated');

  let score = reasons.reduce(
    (sum, r) => sum + (RELEVANCE_WEIGHTS[r.key] ?? (r.key === 'meeting_general' ? 25 : 0)),
    0,
  );
  // Role family shapes emphasis, not access.
  if (score > 0) {
    if (ctx.role === 'executive' && (d.dossier_type === 'ic_package' || meeting)) score += 15;
    if (ctx.role === 'portfolio_manager' && inReview) score += 10;
    if (ctx.role === 'analyst' && (isOwner || myRole === 'contributor') && active) score += 10;
  }
  if (!active) score = Math.round(score * 0.25);
  return { score, reasons };
}

/** Rank readable dossiers; ties fall back to most recently updated. */
export function rankDossiers(list, ctx) {
  return (list || [])
    .map((d) => ({ ...d, relevance: scoreDossier(d, ctx) }))
    .sort(
      (a, b) =>
        b.relevance.score - a.relevance.score ||
        String(b.updated_at || '').localeCompare(String(a.updated_at || '')),
    );
}

/** The views are filters over one authorized list, never copies. */
export function applyView(view, ranked, ctx) {
  const list = ranked || [];
  const byRecent = (a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
  const live = list.filter((d) => d.status !== 'archived');
  switch (view) {
    case 'relevant': {
      const hits = live.filter((d) => d.relevance?.score > 0);
      // No signal: fall back to recent accessible work, labelled as such.
      if (!hits.length) return { rows: [...live].sort(byRecent), fallback: true };
      return { rows: hits, fallback: false };
    }
    case 'mine':
      return {
        rows: list
          .filter(
            (d) =>
              d.created_by === ctx.userId ||
              (ctx.memberId && d.owner_member_id === ctx.memberId) ||
              ctx.memberships?.[d.id] === 'contributor',
          )
          .sort(byRecent),
      };
    case 'team':
      return {
        rows: live.filter((d) => d.team_id && d.team_id === ctx.teamId).sort(byRecent),
      };
    case 'review':
      return {
        rows: live
          .filter((d) => d.status === 'under_review' || d.status === 'ready_for_review')
          .sort(byRecent),
      };
    case 'recent':
      return { rows: [...live].sort(byRecent) };
    case 'approved':
      return { rows: live.filter((d) => d.approved_revision != null).sort(byRecent) };
    case 'shared':
      return {
        rows: live
          .filter((d) => d.created_by !== ctx.userId && Boolean(ctx.memberships?.[d.id]))
          .sort(byRecent),
      };
    case 'archived':
      return { rows: list.filter((d) => d.status === 'archived').sort(byRecent) };
    case 'all':
    default:
      return { rows: [...list].sort(byRecent) };
  }
}

/* ── Filters and search ──────────────────────────────────────────────────── */

export const DOSSIER_FILTER_KEYS = [
  'type',
  'status',
  'sector',
  'ticker',
  'team',
  'visibility',
  'category',
  'asset',
  'scope',
  'strategy',
];

export function applyFilters(rows, filters = {}, { q = '', titlesByDossier = {} } = {}) {
  const pick = (k) => (Array.isArray(filters[k]) ? filters[k] : []);
  const tokens = norm(q).split(' ').filter(Boolean);
  return (rows || []).filter((d) => {
    if (pick('type').length && !pick('type').includes(d.dossier_type)) return false;
    if (pick('status').length && !pick('status').includes(d.status)) return false;
    if (pick('sector').length && !pick('sector').includes(d.sector)) return false;
    if (pick('team').length && !pick('team').includes(d.team_id)) return false;
    if (pick('visibility').length && !pick('visibility').includes(d.visibility)) return false;
    if (pick('category').length && !pick('category').includes(d.quant_category)) return false;
    if (pick('asset').length && !pick('asset').includes(d.asset_class)) return false;
    if (pick('scope').length && !pick('scope').includes(d.scope)) return false;
    if (pick('strategy').length && !pick('strategy').includes(d.strategy_id)) return false;
    if (pick('ticker').length) {
      const ts = (d.tickers || []).map((t) => String(t).toUpperCase());
      if (!pick('ticker').some((t) => ts.includes(String(t).toUpperCase()))) return false;
    }
    if (tokens.length) {
      // Metadata plus the titles of deliverables the viewer is allowed to see.
      const hay = norm(
        [
          d.title,
          d.description,
          d.sector,
          d.methodology,
          d.asset_class,
          quantCategoryOf(d.quant_category)?.label,
          (d.tickers || []).join(' '),
          dossierTypeOf(d.dossier_type).label,
          (titlesByDossier[d.id] || []).join(' '),
        ].join(' '),
      );
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

export function facetCounts(rows) {
  const count = (fn) => {
    const out = {};
    for (const d of rows || []) for (const k of fn(d)) if (k) out[k] = (out[k] || 0) + 1;
    return out;
  };
  return {
    type: count((d) => [d.dossier_type]),
    status: count((d) => [d.status]),
    sector: count((d) => [d.sector]),
    ticker: count((d) => d.tickers || []),
    visibility: count((d) => [d.visibility]),
    category: count((d) => [d.quant_category]),
    asset: count((d) => [d.asset_class]),
    scope: count((d) => [d.scope]),
  };
}

/* ── Snapshot ────────────────────────────────────────────────────────────── */

/** The frozen manifest stored with a submitted or approved revision. */
export function snapshotManifest(deliverables) {
  return orderManifest(deliverables).map((x) => ({
    deliverable_id: x.id,
    title: x.title,
    deliverable_type: x.deliverable_type,
    source_kind: x.source_kind,
    version: x.version,
    original_filename: x.original_filename || null,
    storage_path: x.storage_path || null,
    research_note_id: x.research_note_id || null,
    sonar_report_id: x.sonar_report_id || null,
    quant_ref_id: x.quant_ref_id || null,
    provenance: x.provenance || null,
    completion_status: x.completion_status,
    review_status: x.review_status,
    visibility: x.visibility,
  }));
}

/** Compare two frozen manifests: added, removed, changed version. */
export function diffManifests(prev = [], next = []) {
  const a = new Map((prev || []).map((x) => [x.deliverable_id, x]));
  const b = new Map((next || []).map((x) => [x.deliverable_id, x]));
  const added = [...b.values()].filter((x) => !a.has(x.deliverable_id));
  const removed = [...a.values()].filter((x) => !b.has(x.deliverable_id));
  const changed = [...b.values()].filter(
    (x) => a.has(x.deliverable_id) && a.get(x.deliverable_id).version !== x.version,
  );
  return { added, removed, changed };
}

/* ── Quant provenance (facts frozen from the real run, never inferred) ───── */

/** The reproducibility fields a quant deliverable should carry, in display order. */
export const PROVENANCE_FIELDS = [
  ['strategy_id', 'Strategy ID'],
  ['strategy_version', 'Strategy version'],
  ['run_id', 'Run ID'],
  ['spec_hash', 'Spec hash'],
  ['period', 'Data period'],
  ['frequency', 'Data frequency'],
  ['universe', 'Asset universe'],
  ['benchmark', 'Benchmark'],
  ['transaction_costs', 'Transaction costs'],
  ['slippage', 'Slippage'],
  ['rebalance', 'Rebalancing'],
  ['risk_free_rate', 'Risk-free rate'],
  ['parameters', 'Model parameters'],
  ['executed_at', 'Execution date'],
  ['engine_version', 'Engine version'],
];

const firstDefined = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '');

/**
 * Freeze what a stored run says about itself. Every value is copied from the
 * run, its config or the exact strategy version it executed; a field the
 * stored rows do not carry stays null and is shown as missing.
 */
export function buildProvenance(kind, run, version, strategy) {
  const cfg = (run && run.config) || {};
  const spec = (version && version.spec) || {};
  const pick = (obj, ...keys) => firstDefined(...keys.map((k) => obj?.[k]));
  const start = pick(cfg, 'startDate', 'start_date', 'start');
  const end = pick(cfg, 'endDate', 'end_date', 'end');
  const universe = pick(spec, 'universe') ?? pick(cfg, 'universe');
  return {
    kind,
    run_id: kind === 'strategy_version' ? null : run?.id || null,
    strategy_id: firstDefined(run?.strategy_id, version?.strategy_id, strategy?.id) || null,
    strategy_name: strategy?.name || null,
    strategy_version: version?.version ?? null,
    version_id: firstDefined(run?.version_id, version?.id) || null,
    spec_hash: version?.spec_hash || null,
    period: start && end ? `${start} to ${end}` : null,
    frequency:
      firstDefined(pick(cfg, 'frequency', 'interval'), pick(spec, 'frequency', 'timeframe')) ||
      null,
    universe: Array.isArray(universe) ? universe.slice(0, 50) : universe || null,
    benchmark: firstDefined(pick(spec, 'benchmark'), pick(cfg, 'benchmark')) || null,
    transaction_costs:
      firstDefined(
        pick(cfg, 'commissionBps', 'feeBps', 'costBps', 'commission'),
        pick(spec, 'costBps'),
      ) ?? null,
    slippage: firstDefined(pick(cfg, 'slippageBps', 'slippage'), pick(spec, 'slippageBps')) ?? null,
    rebalance:
      firstDefined(pick(spec, 'rebalance', 'rebalanceFrequency'), pick(cfg, 'rebalance')) || null,
    risk_free_rate:
      firstDefined(pick(cfg, 'riskFreeRate', 'risk_free_rate'), pick(spec, 'riskFreeRate')) ?? null,
    parameters: firstDefined(pick(spec, 'params', 'parameters'), pick(cfg, 'params')) || null,
    executed_at: firstDefined(run?.completed_at, run?.created_at, version?.created_at) || null,
    engine_version: run?.engine_version || null,
    status: run?.status || null,
    // Metrics are copied verbatim from the stored run (in-sample backtest
    // output unless the run says otherwise). Never computed here.
    metrics: run?.metrics && typeof run.metrics === 'object' ? run.metrics : null,
    summary: run?.summary && typeof run.summary === 'object' ? run.summary : null,
    captured_at: null,
  };
}

/** Which reproducibility fields a frozen provenance lacks. */
export function missingProvenance(p) {
  if (!p) return PROVENANCE_FIELDS.map(([, label]) => label);
  return PROVENANCE_FIELDS.filter(([k]) => {
    if (k === 'run_id' && p.kind === 'strategy_version') return false;
    const v = p[k];
    return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
  }).map(([, label]) => label);
}

/** The linked strategy moved past the version this deliverable froze. */
export function provenanceIsStale(p, latestVersion) {
  return Boolean(
    p && p.strategy_version != null && latestVersion != null && latestVersion > p.strategy_version,
  );
}

export function fmtProvenanceValue(v) {
  if (v === null || v === undefined || v === '') return null;
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

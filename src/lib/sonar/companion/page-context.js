/**
 * Sonar Companion: typed page context (Nov 28 2026).
 *
 * Each Ezana page is described by a small structured descriptor, never by scraping the page:
 *
 *   { pageType, workspace: 'personal' | 'organization', entity?: { type, id, symbol? },
 *     organizationId?, objectId?, availableActions: string[], contextVersion }
 *
 * The descriptor comes from the route (contextFromRoute) and, where a page knows more (the
 * selected security, the open pitch), from the page itself (useSonarPageContext merges it).
 * It is a hint for suggestions and for what the reader may choose to include. It is never
 * authorization: the server resolves and checks every organization, entity and object again
 * before any of it is used in research.
 *
 * Pure and client-safe; unit-tested in scripts/check-sonar-companion.mjs.
 */
import { cleanPortfolioContext, contextLabel } from '../portfolio/context.js';
import { pageHint, wantsCatalysts } from '../catalysts/intent.js';

export const CONTEXT_VERSION = 'companion-context-v1';

const TICKER = /^[A-Z]{1,5}(?:\.[A-Z])?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sym = (v) => {
  const s = String(v || '')
    .toUpperCase()
    .trim();
  return TICKER.test(s) ? s : null;
};

const PERSONAL = [
  [/^\/(home|home-dashboard|dashboard)(\/|$)/, 'portfolio'],
  [/^\/company-research(\/|$)/, 'company'],
  [/^\/watchlist(\/|$)/, 'watchlist'],
  [/^\/(trading|terminal)(\/|$)/, 'trading'],
  [/^\/for-the-quants(\/|$)/, 'quant'],
  [/^\/(market-analysis|inside-the-capitol|alternative-markets|betting-markets)(\/|$)/, 'market'],
  [/^\/ezana-echo(\/|$)/, 'echo'],
];
const ORG = [
  [/^\/org-team-hub\/pitch/, 'org_pitch'],
  [/^\/org-team-hub\/(research|library)/, 'org_research'],
  [/^\/org-team-hub\/(fund|analytics|portfolio)/, 'org_fund'],
  [/^\/org-team-hub\/meetings?/, 'org_meeting'],
  [/^\/org-team-hub\/assignments?/, 'org_assignment'],
  [/^\/org-team-hub\/(compliance|ips)/, 'org_compliance'],
  [/^\/org-team-hub\/sonar/, 'org_sonar'],
  [/^\/org-(team-hub|trading)/, 'org_home'],
];

/** Routes where the full Sonar workspace is already on screen; the launcher steps aside. */
export const FULL_SONAR = /^\/sonar(\/|$)|^\/datasets\/?$/;

/**
 * The route's descriptor. `params` is a plain object of search params; `org` is the active
 * membership the client knows ({ orgId } or null).
 */
export function contextFromRoute(pathname = '/', params = {}, { org = null } = {}) {
  const path = String(pathname || '/');
  const org_match = ORG.find(([re]) => re.test(path));
  const personal = PERSONAL.find(([re]) => re.test(path));
  const ticker = sym(
    params.ticker ||
      params.symbol ||
      params.t ||
      (path.match(/\/company-research\/([A-Za-z.]{1,6})(?:\/|$)/) || [])[1],
  );
  const objectId =
    [params.pitch, params.pitchId, params.report, params.reportId, params.meeting, params.id].find(
      (v) => UUID.test(String(v || '')),
    ) || null;
  if (org_match && org?.orgId) {
    return {
      pageType: org_match[1],
      workspace: 'organization',
      organizationId: org.orgId,
      entity: ticker ? { type: 'security', id: ticker, symbol: ticker } : undefined,
      objectId,
      /* The council's own fund; the server resolves it from the caller's membership. */
      portfolio: org_match[1] === 'org_fund' ? cleanPortfolioContext({ source: 'fund' }) : null,
      availableActions: [],
      contextVersion: CONTEXT_VERSION,
    };
  }
  return {
    pageType: personal ? personal[1] : 'other',
    workspace: 'personal',
    entity: ticker ? { type: 'security', id: ticker, symbol: ticker } : undefined,
    objectId: null,
    availableActions: [],
    contextVersion: CONTEXT_VERSION,
  };
}

/**
 * Merge what a page registered (useSonarPageContext) over the route descriptor. A page can
 * add an entity, an object id and actions; it cannot move a personal page into an
 * organization, or point at another organization.
 */
export function mergeContext(route, page) {
  if (!page || typeof page !== 'object') return route;
  /* A portfolio view is about the portfolio: a ticker left in the address is not its subject. */
  const entity =
    page.pageType === 'portfolio'
      ? undefined
      : page.entity && page.entity.id
        ? {
            type: String(page.entity.type || 'security'),
            id: String(page.entity.id),
            symbol: sym(page.entity.symbol) || undefined,
            /* As the page shows it; question-engine.js cleans it before any question uses it. */
            ...(page.entity.name ? { name: String(page.entity.name).slice(0, 120) } : {}),
          }
        : route.entity;
  return {
    ...route,
    pageType: page.pageType ? String(page.pageType) : route.pageType,
    entity,
    objectId:
      page.objectId && UUID.test(String(page.objectId)) ? String(page.objectId) : route.objectId,
    availableActions: Array.isArray(page.availableActions)
      ? page.availableActions.map(String).slice(0, 12)
      : route.availableActions,
    /* Nov 30 2026: the chart window the page shows (company pages), only for its own entity. */
    view: cleanView(page.view, entity),
    /* Dec 27 2026: the portfolio, benchmark and period the page has selected. Names of the
       reader's own choices only; the server reads every value itself. */
    portfolio: cleanPortfolioContext(page.portfolio) || route.portfolio || null,
  };
}

const RANGE = /^(1D|5D|1W|1M|3M|6M|YTD|1Y|5Y|MAX)$/i;
function cleanView(view, entity) {
  if (!view || typeof view !== 'object' || !entity?.symbol) return null;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(view.from || '')) ? String(view.from) : null;
  const r = Number(view.displayedReturn);
  if (!from) return null;
  return {
    symbol: entity.symbol,
    timeframe: RANGE.test(String(view.timeframe || ''))
      ? String(view.timeframe).toUpperCase()
      : null,
    from,
    displayedReturn: Number.isFinite(r) && Math.abs(r) < 10000 ? r : null,
  };
}

/**
 * The context items the reader sees and can remove before asking. Organization items are
 * offered only in an organization workspace; nothing private is included because a page is
 * merely open: every item is shown, and removable ones can be dropped.
 */
export function contextItems(ctx) {
  if (!ctx) return [];
  const items = [];
  if (ctx.portfolio)
    items.push({ key: 'portfolio', label: contextLabel(ctx.portfolio), removable: true });
  if (ctx.entity?.symbol) items.push({ key: 'entity', label: ctx.entity.symbol, removable: true });
  if (ctx.workspace === 'organization')
    items.push({ key: 'org', label: 'Council workspace', removable: false });
  if (ctx.objectId)
    items.push({
      key: 'object',
      label:
        ctx.pageType === 'org_pitch'
          ? 'This pitch'
          : ctx.pageType === 'org_meeting'
            ? 'This meeting'
            : 'This item',
      removable: true,
    });
  return items;
}

/**
 * What the open answer is about, for the context strip: "NVDA · Company research". Null when a
 * chip already says it, or when the answer names no subject. Read from the answer, never from
 * the page, so reopening an old answer does not borrow today's selection.
 */
export function answerContext(view, chips = []) {
  if (!view) return null;
  const said = chips.map((c) => c.label).join(' ');
  const p = view.portfolio?.context;
  if (p)
    return p.text && !said.includes(p.text)
      ? {
          icon: 'bi-briefcase',
          label: p.label,
          detail: [p.benchmark, p.period].filter(Boolean).join(' · '),
        }
      : null;
  const s = view.subject;
  if (!s?.label) return null;
  const name = s.kind === 'company' ? s.id : s.label;
  if (chips.some((c) => c.label === name)) return null;
  return {
    icon: s.kind === 'country' ? 'bi-globe' : s.kind === 'company' ? 'bi-building' : 'bi-search',
    label: name,
    detail:
      { company: 'Company research', industry: 'Industry research', country: 'Country research' }[
        s.kind
      ] || 'Research',
  };
}

/**
 * The question as sent, with only the context the reader kept. Personal context travels as
 * plain words ("NVDA: ..."); organization records are never pasted into a question, they are
 * resolved on the server by id.
 */
export function composeQuestion(text, ctx, removed = []) {
  const q = String(text || '').trim();
  const drop = new Set(removed);
  const symbol = ctx?.entity?.symbol;
  if (
    symbol &&
    !drop.has('entity') &&
    !new RegExp(`\\b${symbol.replace('.', '\\.')}\\b`, 'i').test(q)
  )
    return `${symbol}: ${q}${catalystHint(q, ctx)}`;
  return `${q}${drop.has('entity') ? '' : catalystHint(q, ctx)}`;
}

/* A price-move question asked on a company page carries the window the reader is looking at,
   in plain words the server parses (catalysts/intent.js). Only for that page's own entity. */
function catalystHint(q, ctx) {
  const v = ctx?.view;
  if (!v || !ctx?.entity?.symbol || v.symbol !== ctx.entity.symbol || !wantsCatalysts(q)) return '';
  return pageHint(v, ctx.entity.symbol);
}

/** What travels beside a question: the selection the reader kept, and the last answer's id. */
export function pageContextFor(ctx, removed = [], previousRunId = null) {
  if (!ctx) return null;
  const portfolio = removed.includes('portfolio') ? null : ctx.portfolio || null;
  return portfolio || previousRunId ? { pageType: ctx.pageType, portfolio, previousRunId } : null;
}

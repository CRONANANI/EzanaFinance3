/**
 * Checks one figure against the registry before it is drawn.
 *
 * `errors` stop the chart: it is unregistered, a required field is missing, or its numbers
 * would mislead. The renderer then draws the fallback, or says the figure is unavailable.
 * `warnings` do not stop it; `npm run check:echo-editorial` reports them, and a new article
 * may not ship with one.
 *
 * Nothing here runs anything an article supplies. A figure is data only.
 */
import { figureEntry, INTENTS } from './registry';

const empty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/* Rules a field list cannot express. Each returns [errors, warnings]. */
const RULES = {
  'dossier-bars': (b) => {
    const v = b.rows.map((r) => r?.anchorValue);
    const e = [];
    const w = [];
    if (b.rows.some((r) => !r?.name)) e.push('every row needs a name');
    if (!v.every(num)) e.push('every row needs a numeric anchorValue');
    else if (v.some((x) => x < 0)) e.push('bars start at zero, so values cannot be negative');
    else if (!v.some((x) => x > 0)) e.push('no value is above zero');
    if (b.rows.some((r) => empty(r?.anchor))) w.push('a row has no printed value');
    return [e, w];
  },
  donut: (b) => partsRule(b.slices.map((s) => s?.value)),
  'variable-pie': (b) => partsRule(b.slices.map((s) => s?.y)),
  'sentiment-bar': (b) => partsRule(b.parts.map((s) => s?.value)),
  'multi-axis': (b) => [
    b.series.some((s) => (s?.values || []).length !== b.categories.length)
      ? ['each series needs one value per category']
      : [],
    b.series.length > 3 ? ['only the first three series are drawn'] : [],
  ],
  radar: (b) => [
    b.series.some((s) => (s?.values || []).length !== b.axes.length)
      ? ['each series needs one value per axis']
      : [],
    [],
  ],
  'clearing-sankey': (b) => {
    const from = new Set(b.sourceGroups.flatMap((g) => (g?.nodes || []).map((n) => n.id)));
    const to = new Set(b.destinations.map((d) => d.id));
    return [
      [],
      b.flows.some((f) => !from.has(f?.from) || !to.has(f?.to))
        ? ['a flow points at a node that is not listed, and is not drawn']
        : [],
    ];
  },
  'wall-timeline': (b) => [
    Number(b.endYear) > Number(b.startYear) ? [] : ['endYear must be after startYear'],
    [],
  ],
  'bubble-field': (b) => [
    b.points.every((p) => num(p?.x) && num(p?.y)) ? [] : ['every point needs numeric x and y'],
    [],
  ],
  'stage-boards': (b) => [
    b.boards.every((x) => (x?.stages || []).length && x.currentIndex < x.stages.length)
      ? []
      : ['every board needs stages, and a current one among them'],
    [],
  ],
};
function partsRule(values) {
  if (!values.every((v) => num(Number(v)) && Number(v) >= 0))
    return [['parts of a whole must be numbers of zero or more'], []];
  const total = values.reduce((a, v) => a + Number(v), 0);
  if (!(total > 0)) return [['the parts add up to nothing'], []];
  /* Many slices of about the same size cannot be told apart by angle. */
  const shares = values.map((v) => Number(v) / total);
  const alike = values.length > 5 && Math.max(...shares) - Math.min(...shares) < 0.06;
  return [[], alike ? ['the parts are too alike to compare by angle; use bars or a table'] : []];
}

const DRAFT_SOURCE = /^\s*(draft|tbd|todo)\b/i;

/** { ok, errors, warnings, entry } */
export function validateFigure(block) {
  const entry = figureEntry(block?.type);
  if (!entry)
    return { ok: false, entry: null, errors: [`"${block?.type}" is not registered`], warnings: [] };
  const errors = entry.required.filter((k) => empty(block[k])).map((k) => `missing ${k}`);
  const warnings = [];
  if (!errors.length && RULES[entry.id]) {
    try {
      const [e, w] = RULES[entry.id](block);
      errors.push(...e);
      warnings.push(...w);
    } catch {
      errors.push('its data does not have the expected shape');
    }
  }
  if (!errors.length && entry.count) {
    const n = entry.count(block);
    if (n < entry.min) warnings.push(`${n} items; needs at least ${entry.min} to be worth drawing`);
    if (n > entry.max) warnings.push(`${n} items; reads well up to ${entry.max}`);
  }
  if (!entry.legacy) {
    if (empty(block.figureLabel)) warnings.push('no figure label');
    if (empty(block.source)) warnings.push('no source');
    else if (DRAFT_SOURCE.test(block.source)) warnings.push('the source is still a draft');
  }
  if (block.intent && !INTENTS[block.intent]) warnings.push(`unknown intent "${block.intent}"`);
  return { ok: errors.length === 0, entry, errors, warnings };
}

/** Lossless conversions to an entry's fallback. A pair that is not here has none. */
const CONVERT = {
  'dossier-bars>dossier-table': (b) => ({ ...b, type: 'dossier-table' }),
  'trajectory>glow-line': (b) => ({ ...b, type: 'glow-line' }),
  'variable-pie>donut': (b) => ({
    ...b,
    type: 'donut',
    totalLabel: b.yLabel || 'Total',
    slices: (b.slices || []).map((s) => ({
      label: s.label,
      value: s.y,
      detail: Number.isFinite(s.z) ? `${b.zLabel || 'magnitude'} ${s.z}` : undefined,
    })),
  }),
  'scrolly-spotlight>trajectory': (b) => ({ ...b, type: 'trajectory' }),
};

/** The figure to draw: the block itself, its fallback, or null when neither is sound. */
export function resolveFigure(block) {
  let b = block;
  for (let hops = 0; hops < 3; hops += 1) {
    const r = validateFigure(b);
    if (r.ok) return b;
    const next = r.entry?.fallback;
    const fn = next && CONVERT[`${b.type}>${next}`];
    if (!fn) return null;
    try {
      b = fn(b);
    } catch {
      return null;
    }
  }
  return null;
}

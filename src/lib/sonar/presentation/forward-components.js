/**
 * Forward-looking studies (scenario/run.js) as widget components (Phase VI, Dec 28 2026).
 *
 * A table of scenarios or a matrix is a `matrix`, solved values and conditions are `records`, and
 * sensitivities are `bars`. The full page and the side widget draw the same ones. The assumptions follow the
 * first study, because without them its figures mean nothing. A study that could not be calculated is one
 * line that says why, and draws nothing. No figure is worked out here. Pure.
 */
import { barsOf } from './answer-primitives.js';
import { figureContract } from '../finance/figure-contract.js';

const assumed = (s) => (s.outputs || []).some((o) => o.kind === 'hypothetical');
const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
const HYPOTHETICAL = 'Hypothetical';
const ESTIMATE = 'Estimated from past days';

function drawn(s) {
  if (s.links) return linksOf(s);
  const about = { method: s.method, limits: list(s.limits) };
  const lead = s.says || null;
  if (s.series)
    return {
      id: s.id,
      type: 'series',
      title: s.title,
      unit: s.series.unit,
      lead,
      basis: s.series.basis || null,
      short: s.series.short || null,
      points: s.series.points,
      ...(s.series.events?.length ? { events: s.series.events } : {}),
      firstText: s.series.points[0].y.toFixed(2),
      lastText: s.series.points.at(-1).y.toFixed(2),
      about,
    };
  if (s.lines)
    return {
      id: s.id,
      type: 'lines',
      title: s.title,
      unit: s.lines.unit,
      lead,
      base: s.lines.base,
      show: s.lines.show,
      event: s.lines.event,
      lines: s.lines.lines,
      about,
    };
  if (s.facts)
    return {
      id: s.id,
      type: 'kpis',
      title: s.title,
      shown: 4,
      items: s.facts.map((x) => ({
        id: x.id,
        label: x.label,
        text: x.per ? `${x.text} ${x.per}` : x.text,
        ...(x.per ? { value: x.text, per: x.per } : {}),
        sub: x.sub,
        basis: null,
        says: null,
      })),
      about,
    };
  if (s.matrix)
    return {
      id: s.id,
      type: 'matrix',
      title: s.title,
      unit: HYPOTHETICAL,
      lead,
      corner: s.matrix.row.label,
      across: s.matrix.col.label,
      columns: s.matrix.col.texts.map((label, i) => ({ id: `c${i}`, label })),
      rows: s.matrix.row.texts.map((label, i) => ({
        id: `r${i}`,
        label,
        cells: s.matrix.cells[i].map(({ text, sub, base, why }) => ({
          text,
          sub: sub || null,
          on: Boolean(base),
          why: why || null,
        })),
      })),
      note: 'The marked cell holds the assumptions as listed.',
      about,
    };
  if (s.table)
    return {
      id: s.id,
      type: 'matrix',
      title: s.title,
      unit: s.table.unit || (assumed(s) ? HYPOTHETICAL : null),
      lead,
      corner: s.table.corner,
      across: null,
      columns: s.table.columns.map((c) => ({
        id: c.id,
        label: c.label,
        own: c.kind === 'observed',
      })),
      rows: s.table.rows.map((r) => ({
        id: r.id,
        label: r.label,
        cells: r.cells.map((c) => ({
          text: c.text || '',
          sub: c.sub || null,
          on: false,
          why: c.why || null,
        })),
      })),
      note: list(s.notes).join(' ') || null,
      about,
    };
  if (s.bars) {
    const c = barsOf({
      id: s.id,
      title: s.title,
      unit: s.bars.unit,
      rows: s.bars.rows,
      noun: s.bars.noun || 'series',
      /* In order of size with its sign, a list cut short would hide the largest falls. */
      ...(s.id.startsWith('shock_') ? { shown: s.bars.rows.length } : {}),
      note:
        s.bars.note ||
        `${ESTIMATE}, plus or minus one standard error. Darker bars are clear in both halves of the window.`,
    });
    /* A correlation is read against its whole range, whatever the values are. */
    if (c && s.bars.scale === 'correlation')
      Object.assign(c, { lo: -1, end: 1, diverging: true, below: false });
    if (c) return { ...c, lead, about };
  }
  return records(s, lead, about);
}
const records = (s, lead, about) =>
  list(s.records).length
    ? {
        id: s.id,
        type: 'records',
        title: s.title,
        unit: assumed(s) && s.id !== 'thesis_conditions' ? HYPOTHETICAL : null,
        noun: 'lines',
        lead,
        note: null,
        rows: s.records.map((r) => ({
          key: r.id,
          label: r.label,
          text: r.text,
          status: r.status || null,
        })),
        total: s.records.length,
        shown: 5,
        about,
      }
    : null;

/* A link between datasets: the steps it would take, then each record by what it says about it. */
function linksOf(s) {
  const l = s.links;
  return {
    id: s.id,
    type: 'links',
    title: s.title,
    unit: null,
    lead: l.conclusion,
    state: l.state,
    steps: l.mechanism,
    rows: l.evidence.map((o) => ({
      key: o.id,
      relation: o.relation,
      status: o.relationLabel,
      label: o.label || o.entity || 'Record',
      text: o.text,
      note: o.limit,
      /* When it happened and when anyone could read it are two dates. */
      when: [
        o.observed ? `Dated ${o.observed}` : null,
        o.publicAt && o.publicAt !== o.observed ? `public ${o.publicAt}` : null,
      ]
        .filter(Boolean)
        .join(', '),
      url: o.url,
    })),
    shown: 5,
    noun: 'records',
    alternatives: l.alternatives,
    settles: l.settles,
    note: null,
    about: { method: s.method, limits: list(s.limits) },
  };
}

/** Every assumption once, with where it came from. */
function assumptionsOf(studies) {
  const rows = [];
  for (const s of studies)
    for (const a of list(s.assumptions))
      if (!rows.some((r) => r.label === a.label && r.value === a.text))
        rows.push({
          key: `${s.id}_${a.id}`,
          label: a.label,
          value: a.text,
          text: `${a.text}${a.basis ? `, ${a.basis}` : ''}${a.asOf ? ` (as of ${String(a.asOf).slice(0, 10)})` : ''}`,
          status: a.originLabel,
        });
  return rows.length
    ? {
        id: 'forward_assumptions',
        type: 'records',
        title: 'What this rests on',
        unit: null,
        noun: 'assumptions',
        note: null,
        rows,
        total: rows.length,
        shown: 5,
      }
    : null;
}

/** One study that could not be worked out, as a sentence. */
export const missingLine = (m) => `${m.title} was not calculated: ${m.why}`;

/**
 * @param {object} forward  the run's `forward` panel
 * @returns {{ components: object[], hypothetical: boolean }}
 */
export function forwardComponents(forward) {
  const studies = list(forward?.studies);
  const ran = studies.filter((s) => s.status !== 'none');
  const entity = forward?.ticker || null;
  /* What was behind each event opens from its mark on the price chart. The same words are not listed again. */
  const marked = new Set(
    (ran.find((s) => s.id === 'shock_price')?.series?.events || []).map((e) => e.id),
  );
  const told = (s) =>
    s.id === 'shock_cases' && list(s.records).every((r) => marked.has(r.id)) && marked.size > 0;
  const out = ran
    .filter((s) => !told(s))
    .map((s) => {
      const c = drawn(s);
      return (
        c && {
          ...c,
          sources: s.sources,
          /* The method as it was, for an answer that is opened again later. */
          version: s.version,
          meta: figureContract(s.id, { entity, period: s.horizon || null }),
        }
      );
    })
    .filter(Boolean);
  /* Three or more dated records: when each could be known, in order. */
  const linked = ran.find((s) => s.links?.timeline?.length > 2);
  if (linked) {
    const rows = linked.links.timeline.map((o) => ({
      key: o.id,
      when: o.at,
      label: o.label || o.entity || 'Record',
      text:
        o.basis === 'public'
          ? o.observed && o.observed !== o.publicAt
            ? `Public on this day. Dated ${o.observed}.`
            : 'Public on this day.'
          : 'The date of the record. The day it became public is not stored.',
      status: null,
    }));
    out.push({
      id: 'link_dates',
      type: 'records',
      title: 'When each record could be known',
      unit: null,
      noun: 'records',
      note: 'Order in time is not cause and effect.',
      rows,
      total: rows.length,
      shown: 5,
      sources: linked.sources,
    });
  }
  const rests = assumptionsOf(ran);
  if (rests && out.length)
    /* After the cases of a valuation, which say what they change, else after the first study. */
    out.splice(Math.max(1, out.findIndex((c) => c.id === 'valuation_cases') + 1), 0, {
      ...rests,
      sources: [...new Set(ran.flatMap((s) => s.sources))],
    });
  /* What could not be worked out is a sentence beside what could, and never a section of its own (Jan 2 2027).
     The caller places it when no study of this kind was drawn. */
  const missing = studies
    .filter((x) => x.status === 'none' && x.why)
    .map((x) => ({ title: x.title, why: x.why }));
  const say = [
    ...list(forward?.refused),
    ...list(forward?.left),
    forward?.signals?.text,
    ...missing.map(missingLine),
  ].filter(Boolean);
  if (say.length && out.length) {
    const at = Math.max(
      0,
      out.findIndex((c) => c.id === 'forward_assumptions'),
    );
    out[at] = { ...out[at], note: [out[at].note, ...say].filter(Boolean).join(' ') };
  }
  return {
    components: out,
    missing: out.length ? [] : missing,
    hypothetical: ran.some((s) => list(s.outputs).some((o) => o.kind === 'hypothetical')),
  };
}

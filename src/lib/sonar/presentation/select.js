/**
 * Which components an answer shows, which one leads, and why the rest are left out (Jan 2 2027).
 *
 * The question says what is wanted, the contracts (component-contracts.js) say what each component is for, and the
 * panels say what can be drawn. Fixed rules, so the same answer always looks the same and the page and the
 * assistant never disagree. In order:
 *
 *   1  it has to be about the question: evidence for its kind, planned for it, or named by it
 *   2  it needs its least amount of data
 *   3  it must add something: one measure in one shape is shown once
 *   4  each part of a question gets its best component before any part gets a second
 *   5  what the question names and its main kind asks for comes before what is only near it
 *
 * The order is an order of display. It is not a confidence, a rating or a probability, and it is never shown as a
 * number. No figure is worked out here. Pure. Tested in scripts/check-sonar-selection.mjs.
 */
import { purposeOf } from './component-contracts.js';
import { ideasOf } from './ideas.js';

export const SELECTION_VERSION = 'component-selection-v1';
export const TIERS = ['primary', 'supporting', 'supplementary'];
/** Why a component is not in the answer, in words a person can read. */
export const LEFT_OUT = {
  off_question: 'Not about the question',
  not_asked: 'Shown only when the question asks for it',
  too_little: 'Too few figures to show anything',
  repeats: 'Says what another part of the answer already shows',
  immaterial: 'Too small here to matter to the answer',
  no_room: 'Less to the point than what is shown',
};

const shared = (a, b) => [...a].filter((x) => b.has(x)).length;
/** How many values a component holds, and how many of them are there. */
export function filled(c) {
  const cells =
    c?.type === 'matrix'
      ? (c.rows || []).flatMap((r) => (r.cells || []).map((x) => x?.text))
      : c?.type === 'columns'
        ? (c.columns || []).map((x) => (x.values || []).some((v) => v != null) || null)
        : c?.points ||
          c?.items ||
          c?.rows ||
          c?.parts ||
          (c?.lines || []).flatMap((l) => l.points || []);
  const list = cells || [];
  const there = list.filter((x) => x != null && x !== 'n/a' && x?.value !== null && x?.y !== null);
  return {
    of: list.length,
    there: there.length,
    whole: list.length ? there.length / list.length : 0,
  };
}

const LEAST_WEIGHT = 0.01;

/**
 * What a component is worth to this question, or why it has no place in the answer.
 * @param {object} c    a built component
 * @param {object} ctx  { question, objectives, planned, panels, subject }
 * @returns {{ ok: boolean, why?: string, rank?: number, part?: string|null, named?: number, main?: boolean }}
 */
export function judge(c, ctx = {}) {
  const k = purposeOf(c);
  const { question = '', objectives = [], planned = [], panels = {} } = ctx;
  const id = c.of || c.id;
  const asked = ctx.ideas || ideasOf(question);
  const named = shared(asked, ideasOf(`${k.about} ${c.title || ''}`));
  const at = objectives.findIndex((o) => k.answers.includes(o));
  const wanted = planned.includes(id);
  const d = filled(c);
  if (d.of && d.there < k.least) return { ok: false, why: 'too_little' };
  if (k.askedOnly && !named && !wanted) return { ok: false, why: 'not_asked' };
  /* A chart the analysis step drew was planned for this question already. */
  if (!k.derived && !k.study && at < 0 && !wanted && !named)
    return { ok: false, why: 'off_question' };
  const weight = k.weigh ? k.weigh(panels) : null;
  const small = weight != null && weight < LEAST_WEIGHT;
  /* Asked for by name, a small figure is the answer: "almost none". */
  if (small && !named && at !== 0) return { ok: false, why: 'immaterial' };
  return {
    ok: true,
    part: at >= 0 ? objectives[at] : null,
    main: at === 0 || Boolean(k.study),
    named,
    partial: d.whole > 0 && d.whole < 0.6,
    rank:
      (at === 0 ? 6 : at > 0 ? 4 : 0) +
      (wanted ? 3 : 0) +
      3 * Math.min(named, 3) -
      (d.whole > 0 && d.whole < 0.6 ? 1.5 : 0) -
      (small ? 3 : 0),
  };
}

/** One measure in one shape, for one subject, is one thing said. */
export const saysOf = (c) => {
  const k = purposeOf(c);
  return `${k.measure}|${k.shape}|${c.entity || ''}`;
};

/**
 * @param {object[]} list  built components in the order the plan and the mapping give them
 * @param {object} ctx     as for judge(), with `room` (how many), `per` (how many a part may have at first)
 * @returns {{ chosen: object[], left: { id, title, why, label }[] }}
 */
export function selectComponents(list = [], ctx = {}) {
  const { objectives = [], room = Infinity, per = Infinity } = ctx;
  const asked = { ...ctx, ideas: ideasOf(ctx.question || '') };
  const left = [];
  const out = (c, why) =>
    left.push({ id: c.of || c.id, title: c.title || null, why, label: LEFT_OUT[why] });
  const fit = [];
  list.filter(Boolean).forEach((c, i) => {
    const j = judge(c, asked);
    if (!j.ok) out(c, j.why);
    /* The order of the mapping is the order a person chose for the kind of question. It settles a tie. */
    else fit.push({ c, j, r: j.rank - i * 0.4, i });
  });
  fit.sort((a, b) => b.r - a.r || a.i - b.i);
  const said = new Set();
  const chosen = [];
  const take = (x) => {
    const key = saysOf(x.c);
    if (said.has(key)) {
      out(x.c, 'repeats');
      return false;
    }
    said.add(key);
    chosen.push(x);
    return true;
  };
  const rest = [...fit];
  const pull = (x) => rest.splice(rest.indexOf(x), 1);
  if (objectives.length > 1)
    for (let turn = 0; turn < Math.min(per, 2); turn += 1)
      for (const o of objectives) {
        if (chosen.length >= room) break;
        const own = rest.filter((x) => purposeOf(x.c).answers.includes(o));
        while (own.length) {
          const x = own.shift();
          pull(x);
          if (take(x)) break;
        }
      }
  while (rest.length) {
    const x = rest.shift();
    if (chosen.length >= room) out(x.c, said.has(saysOf(x.c)) ? 'repeats' : 'no_room');
    else take(x);
  }
  /* A component that explains another follows it. */
  const ordered = chosen.map((x) => x.c);
  for (const c of [...ordered]) {
    const w = purposeOf(c).with;
    const lead = w ? ordered.findIndex((x) => x.id === w) : -1;
    if (lead < 0) continue;
    ordered.splice(ordered.indexOf(c), 1);
    ordered.splice(ordered.findIndex((x) => x.id === w) + 1, 0, c);
  }
  return { chosen: ordered, left };
}

/**
 * Names the one that carries the answer, those that support it, and those that only add to it. The assistant
 * shows the first two and folds the third; the page shows all three in this order.
 * @param {object[]} list  components in the order they are shown, the first leading
 */
export function withTiers(list = [], ctx = {}) {
  const asked = { ...ctx, ideas: ideasOf(ctx.question || '') };
  const parts = new Set();
  return list.filter(Boolean).map((c, i) => {
    const k = purposeOf(c);
    const j = judge(c, asked);
    const first = j.part && !parts.has(j.part);
    if (j.part) parts.add(j.part);
    const tier =
      i === 0
        ? 'primary'
        : k.study || first || j.named > 0 || k.shape === 'reason' || (j.ok && j.main)
          ? 'supporting'
          : 'supplementary';
    return { ...c, tier };
  });
}

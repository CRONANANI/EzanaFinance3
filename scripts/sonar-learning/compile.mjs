/**
 * SCLE compile: validate every learning artifact, run the champion-challenger gate for each
 * artifact that has active lessons, and write the runtime snapshot.
 *
 *   npm run learning:compile            write src/lib/sonar/learning/snapshot.generated.js
 *                                       and sonar-learning/evaluations/<artifact>.json
 *   npm run learning:check              CI: fail if an artifact is invalid, a gate fails, or
 *                                       the committed snapshot or evaluation is stale
 *   ... compile.mjs --sql <file>        also write the idempotent upsert SQL for the
 *                                       registry tables (docs/sonar/learning/SQL_*.md)
 *
 * The runtime reads only the snapshot. The database tables are the registry and audit trail;
 * they are filled from the same artifacts, so the two cannot disagree.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import * as prettier from 'prettier';

const { validateArtifact, stableJson } = await import('@/lib/sonar/learning/schema');
const { runGate, expandCases } = await import('@/lib/sonar/learning/gate');
const { conflictsOf, fitsNow } = await import('@/lib/sonar/learning/conflicts');
const { SCENARIOS } = await import('@/lib/sonar/adaptive/profiles');
const { DOMAINS } = await import('@/lib/sonar/engine/domains');
const { runPortfolioGate } = await import('./portfolio-gate.mjs');

const ROOT = process.cwd();
const ART_DIR = path.join(ROOT, 'sonar-learning/artifacts');
const BENCH_DIR = path.join(ROOT, 'sonar-learning/benchmarks');
const EVAL_DIR = path.join(ROOT, 'sonar-learning/evaluations');
const SNAP = path.join(ROOT, 'src/lib/sonar/learning/snapshot.generated.js');
const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const sqlAt = args.indexOf('--sql');
const SQL_OUT = sqlAt >= 0 ? args[sqlAt + 1] : null;

const sha = (s) => createHash('sha256').update(s).digest('hex');
const fail = (msg) => {
  console.error(`learning:compile: ${msg}`);
  process.exitCode = 1;
};

const artifacts = readdirSync(ART_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => ({ file: f, data: JSON.parse(readFileSync(path.join(ART_DIR, f), 'utf8')) }));

let invalid = 0;
for (const a of artifacts) {
  const v = validateArtifact(a.data);
  if (`${a.data.id}.json` !== a.file) v.errors.push(`file name must be ${a.data.id}.json`);
  if (v.errors.length) {
    invalid += 1;
    for (const e of v.errors) fail(`${a.file}: ${e}`);
  }
}
if (invalid) process.exit(1);

/* Lesson ids are global: a lesson changes by a new version in a new artifact that
   supersedes the old one, never by two artifacts claiming one id as active. */
const runtime = (l, a) => ({
  id: l.id,
  version: l.version,
  layer: l.layer,
  title: l.title,
  principle: l.principle,
  confidence: l.confidence,
  applies: l.applies,
  excludes: l.excludes || null,
  directives: l.directives || {},
  provenance: { artifact: a.data.id, observedAt: l.provenance?.observedAt || a.data.createdAt },
});
const APP = {
  scenarios: new Set(SCENARIOS.map((s) => s.id)),
  domains: new Set([...Object.keys(DOMAINS), 'portfolio']),
};
const active = [];
/* Lessons a release may choose instead (learning/releases.js): held for testers, or an earlier version that was
   active once and could be put back. Neither runs on its own. */
const staged = [];
const previous = [];
const seen = new Map();
for (const a of artifacts)
  for (const l of a.data.lessons)
    if (l.status === 'active') {
      if (seen.has(l.id)) fail(`lesson ${l.id} is active in ${seen.get(l.id)} and ${a.file}`);
      seen.set(l.id, a.file);
      active.push(runtime(l, a));
    } else if (l.status === 'staged') staged.push(runtime(l, a));
    else if (l.status === 'superseded' && l.history.some((h) => h.state === 'active')) {
      /* It was approved and passed its gate then, and what it names has to exist now. */
      const lacks = [
        ...(l.promotion?.approvedBy ? [] : ['an approval']),
        ...(l.promotion?.evaluation?.passed ? [] : ['a passed evaluation']),
        ...fitsNow(l, APP),
      ];
      previous.push({ ...runtime(l, a), fits: !lacks.length, ...(lacks.length ? { lacks } : {}) });
    }
active.sort((x, y) => x.id.localeCompare(y.id));
const version = `scle-${sha(stableJson(active)).slice(0, 12)}`;
const snapshot = { version, lessons: active };
const stored = { ...snapshot, staged, previous };

/* The gate, per artifact: champion = the snapshot without this artifact's lessons. A benchmark
   names the engine that answers its questions; portfolio questions have their own. */
const evaluations = [];
const candidates = [];
const gateFor = (bench, sides, a) =>
  bench.engine === 'portfolio'
    ? runPortfolioGate(bench, { ...sides, specificTerms: a.data.trigger.specificTerms || [] })
    : runGate(expandCases(bench), sides);
const benchOf = (a) => {
  const id = a.data.regression?.benchmark;
  const f = path.join(BENCH_DIR, `${id}.json`);
  return id && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
};
for (const a of artifacts) {
  const mine = new Set(a.data.lessons.filter((l) => l.status === 'active').map((l) => l.id));
  if (!mine.size) continue;
  const bench = benchOf(a);
  if (!bench) {
    fail(
      `${a.file}: active lessons need regression.benchmark naming a file in sonar-learning/benchmarks`,
    );
    continue;
  }
  const champion = {
    version: `${version}-without-${a.data.id}`,
    lessons: active.filter((l) => !mine.has(l.id)),
  };
  const result = await gateFor(bench, { champion, challenger: snapshot }, a);
  const record = { artifact: a.data.id, benchmark: `${bench.id}@v${bench.version}`, ...result };
  evaluations.push(record);
  if (!result.passed) fail(`${a.file}: gate failed: ${result.reasons.join('; ')}`);
}

/* All active lessons together, on every benchmark, against each artifact's lessons alone. A lesson can pass by itself
   and take something away from another once both run. */
const together = [];
for (const a of artifacts) {
  const mine = new Set(a.data.lessons.filter((l) => l.status === 'active').map((l) => l.id));
  const bench = mine.size ? benchOf(a) : null;
  if (!bench) continue;
  const alone = { version: `${a.data.id}-alone`, lessons: active.filter((l) => mine.has(l.id)) };
  const r = await gateFor(bench, { champion: alone, challenger: snapshot }, a);
  const [x, y] = [r.champion.splits, r.challenger.splits];
  const worse = Object.keys(y).filter(
    (k) => y[k].hardFails.length > (x[k]?.hardFails.length || 0) || (x[k] && y[k].mean < x[k].mean),
  );
  together.push({
    benchmark: `${bench.id}@v${bench.version}`,
    splits: Object.keys(y).length,
    worse,
  });
  if (worse.length)
    fail(`${a.file}: with every other lesson active, ${worse.join(', ')} gets worse`);
}
const conflicts = conflictsOf(active);
for (const c of conflicts.filter((x) => x.level === 'conflict'))
  fail(`lessons ${c.a} and ${c.b}: ${c.why}`);
for (const l of active) {
  const lacks = fitsNow(l, APP);
  if (lacks.length) fail(`lesson ${l.id} names what does not exist: ${lacks.join(', ')}`);
}

/* Lessons still waiting for approval are evaluated as if they were active, together, because
   that is how they would run. The record says so, and nothing here reaches the snapshot: a
   candidate that fails is reported, and approving it stays a person's decision. */
const waiting = artifacts.filter(
  (a) =>
    benchOf(a)?.engine === 'portfolio' &&
    a.data.lessons.some((l) => ['pending_validation', 'under_evaluation'].includes(l.status)),
);
if (waiting.length) {
  const lessons = waiting.flatMap((a) =>
    a.data.lessons
      .filter((l) => ['pending_validation', 'under_evaluation'].includes(l.status))
      .map((l) => runtime(l, a)),
  );
  const all = [...active, ...lessons].sort((x, y) => x.id.localeCompare(y.id));
  const challenger = {
    version: `scle-${sha(stableJson(all)).slice(0, 12)}-candidate`,
    lessons: all,
  };
  for (const a of waiting) {
    const mine = new Set(a.data.lessons.map((l) => l.id));
    const champion = {
      version: `${challenger.version}-without-${a.data.id}`,
      lessons: all.filter((l) => !mine.has(l.id)),
    };
    const bench = benchOf(a);
    const result = await gateFor(bench, { champion, challenger }, a);
    candidates.push({
      artifact: a.data.id,
      benchmark: `${bench.id}@v${bench.version}`,
      candidate: true,
      status: 'Not active. Awaiting approval by a person.',
      lessons: [...mine],
      ...result,
    });
  }
}

/* The gate summaries ride along for the admin view; the full records are the JSON files. */
const gates = evaluations.map((e) => ({
  artifact: e.artifact,
  benchmark: e.benchmark,
  gate: e.version,
  passed: e.passed,
  reasons: e.reasons,
  champion: e.champion.splits,
  challenger: e.challenger.splits,
}));
const rawSnap = `/* Generated by scripts/sonar-learning/compile.mjs from sonar-learning/artifacts. Do not edit. */
export const SNAPSHOT = ${JSON.stringify(stored, null, 2)};

export const EVALUATIONS = ${JSON.stringify(gates, null, 2)};

/* Every active lesson at once, on every benchmark, and where two of them pull apart. */
export const COMBINED = ${JSON.stringify({ lessons: active.length, benchmarks: together, conflicts }, null, 2)};
`;
/* Written in the repo's Prettier style, so the commit hook leaves the files unchanged and
   --check compares like with like. */
const pretty = async (src, filepath) =>
  prettier.format(src, { ...((await prettier.resolveConfig(filepath)) || {}), filepath });
const snapSrc = await pretty(rawSnap, SNAP);
const evalFiles = await Promise.all(
  [...evaluations, ...candidates].map(async (e) => {
    const f = path.join(EVAL_DIR, `${e.artifact}.json`);
    return [f, await pretty(JSON.stringify(e), f)];
  }),
);

if (CHECK) {
  const cur = existsSync(SNAP) ? readFileSync(SNAP, 'utf8') : '';
  if (cur !== snapSrc)
    fail('snapshot.generated.js is stale: run npm run learning:compile and commit it');
  for (const [f, body] of evalFiles)
    if (!existsSync(f) || readFileSync(f, 'utf8') !== body)
      fail(`${path.relative(ROOT, f)} is stale: run npm run learning:compile and commit it`);
} else {
  writeFileSync(SNAP, snapSrc);
  for (const [f, body] of evalFiles) writeFileSync(f, body);
}

if (SQL_OUT) {
  const q = (v) => `$scle$${v}$scle$`;
  const j = (v) => `${q(JSON.stringify(v))}::jsonb`;
  const lines = ['-- Generated by scripts/sonar-learning/compile.mjs --sql. Idempotent.', 'begin;'];
  for (const a of artifacts) {
    const d = a.data;
    lines.push(
      `insert into public.sonar_learning_events (id, content_hash, kind, state, source_type, trigger, artifact, created_on)
values (${q(d.id)}, ${q(sha(stableJson(d)))}, ${q(d.kind)}, ${q(d.event.state)}, ${q(d.source.type)}, ${j(d.trigger)}, ${j(d)}, ${q(d.createdAt)}::date)
on conflict (id) do update set content_hash = excluded.content_hash, kind = excluded.kind, state = excluded.state,
  source_type = excluded.source_type, trigger = excluded.trigger, artifact = excluded.artifact, updated_at = now()
where public.sonar_learning_events.content_hash is distinct from excluded.content_hash;`,
    );
    d.event.history.forEach((h, i) => {
      lines.push(
        `insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
values ('event', ${q(d.id)}, ${i}, ${i ? q(d.event.history[i - 1].state) : 'null'}, ${q(h.state)}, ${q(h.by)}, ${h.note ? q(h.note) : 'null'}, ${q(String(h.at).slice(0, 10))}::date)
on conflict (subject_type, subject_id, seq) do nothing;`,
      );
    });
    for (const l of d.lessons) {
      lines.push(
        `insert into public.sonar_learning_lessons (id, version, event_id, layer, status, confidence, title, principle, applies, directives, content_hash)
values (${q(l.id)}, ${l.version}, ${q(d.id)}, ${q(l.layer)}, ${q(l.status)}, ${l.confidence}, ${q(l.title)}, ${q(l.principle)}, ${j(l.applies)}, ${j(l.directives || {})}, ${q(sha(stableJson(l)))})
on conflict (id, version) do update set status = excluded.status, confidence = excluded.confidence, title = excluded.title,
  principle = excluded.principle, applies = excluded.applies, directives = excluded.directives, content_hash = excluded.content_hash, updated_at = now()
where public.sonar_learning_lessons.content_hash is distinct from excluded.content_hash;`,
      );
      l.history.forEach((h, i) => {
        lines.push(
          `insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
values ('lesson', ${q(`${l.id}@${l.version}`)}, ${i}, ${i ? q(l.history[i - 1].state) : 'null'}, ${q(h.state)}, ${q(h.by)}, ${h.note ? q(h.note) : 'null'}, ${q(String(h.at).slice(0, 10))}::date)
on conflict (subject_type, subject_id, seq) do nothing;`,
        );
      });
    }
  }
  for (const e of evaluations)
    lines.push(
      `insert into public.sonar_learning_evaluations (artifact_id, gate_version, snapshot_version, benchmark, passed, result, content_hash)
values (${q(e.artifact)}, ${q(e.version)}, ${q(version)}, ${q(e.benchmark)}, ${e.passed}, ${j(e)}, ${q(sha(stableJson(e)))})
on conflict (content_hash) do nothing;`,
    );
  lines.push(
    `insert into public.sonar_learning_snapshots (version, lessons, lesson_count)
values (${q(version)}, ${j(active)}, ${active.length})
on conflict (version) do nothing;`,
  );
  lines.push('commit;');
  writeFileSync(SQL_OUT, `${lines.join('\n\n')}\n`);
}

if (!process.exitCode)
  console.log(
    `learning:${CHECK ? 'check' : 'compile'} ok: ${artifacts.length} artifact(s), ${active.length} active lesson(s), snapshot ${version}, ${evaluations.length} gate(s) passed` +
      candidates
        .map(
          (c) =>
            `\n  candidate ${c.artifact}: ${c.passed ? 'gate passed' : `gate failed: ${c.reasons.join('; ')}`} (not active)`,
        )
        .join(''),
  );

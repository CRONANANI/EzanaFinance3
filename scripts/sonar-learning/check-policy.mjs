/**
 * SCLE developer policy check (CLAUDE.md / AGENTS.md, "Sonar learning capture").
 *
 * A change that touches Sonar's research behaviour must ship a learning artifact or
 * benchmark change under sonar-learning/, or say why none applies with a commit trailer:
 *
 *   Sonar-Learning: n/a <reason, at least a few words>
 *
 *   node scripts/sonar-learning/check-policy.mjs [<base-ref>]
 *
 * In CI the base is the pull request base, or the previous commit of a push (BASE_SHA).
 * With no base it compares HEAD~1..HEAD. A shallow history with no base is skipped with a
 * notice rather than failed, so the check never blocks on clone depth.
 */
import { execFileSync } from 'node:child_process';

/* What counts as Sonar research behaviour: planning, retrieval, datasets, analysts,
   synthesis, charts and composition. Pure UI styling and the learning snapshot itself
   are excluded. */
export const BEHAVIOUR_PATHS = [
  /^src\/lib\/sonar\/(?!learning\/snapshot\.generated\.js$)/,
  /^src\/app\/api\/sonar\//,
  /^sonar-skills\//,
];
export const EXEMPT = [/\.css$/, /\.md$/, /^src\/lib\/sonar\/.*\.test\.m?js$/];
export const LEARNING_PATHS = [/^sonar-learning\/(artifacts|benchmarks)\//];
export const TRAILER_RE = /^Sonar-Learning:\s*n\/a\s+(\S+\s+){2,}\S+/im;

export function evaluatePolicy(files, messages) {
  const behaviour = files.filter(
    (f) => BEHAVIOUR_PATHS.some((re) => re.test(f)) && !EXEMPT.some((re) => re.test(f)),
  );
  if (!behaviour.length) return { ok: true, reason: 'no Sonar behaviour files changed' };
  if (files.some((f) => LEARNING_PATHS.some((re) => re.test(f))))
    return { ok: true, reason: 'learning artifact or benchmark included', behaviour };
  const trailer = messages.find((m) => TRAILER_RE.test(m));
  if (trailer)
    return { ok: true, reason: `documented: ${trailer.match(TRAILER_RE)[0]}`, behaviour };
  return {
    ok: false,
    behaviour,
    reason:
      'Sonar research behaviour changed without a learning artifact (sonar-learning/artifacts) or benchmark, and no "Sonar-Learning: n/a <reason>" trailer explains why.',
  };
}

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.argv[2] || process.env.BASE_SHA || 'HEAD~1';
  let files;
  let messages;
  try {
    git('rev-parse', '--verify', `${base}^{commit}`);
    files = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
    messages = git('log', '--format=%B%x00', `${base}..HEAD`).split('\0');
  } catch {
    console.log(`learning:policy skipped: base ${base} is not in this checkout`);
    process.exit(0);
  }
  const r = evaluatePolicy(files, messages);
  if (r.ok) console.log(`learning:policy ok: ${r.reason}`);
  else {
    console.error(`learning:policy FAILED: ${r.reason}`);
    for (const f of r.behaviour) console.error(`  ${f}`);
    console.error(
      'Add an artifact (npm run learning:new -- <id>) or the trailer. See sonar-learning/README.md.',
    );
    process.exit(1);
  }
}

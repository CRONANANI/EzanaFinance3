/** The fixed routing questions with their expectations, for sonar-capability-calibrate.py. */
import { writeFileSync } from 'node:fs';
import { NEXT_SETS, SCORED_SETS } from '../src/lib/sonar/engine/eval/routing/capability-scores.js';
import { descriptionsKey } from '../src/lib/sonar/semantic/capability-match.js';

/* `--next`: with the sets that are read and never fitted to. */
const sets = process.argv.includes('--next') ? NEXT_SETS : SCORED_SETS;
const cases = Object.entries(sets).flatMap(([set, list]) =>
  list.map((k, i) => ({
    id: `${set}:${i}`,
    primary: k.primary,
    /* The match reads company, market and economy questions; the rest have their own readers. */
    skip:
      k.entity === 'portfolio' ||
      Boolean(k.after || k.page || k.limit) ||
      ['general', 'definition'].includes(k.primary[0]),
  })),
);
writeFileSync(process.argv[2], JSON.stringify({ key: descriptionsKey(), cases }));

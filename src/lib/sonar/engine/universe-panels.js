/**
 * The companies and figures behind a question about a group (Phase VII-B, Dec 29 2026). SERVER ONLY.
 *
 * Reads the group once, in batches, and hands the studies one record a company. A question about one company that
 * needs others to compare it with gets its industry, and the answer stays about that company.
 */
import { companyRecords } from '@/lib/sonar/universe/measures';
import { quarterRecords } from '@/lib/sonar/universe/quarters';
import { industryOf, readUniverse, readUniverseFacts } from '@/lib/sonar/universe/read';

export async function groupPanels({ admin, asked, companies, scope, depth, now, question, may }) {
  let spec = asked.universe;
  let focus = null;
  if (spec.kind === 'named' && companies.length === 1) {
    focus = companies[0].ticker;
    if (asked.asks.includes('research_discovery'))
      spec = asked.universe.beside || (await industryOf(admin, focus)) || spec;
  }
  const { universe, why } = await readUniverse(admin, spec, { companies, scope, depth, now });
  if (!universe) return { why };
  /* The company asked about is always in its own comparison, however small it is. */
  if (focus && !universe.members.some((m) => m.ticker === focus)) {
    if (universe.left.includes(focus)) {
      universe.left = universe.left.filter((t) => t !== focus);
      universe.left.push(universe.members.at(-1).ticker);
      universe.members = [...universe.members.slice(0, -1), companies[0]];
    } else {
      universe.members = [...universe.members, companies[0]];
      universe.eligible += 1;
    }
  }
  const facts = await readUniverseFacts({ admin, universe, asks: asked.asks, question, may, now });
  if (facts.read.universe?.why) return { why: facts.read.universe.why };
  return {
    universe,
    records: companyRecords(facts.rows, universe.members, facts.x),
    quarters: facts.quarters
      ? quarterRecords(facts.quarters.rows, universe.members, {
          prices: facts.quarters.prices,
          now,
        })
      : [],
    read: facts.read,
    focus,
    measures: asked.measures,
    rank: asked.rank,
    lowest: asked.lowest,
    beside: asked.beside || null,
  };
}

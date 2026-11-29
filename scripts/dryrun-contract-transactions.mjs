/**
 * No-write live validation of transaction-level contract obligations (Sonar 6.5.2).
 *
 * Runs the production ingest logic (ingestAwardTransactions) against LIVE USAspending
 * responses, but every database write goes to an in-memory store in this process. No Supabase
 * client is created, so nothing can reach any database.
 *
 *   node --import ./scripts/register-sonar-loader.mjs scripts/dryrun-contract-transactions.mjs awards.json
 *
 * awards.json: [{ "generated_award_id": "...", "award_amount": 123.45 }, ...] read from
 * contract_awards_resolved with read-only SQL. Output: one line per award (retrieved,
 * reconciled, complete, sum vs expected) and a summary. Exit 1 when any award fails the
 * acceptance criteria (retrieved, reconciled within 1% or $1, no conflicts).
 */
import { readFileSync } from 'node:fs';

const { ingestAwardTransactions } = await import('../src/lib/contractors/transactions.js');

const file = process.argv[2];
if (!file) {
  console.error('usage: dryrun-contract-transactions.mjs awards.json');
  process.exit(2);
}
const awards = JSON.parse(readFileSync(file, 'utf8'));

/** In-memory stand-in for the two upserts the ingest makes. */
const store = {};
const memoryAdmin = {
  from(table) {
    return {
      async upsert(rows, { onConflict } = {}) {
        const list = Array.isArray(rows) ? rows : [rows];
        const t = (store[table] ||= new Map());
        for (const r of list) t.set(r[onConflict], r);
        return { error: null };
      },
    };
  },
};

const expectedTotals = Object.fromEntries(
  awards.map((a) => [a.generated_award_id, Number(a.award_amount)]),
);
const out = await ingestAwardTransactions(memoryAdmin, {
  awardIds: Object.keys(expectedTotals),
  expectedTotals,
  enabled: true,
  maxAwards: awards.length,
});

const sync = [...(store.usaspending_award_transaction_sync?.values() || [])];
for (const s of sync)
  console.log(
    [s.generated_award_id, s.complete ? 'COMPLETE' : 'INCOMPLETE', `tx=${s.transaction_count}`, `conflicts=${s.conflict_count}`, s.detail].join(' | '),
  );
console.log(JSON.stringify({ summary: out, stored_transactions: store.usaspending_contract_transactions?.size || 0 }));
process.exit(sync.length === awards.length && sync.every((s) => s.complete) ? 0 : 1);

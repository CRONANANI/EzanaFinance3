/**
 * Sonar 6.6: model snapshots and reproducibility. Pure (browser and server).
 *
 * A snapshot freezes the inputs (facts), the assumption set and the engine version. Its id
 * is a hash of the canonical JSON of all three, so the same inputs and engine always give
 * the same id and the same numbers. Recalculation produces a new snapshot and a diff that
 * separates updated facts, changed assumptions and an engine version change; nothing is
 * called a change in fundamentals unless the facts changed.
 */
import { ENGINE_VERSION } from './contracts';

/** Stable JSON: object keys sorted, undefined dropped. */
export function canonicalJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
}

/** 64-bit FNV-1a as 16 hex characters (two 32-bit lanes); deterministic, not cryptographic. */
export function hash64(str) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193 + 2 * i + 1) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

const FACT_KEYS = ['entity', 'currency', 'valuationDate', 'baseline', 'bridge', 'shares', 'market'];

export function snapshot(spec, { label = null, createdAt = null } = {}) {
  const facts = Object.fromEntries(FACT_KEYS.map((k) => [k, spec[k] ?? null]));
  const assumptions = { horizon: spec.horizon ?? 5, ...(spec.assumptions || {}) };
  const body = { engineVersion: ENGINE_VERSION, facts, assumptions };
  return {
    id: hash64(canonicalJson(body)),
    factsId: hash64(canonicalJson(facts)),
    assumptionsId: hash64(canonicalJson(assumptions)),
    engineVersion: ENGINE_VERSION,
    label,
    createdAt,
    spec: { ...facts, horizon: assumptions.horizon, assumptions: spec.assumptions || {}, requireBridge: spec.requireBridge || undefined },
  };
}

/** What changed between two snapshots. */
export function diffSnapshots(prev, next) {
  if (!prev || !next) return null;
  const changedAssumptions = [];
  const a = prev.spec?.assumptions || {};
  const b = next.spec?.assumptions || {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    if (canonicalJson(a[k]) !== canonicalJson(b[k])) changedAssumptions.push(k);
  if ((prev.spec?.horizon ?? 5) !== (next.spec?.horizon ?? 5)) changedAssumptions.push('horizon');
  const changedFacts = FACT_KEYS.filter((k) => canonicalJson(prev.spec?.[k] ?? null) !== canonicalJson(next.spec?.[k] ?? null));
  return {
    same: prev.id === next.id,
    changedAssumptions,
    changedFacts,
    engineChanged: prev.engineVersion !== next.engineVersion,
    explanation: changedFacts.length
      ? 'Source facts changed (newer data): some of the change reflects updated reported figures.'
      : changedAssumptions.length
        ? 'Only assumptions changed: the company facts are identical to the previous model.'
        : prev.engineVersion !== next.engineVersion
          ? 'Only the calculation engine version changed.'
          : 'Nothing changed.',
  };
}

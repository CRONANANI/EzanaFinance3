/**
 * What stands between Stage C and its first question (Phase VIII, Dec 29 2026).
 *
 * Stage C lets a model read a question that the rules and the meaning match both left open (model-intent.js). It is
 * off. This says which safeguards are in place and which decisions are the owner's. It turns nothing on. Pure.
 *
 * @param {{ env?: object, control?: object|null, all?: object|null }} x  the settings rows for `intent` and `all`
 */
import { modelIntentMode } from './model-intent.js';

const SAFEGUARDS = [
  ['testers', 'It can be limited to people who may configure the platform'],
  ['allowlist', 'Only listed objectives, capabilities and limits are taken from its answer'],
  ['entity', 'A company it names has to be in the question or already settled'],
  ['reserve', 'Every call is counted before it is made. No count, no call'],
  ['shutdown', 'It can be switched off without a deployment'],
];
export function stageCReadiness({ env = {}, control = null, all = null } = {}) {
  const set = (v) => Number.isFinite(v) && v > 0;
  const mode = modelIntentMode(env, { tester: true });
  const decisions = [
    ['switch', 'Switch it on for this purpose', control?.enabled === true],
    ['daily_requests', 'A daily number of calls', set(control?.daily_requests)],
    ['user_daily', 'A daily number for one person', set(control?.user_daily)],
    ['daily_cost', 'A daily cost limit', set(control?.daily_cost_micros)],
    ['all_cost', 'A daily cost limit for every model call', set(all?.daily_cost_micros)],
    ['mode', 'Compare quietly first, or use its readings', mode !== 'off'],
  ].map(([id, label, done]) => ({ id, label, done }));
  return {
    running: mode !== 'off' && control?.enabled === true,
    mode,
    known: control != null,
    safeguards: SAFEGUARDS.map(([id, label]) => ({ id, label })),
    decisions,
    open: decisions.filter((d) => !d.done).length,
  };
}

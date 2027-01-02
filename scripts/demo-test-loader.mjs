/* Resolve hook for check-demo-access.mjs ONLY: the middleware's loader, with a session and a limiter
   that the test sets (scripts/stubs/demo-session.mjs) in place of the ones that hang. */
import { resolve as base } from './middleware-test-loader.mjs';

const STUB = new URL('./stubs/demo-session.mjs', import.meta.url).href;
const OURS = new Set(['@supabase/ssr', '@/lib/persistent-rate-limit']);

export const resolve = (specifier, context, nextResolve) =>
  OURS.has(specifier) ? { url: STUB, shortCircuit: true } : base(specifier, context, nextResolve);

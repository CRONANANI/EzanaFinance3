/* Resolve hook for check-app-context.mjs: the '@/' alias, next/server, a next/headers bound to
   the request under test, and an open rate limiter. Supabase's own client is the real one. */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { readFile } from 'node:fs/promises';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const src = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  'next/headers': src(
    `const r=()=>globalThis.__request;
     export const headers=()=>r().headers;
     export const cookies=()=>({get:(n)=>r().cookies.get(n),getAll:()=>r().cookies.getAll(),set(){}});`,
  ),
  '@/lib/persistent-rate-limit': src(
    `export const checkRateLimit=async()=>({allowed:true,remaining:99,resetAt:new Date()});export const logSecurityEvent=async()=>{};`,
  ),
  '@sentry/nextjs': src(
    `export const getIsolationScope=()=>({setTag(){}});export const captureException=()=>{};export const captureMessage=()=>{};export const addBreadcrumb=()=>{};`,
  ),
  'server-only': src(''),
};
export async function resolve(specifier, context, next) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  if (/^next\/(server|navigation|cache)$/.test(specifier)) return next(`${specifier}.js`, context);
  const tries = specifier.startsWith('@/')
    ? [path.join(ROOT, 'src', specifier.slice(2))].flatMap((p) => [`${p}.js`, `${p}/index.js`, p])
    : null;
  if (tries)
    for (const t of tries) {
      try {
        // eslint-disable-next-line no-await-in-loop
        return await next(pathToFileURL(t).href, context);
      } catch {
        /* next shape */
      }
    }
  try {
    return await next(specifier, context);
  } catch (e) {
    if (/^\.\.?\//.test(specifier)) {
      try {
        return await next(`${specifier}.js`, context);
      } catch {
        return next(`${specifier}/index.js`, context);
      }
    }
    throw e;
  }
}

/* next build imports JSON directly; Node wants an attribute, so hand it over as a module. */
export async function load(url, context, next) {
  if (!url.startsWith('file:') || !url.endsWith('.json')) return next(url, context);
  return {
    format: 'module',
    shortCircuit: true,
    source: `export default ${await readFile(new URL(url), 'utf8')}`,
  };
}

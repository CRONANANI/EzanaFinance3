/**
 * Node ESM resolve hook for scripts/empire-live.mjs: maps the app's '@/'
 * alias to src/ and adds the missing '.js' on relative imports. Uses
 * fileURLToPath so it works on Windows (PowerShell) as well as macOS/Linux.
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'server-only') {
    return { url: pathToFileURL(path.join(ROOT, 'scripts/stubs/empty.mjs')).href, shortCircuit: true };
  }
  if (specifier.startsWith('@/')) {
    const mapped = path.join(ROOT, 'src', specifier.slice(2));
    for (const candidate of [mapped, `${mapped}.js`, path.join(mapped, 'index.js')]) {
      try {
        // eslint-disable-next-line no-await-in-loop
        return await nextResolve(pathToFileURL(candidate).href, context);
      } catch {
        /* next shape */
      }
    }
  }
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (
      (err?.code === 'ERR_MODULE_NOT_FOUND' || err?.code === 'ERR_UNSUPPORTED_DIR_IMPORT') &&
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !/\.[a-z]+$/i.test(specifier)
    ) {
      return nextResolve(`${specifier}.js`, context);
    }
    throw err;
  }
}

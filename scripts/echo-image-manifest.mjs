#!/usr/bin/env node
/**
 * Writes src/lib/echo/public-images.json: every image under public/ with its real size, as
 * { "/images/x.webp": [width, height] }. lib/echo/images.js reads it to know which article
 * images exist (a missing one becomes a text tile, not an empty box) and how large each master
 * is. Runs before `next build` and `next dev` (package.json); the JSON is committed so a fresh
 * checkout works before the first build. The generated social previews are left out: only the
 * article page's metadata uses them (social-images.json).
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const pub = join(root, 'public');
const EXT = /\.(png|jpe?g|webp|avif|gif)$/i;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (EXT.test(name)) files.push(p);
  }
})(pub);

const lines = [];
for (const p of files) {
  const url = `/${relative(pub, p).split(sep).join('/')}`;
  if (url.startsWith('/images/ezana-echo/social/')) continue;
  const m = await sharp(p).metadata();
  /* Orientation 5 to 8 is a photo stored on its side: the optimiser turns it upright. */
  const size = m.orientation >= 5 ? [m.height, m.width] : [m.width, m.height];
  lines.push([url, size]);
}
lines.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const dest = join(root, 'src', 'lib', 'echo', 'public-images.json');
const body = lines.map(([u, s]) => `  ${JSON.stringify(u)}: [${s.join(', ')}]`).join(',\n');
writeFileSync(dest, `{\n${body}\n}\n`);
console.log(`[echo-image-manifest] ${lines.length} images -> ${relative(root, dest)}`);

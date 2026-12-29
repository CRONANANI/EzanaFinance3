#!/usr/bin/env node
/**
 * The social preview of every Echo article: a 1200 x 630 JPEG cut from the article's own master
 * around its focal point, in public/images/ezana-echo/social/, listed in
 * src/lib/echo/social-images.json. Run `npm run echo:images` after adding or replacing a hero.
 *
 * The file name carries a hash of the master and the crop, so a replaced hero gets a new address
 * and no site keeps showing the old one. A master smaller than the preview is cropped, never
 * enlarged. `--check` changes nothing and fails if a preview is missing or out of date.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { devFixtureRows } from '../src/lib/echo/curated-seed.js';
import { articleHeaderImage } from '../src/lib/echo/article-header.js';

const CHECK = process.argv.includes('--check');
const DIR = 'public/images/ezana-echo/social';
const LIST = 'src/lib/echo/social-images.json';
const [W, H] = [1200, 630];
/* Infographics: a crop would cut their titles or rows, so the whole picture is shown on its own
   ground colour. */
const WHOLE = new Set([
  'africa-billion-dollar-companies-2026',
  'africa-refining-capacity-dangote-inflection-2026',
  'nvidia-worlds-second-most-valuable-asset-2026',
]);
const list = {};
const jobs = [];

for (const a of devFixtureRows()) {
  const slug = a.article_slug;
  const image = articleHeaderImage({ slug, title: a.article_title, heroImage: a.hero_image });
  if (!image?.src?.startsWith('/')) continue;
  const master = readFileSync(`public${image.src}`);
  const focal = WHOLE.has(slug) ? 'whole' : image.position || '50% 50%';
  const id = createHash('sha256').update(master).update(focal).digest('hex').slice(0, 8);
  const name = `${slug}-${id}.jpg`;
  list[slug] = `/images/ezana-echo/social/${name}`;
  if (!existsSync(`${DIR}/${name}`)) jobs.push({ master, focal, name });
}
const text = `${JSON.stringify(list, null, 2)}\n`;

if (CHECK) {
  const stale = readFileSync(LIST, 'utf8') !== text;
  if (jobs.length || stale) {
    console.error(
      `Social previews are out of date (${jobs.map((j) => j.name).join(', ') || LIST}). Run npm run echo:images.`,
    );
    process.exit(1);
  }
  console.log('Social previews match their masters.');
  process.exit(0);
}

mkdirSync(DIR, { recursive: true });
for (const { master, focal, name } of jobs) {
  const upright = await sharp(master).rotate().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = upright.info;
  if (focal === 'whole') {
    const [r, g, b] = await sharp(upright.data)
      .extract({ left: 2, top: 2, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    await sharp(upright.data)
      .resize(W, H, { fit: 'contain', background: { r, g, b } })
      .jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toFile(`${DIR}/${name}`);
    continue;
  }
  const cw = Math.min(w, Math.floor((h * W) / H));
  const ch = Math.min(h, Math.floor((w * H) / W));
  const [fx, fy] = focal.split(' ').map((v) => parseFloat(v) / 100);
  await sharp(upright.data)
    .extract({
      left: Math.round((w - cw) * fx),
      top: Math.round((h - ch) * fy),
      width: cw,
      height: ch,
    })
    .resize(W, H, { withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(`${DIR}/${name}`);
}
const keep = new Set(Object.values(list).map((u) => u.split('/').pop()));
for (const f of readdirSync(DIR)) if (!keep.has(f)) rmSync(`${DIR}/${f}`);
writeFileSync(LIST, text);
console.log(`[echo-social-images] ${keep.size} previews, ${jobs.length} new`);

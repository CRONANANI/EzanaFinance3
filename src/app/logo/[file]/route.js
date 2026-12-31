import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { withApiGuard } from '@/lib/api-guard';
import { fetchWithTimeout } from '@/lib/http/fetch-json';
import { isWhiteMark } from '@/lib/logo-plate';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SYMBOL = /^[A-Z0-9][A-Z0-9.-]{0,11}$/;
const MAX_BYTES = 1_000_000;
const PLATE = { r: 17, g: 24, b: 39, alpha: 1 };
const DAY = 86_400;

/**
 * GET /logo/NKE.png: the issuer's logo, readable on a white page. The picture always
 * comes from the one fixed source; only the symbol varies. A logo drawn in white is set on a dark
 * plate, every other logo is passed on as it is. No logo, or a source that fails: 404, and the
 * page shows the ticker. The address ends in .png so the picture is kept at the edge like any other
 * image, and a page full of logos costs no request budget.
 */
export const GET = withApiGuard(
  async (_request, _user, { params }) => {
    const symbol = String((await params).file || '')
      .replace(/\.png$/i, '')
      .toUpperCase();
    if (!SYMBOL.test(symbol)) return NextResponse.json({ error: 'Bad symbol' }, { status: 400 });
    const missing = () =>
      new NextResponse(null, {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600' },
      });
    try {
      const res = await fetchWithTimeout(
        `https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`,
        { next: { revalidate: 7 * DAY } },
        6000,
      );
      if (!res.ok) return missing();
      const input = Buffer.from(await res.arrayBuffer());
      if (!input.length || input.length > MAX_BYTES) return missing();
      const small = sharp(input, { limitInputPixels: 4_000_000 })
        .resize(192, 192, { fit: 'inside', withoutEnlargement: true })
        .ensureAlpha();
      const raw = await small.clone().raw().toBuffer();
      let out = small.clone();
      if (isWhiteMark(raw)) {
        const mark = await small
          .clone()
          .trim()
          .resize(132, 132, { fit: 'inside' })
          .png()
          .toBuffer();
        out = sharp({ create: { width: 192, height: 192, channels: 4, background: PLATE } });
        out = out.composite([{ input: mark, gravity: 'centre' }]);
      }
      return new NextResponse(await out.png().toBuffer(), {
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': `public, max-age=${DAY}, s-maxage=${30 * DAY}`,
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return missing();
    }
  },
  { requireAuth: false },
);

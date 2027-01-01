/**
 * POST /api/retail-competitions/banner   multipart, field "file": a competition banner.
 * Hosts only. The picture is decoded and written again as WebP at 1600 x 560, so what is stored is
 * always a picture, without the camera's location or anything else hidden in the original.
 */
import { randomUUID } from 'node:crypto';
import { getAdminClient } from '@/lib/supabase';
import { withApiGuard } from '@/lib/api-guard';
import { hostStanding } from '@/lib/competitions/retail/access';
import { send } from '@/lib/competitions/retail/http';
import { BANNER_MAX_BYTES, toBanner } from '@/lib/competitions/retail/banner';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = withApiGuard(
  async (request, user) => {
    const db = getAdminClient();
    if (!(await hostStanding(db, user)).canHost)
      return send({
        status: 403,
        body: { error: 'Your partner account does not have hosting turned on.' },
      });
    if (Number(request.headers.get('content-length') || 0) > BANNER_MAX_BYTES + 100_000)
      return send({ status: 413, body: { error: 'Choose a picture of up to 4 MB.' } });
    const file = (await request.formData().catch(() => null))?.get('file');
    if (!file || typeof file.arrayBuffer !== 'function')
      return send({ status: 400, body: { error: 'Choose a picture.' } });
    if (file.size > BANNER_MAX_BYTES)
      return send({ status: 413, body: { error: 'Choose a picture of up to 4 MB.' } });
    const made = await toBanner(Buffer.from(await file.arrayBuffer()));
    if (made.error) return send({ status: 422, body: { error: made.error } });
    const path = `${user.id}/${randomUUID()}.webp`;
    const bucket = db.storage.from('competition-banners');
    const { error } = await bucket.upload(path, made.data, {
      contentType: 'image/webp',
      cacheControl: '31536000',
    });
    if (error) {
      console.error('[competition-banner]', error.message);
      return send({ status: 503, body: { error: 'The picture could not be saved. Try again.' } });
    }
    return send({ status: 201, body: { url: bucket.getPublicUrl(path).data.publicUrl } });
  },
  { requireAuth: true, strict: true },
);

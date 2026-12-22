import { env } from 'cloudflare:workers';
import { requireManagedImage, thumbKey } from '../../../../lib/gallery';
import { HttpError, json, requireUser, route } from '../../../../lib/http';
import { MAX_THUMB_BYTES, sniffImage } from '../../../../lib/images';

export const PUT = route(async (ctx) => {
  const image = await requireManagedImage(requireUser(ctx), ctx.params.id!);
  const size = Number(ctx.request.headers.get('content-length'));
  if (!size || size > MAX_THUMB_BYTES) throw new HttpError(413, 'Invalid thumbnail size');
  const data = new Uint8Array(await ctx.request.arrayBuffer());
  const mime = sniffImage(data);
  if (!mime) throw new HttpError(415, 'Invalid thumbnail');
  await env.BUCKET.put(thumbKey(image.storage_id), data, { httpMetadata: { contentType: mime } });
  await env.DB.prepare('UPDATE images SET has_thumb = 1 WHERE id = ?').bind(image.id).run();
  return json({ ok: true });
});

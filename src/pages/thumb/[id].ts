import type { APIRoute } from 'astro';
import { getImage, originalKey, thumbKey } from '../../lib/gallery';
import { serveFile } from '../../lib/images';

const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

export const GET: APIRoute = async ({ locals, params, request }) => {
  const image = await getImage(locals.user, params.id!);
  if (!image) return notFound();
  const { storage_id, has_thumb } = image.row;
  // Without a thumbnail (its upload failed), fall back to the original.
  const key = has_thumb ? thumbKey(storage_id) : originalKey(storage_id);
  return (await serveFile(request, key, image.isPublic)) ?? notFound();
};

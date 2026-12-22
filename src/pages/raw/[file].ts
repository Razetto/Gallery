import type { APIRoute } from 'astro';
import { getImage, originalKey } from '../../lib/gallery';
import { fileName, serveFile } from '../../lib/images';

const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

/** The original file at /raw/<id>.<ext>. Add ?download to save it instead of viewing it. */
export const GET: APIRoute = async ({ locals, params, request, url }) => {
  const image = await getImage(locals.user, params.file!.split('.')[0]);
  if (!image) return notFound();
  const download = url.searchParams.has('download') ? fileName(image.row.name, image.row.mime) : undefined;
  return (await serveFile(request, originalKey(image.row.storage_id), image.isPublic, download)) ?? notFound();
};

import { env } from 'cloudflare:workers';
import { deleteFiles, getImage, requireManagedFolder, requireManagedImage, toImageInfo } from '../../../../lib/gallery';
import { json, parseFolderId, parseName, parseVisibility, readJson, requireUser, route } from '../../../../lib/http';

export const PATCH = route(async (ctx) => {
  const user = requireUser(ctx);
  const image = await requireManagedImage(user, ctx.params.id!);
  const body = await readJson(ctx.request);

  const name = 'name' in body ? parseName(body.name) : image.name;
  const visibility = 'visibility' in body ? parseVisibility(body.visibility) : image.visibility;
  const folderId = 'folderId' in body ? parseFolderId(body.folderId) : image.folder_id;
  if (folderId && folderId !== image.folder_id) await requireManagedFolder(user, folderId);

  await env.DB.prepare('UPDATE images SET name = ?, visibility = ?, folder_id = ? WHERE id = ?')
    .bind(name, visibility, folderId, image.id).run();

  const updated = (await getImage(user, image.id))!;
  // isPublic already accounts for the folders above, so it doubles as the folder flag here.
  return json(toImageInfo(updated.row, user, updated.isPublic));
});

export const DELETE = route(async (ctx) => {
  const image = await requireManagedImage(requireUser(ctx), ctx.params.id!);
  await env.DB.prepare('DELETE FROM images WHERE id = ?').bind(image.id).run();
  await deleteFiles([image.storage_id]);
  return json({ ok: true });
});

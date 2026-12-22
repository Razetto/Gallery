import { env } from 'cloudflare:workers';
import { deleteFiles, requireManagedFolder } from '../../../../lib/gallery';
import { HttpError, json, parseName, parseVisibility, readJson, requireUser, route } from '../../../../lib/http';

export const PATCH = route(async (ctx) => {
  const folder = await requireManagedFolder(requireUser(ctx), ctx.params.id!);
  const body = await readJson(ctx.request);
  const name = 'name' in body ? parseName(body.name) : folder.name;
  const visibility = 'visibility' in body ? parseVisibility(body.visibility) : folder.visibility;
  const { meta } = await env.DB.prepare('UPDATE OR IGNORE folders SET name = ?, visibility = ? WHERE id = ?')
    .bind(name, visibility, folder.id).run();
  if (!meta.changes) throw new HttpError(409, 'A folder with that name already exists here');
  return json({ ok: true });
});

/** Deletes the folder with all its subfolders and images. */
export const DELETE = route(async (ctx) => {
  const folder = await requireManagedFolder(requireUser(ctx), ctx.params.id!);
  const { results } = await env.DB.prepare(
    `WITH RECURSIVE down (id) AS (
       SELECT ?1 UNION ALL SELECT f.id FROM folders f JOIN down ON f.parent_id = down.id
     )
     SELECT storage_id FROM images WHERE folder_id IN (SELECT id FROM down)`,
  ).bind(folder.id).all<{ storage_id: string }>();
  // Subfolder and image rows go with it (ON DELETE CASCADE).
  await env.DB.prepare('DELETE FROM folders WHERE id = ?').bind(folder.id).run();
  await deleteFiles(results.map((row) => row.storage_id));
  return json({ ok: true });
});

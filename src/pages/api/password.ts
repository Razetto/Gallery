import { env } from 'cloudflare:workers';
import { checkLogin, MAX_PASSWORD, MIN_PASSWORD, setPassword, startSession } from '../../lib/auth';
import { HttpError, json, readJson, requireUser, route } from '../../lib/http';

export const POST = route(async (ctx) => {
  const user = requireUser(ctx);
  const { success } = await env.LOGIN_LIMIT.limit({ key: `password:${user.id}` });
  if (!success) throw new HttpError(429, 'Too many attempts. Try again in a minute.');

  const { current, next } = await readJson(ctx.request);
  if (typeof current !== 'string' || typeof next !== 'string') throw new HttpError(400, 'Fill in both passwords');
  if (next.length < MIN_PASSWORD || next.length > MAX_PASSWORD) {
    throw new HttpError(400, `The new password must have ${MIN_PASSWORD} to ${MAX_PASSWORD} characters`);
  }
  if (!(await checkLogin(user.username, current))) throw new HttpError(403, 'The current password is wrong');
  await setPassword(user.id, next);
  await startSession(user.id, ctx.cookies, ctx.url);
  return json({ ok: true });
});

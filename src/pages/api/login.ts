import { env } from 'cloudflare:workers';
import { checkLogin, MAX_PASSWORD, startSession } from '../../lib/auth';
import { HttpError, json, readJson, route } from '../../lib/http';

export const POST = route(async ({ request, cookies, url }) => {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  const { success } = await env.LOGIN_LIMIT.limit({ key: ip });
  if (!success) throw new HttpError(429, 'Too many attempts. Try again in a minute.');

  const { username, password } = await readJson(request);
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > MAX_PASSWORD) {
    throw new HttpError(400, 'Enter a username and password');
  }
  const user = await checkLogin(username.trim(), password);
  if (!user) throw new HttpError(401, 'Wrong username or password');
  await startSession(user.id, cookies, url);
  return json({ ok: true });
});

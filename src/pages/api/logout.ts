import { endSession } from '../../lib/auth';
import { json, route } from '../../lib/http';

export const POST = route(async ({ cookies }) => {
  await endSession(cookies);
  return json({ ok: true });
});

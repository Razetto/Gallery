import type { APIContext, APIRoute } from 'astro';
import type { User } from './auth';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

/** Wraps a route so thrown HttpErrors become JSON error responses. */
export function route(handler: (ctx: APIContext) => Promise<Response>): APIRoute {
  return async (ctx) => {
    try {
      return await handler(ctx);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: 'Something went wrong' }, 500);
    }
  };
}

export function requireUser(ctx: APIContext): User {
  if (!ctx.locals.user) throw new HttpError(401, 'Please sign in');
  return ctx.locals.user;
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Invalid request');
  return body as Record<string, unknown>;
}

export function parseName(value: unknown): string {
  // Slashes would create stray directories inside downloaded ZIP files.
  const name = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f/\\]/g, ' ').trim() : '';
  if (!name || name === '.' || name === '..') throw new HttpError(400, 'Name is required');
  if (name.length > 200) throw new HttpError(400, 'Name is too long (200 characters at most)');
  return name;
}

export function parseVisibility(value: unknown): 'public' | 'private' {
  if (value !== 'public' && value !== 'private') throw new HttpError(400, 'Visibility must be public or private');
  return value;
}

export function parseFolderId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new HttpError(400, 'Invalid folder');
  return value;
}

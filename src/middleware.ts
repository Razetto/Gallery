import { defineMiddleware } from 'astro:middleware';
import { getSessionUser } from './lib/auth';
import { json } from './lib/http';

const CSP = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const onRequest = defineMiddleware(async (ctx, next) => {
  const { request, url } = ctx;

  // CSRF: a change must come from our own pages.
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers.get('origin') !== url.origin) {
    return json({ error: 'Cross-site request blocked' }, 403);
  }

  ctx.locals.user = await getSessionUser(ctx.cookies);
  const response = await next();

  response.headers.set('x-content-type-options', 'nosniff');
  response.headers.set('referrer-policy', 'same-origin');
  if (response.headers.get('content-type')?.startsWith('text/html')) {
    // Pages differ per viewer, so they must not be stored by shared caches.
    response.headers.set('cache-control', 'private, no-store');
    // The dev server injects inline scripts, which this policy would block.
    if (import.meta.env.PROD) response.headers.set('content-security-policy', CSP);
  }
  return response;
});

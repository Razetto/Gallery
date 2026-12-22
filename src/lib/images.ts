import { env } from 'cloudflare:workers';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;

// SVG is left out on purpose: it can contain scripts.
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

export const extensionFor = (mime: string) => EXTENSIONS[mime] ?? 'bin';

/** Detects the type from the file's first bytes; the name and claimed type are not trusted. */
export function sniffImage(head: Uint8Array): string | null {
  const ascii = String.fromCharCode(...head.subarray(0, 32));
  if (ascii.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (ascii.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a')) return 'image/gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  if (ascii.slice(4, 8) === 'ftyp' && /avi[fs]/.test(ascii.slice(8))) return 'image/avif';
  return null;
}

export function fileName(name: string, mime: string): string {
  const ext = extensionFor(mime);
  const has = name.toLowerCase().endsWith(`.${ext}`) || (ext === 'jpg' && /\.jpeg$/i.test(name));
  return has ? name : `${name}.${ext}`;
}

/** Streams a stored file, answering 304 when the browser's copy is current. */
export async function serveFile(request: Request, key: string, isPublic: boolean, download?: string): Promise<Response | null> {
  const object = await env.BUCKET.get(key, { onlyIf: request.headers });
  if (!object) return null;
  const headers = new Headers({
    etag: object.httpEtag,
    // no-cache = revalidate every time, so making an image private or deleting it applies at once.
    'cache-control': `${isPublic ? 'public' : 'private'}, no-cache`,
    'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    'content-security-policy': "default-src 'none'; sandbox",
  });
  if (download) {
    const ascii = download.replace(/[^\x20-\x7e]|["\\%]/g, '_');
    const encoded = encodeURIComponent(download).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    headers.set('content-disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`);
  }
  if (!('body' in object)) return new Response(null, { status: 304, headers });
  headers.set('content-length', String(object.size));
  return new Response((object as R2ObjectBody).body, { headers });
}

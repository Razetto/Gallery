import { api, toast } from './ui';

export const ACCEPT = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
const MAX_BYTES = 50 * 1024 * 1024;
const THUMB_SIZE = 640;

let active = false;
addEventListener('beforeunload', (event) => {
  if (active) event.preventDefault();
});

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));

async function makeThumbnail(bitmap: ImageBitmap): Promise<Blob | null> {
  const scale = Math.min(1, THUMB_SIZE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = await toBlob(canvas, 'image/webp');
  if (webp?.type === 'image/webp') return webp;
  // Safari cannot write WebP. JPEG has no transparency, so paint the card colour behind it.
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = '#0e0f12';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return toBlob(canvas, 'image/jpeg');
}

async function uploadOne(file: File, folderId: string, visibility: string) {
  if (file.size > MAX_BYTES) throw new Error('larger than 50 MB');
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('not a readable image');
  try {
    const query = new URLSearchParams({
      name: file.name,
      folder: folderId,
      visibility,
      width: String(bitmap.width),
      height: String(bitmap.height),
    });
    const { id } = await api<{ id: string }>(`/api/images?${query}`, 'POST', file);
    // The image is safely stored by now; without a thumbnail the original is shown instead.
    const thumb = await makeThumbnail(bitmap).catch(() => null);
    if (thumb) await api(`/api/images/${id}/thumb`, 'PUT', thumb).catch(console.error);
  } finally {
    bitmap.close();
  }
}

/** Uploads three files at a time. Returns how many succeeded. */
export async function uploadAll(files: File[], folderId: string, visibility: string): Promise<number> {
  const status = toast(`Uploading 0 of ${files.length}...`, 'info', true);
  const queue = [...files];
  let done = 0;
  let uploaded = 0;
  active = true;
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        await uploadOne(file, folderId, visibility);
        uploaded++;
      } catch (error) {
        toast(`${file.name}: ${(error as Error).message}`, 'error');
      }
      status.update(`Uploading ${++done} of ${files.length}...`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  active = false;
  status.close();
  return uploaded;
}

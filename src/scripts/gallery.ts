import { formatBytes } from '../lib/format';
import type { FolderInfo, ImageInfo, ImagePage } from '../lib/types';
import { api, el, field, formDialog, select, toast } from './ui';
import { ACCEPT, uploadAll } from './upload';
import { downloadFolder } from './zip';

interface State {
  signedIn: boolean;
  folders: FolderInfo[];
  folderId: string | null;
  page: ImagePage;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const state: State = JSON.parse($('state').textContent!);
const folder = state.folders.find((f) => f.id === state.folderId);
const folderPath = (id: string | null) => state.folders.find((f) => f.id === id)?.path;

let { images, nextCursor, total } = state.page;
let query = '';

const VISIBILITY: [string, string][] = [
  ['private', 'Private: hidden from visitors'],
  ['public', 'Public: anyone'],
];
const folderOptions = (): [string, string][] => [
  ['', 'No folder'],
  ...state.folders.filter((f) => f.canManage).map((f): [string, string] => [f.id, f.path]),
];
const defaultFolder = () => (folder?.canManage ? folder.id : '');
const rawUrl = (image: ImageInfo) => `/raw/${image.id}.${image.ext}`;

// ---- Grid ----

function card(image: ImageInfo) {
  const link = el(
    'a',
    { className: 'card', href: `/i/${image.id}` },
    el('div', { className: 'thumb' }, el('img', { src: `/thumb/${image.id}`, alt: '', loading: 'lazy', decoding: 'async' })),
    el('div', { className: 'caption', textContent: image.name, title: image.name }),
    el('div', {
      className: 'subcaption',
      textContent: `${state.signedIn && !image.isPublic ? '🔒 ' : ''}${folderPath(image.folderId) ?? 'No folder'}`,
    }),
  );
  link.onclick = (event) => {
    // Let the browser handle "open in new tab" clicks.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    openLightbox(images.indexOf(image));
  };
  return link;
}

function render() {
  $('grid').replaceChildren(...images.map(card));
  $('count').textContent = String(total);
  $('load-more').hidden = !nextCursor;
  $('pager-status').textContent = total ? `Showing ${images.length} of ${total}` : '';
  $('empty').hidden = total > 0;
  $('empty').textContent = query
    ? 'No images match your filter.'
    : state.signedIn
      ? 'No images yet. Click Upload or drop files anywhere on this page.'
      : 'No public images yet.';
}

let request = 0;
async function load(cursor: string | null) {
  const current = ++request;
  const params = new URLSearchParams({ q: query });
  if (state.folderId) params.set('folder', state.folderId);
  if (cursor) params.set('cursor', cursor);
  try {
    const page = await api<ImagePage>(`/api/images?${params}`);
    if (current !== request) return; // A newer search has started.
    images = cursor ? [...images, ...page.images] : page.images;
    ({ nextCursor, total } = page);
    render();
  } catch (error) {
    toast((error as Error).message, 'error');
  }
}

$('load-more').onclick = () => load(nextCursor);

let typing: ReturnType<typeof setTimeout>;
$<HTMLInputElement>('filter').oninput = (event) => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    query = (event.target as HTMLInputElement).value.trim();
    load(null);
  }, 250);
};

$('toggle-sidebar').onclick = () => {
  const collapsed = $('layout').classList.toggle('collapsed');
  $('toggle-sidebar').setAttribute('aria-expanded', String(!collapsed));
};

/** Refreshes the sidebar numbers after a change that did not reload the page. */
async function refreshCounts() {
  const folders = await api<FolderInfo[]>('/api/folders');
  for (const f of folders) {
    const node = document.querySelector(`[data-count="${f.id}"]`);
    if (node) node.textContent = String(f.count);
  }
}

// ---- Lightbox ----

const lightbox = $<HTMLDialogElement>('lightbox');
let index = 0;

function showImage() {
  const image = images[index];
  const picture = $<HTMLImageElement>('lightbox-img');
  // Clear first, so the previous picture is not shown under the new title.
  picture.removeAttribute('src');
  picture.src = rawUrl(image);
  picture.alt = image.name;
  $('lightbox-title').textContent = image.name;
  $('lightbox-meta').textContent = [
    folderPath(image.folderId),
    image.width && image.height && `${image.width} × ${image.height}`,
    formatBytes(image.size),
    state.signedIn && (image.isPublic ? 'Public' : image.visibility === 'public' ? 'Private (its folder is private)' : 'Private'),
  ].filter(Boolean).join(' · ');
  $<HTMLAnchorElement>('open-raw').href = rawUrl(image);
  $<HTMLAnchorElement>('download-image').href = `${rawUrl(image)}?download`;
  $('edit-image').hidden = $('delete-image').hidden = !image.canManage;
  $<HTMLButtonElement>('prev-image').disabled = index === 0;
  $<HTMLButtonElement>('next-image').disabled = index === images.length - 1;
}

function openLightbox(at: number) {
  index = at;
  showImage();
  lightbox.showModal();
}

function step(by: number) {
  if (!images[index + by]) return;
  index += by;
  showImage();
}

$('prev-image').onclick = () => step(-1);
$('next-image').onclick = () => step(1);
$('close-lightbox').onclick = () => lightbox.close();
lightbox.onclick = (event) => {
  if (event.target === lightbox) lightbox.close();
};
lightbox.onkeydown = (event) => {
  if (event.key === 'ArrowLeft') step(-1);
  if (event.key === 'ArrowRight') step(1);
};

$('copy-link').onclick = async () => {
  const image = images[index];
  try {
    await navigator.clipboard.writeText(`${location.origin}/i/${image.id}`);
    lightbox.close();
    toast(image.isPublic ? 'Link copied' : 'Link copied. The image is private, so visitors cannot open it.', 'success');
  } catch {
    toast('Could not copy the link', 'error');
  }
};

$('edit-image').onclick = () => {
  const image = images[index];
  lightbox.close();
  formDialog({
    title: 'Edit image',
    submit: 'Save',
    body: [
      field('Name', el('input', { name: 'name', value: image.name, required: true, maxLength: 200 })),
      field('Folder', select('folderId', folderOptions(), image.folderId ?? '')),
      field('Visibility', select('visibility', VISIBILITY, image.visibility)),
    ],
    action: async (data) => {
      const updated = await api<ImageInfo>(`/api/images/${image.id}`, 'PATCH', Object.fromEntries(data));
      if (updated.folderId !== image.folderId) {
        location.reload();
        return;
      }
      images[images.indexOf(image)] = updated;
      render();
      toast('Saved', 'success');
    },
  });
};

$('delete-image').onclick = () => {
  const image = images[index];
  lightbox.close();
  formDialog({
    title: 'Delete image',
    submit: 'Delete',
    danger: true,
    body: [el('p', { textContent: `Delete "${image.name}"? This cannot be undone.` })],
    action: async () => {
      await api(`/api/images/${image.id}`, 'DELETE');
      images = images.filter((other) => other !== image);
      total--;
      $('all-count').textContent = String(Number($('all-count').textContent) - 1);
      render();
      toast('Image deleted', 'success');
      refreshCounts().catch(console.error);
    },
  });
};

// ---- Folders ----

$('download-folder')?.addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  button.disabled = true;
  await downloadFolder(folder!.id);
  button.disabled = false;
});

$('new-folder')?.addEventListener('click', () => {
  formDialog({
    title: 'New folder',
    submit: 'Create',
    body: [
      field('Name', el('input', { name: 'name', required: true, maxLength: 200 })),
      field('Inside', select('parentId', folderOptions(), defaultFolder())),
      field('Visibility', select('visibility', VISIBILITY, 'private')),
    ],
    action: async (data) => {
      const { id } = await api<{ id: string }>('/api/folders', 'POST', Object.fromEntries(data));
      location.href = `/f/${id}`;
    },
  });
});

$('edit-folder')?.addEventListener('click', () => {
  formDialog({
    title: 'Edit folder',
    submit: 'Save',
    body: [
      field('Name', el('input', { name: 'name', value: folder!.name, required: true, maxLength: 200 })),
      field('Visibility', select('visibility', VISIBILITY, folder!.visibility)),
      el('p', { className: 'muted', textContent: 'A private folder hides everything inside it, including public images.' }),
    ],
    action: async (data) => {
      await api(`/api/folders/${folder!.id}`, 'PATCH', Object.fromEntries(data));
      location.reload();
    },
  });
});

$('delete-folder')?.addEventListener('click', () => {
  formDialog({
    title: 'Delete folder',
    submit: 'Delete everything',
    danger: true,
    body: [
      el('p', {
        textContent: `Delete "${folder!.name}" with its subfolders and ${folder!.count} image${folder!.count === 1 ? '' : 's'}? This cannot be undone.`,
      }),
    ],
    action: async () => {
      await api(`/api/folders/${folder!.id}`, 'DELETE');
      location.href = folder!.parentId ? `/f/${folder!.parentId}` : '/';
    },
  });
});

// ---- Upload ----

function openUpload(files?: FileList) {
  const input = el('input', { type: 'file', name: 'files', accept: ACCEPT.join(','), multiple: true, required: true });
  if (files) input.files = files;
  formDialog({
    title: 'Upload images',
    submit: 'Upload',
    body: [
      field('Images (50 MB each at most)', input),
      field('Folder', select('folder', folderOptions(), defaultFolder())),
      field('Visibility', select('visibility', VISIBILITY, 'private')),
    ],
    action: async (data) => {
      const chosen = [...input.files!];
      const uploaded = await uploadAll(chosen, String(data.get('folder')), String(data.get('visibility')));
      // Keep the page as it is when something failed, so the error messages stay readable.
      if (uploaded === chosen.length) location.reload();
      else if (uploaded) {
        await load(null);
        await refreshCounts();
      }
    },
  });
}

if (state.signedIn) {
  $('upload').onclick = () => openUpload();
  addEventListener('dragover', (event) => event.preventDefault());
  addEventListener('drop', (event) => {
    event.preventDefault();
    const files = event.dataTransfer?.files;
    if (files?.length && !document.querySelector('dialog[open]')) openUpload(files);
  });
}

render();

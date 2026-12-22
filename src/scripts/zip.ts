import { downloadZip } from 'client-zip';
import { api, toast } from './ui';

interface FolderFiles {
  name: string;
  files: { url: string; dir: string[]; name: string; ext: string; createdAt: number }[];
}

// Characters and names Windows cannot store.
const safe = (name: string) => name.replace(/[<>:"|?*]/g, '_').replace(/[. ]+$/, '') || '_';

/** Builds the ZIP in the browser, so large folders never hit the Worker's CPU limit. */
export async function downloadFolder(folderId: string) {
  const status = toast('Preparing download...', 'info', true);
  try {
    const folder = await api<FolderFiles>(`/api/folders/${folderId}/files`);
    if (!folder.files.length) {
      toast('This folder is empty');
      return;
    }

    const used = new Set<string>();
    async function* entries() {
      let done = 0;
      for (const file of folder.files) {
        const known = file.ext === 'jpg' ? /\.jpe?g$/i : new RegExp(`\\.${file.ext}$`, 'i');
        const stem = file.name.replace(known, '');
        const ext = file.name.slice(stem.length) || `.${file.ext}`;
        const dir = file.dir.map((part) => `${safe(part)}/`).join('');
        let path = `${dir}${safe(stem)}${ext}`;
        for (let n = 2; used.has(path.toLowerCase()); n++) path = `${dir}${safe(stem)} (${n})${ext}`;
        used.add(path.toLowerCase());

        const input = await fetch(file.url);
        if (!input.ok) throw new Error(`Could not download ${file.name}`);
        status.update(`Downloading ${++done} of ${folder.files.length}...`);
        yield { name: path, input, lastModified: new Date(file.createdAt) };
      }
    }

    const url = URL.createObjectURL(await downloadZip(entries()).blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safe(folder.name)}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    toast((error as Error).message, 'error');
  } finally {
    status.close();
  }
}

// Shapes shared by the server and the browser code.
export type Visibility = 'public' | 'private';

export interface FolderInfo {
  id: string;
  parentId: string | null;
  name: string;
  visibility: Visibility;
  /** True when this folder and every folder above it is public. */
  isPublic: boolean;
  canManage: boolean;
  /** Names from the top level down, joined with " / ". */
  path: string;
  depth: number;
  /** Images visible to the viewer here and in all subfolders. */
  count: number;
}

export interface ImageInfo {
  id: string;
  folderId: string | null;
  name: string;
  ext: string;
  size: number;
  width: number | null;
  height: number | null;
  visibility: Visibility;
  isPublic: boolean;
  canManage: boolean;
  createdAt: number;
}

export interface ImagePage {
  images: ImageInfo[];
  nextCursor: string | null;
  total: number;
}

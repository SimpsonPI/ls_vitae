export type ApplicationStatus =
  | 'Aguardando retorno'
  | 'Em processo'
  | 'Entrevista'
  | 'Finalizado';

export interface TrackedApplication {
  id: string;
  jobTitle: string;
  company: string;
  portal?: string;
  jobUrl?: string;
  compatibilityScore?: number;
  status: ApplicationStatus;
  appliedAt: string;
  notes?: string;
}

export type FolderSyncState = 'not_configured' | 'needs_permission' | 'connected';

const STORAGE_KEY = 'ls_vitae_applications_v1';
const DB_NAME = 'ls_vitae_fs_db';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'backup_dir_handle';
const BACKUP_FILENAME = 'ls-vitae-candidaturas.json';

function openHandleDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getSavedDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openHandleDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getFolderSyncStatus(): Promise<{
  state: FolderSyncState;
  folderName: string;
}> {
  const handle = await getSavedDirHandle();
  if (!handle) {
    return { state: 'not_configured', folderName: '' };
  }

  try {
    const perm = await (handle as any).queryPermission({ mode: 'readwrite' });
    return {
      state: perm === 'granted' ? 'connected' : 'needs_permission',
      folderName: handle.name || 'Pasta selecionada',
    };
  } catch {
    return { state: 'needs_permission', folderName: handle.name || 'Pasta selecionada' };
  }
}

export async function loadApplications(): Promise<TrackedApplication[]> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

async function persistToExtensionStorage(apps: TrackedApplication[]): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    await chrome.storage.local.set({ [STORAGE_KEY]: apps });
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(apps));
  }
}

/**
 * Grava explicitamente o arquivo JSON na pasta local.
 * Se interactive = true, solicita permissão ao usuário (ou abre seletor se nenhuma pasta estiver configurada).
 */
export async function saveApplicationsToFolder(
  apps: TrackedApplication[],
  interactive = true
): Promise<{ saved: boolean; folderName: string; needsPermission?: boolean; error?: string }> {
  await persistToExtensionStorage(apps);

  let handle = await getSavedDirHandle();

  if (!handle) {
    if (!interactive) {
      return { saved: false, folderName: '', needsPermission: true };
    }
    if (!('showDirectoryPicker' in window)) {
      return { saved: false, folderName: '', error: 'Seu navegador não suporta acesso direto a pastas.' };
    }
    handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
    if (handle) {
      await saveDirHandle(handle);
    }
  }

  if (!handle) {
    return { saved: false, folderName: '' };
  }

  let perm = await (handle as any).queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') {
    if (!interactive) {
      return { saved: false, folderName: handle.name, needsPermission: true };
    }
    perm = await (handle as any).requestPermission({ mode: 'readwrite' });
  }

  if (perm !== 'granted') {
    return {
      saved: false,
      folderName: handle.name,
      needsPermission: true,
      error: 'Permissão de gravação na pasta não concedida.',
    };
  }

  const fileHandle = await handle.getFileHandle(BACKUP_FILENAME, { create: true });
  const writable = await fileHandle.createWritable();
  const payload = JSON.stringify(
    {
      updatedAt: new Date().toISOString(),
      total: apps.length,
      applications: apps,
    },
    null,
    2
  );
  await writable.write(payload);
  await writable.close();

  return { saved: true, folderName: handle.name };
}

export async function chooseFolderAndSave(
  apps: TrackedApplication[]
): Promise<{ saved: boolean; folderName: string }> {
  const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
  await saveDirHandle(handle);
  const res = await saveApplicationsToFolder(apps, true);
  return { saved: res.saved, folderName: res.folderName };
}

export async function restoreApplicationsFromFolder(): Promise<{
  restored: boolean;
  applications: TrackedApplication[];
  folderName: string;
}> {
  let handle = await getSavedDirHandle();
  if (!handle) {
    handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
    if (handle) await saveDirHandle(handle);
  }
  if (!handle) {
    return { restored: false, applications: [], folderName: '' };
  }

  let perm = await (handle as any).queryPermission({ mode: 'readwrite' });
  if (perm !== 'granted') {
    perm = await (handle as any).requestPermission({ mode: 'readwrite' });
  }
  if (perm !== 'granted') {
    throw new Error('Permissão negada para ler a pasta.');
  }

  const fileHandle = await handle.getFileHandle(BACKUP_FILENAME, { create: false });
  const file = await fileHandle.getFile();
  const text = await file.text();
  const parsed = JSON.parse(text);

  const list: TrackedApplication[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.applications)
    ? parsed.applications
    : [];

  await persistToExtensionStorage(list);
  return { restored: true, applications: list, folderName: handle.name };
}

export async function addOrUpdateApplication(
  app: TrackedApplication
): Promise<{
  list: TrackedApplication[];
  folderResult: { saved: boolean; folderName: string; needsPermission?: boolean };
}> {
  const current = await loadApplications();
  const idx = current.findIndex((item) => item.id === app.id);
  const updated =
    idx >= 0
      ? current.map((item, i) => (i === idx ? app : item))
      : [app, ...current];

  const folderResult = await saveApplicationsToFolder(updated, false);
  return { list: updated, folderResult };
}

export async function deleteApplication(
  id: string
): Promise<{
  list: TrackedApplication[];
  folderResult: { saved: boolean; folderName: string; needsPermission?: boolean };
}> {
  const current = await loadApplications();
  const updated = current.filter((item) => item.id !== id);
  const folderResult = await saveApplicationsToFolder(updated, false);
  return { list: updated, folderResult };
}
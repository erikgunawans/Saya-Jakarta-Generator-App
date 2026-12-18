import type { ElbowFrame } from './elbowFrame';
import type { LayoutId, SchemeId } from '../templates';

export interface StoryPosition {
  x: number;
  y: number;
  scale: number;
}

export interface QuickStoryDraft {
  story: string;
  file: File | null;
  cutout?: Blob;
  layoutId?: LayoutId;
  schemeId?: SchemeId;
  elbowFrame?: ElbowFrame;
  rightsConfirmed: boolean;
  step: number;
  position: StoryPosition;
}

let database: Promise<IDBDatabase> | undefined;

function openDraftDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('saya-jakarta-quick-story', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

export type SavedQuickStoryDraft = QuickStoryDraft & { revision: string };
type StoredQuickStoryDraft = (QuickStoryDraft & { revision?: string }) | { deleted: true; revision: string };

interface DraftRecord {
  current: SavedQuickStoryDraft | null;
  revision: string | null;
}

type SaveResult =
  | { status: 'saved'; revision: string }
  | ({ status: 'conflict' } & DraftRecord);

function readDraft(stored?: StoredQuickStoryDraft): DraftRecord {
  if (!stored) return { current: null, revision: null };
  if ('deleted' in stored) return { current: null, revision: stored.revision };
  // Older drafts used the same key but had no revision.
  const revision = stored.revision ?? 'legacy';
  return { current: { ...stored, revision }, revision };
}

export async function loadQuickStoryDraft(): Promise<DraftRecord> {
  const db = await openDraftDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('drafts').objectStore('drafts').get('story');
    request.onsuccess = () => resolve(readDraft(request.result));
    request.onerror = () => reject(request.error);
  });
}

export async function saveQuickStoryDraft(
  draft: QuickStoryDraft | null,
  expectedRevision: string | null,
): Promise<SaveResult> {
  const revision = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const db = await openDraftDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('drafts', 'readwrite');
    const store = transaction.objectStore('drafts');
    const read = store.get('story');
    let result: SaveResult;
    read.onsuccess = () => {
      const record = readDraft(read.result);
      if (record.revision !== expectedRevision) {
        result = { status: 'conflict', ...record };
        return;
      }
      // Retain only the revision after deletion so an older tab cannot recreate it.
      store.put(draft ? { ...draft, revision } : { deleted: true, revision }, 'story');
      result = { status: 'saved', revision };
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}

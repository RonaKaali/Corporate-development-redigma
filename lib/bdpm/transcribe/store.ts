import type { SpokenLine } from "./text";

/** Simpan rekaman di IndexedDB supaya tidak hilang bila halaman tertutup atau internet putus. */

export interface SavedSession {
  scope: string;
  label: string;
  startedAt: string;
  prompt: string;
  /** false = rekaman terputus sebelum tombol Selesai ditekan */
  ended: boolean;
  delivered: boolean;
}

export interface SavedPart {
  index: number;
  start: number;
  wav: Blob;
  /** null = belum ditranskrip */
  lines: SpokenLine[] | null;
}

const DB_NAME = "bdpm-rekaman-meeting";
const SESSION_KEY = "sekarang";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("sesi");
      req.result.createObjectStore("bagian", { keyPath: "index" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function write(run: (tx: IDBTransaction) => void): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["sesi", "bagian"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      run(tx);
    });
  } finally {
    db.close();
  }
}

export const saveSession = (s: SavedSession) => write((tx) => void tx.objectStore("sesi").put(s, SESSION_KEY));
export const savePart = (p: SavedPart) => write((tx) => void tx.objectStore("bagian").put(p));
export const clearAll = () =>
  write((tx) => {
    tx.objectStore("sesi").clear();
    tx.objectStore("bagian").clear();
  });

export async function loadAll(): Promise<{ session: SavedSession; parts: SavedPart[] } | null> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(["sesi", "bagian"], "readonly");
      const session = tx.objectStore("sesi").get(SESSION_KEY) as IDBRequest<SavedSession | undefined>;
      const parts = tx.objectStore("bagian").getAll() as IDBRequest<SavedPart[]>;
      tx.oncomplete = () => resolve(session.result ? { session: session.result, parts: parts.result } : null);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

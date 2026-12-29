"use client";

import type { AdvisoryRequestInput } from "./schemas";

const DRAFT_LS_KEY = "krishisahaya_advisory_draft_v1";
const DB_NAME = "krishisahaya_offline_db";
const DB_VERSION = 1;
const STORE_DRAFTS = "drafts";
const STORE_ADVISORIES = "advisories";

export interface CachedAdvisoryRecord {
  sessionId: string;
  cropName: string;
  district: string;
  state: string;
  createdAt: string;
  payload: unknown;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_ADVISORIES)) {
          db.createObjectStore(STORE_ADVISORIES, { keyPath: "sessionId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDraftLocally(draft: Partial<AdvisoryRequestInput>): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DRAFT_LS_KEY,
      JSON.stringify({ updatedAt: new Date().toISOString(), data: draft }),
    );
  } catch {
    // Quota exceeded or private mode — IndexedDB fallback below
  }
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readwrite");
      tx.objectStore(STORE_DRAFTS).put({
        id: "current",
        updatedAt: new Date().toISOString(),
        data: draft,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadDraftLocally(): Promise<{
  updatedAt: string;
  data: Partial<AdvisoryRequestInput>;
} | null> {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_LS_KEY);
    if (raw) {
      return JSON.parse(raw) as { updatedAt: string; data: Partial<AdvisoryRequestInput> };
    }
  } catch {
    // Fallback to IndexedDB
  }
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readonly");
      const req = tx.objectStore(STORE_DRAFTS).get("current");
      req.onsuccess = () => {
        const res = req.result as
          | { updatedAt: string; data: Partial<AdvisoryRequestInput> }
          | undefined;
        resolve(res ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearDraftLocally(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DRAFT_LS_KEY);
  } catch {
    // ignore
  }
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_DRAFTS, "readwrite");
      tx.objectStore(STORE_DRAFTS).delete("current");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function cacheAdvisoryOffline(record: CachedAdvisoryRecord): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ADVISORIES, "readwrite");
      tx.objectStore(STORE_ADVISORIES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listOfflineAdvisories(): Promise<CachedAdvisoryRecord[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ADVISORIES, "readonly");
      const req = tx.objectStore(STORE_ADVISORIES).getAll();
      req.onsuccess = () => {
        const items = (req.result as CachedAdvisoryRecord[]) ?? [];
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(items.slice(0, 20));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getOfflineAdvisory(sessionId: string): Promise<CachedAdvisoryRecord | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ADVISORIES, "readonly");
      const req = tx.objectStore(STORE_ADVISORIES).get(sessionId);
      req.onsuccess = () => resolve((req.result as CachedAdvisoryRecord) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

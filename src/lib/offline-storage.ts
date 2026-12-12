/** Private, bounded offline bytes. Only the current authenticated owner may read/write. */
export const MAX_OFFLINE_FILES = 20;
export const MAX_OFFLINE_BYTES = 150 * 1024 * 1024;
export const OFFLINE_CHANGED = 'tf-offline-changed';
export const OFFLINE_MISSING = 'This file has not been opened yet. Connect to the internet once to download it.';
const FILE_CACHE = 'tf-files-v1';
const AVATAR_CACHE = 'tf-avatar-v1';
export interface OfflineFileRecord {
  userId: string; fileId: string; fileName: string; courseCode: string;
  sizeBytes: number; mimeType: string; cachedAt: number;
}
import { clearAdaptiveTelemetry, setAdaptiveOwner } from './study-telemetry';
let owner: string | null = null;
let generation = 0;
let queue: Promise<unknown> = Promise.resolve();
const versions = new Map<string, number>();
const avatarUrls = new Map<string, string>();
const fileUrl = (uid: string, id: string) => `https://tf-offline.local/${encodeURIComponent(uid)}/${encodeURIComponent(id)}`;
const avatarUrl = (uid: string) => `https://tf-avatar.local/${encodeURIComponent(uid)}`;
const supported = () => typeof window !== 'undefined' && 'caches' in window;
const allowed = (uid: string) => supported() && !!uid && owner === uid;
const indexKey = (uid: string) => `tf.offline.index.${uid}`;
function changed() { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OFFLINE_CHANGED)); }
function serial<T>(work: () => Promise<T>): Promise<T> {
  const task = queue.then(work, work); queue = task.catch(() => undefined); return task;
}
function validRecord(value: unknown, uid: string): value is OfflineFileRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as OfflineFileRecord;
  return r.userId === uid && typeof r.fileId === 'string' && typeof r.fileName === 'string' &&
    typeof r.courseCode === 'string' && typeof r.mimeType === 'string' &&
    Number.isFinite(r.sizeBytes) && r.sizeBytes > 0 && Number.isFinite(r.cachedAt);
}
function writeIndex(uid: string, rows: OfflineFileRecord[]) {
  try { localStorage.setItem(indexKey(uid), JSON.stringify(rows)); } catch { /* cache is authoritative */ }
}
async function records(uid: string, cache: Cache): Promise<OfflineFileRecord[]> {
  const prefix = fileUrl(uid, '');
  const rows: OfflineFileRecord[] = [];
  for (const request of await cache.keys()) {
    if (!request.url.startsWith(prefix)) continue;
    const response = await cache.match(request);
    try {
      const row: unknown = JSON.parse(response?.headers.get('x-tf-record') ?? 'null');
      if (validRecord(row, uid)) rows.push(row);
      else await cache.delete(request);
    } catch { await cache.delete(request); }
  }
  return rows.sort((a, b) => a.cachedAt - b.cachedAt);
}
/** Pure eviction policy: insertion age, not read recency. */
export function boundedFiles(rows: OfflineFileRecord[]): OfflineFileRecord[] {
  const keep = [...rows].sort((a, b) => a.cachedAt - b.cachedAt);
  let bytes = keep.reduce((n, r) => n + r.sizeBytes, 0);
  while (keep.length > MAX_OFFLINE_FILES || bytes > MAX_OFFLINE_BYTES) {
    const removed = keep.shift(); if (!removed) break; bytes -= removed.sizeBytes;
  }
  return keep;
}
export function setOfflineOwner(uid: string | null): void {
  if (owner === uid) return;
  const previous = owner; owner = uid; generation += 1;
  setAdaptiveOwner(uid);
  if (previous) void clearStudentOfflineData(previous);
  changed();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tf-private-preview-clear'));
}
export function getOfflineOwner() { return owner; }
export async function listOfflineFiles(uid: string): Promise<OfflineFileRecord[]> {
  if (!allowed(uid)) return [];
  const epoch = generation;
  try {
    const rows = await records(uid, await caches.open(FILE_CACHE));
    if (!allowed(uid) || epoch !== generation) return [];
    writeIndex(uid, rows); return rows;
  } catch { return []; }
}
export async function getCachedFileBuffer(uid: string, id: string): Promise<ArrayBuffer | null> {
  if (!allowed(uid)) return null;
  const epoch = generation;
  try {
    const hit = await (await caches.open(FILE_CACHE)).match(fileUrl(uid, id));
    const bytes = hit ? await hit.arrayBuffer() : null;
    return allowed(uid) && epoch === generation && bytes?.byteLength ? bytes : null;
  } catch { return null; }
}
export async function isOfflineAvailable(uid: string, id: string): Promise<boolean> {
  if (!allowed(uid)) return false;
  const epoch = generation;
  try {
    const hit = await (await caches.open(FILE_CACHE)).match(fileUrl(uid, id));
    return allowed(uid) && epoch === generation && !!hit;
  } catch { return false; }
}
export async function saveFileForOffline(uid: string, file: OfflineFileRecord, buffer: ArrayBuffer): Promise<boolean> {
  if (!allowed(uid) || file.userId !== uid || !buffer.byteLength || buffer.byteLength > MAX_OFFLINE_BYTES) return false;
  const epoch = generation; const key = fileUrl(uid, file.fileId); const version = versions.get(key) ?? 0;
  return serial(async () => {
    if (!allowed(uid) || epoch !== generation || version !== (versions.get(key) ?? 0)) return false;
    try {
      const cache = await caches.open(FILE_CACHE);
      const row = { ...file, sizeBytes: buffer.byteLength, cachedAt: Date.now() };
      const existing = await records(uid, cache);
      const prior = existing.find(r => r.fileId === row.fileId);
      if (prior) row.cachedAt = prior.cachedAt;
      const all = [...existing.filter(r => r.fileId !== row.fileId), row];
      const keep = boundedFiles(all);
      if (!keep.some(r => r.fileId === row.fileId)) return false;
      for (const r of all) if (!keep.some(k => k.fileId === r.fileId)) await cache.delete(fileUrl(uid, r.fileId));
      if (!allowed(uid) || epoch !== generation || version !== (versions.get(key) ?? 0)) return false;
      await cache.put(key, new Response(buffer.slice(0), { headers: { 'content-type': row.mimeType, 'x-tf-record': JSON.stringify(row) } }));
      if (!allowed(uid) || epoch !== generation || version !== (versions.get(key) ?? 0)) { await cache.delete(key); return false; }
      writeIndex(uid, keep);
      try { localStorage.setItem(`tf_has_opened_file.${uid}`, 'true'); } catch { /* optional install nudge */ }
      changed(); return true;
    } catch { return false; }
  });
}
export async function removeOfflineFile(uid: string, id: string): Promise<void> {
  const key = fileUrl(uid, id); versions.set(key, (versions.get(key) ?? 0) + 1);
  await serial(async () => {
    if (!supported()) return;
    try { const cache = await caches.open(FILE_CACHE); await cache.delete(key); writeIndex(uid, await records(uid, cache)); } catch { /* best effort */ }
    changed();
  });
}
export async function saveOfflineAvatar(uid: string, blob: Blob): Promise<void> {
  if (!allowed(uid) || !blob.size || blob.size > 5 * 1024 * 1024 || !blob.type.startsWith('image/')) return;
  const epoch = generation; const key = avatarUrl(uid); const version = versions.get(key) ?? 0;
  await serial(async () => {
    if (!allowed(uid) || epoch !== generation || version !== (versions.get(key) ?? 0)) return;
    try {
      const cache = await caches.open(AVATAR_CACHE); await cache.put(key, new Response(blob));
      if (!allowed(uid) || epoch !== generation || version !== (versions.get(key) ?? 0)) await cache.delete(key);
    } catch { /* online photo remains usable */ }
  });
}
export async function getOfflineAvatar(uid: string): Promise<string | null> {
  if (!allowed(uid)) return null;
  const epoch = generation;
  try {
    const hit = await (await caches.open(AVATAR_CACHE)).match(avatarUrl(uid));
    if (!hit) return null;
    const blob = await hit.blob();
    if (!allowed(uid) || epoch !== generation) return null;
    const prior = avatarUrls.get(uid); if (prior) URL.revokeObjectURL(prior);
    const url = URL.createObjectURL(blob); avatarUrls.set(uid, url); return url;
  } catch { return null; }
}
export async function clearOfflineAvatar(uid: string): Promise<void> {
  const key = avatarUrl(uid); versions.set(key, (versions.get(key) ?? 0) + 1);
  const url = avatarUrls.get(uid); if (url) URL.revokeObjectURL(url); avatarUrls.delete(uid);
  await serial(async () => { if (supported()) try { await (await caches.open(AVATAR_CACHE)).delete(key); } catch { /* best effort */ } });
}
export async function clearStudentOfflineData(uid: string): Promise<void> {
  clearAdaptiveTelemetry(uid);
  await clearOfflineAvatar(uid);
  await serial(async () => {
    if (!supported()) return;
    try {
      const cache = await caches.open(FILE_CACHE);
      for (const request of await cache.keys()) if (request.url.startsWith(fileUrl(uid, ''))) await cache.delete(request);
      localStorage.removeItem(indexKey(uid));
      localStorage.removeItem(`tf_has_opened_file.${uid}`);
    } catch { /* no storage in private mode */ }
    changed();
  });
}
/** Unscoped predecessor contains private bytes; do not migrate those entries. */
export async function discardLegacyPdfCache(): Promise<void> {
  if (!supported()) return;
  try { await caches.delete('tf-pdf-v1'); localStorage.removeItem('tf.pdf.cache.index'); } catch { /* best effort */ }
}

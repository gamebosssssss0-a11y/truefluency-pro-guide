import { beforeEach, expect, it, vi } from 'vitest';
import { boundedFiles, MAX_OFFLINE_BYTES, MAX_OFFLINE_FILES, setOfflineOwner, saveFileForOffline, getCachedFileBuffer, listOfflineFiles, removeOfflineFile, clearStudentOfflineData, saveOfflineAvatar, getOfflineAvatar, type OfflineFileRecord } from './offline-storage';
import { refusesOfflineWorker, mayActivateUpdate } from './pwa';
const row = (id: number, size = 1): OfflineFileRecord => ({ userId: 'A', fileId: String(id), fileName: `${id}.pdf`, courseCode: 'PHY102', sizeBytes: size, mimeType: 'application/pdf', cachedAt: id });
beforeEach(() => {
  const buckets = new Map<string, Map<string, Response>>();
  const cacheApi = {
    open: async (name: string) => {
      let bucket = buckets.get(name); if (!bucket) { bucket = new Map(); buckets.set(name, bucket); }
      const store = bucket;
      return { keys: async () => [...store.keys()].map(url => new Request(url)), match: async (key: string | Request) => store.get(typeof key === 'string' ? key : key.url)?.clone(), put: async (key: string, response: Response) => { store.set(key, response.clone()); }, delete: async (key: string | Request) => store.delete(typeof key === 'string' ? key : key.url) };
    }, delete: async (name: string) => buckets.delete(name),
  };
  const local = new Map<string, string>();
  vi.stubGlobal('window', { caches: cacheApi, dispatchEvent: () => true });
  vi.stubGlobal('caches', cacheApi);
  vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => local.set(k, v), getItem: (k: string) => local.get(k) ?? null, removeItem: (k: string) => local.delete(k) });
  setOfflineOwner('A');
});
it('keeps at most 20 files and evicts oldest first', () => {
  expect(MAX_OFFLINE_FILES).toBe(20);
  const keep = boundedFiles(Array.from({ length: 21 }, (_, i) => row(i)));
  expect(keep).toHaveLength(20); expect(keep[0]?.fileId).toBe('1');
});
it('caps each account at 150 MB, evicting the oldest file', () => {
  expect(MAX_OFFLINE_BYTES).toBe(150 * 1024 * 1024);
  expect(boundedFiles([row(1, 80 * 1024 * 1024), row(2, 80 * 1024 * 1024)]).map(r => r.fileId)).toEqual(['2']);
});
it('rejects an oversized file rather than reporting it available offline', async () => {
  expect(await saveFileForOffline('A', row(1), new ArrayBuffer(150 * 1024 * 1024 + 1))).toBe(false);
  expect(await listOfflineFiles('A')).toEqual([]);
});
it('reads back opened bytes, removes them, and reconciles cache eviction', async () => {
  expect(await saveFileForOffline('A', row(1), new Uint8Array([1, 2, 3]).buffer)).toBe(true);
  expect(new Uint8Array(await getCachedFileBuffer('A', '1') ?? new ArrayBuffer(0))).toEqual(new Uint8Array([1, 2, 3]));
  expect((await listOfflineFiles('A'))[0]?.sizeBytes).toBe(3);
  await removeOfflineFile('A', '1'); expect(await getCachedFileBuffer('A', '1')).toBeNull();
  await saveFileForOffline('A', row(2), new Uint8Array([5]).buffer);
  await caches.delete('tf-files-v1'); expect(await listOfflineFiles('A')).toEqual([]);
});
it('prevents cross-account reads and purges prior owner on switch', async () => {
  await saveFileForOffline('A', row(1), new Uint8Array([7]).buffer);
  setOfflineOwner('B');
  expect(await getCachedFileBuffer('A', '1')).toBeNull(); expect(await getCachedFileBuffer('B', '1')).toBeNull();
  expect(await saveFileForOffline('B', row(2), new Uint8Array([8]).buffer)).toBe(false);
  await clearStudentOfflineData('A'); setOfflineOwner('A'); expect(await listOfflineFiles('A')).toEqual([]);
});
it('does not resurrect a file removed during an in-flight write', async () => {
  const save = saveFileForOffline('A', row(9), new Uint8Array([9]).buffer);
  const remove = removeOfflineFile('A', '9'); await Promise.all([save, remove]);
  expect(await getCachedFileBuffer('A', '9')).toBeNull();
});
it('keeps cached avatars private and purges on logout', async () => {
  await saveOfflineAvatar('A', new Blob(['photo'], { type: 'image/png' }));
  expect(await getOfflineAvatar('B')).toBeNull();
  expect(await getOfflineAvatar('A')).toMatch(/^blob:/);
  setOfflineOwner(null); await clearStudentOfflineData('A'); setOfflineOwner('A');
  expect(await getOfflineAvatar('A')).toBeNull();
});
it('never activates a waiting update during a mock or open chat', () => {
  expect(mayActivateUpdate(true, 'home')).toBe(false);
  expect(mayActivateUpdate(false, 'mock-run')).toBe(false);
  expect(mayActivateUpdate(false, 'chatbot')).toBe(false);
  expect(mayActivateUpdate(false, 'home')).toBe(true);
});
it('refuses all platform preview patterns, development, iframe and kill switch', () => {
  for (const host of ['id-preview--abc.lovable.app', 'preview-2--abc.gpt-eng.com', 'preview-workspace--abc.gptengineer.run', 'project--abc-dev.lovable.app', 'lovableproject.com', 'a.lovableproject-dev.com', 'beta.lovable.dev']) expect(refusesOfflineWorker(host, true, false, '')).toBe(true);
  expect(refusesOfflineWorker('truefluency.app', false, false, '')).toBe(true);
  expect(refusesOfflineWorker('truefluency.app', true, true, '')).toBe(true);
  expect(refusesOfflineWorker('truefluency.app', true, false, '?sw=off')).toBe(true);
  expect(refusesOfflineWorker('truefluency.app', true, false, '')).toBe(false);
  expect(refusesOfflineWorker('preview-v2--shop.example.com', true, false, '')).toBe(false);
});

/** The only app-shell worker registrar. Never runs during SSR or preview. */
export function refusesOfflineWorker(hostname: string, prod: boolean, framed: boolean, search: string): boolean {
  const host = hostname.toLowerCase();
  return !prod || framed || new URLSearchParams(search).get('sw') === 'off' ||
    host === 'localhost' || host === '127.0.0.1' ||
    /(?:^|\.)(lovableproject(?:-dev)?\.com|beta\.lovable\.dev)$/.test(host) ||
    (/\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host) &&
      (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(host.split('.')[0] ?? '') || /^project--.+-dev$/.test(host.split('.')[0] ?? '')));
}
export function mayActivateUpdate(mockInProgress: boolean, view: string): boolean {
  return !mockInProgress && !['mock-run', 'chatbot', 'chat-history', 'flashcards-review', 'course-detail', 'mock-generation'].includes(view);
}
export async function registerOfflineWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (refusesOfflineWorker(window.location.hostname, import.meta.env.PROD, window.self !== window.top, window.location.search)) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(reg => [reg.active, reg.waiting, reg.installing].some(worker => {
      if (!worker) return false;
      const url = new URL(worker.scriptURL); return url.origin === location.origin && url.pathname === '/sw.js';
    })).map(reg => reg.unregister()));
    return null;
  }
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  // TanStack Start has no static index.html; preserve the visited public shell.
  const seed = async () => {
    if (location.pathname !== '/') return;
    try {
      const cache = await caches.open(`workbox-runtime-${registration.scope}`);
      if (!(await cache.match(location.pathname))) {
        const response = await fetch(location.pathname, { credentials: 'omit' });
        if (response.ok) await cache.put(location.pathname, response);
      }
    } catch { /* opening offline on first visit cannot be seeded */ }
  };
  void navigator.serviceWorker.ready.then(seed);
  return registration;
}

import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';

// Writes a service worker that stores the app's own files for offline use.
export function serviceWorker(): Plugin {
  return {
    name: 'flowfloor-sw',
    generateBundle(_, bundle) {
      const files = ['/', '/icon.svg', '/manifest.webmanifest', '/icon-192.png',
        ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `/${f}`)];
      const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 8);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'flowfloor-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Data always comes from the server, never from this cache.
  if (e.request.method !== 'GET' || url.origin !== location.origin
    || url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
  } else {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
  }
});
`,
      });
    },
  };
}

/* Chai Khapa service worker. The build replaces this version marker.
   Private Supabase API and financial responses are NEVER cached. */
const CACHE = 'chai-khapa-static-__CK_SW_VERSION__';
const STATIC = ['/offline.html', '/icons/chai-khapa-192.png', '/icons/chai-khapa-512.png'];
self.addEventListener('install', event => {
  // Do not activate over an older worker until user explicitly chooses Update Now.
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(STATIC)));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('chai-khapa-static-') && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim(),
  ]));
});
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Always obtain fresh account pages from the network; never serve stale ledger HTML.
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  if (!STATIC.includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { /* generic content is safe */ }
  const path = typeof payload.url === 'string' && /^\/app(?:\/|$)/.test(payload.url) ? payload.url : '/app/notifications';
  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Chai Khapa';
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof payload.body === 'string' && payload.body ? payload.body : 'You have a new update in your chai inbox.',
    tag: typeof payload.tag === 'string' ? payload.tag.slice(0, 120) : 'chai-khapa',
    icon: '/icons/chai-khapa-192.png',
    badge: '/icons/chai-khapa-192.png',
    data: { url: path },
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const path = event.notification.data?.url || '/app/notifications';
  const full = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        if ('navigate' in client) await client.navigate(full);
        return client.focus();
      }
    }
    return self.clients.openWindow(full);
  })());
});

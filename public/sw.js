// טיפ-אוף service worker: opens without internet (last known schedule) and shows push notifications.
const CACHE = 'tipoff-v2';
const SHELL = ['/', '/index.html', '/manifest.webmanifest?v=2', '/icons/icon-192.png?v=2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first for the page and the schedule, so parents see fresh data; fall back to the last copy offline or when slow.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // only the app's own pages (home, team pages) open from the saved copy; other pages (the stats page…) always come from the server
  if (e.request.mode === 'navigate' && url.pathname !== '/' && url.pathname !== '/index.html' && !url.pathname.startsWith('/team/')) return;
  const fresh = e.request.mode === 'navigate' || url.pathname === '/api/data' || SHELL.includes(url.pathname + url.search);
  if (!fresh) return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  const net = fetch(e.request).then(r => {
    // a team page (/team/…) is the same app: keep only the home page as the saved copy
    if (r.ok && !(e.request.mode === 'navigate' && url.pathname !== '/')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  // the page itself: if the network is slow, open from the saved copy after 4 seconds (the page refreshes its schedule on its own)
  if (e.request.mode === 'navigate' || SHELL.includes(url.pathname + url.search)) {
    e.respondWith(new Promise(res => {
      let done = false;
      const t = setTimeout(async () => { const c = await caches.match(key); if (c && !done) { done = true; res(c); } }, 4000);
      net.then(r => { if (!done) { done = true; clearTimeout(t); res(r); } })
        .catch(async () => { if (!done) { done = true; clearTimeout(t); res((await caches.match(key)) || Response.error()); } });
    }));
    return;
  }
  e.respondWith(net.catch(() => caches.match(key)));
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  const title = d.title || 'טיפ-אוף';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || 'יש עדכון במשחקים שלכם',
    icon: '/icons/icon-192.png?v=2',
    badge: '/icons/badge-96.png',
    tag: d.tag || 'tipoff',
    renotify: true,
    lang: 'he', dir: 'rtl',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/', location.origin).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    // the app is already open: bring it up on the notification's page. If the phone doesn't let us move that window
    // (it isn't controlled by this worker yet, or the browser doesn't support it), open the page in a new window instead.
    const c = list.find(c => c.url.startsWith(location.origin));
    if (c) return c.focus().then(w => (w || c).navigate(target)).catch(() => clients.openWindow(target));
    return clients.openWindow(target);
  }));
});

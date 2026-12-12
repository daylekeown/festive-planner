// Service worker: offline app shell + phone notifications.
const VERSION = 'fp-v1';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/config.js', './js/store.js', './js/data.js', './js/ui.js', './js/util.js', './js/push.js',
  './js/reminders.js', './js/ingredients.js', './js/pricebook.js',
  './js/screens/home.js', './js/screens/events.js', './js/screens/meal.js', './js/screens/shop.js', './js/screens/gifts.js', './js/screens/more.js',
  './js/vendor/preact-htm.js', './js/vendor/supabase.js',
  './icons/icon-192.png', './icons/badge-96.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Network first (so updates show straight away), falling back to the cache when offline.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { body: e.data && e.data.text() }; }
  const title = data.title || 'Festive Planner';
  const jobs = [
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: data.tag || 'daily',
      renotify: true,
      data: { url: data.url || '#/home' },
    }),
  ];
  if (typeof data.count === 'number' && self.navigator.setAppBadge) jobs.push(self.navigator.setAppBadge(data.count).catch(() => {}));
  e.waitUntil(Promise.all(jobs));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '#/home';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope)) {
          c.postMessage({ type: 'open', url: hash });
          return c.focus();
        }
      }
      return self.clients.openWindow(self.registration.scope + hash);
    })
  );
});

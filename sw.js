const CACHE_NAME = 'my-hub-v10';
const APP_SHELL = ['./', './index.html', './style.css?v=10', './app.js?v=10', './manifest.json', './icon.svg'];
const EXTERNAL_SDK = [
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore-compat.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async c => {
      await c.addAll(APP_SHELL);
      await Promise.allSettled(EXTERNAL_SDK.map(u => c.add(u)));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.hostname.includes('firestore.googleapis.com') || u.hostname.includes('identitytoolkit.googleapis.com') || u.hostname.includes('securetoken.googleapis.com') || u.hostname.includes('firebaseio.com')) return;

  e.respondWith(
    fetch(e.request).then(res => {
      if (res && (res.status === 200 || res.type === 'opaque')) {
        const cp = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(e.request, cp));
      }
      return res;
    }).catch(() => caches.match(e.request).then(c => c || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
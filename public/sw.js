/* Service worker simples do Portal AMARBN (cache do app shell). */
const CACHE = 'amarbn-portal-v3';
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/manifest-radio.webmanifest',
  '/logo-amarbn.jpg',
  '/logo-nordeste.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/icon-radio-192.png',
  '/icons/icon-radio-512.png',
  '/icons/icon-radio-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Não intercepta chamadas ao Supabase nem a navegação de validação pública.
  if (url.hostname.includes('supabase.co')) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && url.origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});

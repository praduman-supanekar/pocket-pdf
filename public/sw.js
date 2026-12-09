const CACHE_NAME = 'pocketpdf-offline-v19';
const SHARE_INBOX_CACHE = 'pocketpdf-share-inbox';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== SHARE_INBOX_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Handle Android Web Share Target POST locally without any network upload
  if (request.method === 'POST' && url.searchParams.get('share-target') === '1') {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData();
          const sharedFiles = formData.getAll('pdfs');
          const inbox = await caches.open(SHARE_INBOX_CACHE);
          const manifestEntries = [];

          let idx = 0;
          for (const entry of sharedFiles) {
            if (entry && typeof entry.arrayBuffer === 'function') {
              const key = `./__shared_item_${Date.now()}_${idx}`;
              const safeName = entry.name || `shared-document-${idx + 1}.pdf`;
              const contentType = entry.type || 'application/pdf';
              const buf = await entry.arrayBuffer();
              await inbox.put(
                key,
                new Response(buf, {
                  headers: {
                    'Content-Type': contentType,
                    'X-PocketPDF-Filename': encodeURIComponent(safeName),
                  },
                })
              );
              manifestEntries.push(key);
              idx += 1;
            }
          }

          await inbox.put(
            './__shared_manifest__',
            new Response(JSON.stringify(manifestEntries), {
              headers: { 'Content-Type': 'application/json' },
            })
          );
        } catch {
          // Proceed safely to app entry even if share payload could not be parsed
        }
        return Response.redirect('./?shared=1', 303);
      })()
    );
    return;
  }

  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first for same-origin static bundles, workers (.mjs), and bundled WebAssembly (.wasm)
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});

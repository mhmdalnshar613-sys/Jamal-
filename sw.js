const shell = 'jamal-fast-shell-v3';
const media = 'jamal-fast-media-v1';
const assets = [
  'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png',
  '1-cover.jpg', '2-cover.jpg', '3-cover.jpg', '4-cover.jpg', '5-cover.jpg'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    const requests = assets.map(path => new Request(path, {cache: 'reload'}));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

function showAlbum(event) {
  // Render the saved page while checking for updates, even on a stalled connection.
  const cached = caches.match('index.html', {cacheName: shell}).catch(() => null);
  const update = fetch('index.html', {cache: 'no-cache'});
  event.waitUntil(update.then(async response => {
    if (response.ok && response.headers.get('Content-Type')?.includes('text/html')) {
      const copy = response.clone();
      const cache = await caches.open(shell);
      await cache.put('index.html', copy);
    }
  }).catch(() => {}));
  event.respondWith(cached.then(page => page || update));
}

async function respond(request) {
  const audio = new URL(request.url).pathname.endsWith('.mp3');
  const cached = await caches.match(request.url, {cacheName: audio ? media : shell});
  if (!cached) return fetch(request);

  // Mobile players request small byte ranges when starting or seeking.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range'));
  if (!audio || !range) return cached;
  const data = await cached.blob();
  const start = Number(range[1]);
  const end = range[2] ? Math.min(Number(range[2]), data.size - 1) : data.size - 1;
  if (start > end) {
    return new Response(null, {status: 416, headers: {'Content-Range': 'bytes */' + data.size}});
  }
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${data.size}`,
      'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = new URL(request.url).pathname;
  const root = new URL(self.registration.scope).pathname;
  if (request.mode === 'navigate' && (path === root || path === root + 'index.html')) {
    return showAlbum(event);
  }
  event.respondWith(respond(request).catch(() => fetch(request)));
});

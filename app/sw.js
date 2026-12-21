/* Service worker: app shell precache + cache-first media (with Range support for iOS audio). */
const VERSION = '__VERSION__';
const SHELL = 'shell-' + VERSION;
const MEDIA = 'media-v1';           // persists across versions; files are content-addressed by path
const PRECACHE = __PRECACHE__;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

async function rangeResponse(req, full) {
  const range = req.headers.get('range');
  if (!range) return full;
  const buf = await full.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = buf.byteLength;
  let start = m && m[1] ? +m[1] : 0;
  let end = m && m[2] ? +m[2] : size - 1;
  if (m && !m[1] && m[2]) { start = size - +m[2]; end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), {
    status: 206, statusText: 'Partial Content',
    headers: { 'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg',
               'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1),
               'Accept-Ranges': 'bytes' }
  });
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname;
  const isMedia = /\/(media|audio)\//.test(path) || /\/data\/artworks\//.test(path);
  if (isMedia) {
    e.respondWith((async () => {
      const c = await caches.open(MEDIA);
      const key = url.origin + url.pathname + (/\/audio\//.test(path) ? url.search : '');  // audio ?v=<hash>
      let hit = await caches.match(key);
      if (!hit) {
        try {
          const r = await fetch(key);              // full file, no Range, so it can be cached
          if (r.ok) { await c.put(key, r.clone()); hit = r; } else return r;
        } catch (err) { return new Response('offline', { status: 503 }); }
      }
      // JSON artwork data: refresh in background so content updates arrive
      if (path.includes('/data/artworks/')) fetch(key).then(r => r.ok && c.put(key, r)).catch(() => {});
      return rangeResponse(e.request, hit.clone());
    })());
    return;
  }
  // App shell & index: network-first (fresh content when online), cache fallback offline.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cl = r.clone(); caches.open(SHELL).then(c => c.put(e.request, cl)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});

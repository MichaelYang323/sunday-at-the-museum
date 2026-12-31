/* Service worker: app shell precache + cache-first media (with Range support for iOS audio). */
const VERSION = 'd8b69c9a69';
const SHELL = 'shell-' + VERSION;
const MEDIA = 'media-v1';           // persists across versions; files are content-addressed by path
const PRECACHE = ["./", "index.html", "app.js", "styles.css", "manifest.webmanifest", "data/index.json", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "data/artworks/biombo-indian-wedding.json", "data/artworks/virgin-of-guadalupe-gonzalez.json", "data/artworks/saint-ildephonsus-correa.json", "data/artworks/cabrera-casta-albina.json", "data/artworks/morlete-ruiz-castas.json", "data/artworks/alban-noble-woman.json", "data/artworks/batea-arachne-athena.json", "data/artworks/pasto-chest.json", "data/artworks/guatemala-shell-furniture.json", "data/artworks/nautilus-cup.json", "data/artworks/kiyomizudera-screen.json", "data/artworks/kakurei-waves.json", "data/artworks/great-wave.json", "data/artworks/sekka-momoyogusa.json", "data/artworks/kogyo-early-spring.json", "data/artworks/sekka-waterfall.json", "data/artworks/sekka-juban.json", "data/artworks/gursky-ocean-i.json", "data/artworks/gursky-ocean-iv.json", "data/artworks/grinding-woman.json", "data/artworks/bes-figurine.json", "data/artworks/opening-of-mouth.json", "data/artworks/yellow-coffin.json", "data/artworks/heart-scarab.json", "data/artworks/hekaemsaef-shabti.json", "data/artworks/fayum-portrait.json", "data/artworks/halsey-untitled.json", "data/artworks/la-tour-magdalen.json", "data/artworks/st-lucy-triptych.json", "data/artworks/reliquary-bust.json", "data/artworks/virgin-on-the-moon.json", "data/artworks/goa-ivory-madonna.json", "data/artworks/fontana-holy-family.json", "data/artworks/shiva-somaskanda.json", "data/artworks/robbia-gabriel.json", "data/artworks/knight-effigy.json", "data/artworks/lion-aquamanile.json", "data/artworks/buonafede-nativity.json", "data/artworks/kelmscott-chaucer.json", "data/artworks/mackmurdo-chair.json", "data/artworks/sullivan-elevator.json", "data/artworks/mackintosh-poster.json", "data/artworks/blacker-armchair.json", "data/artworks/kandinsky-mirror.json", "data/artworks/loos-clock.json", "data/artworks/hoffmann-tea-set.json", "data/artworks/gwan-mother-child.json", "data/artworks/komo-boli.json", "data/artworks/owo-elesin.json", "data/artworks/opon-ifa.json", "data/artworks/kongo-scepter.json", "data/artworks/luba-kibango.json", "data/artworks/kifwebe-kalebwe.json", "data/artworks/fading-scroll.json", "data/artworks/kawiil-eccentric-flint.json", "data/artworks/ancestors-stone.json", "data/artworks/olmec-transformation-figure.json", "data/artworks/huastec-ballplayer.json", "data/artworks/akan-suutz-vase.json", "data/artworks/nicoya-metate.json", "media/15/biombo-indian-wedding/1-thumb.jpg", "media/15/virgin-of-guadalupe-gonzalez/1-thumb.jpg", "media/15/saint-ildephonsus-correa/1-thumb.jpg", "media/15/cabrera-casta-albina/1-thumb.jpg", "media/15/morlete-ruiz-castas/1-thumb.jpg", "media/15/alban-noble-woman/1-thumb.jpg", "media/15/batea-arachne-athena/1-thumb.jpg", "media/15/pasto-chest/1-thumb.jpg", "media/15/guatemala-shell-furniture/1-thumb.jpg", "media/15/nautilus-cup/1-thumb.jpg", "media/17/kiyomizudera-screen/1-thumb.jpg", "media/17/kakurei-waves/1-thumb.jpg", "media/17/great-wave/1-thumb.jpg", "media/17/sekka-momoyogusa/1-thumb.jpg", "media/17/kogyo-early-spring/1-thumb.jpg", "media/17/sekka-waterfall/1-thumb.jpg", "media/17/sekka-juban/1-thumb.jpg", "media/43/grinding-woman/1-thumb.jpg", "media/43/bes-figurine/1-thumb.jpg", "media/43/opening-of-mouth/1-thumb.jpg", "media/43/yellow-coffin/1-thumb.jpg", "media/43/heart-scarab/1-thumb.jpg", "media/43/hekaemsaef-shabti/1-thumb.jpg", "media/43/fayum-portrait/1-thumb.jpg", "media/57/la-tour-magdalen/1-thumb.jpg", "media/57/st-lucy-triptych/1-thumb.jpg", "media/57/reliquary-bust/1-thumb.jpg", "media/57/virgin-on-the-moon/1-thumb.jpg", "media/57/goa-ivory-madonna/1-thumb.jpg", "media/58/robbia-gabriel/1-thumb.jpg", "media/58/knight-effigy/1-thumb.jpg", "media/58/lion-aquamanile/1-thumb.jpg", "media/58/buonafede-nativity/1-thumb.jpg", "media/61/kelmscott-chaucer/1-thumb.jpg", "media/61/mackmurdo-chair/1-thumb.jpg", "media/61/sullivan-elevator/1-thumb.jpg", "media/61/mackintosh-poster/1-thumb.jpg", "media/61/blacker-armchair/1-thumb.jpg", "media/61/kandinsky-mirror/1-thumb.jpg", "media/61/loos-clock/1-thumb.jpg", "media/61/hoffmann-tea-set/1-thumb.jpg", "media/74/gwan-mother-child/1-thumb.jpg", "media/74/komo-boli/1-thumb.jpg", "media/74/opon-ifa/1-thumb.jpg", "media/74/kongo-scepter/1-thumb.jpg", "media/74/luba-kibango/2-thumb.jpg", "media/78/kawiil-eccentric-flint/1-thumb.jpg", "media/78/ancestors-stone/1-thumb.jpg", "media/78/olmec-transformation-figure/1-thumb.jpg", "media/78/huastec-ballplayer/1-thumb.jpg", "media/78/akan-suutz-vase/1-thumb.jpg", "media/78/nicoya-metate/1-thumb.jpg"];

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

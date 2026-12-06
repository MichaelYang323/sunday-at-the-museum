/* Sunday at the Museum: a small, dependency-free single-page app.
   Routes: #/  #/g/<n>  #/a/<slug>  #/search  #/saved */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const view = $('#view');
  const audio = $('#audio');
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let INDEX = null;
  const cache = {};
  let current = null; // artwork currently loaded in the player

  async function getJSON(url) {
    if (cache[url]) return cache[url];
    const r = await fetch(url);
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return (cache[url] = await r.json());
  }
  const index = async () => INDEX || (INDEX = await getJSON('data/index.json'));
  const allArtworks = () => INDEX.galleries.flatMap(g => g.artworks.map(a => ({ ...a, gallery: g.number })));
  const visited = () => store.get('visited', {});
  const bookmarks = () => store.get('bookmarks', []);

  function tile(a) {
    const seen = visited()[a.slug] ? ' visited' : '';
    return `<a class="tile" href="#/a/${a.slug}"><div class="ph">${a.thumb ? `<img loading="lazy" src="${a.thumb}" alt="">` : ''}</div>
      <div class="t${seen}">${esc(a.title)}</div><div class="m">${esc(a.maker || '')}${a.date ? ' · ' + esc(a.date) : ''}
      ${a.confidence === 'lightly sourced' ? ' <span class="badge">lightly sourced</span>' : ''}</div></a>`;
  }

  async function home() {
    const d = await index();
    view.innerHTML = `<p class="kicker">LACMA · David Geffen Galleries</p><h1>Galleries</h1>
      <ul class="list">${d.galleries.map(g => `<li><a href="#/g/${g.number}"><span class="num">${esc(g.number)}</span>
        <span><span>${esc(g.name)}</span><br><span class="sub">${g.artworks.length} guided works${g.also.length ? ` · ${g.also.length} more on view` : ''}</span></span></a></li>`).join('')}</ul>
      <p class="note">Content generated ${esc(d.generated)}. Locations checked against collections.lacma.org on the dates shown on each work.</p>`;
  }

  async function gallery(n) {
    const d = await index();
    const g = d.galleries.find(x => x.number === n);
    if (!g) return notFound();
    view.innerHTML = `<p class="kicker">Gallery ${esc(g.number)} · ${esc(g.building)}</p><h1>${esc(g.name)}</h1>
      ${g.intro ? `<p>${esc(g.intro)}</p>` : ''}
      <div class="actions"><button class="btn" id="dl">Save gallery for offline</button></div><p class="note" id="dlnote"></p>
      <div class="grid">${g.artworks.map(tile).join('')}</div>
      ${g.also.length ? `<h2>Also on view in this gallery</h2><ul class="also">${g.also.map(o =>
        `<li>${esc(o.title)}${o.maker ? ', ' + esc(o.maker) : ''}${o.date ? ', ' + esc(o.date) : ''} · <a href="${esc(o.url)}" rel="noopener">LACMA</a></li>`).join('')}</ul>` : ''}
      ${g.nearby?.length ? `<h2>Nearby galleries</h2><ul class="also">${g.nearby.map(x =>
        `<li><strong>Gallery ${esc(x.number)}, ${esc(x.name)}</strong> (${x.objects.length} objects on view): ${x.objects.slice(0, 6).map(o => `<a href="${esc(o.url)}" rel="noopener">${esc(o.title)}</a>`).join('; ')}${x.objects.length > 6 ? '…' : ''}</li>`).join('')}</ul>` : ''}`;
    $('#dl').onclick = () => saveOffline(g);
  }

  async function saveOffline(g) {
    const note = $('#dlnote');
    if (!('caches' in window)) { note.textContent = 'Offline saving is not available in this browser view.'; return; }
    const urls = [];
    for (const a of g.artworks) {
      const art = await getJSON(`data/artworks/${a.slug}.json`);
      urls.push(`data/artworks/${a.slug}.json`, art.audio?.src, ...art.images.map(i => i.src)) ;
    }
    const list = urls.filter(Boolean);
    let done = 0;
    const c = await caches.open('media-v1');
    for (const u of list) {
      try { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); } } catch {}
      note.textContent = `Saving… ${++done} / ${list.length}`;
    }
    note.textContent = `Saved ${done} files. This gallery now works without a connection.`;
  }

  function fmt(t) { t = Math.max(0, t | 0); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; }

  async function artwork(slug) {
    const d = await index();
    let art;
    try { art = await getJSON(`data/artworks/${slug}.json`); } catch { return notFound(); }
    const v = visited(); v[slug] = new Date().toISOString(); store.set('visited', v);
    const bm = bookmarks().includes(slug);
    const L = art.lacma;
    const imgFor = p => art.images.find(i => i.id === (art.narration[p]?.image)) || art.images[0];
    const first = imgFor(0);
    view.innerHTML = `
      <p class="kicker">Gallery ${esc(art.gallery)}${art.confidence === 'lightly sourced' ? ' · <span class="badge">lightly sourced</span>' : ''}</p>
      <h1>${esc(art.title)}</h1>
      <p class="sub">${esc(L.artist || '')}${L.date ? ' · ' + esc(L.date) : ''}</p>
      <figure class="hero"><img id="hero" src="${esc(first?.src || '')}" alt="${esc(first?.caption || '')}">
        <figcaption class="cap" id="cap"></figcaption></figure>
      <div class="actions">
        <button class="btn primary" id="listen">▶ Listen${art.audio?.duration ? ' · ' + fmt(art.audio.duration) : ''}</button>
        <button class="btn" id="bm">${bm ? '★ Bookmarked' : '☆ Bookmark'}</button>
      </div>
      <h2>Narration</h2>
      <div class="transcript">${art.narration.map((p, i) => `<p data-i="${i}">${esc(p.text)}</p>`).join('')}</div>
      ${art.look_for?.length ? `<h2>Look closely</h2><ul class="look">${art.look_for.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h2>Object</h2>
      <dl class="facts">
        ${[['Maker', L.artist], ['Date', L.date], ['Place', L.place_made], ['Medium', L.medium], ['Size', L.dimensions],
           ['Accession', L.accession_number], ['Credit', L.credit_line], ['Location', `${L.on_view_gallery} (verified ${L.location_verified})`]]
          .filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}
        <dt>Record</dt><dd><a href="${esc(L.collection_url)}" rel="noopener">collections.lacma.org</a></dd>
      </dl>
      ${art.related_in_room?.length ? `<h2>Related in this room</h2><div class="grid">${art.related_in_room.map(r => {
          const a = allArtworks().find(x => x.slug === r.slug);
          return a ? tile(a) : `<div class="tile"><div class="t">${esc(r.title)}</div><div class="m">${esc(r.why || '')}</div></div>`;
        }).join('')}</div>${art.related_in_room.map(r => r.why ? `<p class="note"><em>${esc(r.title)}</em>: ${esc(r.why)}</p>` : '').join('')}` : ''}
      ${art.nearby?.length ? `<h2>Nearby galleries</h2><ul class="also">${art.nearby.map(n =>
          `<li><strong>Gallery ${esc(n.gallery)}</strong>: <a href="${esc(n.url)}" rel="noopener">${esc(n.title)}</a>${n.why ? ' (' + esc(n.why) + ')' : ''}</li>`).join('')}</ul>` : ''}
      ${art.videos?.length ? `<h2>Watch</h2><ul class="also video">${art.videos.map(x =>
          `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a> <span class="note">(${esc(x.provider)}${x.duration ? ', ' + esc(x.duration) : ''})</span></li>`).join('')}</ul>` : ''}
      <h2>Images</h2><ul class="imgs">${art.images.map((i, k) =>
          `<li><button class="thumb" data-k="${k}" aria-label="Show image"><img loading="lazy" src="${esc(i.thumb)}" alt=""></button>
           <span>${esc(i.caption)}. ${esc(i.attribution)}. <a href="${esc(i.source_url)}" rel="noopener">${esc(i.license)}</a></span></li>`).join('')}</ul>
      <h2>Sources</h2><ul class="sources">${art.sources.map(s =>
          `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a> <span>(fetched ${esc(s.fetched)})</span></li>`).join('')}</ul>
      <p class="note">Narration written and fact-checked automatically against the sources above (${esc(art.confidence)}). Voice: synthetic.</p>`;

    const hero = $('#hero'), cap = $('#cap');
    const showImage = (img) => {
      if (!img) return;
      if (hero.getAttribute('src') !== img.src) { hero.style.opacity = 0; setTimeout(() => { hero.src = img.src; hero.alt = img.caption; hero.style.opacity = 1; }, 200); }
      cap.innerHTML = `${esc(img.caption)} · <a href="${esc(img.source_url)}" rel="noopener">${esc(img.license)}</a>`;
    };
    showImage(first);
    view.querySelectorAll('.thumb').forEach(b => b.onclick = () => { showImage(art.images[+b.dataset.k]); hero.scrollIntoView({ behavior: 'smooth' }); });
    const paras = [...view.querySelectorAll('.transcript p')];
    let lastP = -1;
    const highlight = (i) => {
      if (i === lastP) return; lastP = i;
      paras.forEach((p, j) => p.classList.toggle('on', j === i));
      showImage(imgFor(i));
    };
    const starts = art.audio?.paragraph_starts || [];
    const paraAt = t => { let i = 0; starts.forEach((s, j) => { if (t >= s) i = j; }); return i; };
    view._onTime = () => { if (current === slug) highlight(paraAt(audio.currentTime)); };
    paras.forEach((p, i) => p.onclick = () => {
      if (current !== slug) loadAudio(art, slug);
      audio.currentTime = (starts[i] || 0) + 0.01; audio.play(); highlight(i);
    });
    $('#listen').onclick = () => { if (current !== slug) loadAudio(art, slug); audio.play(); };
    $('#bm').onclick = (e) => {
      let b = bookmarks();
      b = b.includes(slug) ? b.filter(x => x !== slug) : [...b, slug];
      store.set('bookmarks', b);
      e.target.textContent = b.includes(slug) ? '★ Bookmarked' : '☆ Bookmark';
    };
    if (current === slug) highlight(paraAt(audio.currentTime));
  }

  function loadAudio(art, slug) {
    if (!art.audio?.src) return;
    current = slug;
    audio.src = art.audio.src;
    audio.playbackRate = store.get('rate', 1);
    $('#player').hidden = false;
    $('#p-title').textContent = art.title;
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: art.title, artist: art.lacma.artist || '', album: 'Gallery ' + art.gallery,
        artwork: art.images[0] ? [{ src: art.images[0].src, sizes: '512x512', type: 'image/jpeg' }] : [] });
      navigator.mediaSession.setActionHandler('seekbackward', () => audio.currentTime -= 15);
      navigator.mediaSession.setActionHandler('seekforward', () => audio.currentTime += 15);
      navigator.mediaSession.setActionHandler('play', () => audio.play());
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    }
  }

  // Player controls
  const RATES = [0.85, 1, 1.15, 1.3, 1.5];
  $('#p-play').onclick = () => audio.paused ? audio.play() : audio.pause();
  $('#p-back').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 15); };
  $('#p-rate').onclick = () => {
    const r = RATES[(RATES.indexOf(audio.playbackRate) + 1) % RATES.length] || 1;
    audio.playbackRate = r; store.set('rate', r); $('#p-rate').textContent = r + '×';
  };
  $('#p-rate').textContent = store.get('rate', 1) + '×';
  const seek = $('#p-seek');
  seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value / 100 * audio.duration; };
  audio.addEventListener('play', () => $('#p-play').textContent = '❚❚');
  audio.addEventListener('pause', () => $('#p-play').textContent = '▶');
  audio.addEventListener('timeupdate', () => {
    if (audio.duration) seek.value = audio.currentTime / audio.duration * 100;
    $('#p-time').textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration || 0)}`;
    view._onTime?.();
  });

  async function search() {
    await index();
    const q0 = sessionStorage.getItem('q') || '';
    view.innerHTML = `<h1>Search</h1><input class="search" id="q" type="search" placeholder="Title or maker" value="${esc(q0)}" autocomplete="off"><div id="res"></div>`;
    const run = () => {
      const q = $('#q').value.trim().toLowerCase(); sessionStorage.setItem('q', q);
      if (!q) { $('#res').innerHTML = ''; return; }
      const hit = o => [o.title, o.maker].join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        .includes(q.normalize('NFD').replace(/[̀-ͯ]/g, ''));
      const guided = allArtworks().filter(hit);
      const also = INDEX.galleries.flatMap(g => g.also.map(o => ({ ...o, gallery: g.number }))).filter(hit);
      $('#res').innerHTML = `${guided.length ? `<h2>Guided works</h2><div class="grid">${guided.map(tile).join('')}</div>` : ''}
        ${also.length ? `<h2>Other works on view</h2><ul class="also">${also.map(o => `<li>${esc(o.title)}${o.maker ? ', ' + esc(o.maker) : ''} · Gallery ${esc(o.gallery)} · <a href="${esc(o.url)}">LACMA</a></li>`).join('')}</ul>` : ''}
        ${!guided.length && !also.length ? '<p class="note">No matches.</p>' : ''}`;
    };
    $('#q').oninput = run; run(); $('#q').focus();
  }

  async function saved() {
    await index();
    const all = allArtworks();
    const b = bookmarks().map(s => all.find(a => a.slug === s)).filter(Boolean);
    const v = Object.entries(visited()).sort((a, b) => b[1].localeCompare(a[1])).map(([s, t]) => ({ a: all.find(x => x.slug === s), t })).filter(x => x.a);
    view.innerHTML = `<h1>Bookmarks</h1>${b.length ? `<div class="grid">${b.map(tile).join('')}</div>` : '<p class="note">Nothing bookmarked yet.</p>'}
      <h2>History</h2>${v.length ? `<ul class="also">${v.map(x => `<li><a href="#/a/${x.a.slug}">${esc(x.a.title)}</a> <span class="note">${new Date(x.t).toLocaleDateString()}</span></li>`).join('')}</ul>
      <button class="btn" id="clr">Clear history</button>` : '<p class="note">No visits yet.</p>'}`;
    $('#clr')?.addEventListener('click', () => { store.set('visited', {}); saved(); });
  }

  function notFound() { view.innerHTML = '<h1>Not found</h1><p><a href="#/">Back to galleries</a></p>'; }

  async function route() {
    view._onTime = null;
    const h = location.hash.replace(/^#\/?/, '').split('/');
    try {
      if (!h[0]) await home();
      else if (h[0] === 'g') await gallery(decodeURIComponent(h[1]));
      else if (h[0] === 'a') await artwork(decodeURIComponent(h[1]));
      else if (h[0] === 'search') await search();
      else if (h[0] === 'saved') await saved();
      else notFound();
    } catch (e) { view.innerHTML = `<h1>Couldn’t load</h1><p class="note">${esc(e.message)}. If you’re offline, open this page once while online.</p>`; }
    window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

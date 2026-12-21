/* Sunday at the Museum: a small, dependency-free single-page app.
   Routes: #/  #/g/<n>  #/a/<slug>  #/search  #/saved  #/ask[/a/<slug>|/g/<n>] */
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
      <div class="t${seen}">${a.dont_miss ? '<span class="star" title="Don’t miss">★</span> ' : ''}${esc(a.title)}</div><div class="m">${esc(a.maker || '')}${a.date ? ' · ' + esc(a.date) : ''}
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
      ${openingHtml(g)}
      <div class="actions"><button class="btn" id="dl">Save gallery for offline</button><a class="btn linkbtn" href="#/ask/g/${esc(g.number)}">Ask about this room</a></div><p class="note" id="dlnote"></p>
      <div class="grid">${g.artworks.map(tile).join('')}</div>
      ${g.also.length ? `<h2>Also on view in this gallery</h2><ul class="also">${g.also.map(o =>
        `<li>${esc(o.title)}${o.maker ? ', ' + esc(o.maker) : ''}${o.date ? ', ' + esc(o.date) : ''} · <a href="${esc(o.url)}" rel="noopener">LACMA</a></li>`).join('')}</ul>` : ''}
      ${g.nearby?.length ? `<h2>Nearby galleries</h2><ul class="also">${g.nearby.map(x =>
        `<li><strong>Gallery ${esc(x.number)}, ${esc(x.name)}</strong> (${x.objects.length} objects on view): ${x.objects.slice(0, 6).map(o => `<a href="${esc(o.url)}" rel="noopener">${esc(o.title)}</a>`).join('; ')}${x.objects.length > 6 ? '…' : ''}</li>`).join('')}</ul>` : ''}`;
    $('#dl').onclick = () => saveOffline(g);
    wireOpening(g);
  }

  // ---- Gallery opening: the framing passage and a period text ("In their own words"), each playable ----
  const galleryArt = g => ({ title: g.name, gallery: g.number, images: [], lacma: { artist: '' },
    tracks: (g.opening && g.opening.tracks) || [], period_text: g.opening && g.opening.period_text, intro: g.intro });
  const ATTR = { attributed: 'Attributed', legendary: 'Legend, not a historical record' };
  function ptHead(pt) {
    return `<p class="ptsrc"><strong>${esc(pt.title)}</strong>${pt.author ? ', ' + esc(pt.author) : ''}${pt.date ? ', ' + esc(pt.date) : ''}${ATTR[pt.attribution] ? ` <span class="badge">${esc(ATTR[pt.attribution])}</span>` : ''}</p>
      ${pt.intro ? `<p class="ptintro">${esc(pt.intro)}</p>` : (pt.why ? `<p class="note">${esc(pt.why)}</p>` : '')}`;
  }
  function ptFoot(pt) {
    return `<p class="lic">${pt.translator ? 'Translated by ' + esc(pt.translator) + (pt.published ? ' (' + esc(pt.published) + ')' : '') + '. ' : (pt.published ? 'Published ' + esc(pt.published) + '. ' : '')}<a href="${esc(pt.source_url)}" rel="noopener">${esc(pt.source_title || 'Source')}</a> · ${pt.license_url ? `<a href="${esc(pt.license_url)}" rel="noopener">${esc(pt.license)}</a>` : esc(pt.license)}</p>`;
  }
  function openingHtml(g) {
    const art = galleryArt(g), tr = id => art.tracks.find(t => t.id === id);
    const chip = (id, label) => tr(id) ? `<button class="chip" data-gplay="${id}" aria-label="Play ${label}">▶ ${fmt(tr(id).duration)}</button>` : '';
    const pt = art.period_text;
    return `${g.intro ? `${tr('intro') ? `<h2 class="modhead"><span>Gallery opening</span>${chip('intro', 'gallery opening')}</h2>` : ''}<div class="transcript" data-track="intro"><p class="para" data-i="0">${esc(g.intro)}</p></div>` : ''}
      ${pt ? `<h2 class="modhead"><span>In their own words</span>${chip('text', 'In their own words')}</h2>${ptHead(pt)}${transcript(art, 'text')}${ptFoot(pt)}` : ''}`;
  }
  function wireOpening(g) {
    const art = galleryArt(g), slug = 'gallery-' + g.number;
    if (!art.tracks.length) return;
    const play = (id, at) => { const k = art.tracks.findIndex(t => t.id === id); if (k >= 0) playTrack(art, slug, k, at || 0, false); };
    view.querySelectorAll('[data-gplay]').forEach(b => b.onclick = () => play(b.dataset.gplay));
    view.querySelectorAll('.transcript').forEach(box => box.querySelectorAll('[data-i]').forEach(p => p.onclick = () => {
      const t = art.tracks.find(x => x.id === box.dataset.track);
      if (t) play(t.id, ((t.paragraph_starts || [])[+p.dataset.i] || 0) + 0.01);
    }));
    let last = '';
    view._onTime = () => {
      if (player.slug !== slug) return;
      const tr = player.tracks[player.idx];
      if (!tr || !(tr.paragraph_starts || []).length) return;
      let i = 0; tr.paragraph_starts.forEach((s, j) => { if (audio.currentTime >= s) i = j; });
      if (last === tr.id + ':' + i) return; last = tr.id + ':' + i;
      view.querySelectorAll('.transcript .para').forEach(p => p.classList.remove('on'));
      const el = view.querySelector(`.transcript[data-track="${tr.id}"] [data-i="${i}"]`);
      if (el) el.classList.add('on');
    };
    if (player.slug === slug) view._onTime();
  }

  async function saveOffline(g) {
    const note = $('#dlnote');
    if (!('caches' in window)) { note.textContent = 'Offline saving is not available in this browser view.'; return; }
    const urls = ((g.opening && g.opening.tracks) || []).map(trackUrl);
    for (const a of g.artworks) {
      const art = await getJSON(`data/artworks/${a.slug}.json`);
      urls.push(`data/artworks/${a.slug}.json`, ...tracksOf(art).map(trackUrl), ...art.images.map(i => i.src), ...art.images.map(i => i.thumb));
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

  const KIND = { eye: 'Connoisseur’s eye', fact: 'Documented', interpretation: 'Scholarship', analysis: 'Original analysis' };
  const notes = () => store.get('notes', {});

  // ---- Relay: send notes, visits and bookmarks to the private journal repo (see relay/README.md).
  // The relay address and passphrase are typed once on the phone and live only in localStorage.
  const relay = () => store.get('relay', null);
  let syncTmr = null, syncing = false;
  function setSyncText(t) { const el = $('#notesaved'); if (el && t) el.textContent = t; }
  function markDirty(delay) {
    store.set('syncDirty', true);
    if (!relay()) return;
    clearTimeout(syncTmr);
    syncTmr = setTimeout(syncNow, delay == null ? 4000 : delay);
  }
  async function syncNow(opts) {
    opts = opts || {};
    const r = relay();
    if (!r || syncing) return { ok: false, error: r ? 'busy' : 'not set up' };
    if (!opts.force && !store.get('syncDirty', false)) return { ok: true, changed: false };
    syncing = true;
    try {
      await index();
      const res = await fetch(r.url.replace(/\/+$/, '') + '/v1/notes', {
        method: 'POST', keepalive: !!opts.keepalive,
        headers: { 'Authorization': 'Bearer ' + r.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(exportData())
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || ('relay ' + res.status));
      store.set('syncDirty', false); store.set('lastSync', new Date().toISOString());
      setSyncText('Saved and synced to your journal.');
      return { ok: true, changed: j.changed };
    } catch (e) {
      store.set('syncError', String(e.message || e));
      setSyncText('Saved on this phone. It will sync to your journal when online.');
      return { ok: false, error: String(e.message || e) };
    } finally { syncing = false; }
  }
  addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && store.get('syncDirty', false)) { clearTimeout(syncTmr); syncNow({ keepalive: true }); }
  });

  // Track list for an artwork: Prelude → In their own words → Curators' note → Narration → Reflection → Listening
  // (v1 data: narration only)
  function tracksOf(art) {
    const t = (art.tracks && art.tracks.length) ? art.tracks.slice() :
      (art.audio ? [Object.assign({ id: 'narration', label: 'Narration', cues: [] }, art.audio)] : []);
    if (art.listening) t.push({ id: 'listening', label: 'Listening', src: art.listening.src, duration: art.listening.duration, paragraph_starts: [], cues: [] });
    return t;
  }
  const FIELD = { note: 'curator_note', text: 'period_text', intro: 'intro' };
  const parasOf = (art, id) => id === 'narration' ? art.narration : id === 'intro' ? [{ text: art.intro || '' }] : ((art[FIELD[id] || id] && art[FIELD[id] || id].paragraphs) || []);

  function transcript(art, id) {
    return `<div class="transcript" data-track="${id}">${parasOf(art, id).map((p, i) =>
      `${p.look ? `<p class="lookline" data-i="${i}">Look: ${esc(p.look.label)}</p>` : ''}` +
      `<p class="para" data-i="${i}">${p.kind ? `<span class="kind">${esc(KIND[p.kind] || p.kind)}</span>` : ''}${esc(p.text)}${p.cite ? ` <a class="cite" href="${esc(p.cite)}" rel="noopener">source</a>` : ''}</p>`).join('')}</div>`;
  }

  function noteMeta(n) {
    const by = [n.author, n.year].filter(Boolean).join(', ');
    return `${by ? `<p class="note">— ${esc(by)}</p>` : ''}${(n.further_reading || []).length ? `<p class="note">Further reading: ${n.further_reading.map(esc).join(' ')}</p>` : ''}`;
  }

  async function artwork(slug) {
    const d = await index();
    let art;
    try { art = await getJSON(`data/artworks/${slug}.json`); } catch { return notFound(); }
    const v = visited(); v[slug] = new Date().toISOString(); store.set('visited', v); markDirty(30000);
    const bm = bookmarks().includes(slug);
    const L = art.lacma;
    const gEntry = (d.galleries.find(x => x.number === String(art.gallery)) || { artworks: [] }).artworks.find(x => x.slug === slug);
    const dm = gEntry && gEntry.dont_miss;
    const tracks = tracksOf(art);
    const total = tracks.reduce((s, t) => s + (t.duration || 0), 0);
    const byId = id => art.images.find(i => i.id === id);
    const first = art.images[0];
    const head = (id, title, sub) => {
      const t = tracks.find(x => x.id === id);
      return `<h2 class="modhead" id="m-${id}"><span>${title}</span>${t ? `<button class="chip" data-play="${id}" aria-label="Play ${title}">▶ ${fmt(t.duration)}</button>` : ''}</h2>${sub ? `<p class="note">${sub}</p>` : ''}`;
    };
    const myNote = (notes()[slug] || {}).text || '';
    view.innerHTML = `
      <p class="kicker">Gallery ${esc(art.gallery)}${art.confidence === 'lightly sourced' ? ' · <span class="badge">lightly sourced</span>' : ''}</p>
      <h1>${esc(art.title)}</h1>
      <p class="sub">${esc(L.artist || '')}${L.date ? ' · ' + esc(L.date) : ''}</p>
      ${dm ? `<p class="dontmiss"><strong>★ Don’t miss.</strong> ${esc(dm)}</p>` : ''}
      ${first ? '' : `<p class="noimg">No openly licensed image of this work, so look at it in the gallery, or <a href="${esc(L.collection_url || '')}" rel="noopener">see it on LACMA’s site</a>.</p>`}
      <figure class="hero"${first ? '' : ' hidden'}><img id="hero" src="${esc(first ? first.src : '')}" alt="${esc(first ? first.caption : '')}">
        <figcaption class="cap" id="cap"></figcaption></figure>
      <div class="actions">
        <button class="btn primary" id="listen">▶ Play all${total ? ' · ' + fmt(total) : ''}</button>
        <button class="btn" id="bm">${bm ? '★ Bookmarked' : '☆ Bookmark'}</button>
        <a class="btn linkbtn" href="#/ask/a/${esc(slug)}">Ask about this</a>
      </div>
      ${tracks.length > 1 ? `<nav class="modnav">${tracks.map(t => `<a href="#m-${t.id}" data-jump="${t.id}">${esc(t.label)}</a>`).join(' · ')}${art.images.length ? ' · <a href="#m-more" data-jump="more">See more</a>' : ''}</nav>` : ''}
      ${art.prelude ? head('prelude', 'Step back in time', 'An imaginative reconstruction of the object’s original world, built from the sources below. The details are typical of the time, not a record of any one person.') + transcript(art, 'prelude') : ''}
      ${art.period_text ? head('text', 'In their own words', 'A text from the period, read in a second voice.') + ptHead(art.period_text) + transcript(art, 'text') + ptFoot(art.period_text) : ''}
      ${art.curator_note ? head('note', 'Curators’ note', `Written by LACMA’s curators, unchanged. <a href="${esc(art.curator_note.url || L.collection_url || '')}" rel="noopener">View on LACMA</a>`) + transcript(art, 'note') + noteMeta(art.curator_note) : ''}
      ${art.curator_note ? head('narration', 'Beyond the note', 'What other sources add, and where to look.') : head('narration', 'Narration')}${transcript(art, 'narration')}
      ${art.reflection ? head('reflection', 'Reflection', 'Labels mark what is documented, what scholars argue, and what is this guide’s own analysis.') + transcript(art, 'reflection') : ''}
      <h2 id="m-more">See more</h2>
      <ul class="more">${art.images.map((i, k) => `<li><button class="thumb" data-k="${k}" aria-label="Show ${esc(i.short || i.caption)}"><img loading="lazy" src="${esc(i.thumb)}" alt=""></button>
          <div><strong>${esc(i.short || i.caption)}</strong>${i.why ? `<br>${esc(i.why)}` : ''}
          <div class="lic">${esc(i.caption)}. ${esc(i.attribution)}. <a href="${esc(i.source_url)}" rel="noopener">${esc(i.license)}</a></div></div></li>`).join('')}
        ${(art.videos || []).map(x => `<li><span class="vid" aria-hidden="true">▶</span><div><strong><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a></strong> <span class="lic">(video, ${esc(x.provider || 'link')}${x.duration ? ', ' + esc(x.duration) : ''})</span>${x.why ? `<br>${esc(x.why)}` : ''}</div></li>`).join('')}</ul>
      ${art.listening ? `${head('listening', 'Listening')}<p><strong>${esc(art.listening.title)}</strong>${art.listening.excerpt ? ' (excerpt)' : ''}</p><p>${esc(art.listening.why)}</p>
        <p class="lic">${esc(art.listening.attribution)}${art.listening.recorded ? ', recorded ' + esc(art.listening.recorded) : ''}. <a href="${esc(art.listening.source_url)}" rel="noopener">${esc(art.listening.license)}</a></p>` : ''}
      <h2>My notes</h2>
      <textarea id="note" class="notebox" rows="4" placeholder="Type or dictate what you notice…">${esc(myNote)}</textarea>
      <p class="note" id="notesaved">${relay() ? (store.get('syncDirty', false) ? 'Saved on this phone. It will sync to your journal.' : 'Notes sync to your journal.') : (myNote ? 'Saved on this phone.' : 'Notes stay on this phone. Export them from ☆, or set up sync there.')}</p>
      ${art.look_for && art.look_for.length ? `<h2>Look closely</h2><ul class="look">${art.look_for.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <h2>Object</h2>
      <dl class="facts">
        ${[['Maker', L.artist], ['Date', L.date], ['Place', L.place_made], ['Medium', L.medium], ['Size', L.dimensions],
           ['Accession', L.accession_number], ['Credit', L.credit_line], ['Location', `${L.on_view_gallery} (verified ${L.location_verified})`]]
          .filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}
        <dt>Record</dt><dd><a href="${esc(L.collection_url)}" rel="noopener">collections.lacma.org</a></dd>
      </dl>
      ${art.related_in_room && art.related_in_room.length ? `<h2>Related in this room</h2><div class="grid">${art.related_in_room.map(r => {
          const a = allArtworks().find(x => x.slug === r.slug);
          return a ? tile(a) : `<div class="tile"><div class="t">${esc(r.title)}</div><div class="m">${esc(r.why || '')}</div></div>`;
        }).join('')}</div>${art.related_in_room.map(r => r.why ? `<p class="note"><em>${esc(r.title)}</em>: ${esc(r.why)}</p>` : '').join('')}` : ''}
      ${art.nearby && art.nearby.length ? `<h2>Nearby galleries</h2><ul class="also">${art.nearby.map(n =>
          `<li><strong>Gallery ${esc(n.gallery)}</strong>: <a href="${esc(n.url)}" rel="noopener">${esc(n.title)}</a>${n.why ? ' (' + esc(n.why) + ')' : ''}</li>`).join('')}</ul>` : ''}
      <h2>Sources</h2><ul class="sources">${art.sources.map(s =>
          `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a> <span>(fetched ${esc(s.fetched)})</span></li>`).join('')}</ul>
      <p class="note">Written and fact-checked automatically against the sources above (${esc(art.confidence)}). Voice: synthetic.</p>`;

    const hero = $('#hero'), cap = $('#cap');
    const showImage = (img) => {
      if (!img) return;
      if (hero.getAttribute('src') !== img.src) { hero.style.opacity = 0; setTimeout(() => { hero.src = img.src; hero.alt = img.caption; hero.style.opacity = 1; }, 200); }
      cap.innerHTML = `${esc(img.caption)} · <a href="${esc(img.source_url)}" rel="noopener">${esc(img.license)}</a>`;
    };
    showImage(first);
    view.querySelectorAll('.thumb').forEach(b => b.onclick = () => { showImage(art.images[+b.dataset.k]); hero.scrollIntoView({ behavior: 'smooth' }); });
    view.querySelectorAll('[data-jump]').forEach(a => a.onclick = (e) => { e.preventDefault(); const el = $('#m-' + a.dataset.jump); if (el) el.scrollIntoView({ behavior: 'smooth' }); });

    // which image is current for track id at paragraph i (carry forward within the track)
    const imageAt = (id, i) => {
      const ps = parasOf(art, id);
      for (let k = i; k >= 0; k--) if (ps[k] && ps[k].image) return byId(ps[k].image);
      return id === 'narration' || id === 'note' ? first : null;
    };
    let last = '';
    const highlight = (id, i) => {
      const key = id + ':' + i;
      if (key === last) return; last = key;
      view.querySelectorAll('.transcript .para, .transcript .lookline').forEach(p => p.classList.remove('on'));
      const box = view.querySelector(`.transcript[data-track="${id}"]`);
      if (box) box.querySelectorAll(`[data-i="${i}"]`).forEach(p => p.classList.add('on'));
      const img = imageAt(id, i);
      if (img) showImage(img);
    };
    const paraAt = (t, starts) => { let i = 0; (starts || []).forEach((s, j) => { if (t >= s) i = j; }); return i; };
    view._onTime = () => {
      if (!player.art || player.slug !== slug) return;
      const tr = player.tracks[player.idx];
      if (!tr || !tr.paragraph_starts || !tr.paragraph_starts.length) return;
      highlight(tr.id, paraAt(audio.currentTime, tr.paragraph_starts));
    };
    view.querySelectorAll('.transcript').forEach(box => {
      const id = box.dataset.track;
      box.querySelectorAll('[data-i]').forEach(p => p.onclick = () => {
        const k = tracks.findIndex(t => t.id === id);
        if (k < 0) return;
        const i = +p.dataset.i;
        playTrack(art, slug, k, ((tracks[k].paragraph_starts || [])[i] || 0) + 0.01, false);
        highlight(id, i);
      });
    });
    view.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      const k = tracks.findIndex(t => t.id === b.dataset.play);
      if (k >= 0) playTrack(art, slug, k, 0, false);
    });
    $('#listen').onclick = () => {
      if (player.slug === slug && player.all && !audio.paused) return;
      playTrack(art, slug, 0, 0, true);
    };
    $('#bm').onclick = (e) => {
      let b = bookmarks();
      b = b.includes(slug) ? b.filter(x => x !== slug) : b.concat([slug]);
      store.set('bookmarks', b); markDirty();
      e.target.textContent = b.includes(slug) ? '★ Bookmarked' : '☆ Bookmark';
    };
    let tmr = null;
    $('#note').addEventListener('input', (e) => {
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        const n = notes(); const text = e.target.value;
        if (text.trim()) n[slug] = { text, updated: new Date().toISOString(), title: art.title, gallery: art.gallery };
        else delete n[slug];
        store.set('notes', n);
        $('#notesaved').textContent = relay() ? 'Saved on this phone. Syncing…' : 'Saved on this phone.';
        markDirty();
      }, 400);
    });
    if (player.slug === slug) view._onTime();
  }

  // ---- Player: one <audio>, a playlist of module tracks per artwork ----
  const player = { art: null, slug: null, tracks: [], idx: 0, all: false, cue: -1 };

  // Audio URLs carry the track's content hash, so a re-voiced track replaces the copy saved for offline.
  const trackUrl = t => t.src + (t.hash ? '?v=' + t.hash : '');
  function playTrack(art, slug, k, at, all) {
    const tr = tracksOf(art)[k];
    if (!tr) return;
    const same = player.slug === slug && player.idx === k && audio.getAttribute('src') === trackUrl(tr);
    Object.assign(player, { art, slug, tracks: tracksOf(art), idx: k, all, cue: -1 });
    if (!same) { audio.src = trackUrl(tr); }
    audio.playbackRate = store.get('rate', 1);
    $('#player').hidden = false;
    $('#p-title').textContent = `${tr.label} · ${art.title}`;
    $('#p-next').hidden = k >= player.tracks.length - 1;
    hideLook();
    const go = () => { if (at) { try { audio.currentTime = at; } catch (e) {} } audio.play().catch(() => {}); };
    if (!same && at) audio.addEventListener('loadedmetadata', function f() { audio.removeEventListener('loadedmetadata', f); go(); });
    else go();
    if (!same && at) audio.play().catch(() => {});
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: `${tr.label}: ${art.title}`, artist: art.lacma.artist || '', album: 'Gallery ' + art.gallery,
        artwork: art.images[0] ? [{ src: art.images[0].src, sizes: '512x512', type: 'image/jpeg' }] : [] });
      const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) {} };
      set('seekbackward', () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
      set('seekforward', () => { audio.currentTime += 15; });
      set('play', () => audio.play());
      set('pause', () => audio.pause());
      set('nexttrack', k < player.tracks.length - 1 ? () => playTrack(art, slug, player.idx + 1, 0, player.all) : null);
      set('previoustrack', k > 0 ? () => playTrack(art, slug, player.idx - 1, 0, player.all) : null);
    }
  }

  const lookEl = $('#p-look');
  let lookTimer = null;
  function hideLook() { lookEl.hidden = true; clearTimeout(lookTimer); }
  function showLook(cue) {
    const img = player.art.images.find(i => i.id === cue.image);
    lookEl.innerHTML = `${img ? `<img src="${esc(img.thumb)}" alt="">` : ''}<span><strong>Look:</strong> ${esc(cue.label)}</span>`;
    lookEl.hidden = false;
    clearTimeout(lookTimer);
    lookTimer = setTimeout(hideLook, 12000);
  }
  lookEl.onclick = () => { const h = $('#hero'); if (h && player.slug === (location.hash.split('/')[2] || '')) h.scrollIntoView({ behavior: 'smooth' }); else location.hash = '#/a/' + player.slug; hideLook(); };

  // Player controls
  const RATES = [0.85, 1, 1.15, 1.3, 1.5];
  $('#p-play').onclick = () => audio.paused ? audio.play() : audio.pause();
  $('#p-back').onclick = () => { audio.currentTime = Math.max(0, audio.currentTime - 15); };
  $('#p-next').onclick = () => { if (player.art) playTrack(player.art, player.slug, player.idx + 1, 0, player.all); };
  $('#p-rate').onclick = () => {
    const r = RATES[(RATES.indexOf(audio.playbackRate) + 1) % RATES.length] || 1;
    audio.playbackRate = r; store.set('rate', r); $('#p-rate').textContent = r + '×';
  };
  $('#p-rate').textContent = store.get('rate', 1) + '×';
  const seek = $('#p-seek');
  seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value / 100 * audio.duration; };
  audio.addEventListener('play', () => { $('#p-play').textContent = '❚❚'; $('#p-play').setAttribute('aria-label', 'Pause'); });
  audio.addEventListener('pause', () => { $('#p-play').textContent = '▶'; $('#p-play').setAttribute('aria-label', 'Play'); });
  audio.addEventListener('ended', () => {
    if (player.all && player.idx < player.tracks.length - 1) playTrack(player.art, player.slug, player.idx + 1, 0, true);
  });
  audio.addEventListener('timeupdate', () => {
    if (audio.duration) seek.value = audio.currentTime / audio.duration * 100;
    $('#p-time').textContent = `${fmt(audio.currentTime)} / ${fmt(audio.duration || 0)}`;
    const tr = player.tracks[player.idx];
    if (tr && tr.cues && tr.cues.length) {
      let c = -1; tr.cues.forEach((q, j) => { if (audio.currentTime >= q.t) c = j; });
      if (c !== player.cue) { player.cue = c; if (c >= 0 && audio.currentTime - tr.cues[c].t < 3) showLook(tr.cues[c]); }
    }
    if (view._onTime) view._onTime();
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

  function exportData() {
    const all = allArtworks();
    const info = slug => { const a = all.find(x => x.slug === slug); return a ? { title: a.title, gallery: a.gallery } : {}; };
    return {
      app: 'sunday-at-the-museum', version: 2, exported: new Date().toISOString(),
      visited: Object.entries(visited()).map(([slug, at]) => Object.assign({ slug }, info(slug), { at })),
      bookmarks: bookmarks().map(slug => Object.assign({ slug }, info(slug))),
      notes: Object.entries(notes()).map(([slug, n]) => Object.assign({ slug }, info(slug), n)),
      chats: Object.keys(chats()).map(k => chats()[k]).filter(c => c.turns && c.turns.length)
    };
  }

  async function saved() {
    await index();
    const all = allArtworks();
    const b = bookmarks().map(s => all.find(a => a.slug === s)).filter(Boolean);
    const v = Object.entries(visited()).sort((a, b) => b[1].localeCompare(a[1])).map(([s, t]) => ({ a: all.find(x => x.slug === s), t })).filter(x => x.a);
    const ns = Object.entries(notes()).map(([s, n]) => ({ a: all.find(x => x.slug === s), n })).filter(x => x.a);
    view.innerHTML = `<h1>Bookmarks</h1>${b.length ? `<div class="grid">${b.map(tile).join('')}</div>` : '<p class="note">Nothing bookmarked yet.</p>'}
      <h2>My notes</h2>${ns.length ? `<ul class="also">${ns.map(x => `<li><a href="#/a/${x.a.slug}">${esc(x.a.title)}</a>: ${esc(x.n.text)}</li>`).join('')}</ul>` : '<p class="note">No notes yet. Each artwork page has a notes box.</p>'}
      <h2>History</h2>${v.length ? `<ul class="also">${v.map(x => `<li><a href="#/a/${x.a.slug}">${esc(x.a.title)}</a> <span class="note">${new Date(x.t).toLocaleDateString()}</span></li>`).join('')}</ul>` : '<p class="note">No visits yet.</p>'}
      <h2>Sync to my journal</h2>${syncPanel()}
      <h2>Export</h2>
      <div class="actions"><button class="btn primary" id="exp">Export my history</button>${v.length ? '<button class="btn" id="clr">Clear history</button>' : ''}</div>
      <p class="note" id="expnote">Copies your visited works, bookmarks, and notes as text. Paste it to Claude with “Import history”.</p>
      <textarea id="expbox" class="notebox" rows="6" readonly hidden></textarea>`;
    $('#exp').onclick = async () => {
      const text = JSON.stringify(exportData(), null, 1);
      const box = $('#expbox');
      box.value = text; box.hidden = false;
      let ok = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) {}
      if (!ok) { box.focus(); box.select(); box.setSelectionRange(0, text.length); try { ok = document.execCommand('copy'); } catch (e) {} }
      $('#expnote').textContent = ok ? 'Copied. Paste it to Claude with “Import history”.' : 'Select the text below and copy it, then paste it to Claude with “Import history”.';
    };
    wireSync();
    const clr = $('#clr'); if (clr) clr.onclick = () => { if (confirm('Clear visit history? Bookmarks and notes stay.')) { store.set('visited', {}); saved(); } };
  }

  function syncPanel() {
    const r = relay();
    if (!r) return `<p class="note">Send notes, visits and bookmarks to your private journal automatically. Type the relay address and passphrase once (from your setup steps); they stay on this phone.</p>
      <input class="search" id="rurl" type="url" placeholder="https://….workers.dev" autocomplete="off" autocapitalize="off" spellcheck="false">
      <input class="search" id="rkey" type="password" placeholder="Passphrase" autocomplete="off">
      <div class="actions"><button class="btn primary" id="rsave">Save and sync</button></div><p class="note" id="rnote"></p>`;
    const last = store.get('lastSync', null), err = store.get('syncError', null), dirty = store.get('syncDirty', false);
    return `<p class="note">${last ? 'Last synced ' + esc(new Date(last).toLocaleString()) + '.' : 'Not synced yet.'}${dirty ? ' Changes waiting.' : ''}${dirty && err ? ' Last error: ' + esc(err) + '.' : ''}</p>
      <div class="actions"><button class="btn primary" id="rnow">Sync now</button><button class="btn" id="rforget">Turn off sync</button></div><p class="note" id="rnote"></p>`;
  }
  function wireSync() {
    const note = t => { const el = $('#rnote'); if (el) el.textContent = t; };
    const save = $('#rsave');
    if (save) save.onclick = async () => {
      const url = $('#rurl').value.trim(), key = $('#rkey').value.trim();
      if (!/^(https:\/\/|http:\/\/localhost[:\/])/.test(url) || !key) { note('Enter the https address and the passphrase.'); return; }
      store.set('relay', { url, key }); note('Testing…');
      const r = await syncNow({ force: true });
      if (r.ok) saved(); else { store.set('relay', null); note('Didn’t work: ' + r.error + '. Nothing was saved.'); }
    };
    const now = $('#rnow');
    if (now) now.onclick = async () => { note('Syncing…'); const r = await syncNow({ force: true }); if (r.ok) saved(); else note('Didn’t sync: ' + r.error); };
    const off = $('#rforget');
    if (off) off.onclick = () => { if (confirm('Turn off sync on this phone? Your notes stay here and in your journal.')) { store.set('relay', null); saved(); } };
  }

  // ---- V3: Ask. A short in-museum chat through the relay (/v1/chat), grounded in the page being viewed.
  // Conversations stay on the phone and sync to the private journal with the notes.
  const chats = () => store.get('chats', {});
  const plain = ps => (ps || []).map(p => p.text).filter(Boolean).join('\n\n');
  async function askContext(kind, id) {
    const d = await index();
    const galleryText = g => {
      const op = g.opening && g.opening.period_text;
      return [`Gallery ${g.number}: ${g.name}${g.building ? ' (' + g.building + ')' : ''}.`,
        g.intro ? 'Gallery opening (from the guide):\n' + g.intro : '',
        op ? `Period text read at the gallery opening: ${op.title}${op.author ? ', ' + op.author : ''}${op.date ? ', ' + op.date : ''}.\n` + plain(op.paragraphs) : '',
        'Guided works in this gallery: ' + g.artworks.map(a => a.title + (a.maker ? ' (' + a.maker + (a.date ? ', ' + a.date : '') + ')' : '') + (a.dont_miss ? ' [Don’t miss: ' + a.dont_miss + ']' : '')).join('; ') + '.',
        g.also.length ? 'Also on view in this gallery (not in the guide): ' + g.also.slice(0, 80).map(o => o.title + (o.maker ? ' (' + o.maker + ')' : '')).join('; ') + '.' : ''
      ].filter(Boolean).join('\n\n');
    };
    const myNotes = n => Object.entries(notes()).filter(([, x]) => String(x.gallery) === String(n)).map(([, x]) => `On ${x.title}: ${x.text}`);
    if (kind === 'a') {
      const art = await getJSON(`data/artworks/${id}.json`);
      const g = d.galleries.find(x => x.number === String(art.gallery));
      const L = art.lacma || {};
      const pt = art.period_text;
      const mine = (notes()[id] || {}).text;
      const other = g ? myNotes(g.number).filter(t => !t.startsWith('On ' + art.title + ':')) : [];
      return { key: 'a/' + id, title: art.title, gallery: String(art.gallery), slug: id, back: '#/a/' + id, text: [
        `THE WORK BEING LOOKED AT NOW: ${art.title}`,
        [['Maker', L.artist], ['Date', L.date], ['Place', L.place_made], ['Medium', L.medium], ['Size', L.dimensions],
         ['Accession', L.accession_number], ['Credit', L.credit_line], ['Location', L.on_view_gallery]].filter(r => r[1]).map(r => r[0] + ': ' + r[1]).join('\n'),
        art.prelude ? 'Step back in time (an imagined reconstruction, not a record):\n' + plain(art.prelude.paragraphs) : '',
        pt ? `In their own words: ${pt.title}${pt.author ? ', ' + pt.author : ''}${pt.date ? ', ' + pt.date : ''}.\n` + plain(pt.paragraphs) : '',
        art.curator_note ? 'Curators’ note (LACMA, verbatim):\n' + plain(art.curator_note.paragraphs) : '',
        (art.curator_note ? 'Beyond the note (the guide):\n' : 'Narration (the guide):\n') + plain(art.narration),
        art.reflection ? 'Reflection (the guide):\n' + plain(art.reflection.paragraphs) : '',
        (art.look_for || []).length ? 'Look closely: ' + art.look_for.join('; ') : '',
        art.images.length ? 'Images in the guide: ' + art.images.map(i => i.short || i.caption).join('; ') : '',
        (art.sources || []).length ? 'Guide sources: ' + art.sources.map(s => s.title).join('; ') : '',
        mine ? 'The visitor’s own note on this work: ' + mine : '',
        other.length ? 'The visitor’s notes on other works in this gallery:\n' + other.join('\n') : '',
        g ? '---\nTHE ROOM\n\n' + galleryText(g) : ''
      ].filter(Boolean).join('\n\n') };
    }
    if (kind === 'g') {
      const g = d.galleries.find(x => x.number === id);
      if (!g) return null;
      const mine = myNotes(g.number);
      return { key: 'g/' + id, title: 'Gallery ' + g.number + ', ' + g.name, gallery: g.number, back: '#/g/' + id,
        text: galleryText(g) + (mine.length ? '\n\nThe visitor’s notes in this gallery:\n' + mine.join('\n') : '') };
    }
    return { key: 'general', title: 'LACMA', back: '#/', text: 'The visitor is not on a work’s page. Galleries in the guide: ' +
      d.galleries.map(g => g.number + ' ' + g.name + ' (' + g.artworks.map(a => a.title).join('; ') + ')').join(' | ') };
  }
  const STALE = 3 * 3600 * 1000;          // a conversation older than 3 hours starts fresh
  function currentChat(ctx) {
    const all = chats();
    const c = Object.keys(all).map(k => all[k]).filter(x => x.key === ctx.key).sort((a, b) => b.updated.localeCompare(a.updated))[0];
    return c && !c.closed && Date.now() - new Date(c.updated).getTime() < STALE ? c : null;
  }
  function saveChat(c) { const all = chats(); all[c.id] = c; store.set('chats', all); markDirty(); }
  function answerHtml(t) {
    return t.content.replace(/\*\*/g, '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('') +
      ((t.sources || []).length ? `<p class="lic">Web: ${t.sources.map(s => `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>`).join(' · ')}</p>` : '');
  }
  // Photos asked about in this page's conversation, by turn index. Kept in memory only (too big for storage);
  // the saved chat just marks the turn with photo: true.
  let askPhotos = {};
  function shrinkPhoto(file) {
    return new Promise((resolve, reject) => {
      const u = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(u);
        const url = cv.toDataURL('image/jpeg', 0.82);
        resolve({ url, data: url.slice(url.indexOf(',') + 1), media_type: 'image/jpeg' });
      };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error('could not read that photo')); };
      img.src = u;
    });
  }
  function turnHtml(t, i) {
    const ph = t.photo ? (askPhotos[i] ? `<img class="qphoto" src="${askPhotos[i].url}" alt="Your photo">` : '<br><span class="qtag">📷 photo attached</span>') : '';
    return t.role === 'user' ? `<div class="q">${esc(t.content)}${ph}</div>` :
      `<div class="a" data-i="${i}">${answerHtml(t)}${'speechSynthesis' in window ? `<button class="chip" data-say="${i}">🔊 Read aloud</button>` : ''}</div>`;
  }
  async function ask(kind, id) {
    const ctx = await askContext(kind, id);
    if (!ctx) return notFound();
    let c = currentChat(ctx);
    const r = relay();
    askPhotos = {};
    let photo = null;
    view.innerHTML = `<p class="kicker">Ask · <a href="${ctx.back}">${esc(ctx.title)}</a></p><h1>Ask a question</h1>
      ${r ? '' : '<p class="note">The chat goes through your journal relay. Set up “Sync to my journal” on the <a href="#/saved">☆ page</a> first.</p>'}
      <div id="chatlog" class="chatlog">${c ? c.turns.map(turnHtml).join('') : `<p class="note">Ask anything about ${kind === 'a' ? 'this work' : kind === 'g' ? 'this room' : 'the museum'}: a word, a date, who someone was, what to look at. Answers are short and use this page of the guide plus your notes. Tap the keyboard’s mic to dictate.</p>`}</div>
      <textarea id="askq" class="notebox" rows="3" placeholder="Your question…"${r ? '' : ' disabled'}></textarea>
      <div class="photoprev" id="photoprev" hidden></div>
      <div class="actions"><button class="btn primary" id="askgo"${r ? '' : ' disabled'}>Ask</button>${r ? '<label class="btn photobtn">📷 Photo<input type="file" accept="image/*" id="askphoto" aria-label="Attach a photo"></label>' : ''}${c ? '<button class="btn" id="asknew">New conversation</button>' : ''}<a class="btn linkbtn" href="${ctx.back}">Back</a></div>
      <p class="note" id="asknote">${r ? 'The chat can’t see the work unless you add a photo.' : ''}</p>`;
    const log = $('#chatlog'), box = $('#askq'), go = $('#askgo'), note = $('#asknote'), prev = $('#photoprev'), pin = $('#askphoto');
    const showPhoto = () => {
      prev.hidden = !photo;
      prev.innerHTML = photo ? `<img src="${photo.url}" alt="Photo to ask about"><button class="btn" id="photox">Remove photo</button>` : '';
      if (photo) $('#photox').onclick = () => { photo = null; showPhoto(); };
    };
    if (pin) pin.onchange = async () => {
      const f = pin.files && pin.files[0];
      pin.value = '';
      if (!f) return;
      try { photo = await shrinkPhoto(f); showPhoto(); if (!box.value.trim()) box.placeholder = 'What do you want to know about it?'; }
      catch (e) { note.textContent = String(e.message || e); }
    };
    const wireSay = () => log.querySelectorAll('[data-say]').forEach(b => b.onclick = () => {
      const t = c && c.turns[+b.dataset.say];
      if (!t) return;
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
      if (!audio.paused) audio.pause();
      const u = new SpeechSynthesisUtterance(t.content.replace(/\*\*/g, ''));
      u.lang = 'en-US'; u.rate = 1;
      speechSynthesis.speak(u);
    });
    wireSay();
    const nw = $('#asknew');
    if (nw) nw.onclick = () => { if (c) { c.closed = true; saveChat(c); } ask(kind, id); };
    const send = async () => {
      const qtext = box.value.trim() || (photo ? 'What am I looking at here?' : '');
      if (!qtext || go.disabled) return;
      if (navigator.onLine === false) { note.textContent = 'No connection here. Your question is still in the box; ask again when you have signal.'; return; }
      const now = new Date().toISOString();
      const draft = c ? c.turns.slice() : [];
      draft.push(photo ? { role: 'user', content: qtext, at: now, photo: true } : { role: 'user', content: qtext, at: now });
      const qi = draft.length - 1;
      if (photo) askPhotos[qi] = photo;
      if (!c) log.innerHTML = '';
      log.insertAdjacentHTML('beforeend', turnHtml(draft[qi], qi) + '<div class="a pending">Thinking…</div>');
      log.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'end' });
      go.disabled = true; note.textContent = '';
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tmr = setTimeout(() => ctl && ctl.abort(), 90000);
      try {
        const res = await fetch(r.url.replace(/\/+$/, '') + '/v1/chat', {
          method: 'POST', signal: ctl ? ctl.signal : undefined,
          headers: { 'Authorization': 'Bearer ' + r.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: ctx.text, today: new Date().toDateString(),
            messages: draft.map((t, i) => {
              const m = { role: t.role, content: t.content };
              // send only the two most recent photos still in memory
              const recent = Object.keys(askPhotos).map(Number).sort((a, b) => b - a).slice(0, 2);
              if (askPhotos[i] && recent.indexOf(i) >= 0) m.image = { media_type: askPhotos[i].media_type, data: askPhotos[i].data };
              return m;
            }) })
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.error || ('relay ' + res.status));
        draft.push({ role: 'assistant', content: j.answer, at: new Date().toISOString(), sources: j.sources || [] });
        if (!c) c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: ctx.key, title: ctx.title,
          gallery: ctx.gallery || null, slug: ctx.slug || null, started: now };
        c.turns = draft; c.updated = new Date().toISOString();
        saveChat(c);
        box.value = ''; box.placeholder = 'Your question…';
        photo = null; showPhoto();
        const p = log.querySelector('.pending'); if (p) p.remove();
        log.insertAdjacentHTML('beforeend', turnHtml(draft[draft.length - 1], draft.length - 1));
        wireSay();
        log.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (!$('#asknew')) {
          go.insertAdjacentHTML('afterend', '<button class="btn" id="asknew">New conversation</button>');
          $('#asknew').onclick = () => { c.closed = true; saveChat(c); ask(kind, id); };
        }
      } catch (e) {
        const p = log.querySelector('.pending'); if (p) p.remove();
        const q = log.lastElementChild; if (q && q.classList.contains('q')) q.remove();
        delete askPhotos[qi];
        if (!log.children.length) log.innerHTML = '<p class="note">No answer yet.</p>';
        note.textContent = 'Didn’t get an answer: ' + (e.name === 'AbortError' ? 'it took too long' : String(e.message || e)) + '. Your question is still in the box.';
      } finally { clearTimeout(tmr); go.disabled = false; }
    };
    go.onclick = send;
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    if (r && !c) box.focus();
  }

  function notFound() { view.innerHTML = '<h1>Not found</h1><p><a href="#/">Back to galleries</a></p>'; }

  async function route() {
    view._onTime = null;
    const h = location.hash.replace(/^#\/?/, '').split('/');
    const al = $('#asklink');
    if (al) al.href = h[0] === 'a' || h[0] === 'g' ? '#/ask/' + h[0] + '/' + h[1] : h[0] === 'ask' ? location.hash : '#/ask';
    try {
      if (!h[0]) await home();
      else if (h[0] === 'g') await gallery(decodeURIComponent(h[1]));
      else if (h[0] === 'a') await artwork(decodeURIComponent(h[1]));
      else if (h[0] === 'search') await search();
      else if (h[0] === 'saved') await saved();
      else if (h[0] === 'ask') await ask(h[1] || '', decodeURIComponent(h[2] || ''));
      else notFound();
    } catch (e) { view.innerHTML = `<h1>Couldn’t load</h1><p class="note">${esc(e.message)}. If you’re offline, open this page once while online.</p>`; }
    window.scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  route();
  if (store.get('syncDirty', false)) markDirty(2000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

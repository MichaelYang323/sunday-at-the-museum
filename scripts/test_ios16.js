/* End-to-end check in Playwright WebKit at iPhone X size with an iOS 16 Safari user agent.
   Usage: node scripts/test_ios16.js            serves site/ itself on :8765 and tests offline mode
          node scripts/test_ios16.js URL        tests a deployed site (offline step skipped: it needs
                                                to stop the server; Playwright's setOffline breaks
                                                service-worker responses in WebKit, so it is not used)
   Needs: Playwright with the WebKit browser installed. Exit code 1 on any failure.
   Note: Playwright's WebKit is a current engine, not Safari 16; scripts/compat_check.py
   covers language features newer than Safari 16. */
const { webkit, devices } = require('playwright');
const path = require('path');
const LOCAL = !process.argv[2];
const BASE = process.argv[2] || 'http://localhost:8765/';
let server = null;
if (LOCAL) server = require('child_process').spawn('python3', ['-m', 'http.server', '8765'],
  { cwd: path.join(__dirname, '..', 'site'), stdio: 'ignore' });
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const results = [];
const ok = (name, cond, extra = '') => { results.push([cond ? 'PASS' : 'FAIL', name, extra]); };

(async () => {
  if (server) await new Promise(r => setTimeout(r, 1000));
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ ...devices['iPhone X'], userAgent: UA, colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/503|Failed to load resource/.test(m.text())) errors.push(m.text()); });

  await page.goto(BASE);
  await page.waitForSelector('.list a');
  ok('home lists galleries', (await page.$$('.list a')).length >= 1);
  ok('viewport is iPhone X', JSON.stringify(page.viewportSize()) === '{"width":375,"height":812}');

  await page.click('.list a');
  await page.waitForSelector('.tile');
  const tiles = await page.$$('.grid .tile');
  ok('gallery shows artwork tiles', tiles.length >= 8, `${tiles.length} tiles`);

  // Artwork with all modules
  await page.goto(BASE + '#/a/biombo-indian-wedding');
  await page.waitForSelector('#listen');
  const heads = await page.$$eval('main h2', hs => hs.map(h => h.querySelector('span') ? h.querySelector('span').textContent : h.textContent));
  const order = ['Step back in time', 'Narration', 'Reflection', 'See more', 'Listening'];
  const idx = order.map(o => heads.findIndex(h => h.trim().startsWith(o)));
  ok('modules in order Prelude → Narration → Reflection → See more → Listening', idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), heads.slice(0, 6).join(' | '));
  ok('look lines in transcript', (await page.$$('.lookline')).length >= 1);
  ok('reflection labels fact/interpretation/analysis', (await page.$$eval('.kind', k => k.map(x => x.textContent))).join(',').includes('Original analysis'));
  const more = await page.$$eval('.more li', l => l.map(x => x.textContent));
  ok('See more: every image and video with a caption', more.length >= 4 && more.every(t => t.length > 40), `${more.length} items`);

  // Play all starts with the prelude
  await page.click('#listen');
  await page.waitForTimeout(1200);
  ok('Play all starts with prelude', (await page.textContent('#p-title')).startsWith('Step back in time'));
  const playing = await page.evaluate(() => !document.getElementById('audio').paused);
  ok('audio is playing', playing);

  // Skip to narration, then jump to the first look cue
  await page.click('#p-next');
  await page.waitForTimeout(800);
  ok('⏭ skips to narration', (await page.textContent('#p-title')).startsWith('Narration'));
  const cue = await page.evaluate(async () => {
    const art = await (await fetch('data/artworks/biombo-indian-wedding.json')).json();
    const n = art.tracks.find(t => t.id === 'narration'); return n.cues[0];
  });
  ok('narration has look cues', !!cue);
  if (cue) {
    await page.evaluate(t => { const a = document.getElementById('audio'); a.currentTime = t + 0.3; }, cue.t);
    await page.waitForTimeout(1500);
    ok('Look bar appears at cue', await page.isVisible('#p-look'), await page.textContent('#p-look'));
    ok('look line highlighted', (await page.$$('.lookline.on')).length === 1);
  }

  // Ended → auto-advance to reflection
  await page.evaluate(() => { const a = document.getElementById('audio'); a.currentTime = a.duration - 0.5; });
  await page.waitForTimeout(2500);
  ok('auto-advances to reflection when narration ends', (await page.textContent('#p-title')).startsWith('Reflection'));

  // Rate and rewind
  await page.click('#p-rate');
  ok('speed control changes rate', (await page.evaluate(() => document.getElementById('audio').playbackRate)) !== 1);
  await page.click('#p-rate'); await page.click('#p-rate'); await page.click('#p-rate'); await page.click('#p-rate');

  // Notes and bookmark
  await page.fill('#note', 'Test note: the pole divides the screen like a hinge.');
  await page.waitForTimeout(700);
  await page.click('#bm');
  await page.reload(); await page.waitForSelector('#note');
  ok('note persists after reload', (await page.inputValue('#note')).startsWith('Test note'));

  // Export
  await page.goto(BASE + '#/saved'); await page.waitForSelector('#exp');
  await page.click('#exp'); await page.waitForTimeout(600);
  const exp = JSON.parse(await page.inputValue('#expbox'));
  ok('export has visited, bookmarks, notes', exp.visited.length >= 1 && exp.bookmarks.length >= 1 && exp.notes.length === 1, JSON.stringify({ v: exp.visited.length, b: exp.bookmarks.length, n: exp.notes.length }));

  // Relay sync (fake local relay: checks the passphrase and records what the app sent)
  const relayHits = [];
  const relaySrv = require('http').createServer((req, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Content-Type': 'application/json' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
      const good = req.headers['authorization'] === 'Bearer pass word';
      relayHits.push({ good, body, path: req.url });
      if (good && req.url === '/v1/chat') {
        const q = JSON.parse(body), last = q.messages[q.messages.length - 1].content;
        if (/fail/.test(last)) { res.writeHead(502, cors); return res.end(JSON.stringify({ error: 'model unavailable' })); }
        res.writeHead(200, cors);
        return res.end(JSON.stringify({ ok: true, answer: 'Answer ' + q.messages.length + ' about ' + (q.context.split('\n')[0]) + '.\n\nSecond paragraph.', sources: [{ url: 'https://example.org/x', title: 'Example' }] }));
      }
      res.writeHead(good ? 200 : 401, cors); res.end(JSON.stringify(good ? { ok: true, changed: true } : { error: 'wrong passphrase' }));
    });
  }).listen(8766);
  await page.goto(BASE + '#/saved'); await page.waitForSelector('#rurl');
  await page.fill('#rurl', 'http://localhost:8766'); await page.fill('#rkey', 'nope'); await page.click('#rsave');
  await page.waitForFunction(() => /wrong passphrase/.test(document.querySelector('#rnote').textContent), null, { timeout: 5000 }).catch(() => {});
  ok('relay: wrong passphrase is refused and not kept', /wrong passphrase/.test(await page.textContent('#rnote')) && await page.$('#rurl') !== null);
  await page.fill('#rkey', 'pass word'); await page.click('#rsave');
  await page.waitForSelector('#rnow', { timeout: 5000 }).catch(() => {});
  const sent = relayHits.filter(h => h.good && h.path === '/v1/notes').map(h => JSON.parse(h.body));
  ok('relay: setup syncs notes', sent.length === 1 && sent[0].notes.length === 1 && /Last synced/.test(await page.textContent('#view')));
  await page.goto(BASE + '#/a/cabrera-casta-albina'); await page.waitForSelector('#note');
  await page.fill('#note', 'Second note synced by relay'); await page.waitForTimeout(5200);
  const sent2 = relayHits.filter(h => h.good && h.path === '/v1/notes').map(h => JSON.parse(h.body));
  ok('relay: a new note syncs by itself', sent2.length >= 2 && sent2[sent2.length - 1].notes.length === 2 && /synced/.test(await page.textContent('#notesaved')), await page.textContent('#notesaved'));

  // V3 Ask: header link follows the page, the chat sends the page as context, keeps the thread, survives errors
  ok('Ask link in header points at this work', (await page.getAttribute('#asklink', 'href')) === '#/ask/a/cabrera-casta-albina');
  await page.click('a[href="#/ask/a/cabrera-casta-albina"].linkbtn');
  await page.waitForSelector('#askq');
  await page.fill('#askq', 'What does albina mean?'); await page.click('#askgo');
  await page.waitForSelector('.chatlog .a:not(.pending)', { timeout: 5000 }).catch(() => {});
  const chatHits = () => relayHits.filter(h => h.good && h.path === '/v1/chat').map(h => JSON.parse(h.body));
  let ch = chatHits();
  ok('ask: question sent with the work and room as context', ch.length === 1 && /THE WORK BEING LOOKED AT NOW/.test(ch[0].context) && /Curators’ note|Narration/.test(ch[0].context) && /THE ROOM/.test(ch[0].context) && /Second note synced/.test(ch[0].context));
  ok('ask: answer shown with paragraphs and web source', (await page.$$('.chatlog .a p')).length >= 2 && /Example/.test(await page.textContent('.chatlog')));
  await page.fill('#askq', 'And who painted it?'); await page.press('#askq', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.chatlog .a:not(.pending)').length === 2, null, { timeout: 5000 }).catch(() => {});
  ch = chatHits();
  ok('ask: follow-up carries the conversation', ch.length === 2 && ch[1].messages.length === 3 && ch[1].messages[1].role === 'assistant');
  await page.fill('#askq', 'please fail'); await page.click('#askgo');
  await page.waitForFunction(() => /Didn’t get an answer/.test(document.querySelector('#asknote').textContent), null, { timeout: 5000 }).catch(() => {});
  ok('ask: an error keeps the question and the earlier answers', (await page.inputValue('#askq')) === 'please fail' && (await page.$$('.chatlog .a')).length === 2 && !(await page.$('.chatlog .pending')));
  await page.reload(); await page.waitForSelector('#askq');
  ok('ask: conversation is still there after reload', (await page.$$('.chatlog .q')).length === 2);
  const expc = await page.evaluate(() => JSON.parse(localStorage.getItem('chats')));
  ok('ask: chat stored for sync', Object.keys(expc).length === 1);
  await page.click('#asknew'); await page.waitForSelector('#askq');
  ok('ask: New conversation starts empty', (await page.$$('.chatlog .q')).length === 0);
  // Photo attach: resized on the phone, sent with the question, shown in the thread, only marked in storage
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('#askphoto', { name: 'p.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector('#photoprev img', { timeout: 5000 }).catch(() => {});
  ok('ask: photo preview shown', !!(await page.$('#photoprev img')));
  await page.fill('#askq', 'What is in the middle?'); await page.click('#askgo');
  await page.waitForSelector('.chatlog .a:not(.pending)', { timeout: 5000 }).catch(() => {});
  ch = chatHits();
  const lastQ = ch[ch.length - 1].messages.slice(-1)[0];
  ok('ask: photo sent with the question', !!(lastQ.image && lastQ.image.media_type === 'image/jpeg' && lastQ.image.data.length > 20) && lastQ.content === 'What is in the middle?');
  ok('ask: photo shown in the thread, preview cleared', !!(await page.$('.chatlog .q img')) && !(await page.$('#photoprev img')));
  const stored = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('chats'))));
  ok('ask: stored chat marks the photo but holds no image data', /"photo":true/.test(stored) && !/base64|data:image/.test(stored));
  await page.goto(BASE + '#/g/' + (await page.evaluate(() => fetch('data/index.json').then(r => r.json()).then(d => d.galleries[0].number))));
  await page.waitForSelector('.tile');
  ok('Ask link on a gallery page points at the room', /^#\/ask\/g\//.test(await page.getAttribute('#asklink', 'href')));
  relaySrv.close();
  await page.evaluate(() => { localStorage.setItem('relay', 'null'); localStorage.setItem('syncDirty', 'false'); });

  // Search
  await page.goto(BASE + '#/search'); await page.fill('#q', 'cabrera'); await page.waitForTimeout(300);
  ok('search by maker', (await page.$$('#res .tile')).length >= 1);

  // v1-style artwork without prelude still works
  await page.goto(BASE + '#/a/cabrera-casta-albina'); await page.waitForSelector('#listen');
  await page.click('#listen'); await page.waitForTimeout(800);
  ok('artwork without prelude starts with narration', (await page.textContent('#p-title')).startsWith('Narration'));

  // Period texts ("In their own words"): gallery opening and artwork, when any are built
  const pt = await page.evaluate(async () => {
    const idx = await (await fetch('data/index.json')).json();
    const g = idx.galleries.find(x => x.opening && x.opening.period_text);
    for (const x of idx.galleries) for (const a of x.artworks) {
      const art = await (await fetch('data/artworks/' + a.slug + '.json')).json();
      if (art.period_text) return { g: g && g.number, slug: a.slug };
    }
    return { g: g && g.number, slug: null };
  });
  if (pt.g) {
    await page.goto(BASE + '#/g/' + pt.g); await page.waitForSelector('.tile');
    ok('gallery opening shows In their own words', /In their own words/.test(await page.textContent('#view')));
    const gi = await page.evaluate(async n => { const idx = await (await fetch('data/index.json')).json(); return idx.galleries.find(x => x.number === n).opening.period_text.intro || ''; }, pt.g);
    if (gi) ok('period text introduction shown on screen', ((await page.textContent('.ptintro')) || '').trim() === gi.trim());
    const chip = await page.$('[data-gplay="text"]');
    if (chip) {
      await chip.click(); await page.waitForTimeout(1200);
      ok('gallery period text plays', (await page.textContent('#p-title')).startsWith('In their own words') &&
        await page.evaluate(() => !document.getElementById('audio').paused));
      await page.evaluate(() => document.getElementById('audio').pause());
    }
  } else ok('no gallery period texts built yet (check skipped)', true);
  if (pt.slug) {
    await page.goto(BASE + '#/a/' + pt.slug); await page.waitForSelector('#listen');
    const hs = await page.$$eval('main h2', hs => hs.map(h => (h.querySelector('span') || h).textContent.trim()));
    const i = hs.indexOf('In their own words'), j = hs.findIndex(h => /^(Curators|Beyond|Narration)/.test(h));
    ok('artwork period text comes before the note', i >= 0 && i < j, hs.slice(0, 5).join(' | '));
    await page.click('[data-play="text"]'); await page.waitForTimeout(1000);
    ok('artwork period text plays', (await page.textContent('#p-title')).startsWith('In their own words'));
    await page.evaluate(() => document.getElementById('audio').pause());
  } else ok('no artwork period texts built yet (check skipped)', true);

  // Offline: service worker + saved gallery
  await page.goto(BASE + '#/g/15'); await page.waitForSelector('#dl');
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok('service worker active', sw);
  await page.click('#dl');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('dlnote').textContent), null, { timeout: 180000 });
  if (LOCAL) {
  server.kill(); await new Promise(r => setTimeout(r, 500));
  await page.goto(BASE); await page.goto(BASE + '#/a/nautilus-cup'); await page.waitForSelector('#listen', { timeout: 15000 });
  ok('artwork loads offline', (await page.textContent('h1')).includes('Nautilus'));
  const offAudio = await page.evaluate(async () => { const art = await (await fetch('data/artworks/nautilus-cup.json')).json(); const t = art.tracks.find(x => x.id === 'reflection'); const r = await fetch(t.src + (t.hash ? '?v=' + t.hash : ''), { headers: { Range: 'bytes=0-99' } }); return r.status; });
  ok('reflection audio served offline with byte range', offAudio === 206, String(offAudio));
  } else ok('offline step skipped for a remote URL (run locally)', true);

  ok('no JavaScript errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: process.env.SHOT || 'iphone-x-test.png' });
  await browser.close();
  for (const r of results) console.log(r[0], r[1], r[2] ? `(${r[2]})` : '');
  process.exit(results.some(r => r[0] === 'FAIL') ? 1 : 0);
})().catch(e => { console.error(e); if (server) server.kill(); process.exit(1); });

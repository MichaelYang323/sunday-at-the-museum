/* Sunday at the Museum relay: a Cloudflare Worker between the public app and the private journal repo.

   The app (public GitHub Pages) never holds a GitHub token. It sends its notes here with a passphrase
   that lives only on the phone; this Worker holds the token as a secret and writes to the private repo.

   Routes:
     GET  /v1/health  -> {ok:true, chat:bool}     (no passphrase; chat says whether the model key is set)
     POST /v1/notes   -> merge the app snapshot into app-sync/latest.json in the private repo
     POST /v1/chat    -> answer one in-museum question with Claude (V3); the model key never leaves here

   Settings (Cloudflare dashboard -> the Worker -> Settings -> Variables and Secrets):
     RELAY_KEY     secret  the passphrase you also type into the app once
     GITHUB_TOKEN  secret  fine-grained token: only the sunday-journal repo, Contents read and write
     JOURNAL_REPO  text    MichaelYang323/sunday-journal
     APP_ORIGIN    text    https://michaelyang323.github.io
     ANTHROPIC_API_KEY  secret  Claude API key, only for /v1/chat (Claude Console -> API keys)
     CHAT_MODEL    text    optional; default claude-opus-5-5 (claude-haiku-5-5 is much cheaper, a little less careful)
     CHAT_WEB      text    optional; "off" stops the chat from searching the web
*/

const PATH = 'app-sync/latest.json';
const MAX_BODY = 1024 * 1024;
const MAX_CHAT_BODY = 4 * 1024 * 1024;   // room for two phone photos (resized to 1280 px on the phone)

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': env.APP_ORIGIN || 'https://michaelyang323.github.io',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors)
    });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/v1/health') return reply(200, { ok: true, service: 'sunday-relay', version: 2, chat: !!env.ANTHROPIC_API_KEY });

    if (!env.RELAY_KEY) return reply(500, { error: 'relay not configured' });
    const auth = request.headers.get('Authorization') || '';
    if (!(await same(auth, 'Bearer ' + env.RELAY_KEY))) return reply(401, { error: 'wrong passphrase' });

    if (url.pathname === '/v1/chat' && request.method === 'POST') {
      if (!env.ANTHROPIC_API_KEY) return reply(500, { error: 'chat not configured: add the ANTHROPIC_API_KEY secret' });
      const text = await request.text();
      if (text.length > MAX_CHAT_BODY) return reply(413, { error: 'too large' });
      let q;
      try { q = JSON.parse(text); } catch (e) { return reply(400, { error: 'not JSON' }); }
      try { return reply(200, await chat(env, q)); }
      catch (e) { return reply(e.status || 502, { error: String(e.message || e) }); }
    }

    if (!env.GITHUB_TOKEN || !env.JOURNAL_REPO) return reply(500, { error: 'relay not configured' });
    if (url.pathname === '/v1/notes' && request.method === 'POST') {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: 'too large' });
      let snap;
      try { snap = JSON.parse(text); } catch (e) { return reply(400, { error: 'not JSON' }); }
      if (!snap || snap.app !== 'sunday-at-the-museum') return reply(400, { error: 'not an app export' });
      try { return reply(200, await saveNotes(env, snap)); }
      catch (e) { return reply(502, { error: String(e.message || e) }); }
    }
    return reply(404, { error: 'not found' });
  }
};

// ---- V3 chat: one short answer per question, grounded in the guide page the phone is showing ----
const DOCENT = `You are a docent walking beside a visitor who is standing in a gallery at LACMA (the Los Angeles County Museum of Art) with a phone. The visitor is curious and well read but not an art historian. They ask quick questions in the moment, often by dictation, instead of searching Google.

How to answer:
- Answer the question first, in plain spoken English, usually 1 to 4 sentences. Go longer only if asked for more. No headings, no bullet lists, no markdown.
- Quick facts are welcome (a word, a date, a place, a technique, who someone was). Use the guide below when it covers the question; otherwise use your general knowledge.
- Be honest about certainty. If you are not sure, say so briefly. Never invent attributions, dates, provenance, or quotations. If the guide and your knowledge disagree, say so.
- Use web search only for things that change or that you cannot answer reliably from memory (museum hours, current exhibitions, recent news, a specific little-known fact). Do not search for what the guide already says.
- If asked what to look at, point to something visible on the object.
- Questions may come from dictation and contain misheard words; read them charitably.
- Do not flatter the visitor or the object, and do not end with a question unless one is truly needed.
- Their notes are their own observations; you may refer to them ("you noted...") but do not treat them as facts.
- You cannot see the work. Unless the visitor attached a photo, all you know about how it looks is what the guide says. If they ask about something visible that the guide does not describe (a section, a word, a color, a material, a mark), say plainly that you can't see it and that the guide doesn't cover it, then ask them to describe it or tap Photo. Do not guess what it is or explain it away; the visitor is looking at it and you are not.
- When a photo is attached, first say briefly what you actually see in it, then answer. If the photo and the guide disagree, trust the photo and say so. If the photo is too small or blurry to tell, say that.`;

const MAX_TURNS = 16;

async function chat(env, q) {
  const msgs = Array.isArray(q && q.messages) ? q.messages.slice(-MAX_TURNS) : [];
  const IMG_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  let photos = 0;
  const clean = msgs.map(m => ({ role: m && m.role === 'assistant' ? 'assistant' : 'user', text: String((m && m.content) || '').slice(0, 4000), image: m && m.image }))
    .filter(m => m.text.trim())
    .map(m => {
      const im = m.image;
      if (m.role === 'user' && im && IMG_TYPES.indexOf(im.media_type) >= 0 && typeof im.data === 'string' && im.data.length < 2500000 && photos < 2) {
        photos++;
        return { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } }, { type: 'text', text: m.text }] };
      }
      return { role: m.role, content: m.text };
    });
  while (clean.length && clean[0].role !== 'user') clean.shift();
  if (!clean.length || clean[clean.length - 1].role !== 'user') { const e = new Error('no question'); e.status = 400; throw e; }

  const context = String((q && q.context) || '').slice(0, 120000);
  const body = {
    model: env.CHAT_MODEL || 'claude-opus-5-5',
    max_tokens: 4000,
    output_config: { effort: 'low' },
    cache_control: { type: 'ephemeral' },
    fallbacks: 'default',
    system: [
      { type: 'text', text: DOCENT },
      { type: 'text', text: 'Today is ' + String((q && q.today) || '').slice(0, 40) + '. What the guide app is showing now (written for the app from LACMA records and fetched sources):\n\n' + (context || '(no page context: between pages)') }
    ],
    messages: clean
  };
  if (env.CHAT_WEB !== 'off') body.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 2,
    user_location: { type: 'approximate', city: 'Los Angeles', region: 'California', country: 'US', timezone: 'America/Los_Angeles' } }];

  let res, container;
  for (let i = 0; i < 3; i++) {          // resume up to twice if a web search pauses the turn
    if (container) body.container = container;
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    res = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (res.error && res.error.message) || ('model ' + r.status);
      const e = new Error(r.status === 401 ? 'the ANTHROPIC_API_KEY secret is wrong or revoked' :
        r.status === 429 ? 'too many questions at once; wait a moment' :
        /credit|billing/i.test(msg) ? 'the Claude API account is out of credit' : msg);
      e.status = r.status === 429 ? 429 : 502;
      throw e;
    }
    if (res.container && res.container.id) container = res.container.id;
    if (res.stop_reason !== 'pause_turn') break;
    body.messages = body.messages.concat([{ role: 'assistant', content: res.content }]);
  }

  const blocks = [];
  (body.messages.slice(clean.length)).forEach(m => blocks.push.apply(blocks, m.content || []));
  blocks.push.apply(blocks, res.content || []);
  let answer = '';
  const sources = [], seen = {};
  let from = 0;                          // drop any "let me search" preamble written before the last search result
  blocks.forEach((b, i) => { if (b.type === 'web_search_tool_result') from = i + 1; });
  blocks.slice(from).forEach(b => {
    if (b.type !== 'text') return;
    answer += b.text;
    (b.citations || []).forEach(c => {
      if (c.url && !seen[c.url]) { seen[c.url] = 1; sources.push({ url: c.url, title: c.title || c.url }); }
    });
  });
  answer = answer.replace(/\n{3,}/g, '\n\n').trim();
  if (res.stop_reason === 'refusal' && !answer) answer = 'I can’t answer that one.';
  if (!answer) answer = 'I didn’t get an answer that time. Try asking again.';
  const u = res.usage || {};
  return { ok: true, answer, sources: sources.slice(0, 4), model: res.model,
           usage: { in: u.input_tokens, cached: u.cache_read_input_tokens, out: u.output_tokens } };
}

async function gh(env, path, init) {
  const r = await fetch('https://api.github.com/repos/' + env.JOURNAL_REPO + path, Object.assign({}, init, {
    headers: {
      'Authorization': 'Bearer ' + env.GITHUB_TOKEN,
      'Accept': 'application/vnd.github+json',
      'User-Agent': 'sunday-relay',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    }
  }));
  return r;
}

async function saveNotes(env, snap) {
  // Refuse to write anywhere that is not private.
  const repo = await gh(env, '');
  if (!repo.ok) throw new Error('cannot read journal repo (' + repo.status + ')');
  if ((await repo.json()).private !== true) throw new Error('journal repo is not private; refusing to write');

  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await gh(env, '/contents/' + PATH);
    let old = null, sha;
    if (cur.ok) { const j = await cur.json(); sha = j.sha; old = JSON.parse(b64decode(j.content)); }
    else if (cur.status !== 404) throw new Error('read failed (' + cur.status + ')');

    const merged = merge(old, snap);
    const before = old ? JSON.stringify(strip(old)) : '';
    if (before === JSON.stringify(strip(merged))) return { ok: true, changed: false };

    const n = merged.notes.length;
    const put = await gh(env, '/contents/' + PATH, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'App sync: ' + n + ' note' + (n === 1 ? '' : 's') + ', ' + merged.visited.length + ' visited, ' + merged.chats.length + ' chat' + (merged.chats.length === 1 ? '' : 's'),
        content: b64encode(JSON.stringify(merged, null, 1) + '\n'),
        sha
      })
    });
    if (put.ok) return { ok: true, changed: true, notes: n };
    if (put.status !== 409 && put.status !== 422) throw new Error('write failed (' + put.status + ')');
  }
  throw new Error('write kept conflicting; try again');
}

// Keep everything ever synced: a note or visit cleared on the phone stays in the journal repo.
function merge(old, snap) {
  old = old || {};
  const byKey = (lists, key, id) => {
    const m = {};
    id = id || 'slug';
    lists.forEach(list => (list || []).forEach(x => {
      if (!x || !x[id]) return;
      const p = m[x[id]];
      if (!p || (x[key] || '') >= (p[key] || '')) m[x[id]] = x;
    }));
    return Object.keys(m).map(k => m[k]).sort((a, b) => (a[key] || '').localeCompare(b[key] || ''));
  };
  return {
    app: 'sunday-at-the-museum', version: snap.version || 2,
    synced: new Date().toISOString(), exported: snap.exported,
    visited: byKey([old.visited, snap.visited], 'at'),
    bookmarks: snap.bookmarks || [],
    notes: byKey([old.notes, snap.notes], 'updated'),
    chats: byKey([old.chats, snap.chats], 'updated', 'id')
  };
}
const strip = o => Object.assign({}, o, { synced: null, exported: null });

function b64encode(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decode(s) {
  const bin = atob(s.replace(/\n/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
async function same(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

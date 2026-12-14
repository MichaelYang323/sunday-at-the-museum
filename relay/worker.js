/* Sunday at the Museum relay: a Cloudflare Worker between the public app and the private journal repo.

   The app (public GitHub Pages) never holds a GitHub token. It sends its notes here with a passphrase
   that lives only on the phone; this Worker holds the token as a secret and writes to the private repo.

   Routes (versioned so V3 can add /v1/chat beside them):
     GET  /v1/health  -> {ok:true}                (no passphrase; used by the app's "Test" button)
     POST /v1/notes   -> merge the app snapshot into app-sync/latest.json in the private repo

   Settings (Cloudflare dashboard -> the Worker -> Settings -> Variables and Secrets):
     RELAY_KEY     secret  the passphrase you also type into the app once
     GITHUB_TOKEN  secret  fine-grained token: only the sunday-journal repo, Contents read and write
     JOURNAL_REPO  text    MichaelYang323/sunday-journal
     APP_ORIGIN    text    https://michaelyang323.github.io
*/

const PATH = 'app-sync/latest.json';
const MAX_BODY = 512 * 1024;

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
    if (url.pathname === '/v1/health') return reply(200, { ok: true, service: 'sunday-relay', version: 1 });

    if (!env.RELAY_KEY || !env.GITHUB_TOKEN || !env.JOURNAL_REPO) return reply(500, { error: 'relay not configured' });
    const auth = request.headers.get('Authorization') || '';
    if (!(await same(auth, 'Bearer ' + env.RELAY_KEY))) return reply(401, { error: 'wrong passphrase' });

    if (url.pathname === '/v1/notes' && request.method === 'POST') {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, { error: 'too large' });
      let snap;
      try { snap = JSON.parse(text); } catch (e) { return reply(400, { error: 'not JSON' }); }
      if (!snap || snap.app !== 'sunday-at-the-museum') return reply(400, { error: 'not an app export' });
      try { return reply(200, await saveNotes(env, snap)); }
      catch (e) { return reply(502, { error: String(e.message || e) }); }
    }
    // V3 will add: POST /v1/chat (model key held here as a secret, never in the app).
    return reply(404, { error: 'not found' });
  }
};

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
        message: 'App sync: ' + n + ' note' + (n === 1 ? '' : 's') + ', ' + merged.visited.length + ' visited',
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
  const byKey = (lists, key, newer) => {
    const m = {};
    lists.forEach(list => (list || []).forEach(x => {
      if (!x || !x.slug) return;
      const p = m[x.slug];
      if (!p || (x[key] || '') >= (p[key] || '')) m[x.slug] = x;
    }));
    return Object.keys(m).map(k => m[k]).sort((a, b) => (a[key] || '').localeCompare(b[key] || ''));
  };
  return {
    app: 'sunday-at-the-museum', version: snap.version || 2,
    synced: new Date().toISOString(), exported: snap.exported,
    visited: byKey([old.visited, snap.visited], 'at'),
    bookmarks: snap.bookmarks || [],
    notes: byKey([old.notes, snap.notes], 'updated')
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

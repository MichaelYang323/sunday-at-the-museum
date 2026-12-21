# Notes relay

Sends the notes, visits and bookmarks you make in the app to your **private** `sunday-journal` repo,
so you no longer need "Export my history". It is a small Cloudflare Worker (free plan) that holds a
GitHub token; the public app never sees the token.

```
iPhone app ──(passphrase)──> Cloudflare Worker ──(GitHub token)──> sunday-journal/app-sync/latest.json
```

- The app keeps working offline. Notes save on the phone first; the app syncs a few seconds after you
  stop typing, when you leave the app, and when the phone comes back online.
- The Worker merges: a note or visit cleared on the phone stays in the journal repo.
- It refuses to write if `sunday-journal` is ever not private.
- The relay address and passphrase are typed once on the phone (☆ page) and live only there.
  Nothing secret is in this public repo.
- Routes are versioned: `/v1/health`, `/v1/notes`, and `/v1/chat` for the in-museum **Ask** chat (V3),
  whose Claude API key is one more Worker secret (setup step 4 below).

## One-time setup (about 15 minutes)

Button names below are from Cloudflare's and GitHub's dashboards as of Dec 2026; they move
occasionally, but the steps stay the same.

### 1. GitHub token (only for sunday-journal)

1. GitHub → your avatar → **Settings** → **Developer settings** → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. Name: `sunday-relay`. Expiration: 1 year (put a reminder in your calendar to renew it).
3. Repository access: **Only select repositories** → `sunday-journal`.
4. Permissions → Repository permissions → **Contents: Read and write**. (Metadata: read-only is
   added automatically.) Nothing else.
5. **Generate token** and copy it (starts with `github_pat_`). You'll paste it in step 2.6.

### 2. Cloudflare Worker

1. Sign up free at <https://dash.cloudflare.com/sign-up> (no card needed for Workers' free plan).
2. In the dashboard: **Workers & Pages** → **Create** → **Create Worker** (the "Hello World" starter).
3. Name it `sunday-relay` → **Deploy**.
4. **Edit code**: delete what's there, paste all of [`worker.js`](worker.js), then **Deploy**.
5. Make up a passphrase: a few random words is fine, e.g. `velvet-orchard-lantern-42`.
6. Go to the Worker's **Settings** → **Variables and Secrets** → **Add**, four times:

   | Type | Name | Value |
   |---|---|---|
   | Secret | `GITHUB_TOKEN` | the `github_pat_…` token from step 1 |
   | Secret | `RELAY_KEY` | your passphrase |
   | Text | `JOURNAL_REPO` | `MichaelYang323/sunday-journal` |
   | Text | `APP_ORIGIN` | `https://michaelyang323.github.io` |

   Then **Deploy** (or Save) so the values take effect.
7. Copy the Worker's address, shown on its page: `https://sunday-relay.<your-name>.workers.dev`.
   Opening `…/v1/health` in a browser should show `{"ok":true,…}`.

### 3. On the iPhone

Open the app → ☆ → **Sync to my journal** → paste the Worker address and type the passphrase →
**Save and sync**. "Last synced …" means it worked; a wrong passphrase is refused and not saved.

### 4. Ask (the in-museum chat)

The **Ask** button (top bar, and on every work and gallery page) sends your question, the guide page
you're on and your notes to the Worker, which asks Claude and returns a short answer. The key lives
only in Cloudflare. Conversations stay on the phone and sync to the journal repo with your notes.

1. Make a Claude API account at <https://platform.claude.com> (separate from your claude.ai login; it
   can use the same email). Under **Billing**, buy a small amount of prepaid credit, and under
   **Limits** set a monthly spend limit (e.g. $10) so nothing can run away.
2. **API keys** → **Create key**, name it `sunday-relay`, copy it (starts with `sk-ant-`). It is shown once.
3. Cloudflare → your `sunday-relay` Worker → **Edit code**: replace everything with the new
   [`worker.js`](worker.js) → **Deploy**. (Notes sync keeps working the same way.)
4. **Settings** → **Variables and Secrets** → **Add**: Type **Secret**, Name `ANTHROPIC_API_KEY`,
   Value the `sk-ant-…` key → **Deploy**.
5. Open `https://<your worker>/v1/health`: it should now say `"chat":true`.

Optional Worker text variables: `CHAT_MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` costs
roughly a fortieth as much and is a little less careful) and `CHAT_WEB` = `off` to stop it searching
the web. Rough cost with the default: a few cents for the first question on a page, about a cent
for follow-ups (the page is cached), plus about a cent per web search; a visit of 20–30 questions is
around a dollar.

**Photos (Dec 2026).** The Ask page has a 📷 Photo button: the phone shrinks the picture to 1280 px and
sends it with the question, so the chat can look at a detail the guide doesn't describe (about a cent more
per photo). Without a photo the chat says it can't see the work instead of guessing. This needs the
updated `worker.js`: Cloudflare → `sunday-relay` → **Edit code** → paste all of it → **Deploy**. Your
secrets stay as they are. Photos are not stored: the saved chat only marks the question "photo attached".

## Where the notes land

`sunday-journal/app-sync/latest.json` (notes, visits, bookmarks and Ask conversations), one commit
per sync that changed something. `journal.py
context` reads it together with `app-history.json`, so new galleries see your latest notes, and the
end-of-visit journal update can read it instead of an export.

## If something goes wrong

- Ask says "chat not configured": the `ANTHROPIC_API_KEY` secret is missing; "out of credit": add
  credit in the Claude Console; "wrong or revoked": make a new key and replace the secret.
- ☆ shows the last error. "wrong passphrase": retype it. "relay not configured": a secret is missing.
- "cannot read journal repo (401/403/404)": the token expired or lacks access to `sunday-journal`;
  make a new one (step 1) and replace `GITHUB_TOKEN`.
- To revoke everything: delete the token on GitHub. The app keeps notes on the phone regardless.

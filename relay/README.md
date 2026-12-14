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
- Routes are versioned (`/v1/notes`, `/v1/health`) so the V3 chat can be added as `/v1/chat`, with
  its model key stored as one more Worker secret.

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

## Where the notes land

`sunday-journal/app-sync/latest.json`, one commit per sync that changed something. `journal.py
context` reads it together with `app-history.json`, so new galleries see your latest notes, and the
end-of-visit journal update can read it instead of an export.

## If something goes wrong

- ☆ shows the last error. "wrong passphrase": retype it. "relay not configured": a secret is missing.
- "cannot read journal repo (401/403/404)": the token expired or lacks access to `sunday-journal`;
  make a new one (step 1) and replace `GITHUB_TOKEN`.
- To revoke everything: delete the token on GitHub. The app keeps notes on the phone regardless.

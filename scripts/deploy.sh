#!/usr/bin/env bash
# Publish site/ to the gh-pages branch of this repo's "origin" remote.
# GitHub Pages must be set to "Deploy from a branch: gh-pages / (root)" once
# (this script tries to do that with the gh CLI if it is logged in).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f site/index.html ] || { echo "site/ not built; run: python3 pipeline/build.py"; exit 1; }
REMOTE=$(git remote get-url origin 2>/dev/null || true)
[ -n "$REMOTE" ] || { echo "No 'origin' remote. Create a GitHub repo and: git remote add origin <url>"; exit 1; }

TMP=$(mktemp -d)
cp -R site/. "$TMP/"
cd "$TMP"
git init -q
git checkout -q -b gh-pages
git add -A
git -c user.name="museum-guide" -c user.email="museum-guide@users.noreply.github.com" commit -q -m "Deploy $(date -u +%Y-%m-%dT%H:%MZ)"
for i in 1 2 3 4; do
  if git push -f "$REMOTE" gh-pages; then break; fi
  echo "push failed, retrying in $((2**i))s"; sleep $((2**i))
done
cd - >/dev/null
rm -rf "$TMP"

# Enable Pages on gh-pages if gh is available and logged in (no-op if already enabled)
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  REPO=$(gh repo view --json nameWithOwner -q .nameWithOwner)
  gh api -X POST "repos/$REPO/pages" -f "source[branch]=gh-pages" -f "source[path]=/" >/dev/null 2>&1 || true
  echo "Pages URL: $(gh api "repos/$REPO/pages" -q .html_url 2>/dev/null || echo 'check repo Settings > Pages')"
fi

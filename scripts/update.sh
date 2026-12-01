#!/usr/bin/env bash
# Run on the Pi, from the git clone, after pushing from your laptop:  bash scripts/update.sh
#
# The clone lives in your home folder. nginx can't read that, so the site is served from a copy:
#   SITE_DIR (default /var/www/app-store/public). Set SITE_DIR=... to use another folder.
#
# - git pull (fast-forward only, so it never makes merge commits on the Pi)
# - copies public/ to SITE_DIR, leaving SITE_DIR/apks/ alone (APKs aren't in git)
# - points apks/<id>-latest.apk at each app's newest release in apps.json
# - lists releases whose APK isn't on the Pi yet (copy those with scp, see README)
# - reloads nginx when deploy/nginx.conf changed (sites-enabled links to the file in this clone)
set -euo pipefail
cd "$(dirname "$0")/.."
SITE_DIR="${SITE_DIR:-/var/www/app-store/public}"
# rsync --delete below empties whatever this points at, so insist on a site's public/ folder
[[ "$SITE_DIR" == /*/public ]] || { echo "SITE_DIR must be an absolute path ending in /public, got: $SITE_DIR" >&2; exit 1; }
SUDO=""; [[ -w "$(dirname "$SITE_DIR")" ]] || SUDO="sudo"

before=$(git rev-parse HEAD)
git pull --ff-only
after=$(git rev-parse HEAD)

$SUDO mkdir -p "$SITE_DIR/apks"
# --delete drops files removed from the repo. Excluded apks/ is never touched by it.
$SUDO rsync -a --delete --exclude /apks/ public/ "$SITE_DIR/"
echo "Copied public/ to $SITE_DIR"

$SUDO python3 - "$SITE_DIR" <<'PY'
import json, os, sys
site = sys.argv[1]
c = json.load(open(os.path.join(site, "apps.json")))
missing = []
for app in c["apps"]:
    rels = app.get("releases", [])
    here = [r for r in rels if os.path.isfile(os.path.join(site, r["file"]))]
    missing += [r["file"] for r in rels if r not in here]
    # newest release whose APK is actually here, so the link never points at a missing file
    if here:
        link = os.path.join(site, "apks", f"{app['id']}-latest.apk")
        if os.path.lexists(link):
            os.remove(link)
        os.symlink(os.path.basename(here[0]["file"]), link)
if missing:
    print("\nAPKs listed in apps.json but not on this Pi yet. Copy them from your laptop:")
    for f in missing:
        print(f"  scp public/{f} <pi>:/tmp/ && ssh <pi> sudo mv /tmp/{os.path.basename(f)} {site}/apks/")
else:
    print("All APKs are here.")
PY

if [[ "$before" != "$after" ]] && git diff --name-only "$before" "$after" | grep -q '^deploy/nginx.conf$'; then
  echo "deploy/nginx.conf changed. Reloading nginx."
  sudo nginx -t && sudo systemctl reload nginx
fi
echo "Up to date: $(git log -1 --format='%h %s')"

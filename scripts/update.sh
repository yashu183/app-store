#!/usr/bin/env bash
# Run on the Pi after pushing from your laptop:  ~/…/app-store/scripts/update.sh  (or: bash scripts/update.sh)
#
# - git pull (fast-forward only, so it never makes merge commits on the Pi)
# - points public/apks/<id>-latest.apk at each app's newest release in apps.json
# - lists releases whose APK isn't on the Pi yet (copy those with scp, see README)
# - says when deploy/nginx.conf changed, since nginx needs a reload for that
set -euo pipefail
cd "$(dirname "$0")/.."

before=$(git rev-parse HEAD)
git pull --ff-only
after=$(git rev-parse HEAD)

mkdir -p public/apks
python3 - <<'PY'
import json, os
c = json.load(open("public/apps.json"))
missing = []
for app in c["apps"]:
    rels = app.get("releases", [])
    for r in rels:
        if not os.path.isfile(os.path.join("public", r["file"])):
            missing.append(r["file"])
    # newest release whose APK is actually here, so the link never points at a missing file
    here = [r for r in rels if os.path.isfile(os.path.join("public", r["file"]))]
    if here:
        link = os.path.join("public", "apks", f"{app['id']}-latest.apk")
        if os.path.lexists(link):
            os.remove(link)
        os.symlink(os.path.basename(here[0]["file"]), link)
if missing:
    print("\nAPKs listed in apps.json but not on this Pi yet. Copy them from your laptop:")
    for f in missing:
        print(f"  scp public/{f} <pi>:{os.getcwd()}/public/apks/")
else:
    print("All APKs are here.")
PY

if [[ "$before" != "$after" ]] && git diff --name-only "$before" "$after" | grep -q '^deploy/nginx.conf$'; then
  echo
  echo "deploy/nginx.conf changed. Reload nginx:  sudo nginx -t && sudo systemctl reload nginx"
fi
echo "Up to date: $(git log -1 --format='%h %s')"

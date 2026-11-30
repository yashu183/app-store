#!/usr/bin/env python3
"""Manage APK releases in the store.

Add a release (version is read from the build's output-metadata.json when it's next to the APK):
    python3 scripts/release.py spends ../spend-tracking/android/app/build/outputs/apk/release/app-release.apk \\
        --notes "Faster SMS scan" --notes "Fixed HDFC card alerts"

Add an older build you released earlier (keeps the history in order):
    python3 scripts/release.py spends old.apk --version 0.9 --version-code 0 --date 2026-11-01

Show an app's history:
    python3 scripts/release.py --list spends

Every APK is kept in public/apks/<id>-<version>.apk. public/apks/<id>-latest.apk always points at the newest.
Only the Python standard library is used, so it runs on a stock Raspberry Pi OS.
"""
import argparse
import datetime
import hashlib
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
CATALOG = os.path.join(PUBLIC, "apps.json")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load():
    with open(CATALOG, encoding="utf-8") as f:
        return json.load(f)


def save(catalog):
    tmp = CATALOG + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(catalog, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, CATALOG)


def build_metadata(apk):
    """versionName / versionCode from Gradle's output-metadata.json beside the APK, if there is one."""
    meta = os.path.join(os.path.dirname(os.path.abspath(apk)), "output-metadata.json")
    try:
        with open(meta, encoding="utf-8") as f:
            data = json.load(f)
        el = next(e for e in data["elements"] if e.get("outputFile") == os.path.basename(apk))
        return el.get("versionName"), el.get("versionCode")
    except (OSError, ValueError, KeyError, StopIteration):
        return None, None


def list_releases(catalog, app_id):
    app = find_app(catalog, app_id)
    rels = app.get("releases", [])
    if not rels:
        print(f"{app['name']}: no releases yet")
        return
    print(f"{app['name']} ({len(rels)} release{'s' if len(rels) != 1 else ''})")
    for i, r in enumerate(rels):
        tag = "  latest" if i == 0 else ""
        exists = os.path.isfile(os.path.join(PUBLIC, r["file"]))
        print(f"  {r['version']:<10} code {r.get('versionCode', '?'):<5} {r['date']}  {r['size'] / 1e6:5.1f} MB"
              f"{'' if exists else '  (APK FILE MISSING)'}{tag}")
        for n in r.get("notes", []):
            print(f"      - {n}")


def find_app(catalog, app_id):
    app = next((x for x in catalog["apps"] if x["id"] == app_id), None)
    if app is None:
        sys.exit(f"no app with id '{app_id}' in apps.json. Add its entry first (see README).")
    return app


def add_release(catalog, a):
    app = find_app(catalog, a.app)
    if app.get("kind") != "apk":
        sys.exit(f"'{a.app}' is a {app.get('kind')} app, not an apk")
    if not a.apk.endswith(".apk") or not os.path.isfile(a.apk):
        sys.exit(f"not an .apk file: {a.apk}")

    meta_name, meta_code = build_metadata(a.apk)
    version = a.version or meta_name
    if not version:
        sys.exit("couldn't read the version from the build. Pass --version.")
    releases = app.setdefault("releases", [])
    prev_code = max((r.get("versionCode", 0) for r in releases), default=0)
    code = a.version_code if a.version_code is not None else (meta_code if meta_code is not None else prev_code + 1)

    existing = next((r for r in releases if r["version"] == version), None)
    if existing and not a.replace:
        sys.exit(f"{a.app} {version} is already released. Bump versionName/versionCode in build.gradle, "
                 f"or pass --replace to overwrite it.")
    if existing:
        releases.remove(existing)
        prev_code = max((r.get("versionCode", 0) for r in releases), default=0)
    if not a.date and releases and code <= prev_code:
        sys.exit(f"versionCode {code} isn't higher than the latest ({prev_code}). Android won't install it as an "
                 f"update. Raise versionCode in android/app/build.gradle, or pass --version-code.")

    name = f"{a.app}-{version}.apk"
    dest = os.path.join(PUBLIC, "apks", name)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    shutil.copyfile(a.apk, dest)

    release = {
        "version": version,
        "versionCode": code,
        "date": a.date or datetime.date.today().isoformat(),
        "file": f"apks/{name}",
        "size": os.path.getsize(dest),
        "sha256": sha256(dest),
        "notes": a.notes or [f"Version {version}."],
    }
    releases.append(release)
    releases.sort(key=lambda r: (r.get("versionCode", 0), r["date"]), reverse=True)

    newest = releases[0]
    latest = os.path.join(PUBLIC, "apks", f"{a.app}-latest.apk")
    if os.path.lexists(latest):
        os.remove(latest)
    os.symlink(os.path.basename(newest["file"]), latest)

    save(catalog)
    print(f"Added {app['name']} {version} (code {code}, {release['size'] / 1e6:.1f} MB)")
    print(f"  public/{release['file']}")
    print(f"  sha256 {release['sha256']}")
    print(f"  latest is now {newest['version']}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("app", help="app id in apps.json, e.g. spends")
    p.add_argument("apk", nargs="?", help="path to the signed .apk")
    p.add_argument("--list", action="store_true", help="show the app's releases and stop")
    p.add_argument("--version", help="versionName (default: read from output-metadata.json)")
    p.add_argument("--version-code", type=int, help="versionCode (default: from the build, else previous + 1)")
    p.add_argument("--date", help="release date YYYY-MM-DD, for adding an older build (default: today)")
    p.add_argument("--notes", action="append", default=[], help="a line of release notes (repeatable)")
    p.add_argument("--replace", action="store_true", help="overwrite a release with the same version")
    a = p.parse_args()

    catalog = load()
    if a.list:
        list_releases(catalog, a.app)
    elif a.apk:
        if a.date:
            datetime.date.fromisoformat(a.date)
        add_release(catalog, a)
    else:
        p.error("give an APK to release, or --list")


if __name__ == "__main__":
    main()

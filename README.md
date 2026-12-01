# Yashu Apps

A small, static app store for my own apps, hosted on the Raspberry Pi. Visitors can read about each app, see its full version history and download the Android APKs. The site itself never mentions where it's hosted.

No build step and no backend. It's plain HTML, CSS and JS that reads `public/apps.json`, served by nginx.
The look follows [Expo's DESIGN.md](https://github.com/VoltAgent/awesome-design-md/tree/main/design-md/expo): a white canvas, near-black ink, black buttons, Inter type, and a sky-blue wash behind the hero. Light and dark themes: it follows the system until the visitor picks one with the switch in the top bar (remembered in the browser).

```
public/
  index.html            page shell
  apps.json             ← the catalog: every app, its text and its releases
  assets/               store.css, store.js, theme.js, qrcode.js (MIT), fonts (Inter, JetBrains Mono)
  icons/                app icons
  apks/                 every APK ever released (git-ignored), plus <id>-latest.apk symlinks
  privacy/              privacy policies
scripts/release.py      adds an APK release to the catalog
scripts/update.sh       run on the Pi: git pull, copy the site to nginx, APK links
deploy/nginx.conf       nginx site config (APK MIME type, caching, headers)
docker-compose.yml      local preview on port 8090 (not used on the Pi)
```

Pages: `/` all apps · `/<app-id>` an app's details and version history · `/install` the guide to installing APKs. Old `/#/<route>` links redirect to the clean path.

## Where things live

| What | Where | In git? |
|---|---|---|
| Site code, `apps.json`, icons, scripts | GitHub, cloned to your home folder on the Pi (e.g. `~/Yashu/app-store`) | Yes. `apps.json` is the record of every release. |
| The live site | `/var/www/app-store/public` on the Pi, a copy of the clone's `public/` | No. `update.sh` refreshes it. |
| APK files | `public/apks/` on your laptop, `/var/www/app-store/public/apks/` on the Pi | No (`.gitignore`). Copied to the Pi with `scp`. |

The Pi's own nginx serves `/var/www/app-store/public`. No Docker on the Pi. nginx can't read your home folder, which is why the site is copied out of the clone rather than served from it. The nginx config itself is a symlink into the clone, so a pull updates it and only a reload is needed.

## Set up the Pi (once)

```bash
git clone <your GitHub repo URL> ~/Yashu/app-store
sudo ln -s ~/Yashu/app-store/deploy/nginx.conf /etc/nginx/sites-enabled/app-store
bash ~/Yashu/app-store/scripts/update.sh      # copies public/ to /var/www/app-store/public
sudo nginx -t && sudo systemctl reload nginx
```

Then, from the laptop, copy the APKs over (only needed once for the existing ones). `/var/www` belongs to root, so go through `/tmp`:

```bash
scp public/apks/*.apk <pi>:/tmp/
ssh <pi> 'sudo mv /tmp/*.apk /var/www/app-store/public/apks/'
```

and run `update.sh` once more on the Pi to set up the `-latest` links.
Point `apps.yashu.fun` at the Pi with HTTPS like your other subdomains (`sudo certbot --nginx -d apps.yashu.fun`, or a Cloudflare Tunnel entry to `http://localhost:8095`).

## Update the Pi

After pushing from the laptop:

```bash
ssh <pi> 'bash ~/Yashu/app-store/scripts/update.sh'
```

It pulls, copies `public/` to `/var/www/app-store/public` (leaving `apks/` alone), refreshes the `-latest` APK links, lists any APK in `apps.json` that isn't on the Pi yet, and reloads nginx if `deploy/nginx.conf` changed. It uses `sudo` for the copy, so it may ask for your password. CSS, JS and HTML are served with `no-cache`, so Cloudflare and browsers pick up the new files straight away.

**Preview on your laptop**: `docker compose up -d`, then open http://localhost:8090. It uses the same nginx config.

## Release a new version of an app

1. In Spends, raise `versionCode` (and `versionName`) in `android/app/build.gradle`, then build the signed APK. Always use the same key, or Android won't install it over the old one.
2. Add it to the store:
   ```bash
   python3 scripts/release.py spends ../spend-tracking/android/app/build/outputs/apk/release/app-release.apk \
     --notes "Faster SMS scan" --notes "Fixed HDFC card alerts"
   ```
3. Push the catalog, copy the APK, update the Pi:
   ```bash
   git add public/apps.json && git commit -m "Spends 1.1" && git push
   scp public/apks/spends-1.1.apk <pi>:/tmp/
   ssh <pi> 'sudo mv /tmp/spends-1.1.apk /var/www/app-store/public/apks/'
   ssh <pi> 'bash ~/Yashu/app-store/scripts/update.sh'
   ```

Installed copies of Spends see the new version the next time they open (at most once a day), or straight away with **Check now**.

What `release.py` does: copies the APK to `public/apks/spends-<version>.apk`, points `spends-latest.apk` at it, and puts the release (size, SHA-256, date, notes) at the top of the app's history in `apps.json`.

- The version and build number are read from Gradle's `output-metadata.json` next to the APK. `--version` is only needed for APKs built elsewhere.
- It refuses a build number that isn't higher than the last one, because Android wouldn't install it as an update.
- `python3 scripts/release.py --list spends` prints the history. `--date 2026-10-01` adds an older build after the fact.

Shareable link to the newest build: `https://apps.yashu.fun/apks/spends-latest.apk`.

## Add a new app

1. Put its icon in `public/icons/` (512×512 PNG or SVG).
2. Add an entry to `apps` in `public/apps.json`. Copy the `spends` entry.
   - `kind`: `"apk"` (download). `"pwa"` also works for a web app: set `url`, plus `demo` and `source` if you have them.
   - `summary`: paragraphs. `features`: `{title, text}`. `permissions`: `{name, why}`. `install`: steps, which may use `<b>`.
   - `screens` (optional): `{light, dark, caption}` per screenshot, files in `public/screens/<id>/`. `dark` is shown when the visitor's system is in dark mode. Convert phone PNGs with `cwebp -q 80 in.png -o out.webp`.
   - `signer`: SHA-256 of the signing certificate. Get it with `apksigner verify --print-certs app.apk`.
   - Leave `releases` as `[]` and add the first one with `scripts/release.py`.
3. Order in `apps` is the order on the page.

## Notes

- Every APK is listed with its SHA-256, and each Android app's page shows its signing certificate, so people can check the file.
- `apps.json` is served with `no-cache`, and versioned APKs are cached for a year (they never change).
- On a computer, each app page shows a QR code that downloads the APK on a phone.

// Yashu Apps — renders apps.json. Routes: /  ·  /<app-id>  ·  /install
(() => {
  // Old links used #/<route>. Move them, and any trailing slash, to the clean path
  // before anything below resolves a relative URL against the address.
  if (location.hash.startsWith("#/")) history.replaceState(null, "", "/" + location.hash.slice(2).replace(/\/+$/, ""));
  else if (location.pathname.length > 1 && location.pathname.endsWith("/")) history.replaceState(null, "", location.pathname.replace(/\/+$/, "") + location.hash);
  const here = () => decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, ""));

  const view = document.getElementById("view");
  let catalog = null;

  const icons = {
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    android: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.6 9.48 19.44 6.3a.38.38 0 0 0-.66-.38l-1.87 3.23a11.43 11.43 0 0 0-9.82 0L5.22 5.92a.38.38 0 0 0-.66.38L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52ZM7 15.25A1.25 1.25 0 1 1 8.25 14 1.25 1.25 0 0 1 7 15.25Zm10 0A1.25 1.25 0 1 1 18.25 14 1.25 1.25 0 0 1 17 15.25Z"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="M12 8v4M12 16h.01"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // apps.json is ours, but only a few inline tags are allowed in install steps.
  const rich = (s) => esc(s).replace(/&lt;(\/?)(b|i|code)&gt;/g, "<$1$2>");
  const mb = (n) => (n / 1e6).toFixed(1) + " MB";
  const day = (d) => new Date(d + "T00:00:00");
  const fmtDate = (d) => day(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const fmtShort = (d) => day(d).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
  const todayISO = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  function ago(d) {
    const n = daysBetween(d, todayISO());
    if (n < 1) return "today";
    if (n < 30) return rtf.format(-n, "day");
    if (n < 365) return rtf.format(-Math.round(n / 30), "month");
    return rtf.format(-Math.round(n / 365), "year");
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const latest = (app) => (app.releases && app.releases[0]) || null;
  const abs = (path) => new URL(path, location.origin + "/").href;
  const isAndroid = /Android/i.test(navigator.userAgent);
  const EXT = 'target="_blank" rel="noopener noreferrer"'; // external links open in a new tab

  function kindLabel(app, short) {
    return app.kind === "apk"
      ? `<span class="kind">${icons.android}Android app</span>`
      : `<span class="kind">${icons.web}${short ? "Web app" : "Web app · installable"}</span>`;
  }

  function downloadLink(app, r, cls, label) {
    return `<a class="${cls}" href="${esc(r.file)}" download="${esc(app.id)}-${esc(r.version)}.apk" data-dl="${esc(app.name)} ${esc(r.version)}">${icons.download}${label}</a>`;
  }

  function primaryAction(app, small) {
    const cls = "btn btn-primary" + (small ? " btn-sm" : "");
    if (app.kind === "apk") {
      const r = latest(app);
      if (!r) return `<span class="btn btn-secondary${small ? " btn-sm" : ""}" aria-disabled="true">Coming soon</span>`;
      return downloadLink(app, r, cls, small ? "Download" : `Download APK <span class="sub">${mb(r.size)}</span>`);
    }
    return `<a class="${cls}" href="${esc(app.url)}" ${EXT}>${icons.open}Open app</a>`;
  }

  // ---------- Home ----------
  function renderHome() {
    const { store, apps } = catalog;
    const newest = apps.map(latest).filter(Boolean).map((r) => r.date).sort().pop();
    const releaseCount = apps.reduce((n, a) => n + (a.releases || []).length, 0);

    view.innerHTML = `
      <section class="hero">
        <div class="wrap">
          <span class="pill rise">Free · No ads · No sign-up</span>
          <h1 class="rise rise-2">${esc(store.tagline)}</h1>
          <p class="lead rise rise-3">${esc(store.intro)}</p>
          <div class="cta rise rise-4">
            <a class="btn btn-primary" href="#apps">Browse apps</a>
            <a class="btn btn-secondary" href="/install">How to install an APK</a>
          </div>
          <div class="hero-stats rise rise-4">
            <div><b>${apps.length}</b><span>${apps.length === 1 ? "app" : "apps"}</span></div>
            <div><b>${releaseCount}</b><span>${releaseCount === 1 ? "release" : "releases"}</span></div>
            ${newest ? `<div><b>${esc(fmtDate(newest))}</b><span>last update</span></div>` : ""}
          </div>
        </div>
        <a class="scroll-cue" href="#apps" aria-label="Scroll to the apps"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></a>
      </section>

      <section class="section" id="apps">
        <div class="wrap">
          <div class="section-head">
            <div><span class="label">The shelf</span><h2>All apps</h2></div>
          </div>
          <div class="grid">${apps.map(card).join("")}</div>
        </div>
      </section>

      <section class="band">
        <div class="wrap">
          <span class="label">Why not the Play Store</span>
          <h2 style="font-size:28px;letter-spacing:-0.84px;margin-top:8px">Straight from the person who built it</h2>
          <div class="steps">
            <div class="step"><b>No middleman.</b> Each APK is signed by me and downloaded straight from here. The SHA-256 of every file is listed so you can check it.</div>
            <div class="step"><b>Your data stays yours.</b> The apps keep your data on your phone. Nothing is sent to me.</div>
            <div class="step"><b>Every version kept.</b> Each update is listed with its date and what changed, and older versions stay downloadable.</div>
          </div>
        </div>
      </section>`;
  }

  function card(app) {
    const r = latest(app);
    const facts = app.kind === "apk" && r
      ? `<b>Version ${esc(r.version)}  ·  ${mb(r.size)}</b><span title="${esc(fmtDate(r.date))}">Updated ${esc(ago(r.date))}</span>`
      : app.url ? `<b>${esc(new URL(app.url).host)}</b>` : "";
    return `
      <article class="card" style="--accent:${esc(app.accent || "")}">
        <div class="card-top">
          <img class="icon" src="${esc(app.icon)}" alt="" width="64" height="64" loading="lazy">
          <div>
            <h3><a href="/${esc(app.id)}">${esc(app.name)}</a></h3>
            <div class="meta"><span>${esc(app.category)}</span>${kindLabel(app, true)}</div>
          </div>
        </div>
        <p class="desc">${esc(app.tagline)}</p>
        <div class="card-foot">
          <div class="facts">${facts}</div>
          ${primaryAction(app, true)}
        </div>
      </article>`;
  }

  // ---------- Version timeline (app page) ----------
  function timeline(items, { full = true } = {}) {
    return `<ol class="timeline">${items.map(({ app, r, isLatest, prev }) => {
      const gap = prev ? daysBetween(prev.date, r.date) : null;
      const meta = [
        `<time datetime="${esc(r.date)}">${esc(fmtDate(r.date))}</time>`,
        `<span>${esc(ago(r.date))}</span>`,
        full ? `<span>Build ${esc(r.versionCode)}</span>` : "",
        `<span>${mb(r.size)}</span>`,
        full && gap !== null ? `<span>${gap === 0 ? "same day as" : plural(gap, "day", "days") + " after"} ${esc(prev.version)}</span>` : "",
      ].filter(Boolean).join("");
      return `
        <li class="tl-item${isLatest ? " is-latest" : ""}">
          <span class="tl-dot" aria-hidden="true"></span>
          <div class="tl-body">
            <div class="tl-head">
              <h3>
                <span>Version ${esc(r.version)}</span>
                ${isLatest ? '<span class="pill pill-latest">Latest</span>' : ""}
              </h3>
              ${downloadLink(app, r, "btn btn-secondary btn-sm", isLatest ? "Download" : "Download this version")}
            </div>
            <div class="tl-meta">${meta}</div>
            ${r.notes && r.notes.length ? `<ul class="tl-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
            ${full && r.sha256 ? `<div class="hash"><span>SHA-256</span><code title="${esc(r.sha256)}">${esc(r.sha256)}</code><button class="copy" data-copy="${esc(r.sha256)}" aria-label="Copy SHA-256" title="Copy">${icons.copy}</button></div>` : ""}
          </div>
        </li>`;
    }).join("")}</ol>`;
  }

  // ---------- Detail ----------
  function renderApp(app) {
    const r = latest(app);
    const isApk = app.kind === "apk";
    const rels = (app.releases || []).map((rel, i, arr) => ({ app, r: rel, isLatest: i === 0, prev: arr[i + 1] }));
    document.title = `${app.name} · ${catalog.store.name}`;

    const facts = isApk
      ? [
          ["Version", r ? r.version : "—"],
          ["Updated", r ? ago(r.date) : "—"],
          ["Releases", String(rels.length)],
          ["Requires", `Android ${app.minAndroid || "8.0"}+`],
        ]
      : [
          ["Type", "Web app (PWA)"],
          ["Works on", "Android, iPhone, desktop"],
          ["Host", new URL(app.url).host],
          ["Source", app.source ? "Open source" : "—"],
        ];

    const secondary = [];
    if (app.demo) secondary.push(`<a class="btn btn-secondary" href="${esc(app.demo)}" ${EXT}>Try the demo</a>`);
    if (app.source) secondary.push(`<a class="btn btn-secondary" href="${esc(app.source)}" ${EXT}>${icons.code}Source on GitHub</a>`);
    if (isApk && rels.length > 1) secondary.push(`<a class="btn btn-secondary" href="#history" data-scroll>Older versions</a>`);
    if (isApk && app.privacy) secondary.push(`<a class="btn btn-secondary" href="${esc(app.privacy)}">Privacy policy</a>`);

    const fine = isApk && r ? `v${esc(r.version)} · released ${esc(fmtDate(r.date))} · Android ${esc(app.minAndroid || "8.0")}+` : "Install from your browser menu";

    view.innerHTML = `
      <div class="wrap" style="--accent:${esc(app.accent || "")}">
        <a class="back" href="/">${icons.back}All apps</a>
        <section class="detail-hero">
          <div class="detail-top">
            <img class="icon icon-lg rise" src="${esc(app.icon)}" alt="${esc(app.name)} icon" width="96" height="96">
            <div class="rise rise-2">
              <h1>${esc(app.name)}</h1>
              <p class="tagline">${esc(app.tagline)}</p>
              <div class="chips"><span class="pill">${esc(app.category)}</span><span class="pill">${isApk ? "APK" : "PWA"}</span></div>
            </div>
            <div class="actions rise rise-3">
              ${primaryAction(app, false)}
              ${secondary.join("")}
              <p class="fine">${fine}</p>
            </div>
          </div>
          <div class="facts-row rise rise-4">${facts.map(([k, v]) => `<div><span class="label">${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>
        </section>

        <div class="layout">
          <div>
            ${screens(app)}

            ${isApk && r ? `
            <section class="block whatsnew">
              <div class="whatsnew-head">
                <h2>What's new</h2>
                <span>Version ${esc(r.version)} · ${esc(fmtDate(r.date))}</span>
              </div>
              <ul class="tl-notes">${(r.notes || []).map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
            </section>` : ""}

            <section class="block prose"><h2>About</h2>${(app.summary || []).map((p) => `<p>${esc(p)}</p>`).join("")}</section>

            ${app.features && app.features.length ? `
            <section class="block"><h2>What it does</h2>
              <div class="features">${app.features.map((f) => `<div class="feature"><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></div>`).join("")}</div>
            </section>` : ""}

            ${app.install && app.install.length ? `
            <section class="block"><h2>${isApk ? "Install" : "Add to your home screen"}</h2>
              <ol class="howto">${app.install.map((s) => `<li><span>${rich(s)}</span></li>`).join("")}</ol>
              ${isApk && !isAndroid ? `<p style="margin-top:16px;font-size:14px">On a computer? Scan the QR code with your Android phone, or see <a href="/install">the full guide</a>.</p>` : ""}
            </section>` : ""}

            ${app.permissions && app.permissions.length ? `
            <section class="block"><h2>Permissions, and why</h2>
              <div class="perm">${app.permissions.map((p) => `<div><b>${esc(p.name)}</b><span>${esc(p.why)}</span></div>`).join("")}</div>
            </section>` : ""}

            ${isApk && rels.length ? `
            <section class="block" id="history">
              <div class="whatsnew-head"><h2>Version history</h2><span>${plural(rels.length, "release", "releases")} since ${esc(fmtDate(rels[rels.length - 1].r.date))}</span></div>
              ${timeline(rels, { full: true })}
              ${rels.length > 1 ? `<div class="notice" style="margin-top:16px">${icons.shield}<span>To go back to an older version, back up in the app first, then uninstall and install the older APK. Android doesn't install an older version over a newer one.</span></div>` : ""}
            </section>` : ""}
          </div>

          <aside>${sidebar(app)}</aside>
        </div>
      </div>`;

    const qrTarget = view.querySelector("[data-qr]");
    if (qrTarget) drawQR(qrTarget, qrTarget.dataset.qr);
  }

  // Screenshots follow the site's theme (see theme.js). Tapping one opens it large.
  const isDark = () => document.documentElement.dataset.theme === "dark";
  const shotSrc = (s) => (isDark() && s.dark) || s.light;
  function screens(app) {
    const list = app.screens || [];
    if (!list.length) return "";
    return `
      <section class="block" aria-label="Screenshots">
        <div class="shots">${list.map((s, i) => `
          <figure class="shot">
            <button class="shot-open" data-shot="${i}" aria-label="Enlarge: ${esc(s.caption)}">
              <img src="${esc(shotSrc(s))}" data-light="${esc(s.light)}" data-dark="${esc(s.dark || s.light)}" alt="${esc(s.caption)}" width="824" height="1830" loading="${i < 3 ? "eager" : "lazy"}" decoding="async">
            </button>
            <figcaption>${esc(s.caption)}</figcaption>
          </figure>`).join("")}
        </div>
      </section>`;
  }

  let viewer = null;
  function openShot(app, i) {
    const list = app.screens;
    if (!viewer) {
      viewer = document.createElement("dialog");
      viewer.className = "viewer";
      viewer.innerHTML = `
        <button class="viewer-close" data-viewer="close" aria-label="Close">×</button>
        <button class="viewer-nav prev" data-viewer="-1" aria-label="Previous screenshot">‹</button>
        <figure><img alt=""><figcaption></figcaption></figure>
        <button class="viewer-nav next" data-viewer="1" aria-label="Next screenshot">›</button>`;
      document.body.append(viewer);
      viewer.addEventListener("click", (e) => {
        const b = e.target.closest("[data-viewer]");
        if (b) b.dataset.viewer === "close" ? viewer.close() : viewer.show_(+b.dataset.viewer);
        else if (e.target === viewer) viewer.close(); // backdrop
      });
      viewer.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") viewer.show_(1);
        if (e.key === "ArrowLeft") viewer.show_(-1);
      });
    }
    viewer.show_ = (step) => {
      viewer.i = (viewer.i + step + viewer.list.length) % viewer.list.length;
      const s = viewer.list[viewer.i];
      const img = viewer.querySelector("img");
      img.src = shotSrc(s);
      img.alt = s.caption;
      viewer.querySelector("figcaption").textContent = `${s.caption}  ·  ${viewer.i + 1} of ${viewer.list.length}`;
    };
    viewer.list = list;
    viewer.i = i;
    viewer.show_(0);
    viewer.showModal();
  }

  function sidebar(app) {
    const r = latest(app);
    const parts = [];
    if (app.kind === "apk" && r) {
      parts.push(`
        <div class="panel qr-panel"><div class="qr">
          <span class="label">On your phone</span>
          <div class="qr-box" data-qr="${esc(abs(r.file))}" role="img" aria-label="QR code that downloads ${esc(app.name)}"></div>
          <p>Scan with your Android camera to download.</p>
        </div></div>`);
    }
    if (app.kind === "pwa") {
      parts.push(`
        <div class="panel qr-panel"><div class="qr">
          <span class="label">On your phone</span>
          <div class="qr-box" data-qr="${esc(app.url)}" role="img" aria-label="QR code that opens ${esc(app.name)}"></div>
          <p>Scan to open it on your phone.</p>
        </div></div>`);
    }
    const rows = [];
    if (app.package) rows.push(["Package", `<code>${esc(app.package)}</code>`]);
    rows.push(["Category", esc(app.category)]);
    if (app.kind === "apk" && r) {
      rows.push(["Build", esc(r.versionCode)]);
      rows.push(["Released", esc(fmtDate(r.date))]);
      const first = app.releases[app.releases.length - 1];
      if (first !== r) rows.push(["First release", esc(fmtDate(first.date))]);
    }
    if (app.url) rows.push(["Address", `<a href="${esc(app.url)}" ${EXT}>${esc(new URL(app.url).host)}</a>`]);
    rows.push(["Developer", `<a href="${esc(catalog.store.portfolio)}" ${EXT}>${esc(catalog.store.owner)} </a>`]);
    parts.push(`<div class="panel"><dl class="kv">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl></div>`);
    if (app.signer) {
      parts.push(`
        <div class="panel dark-card">
          <h3>Signing certificate</h3>
          <p style="margin-bottom:8px">Every version is signed with the same key. Android refuses an update signed by anyone else.</p>
          <code class="mono" style="font-size:11px">${esc(app.signer.match(/.{1,2}/g).join(":").toUpperCase())}</code>
        </div>`);
    }
    return parts.join("");
  }

  function drawQR(el, text) {
    if (typeof qrcode !== "function") return;
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    el.innerHTML = `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="#000"/></svg>`;
  }

  // ---------- Install guide ----------
  function renderInstall() {
    document.title = `How to install · ${catalog.store.name}`;
    view.innerHTML = `
      <div class="wrap">
        <a class="back" href="/">${icons.back}All apps</a>
        <section class="detail-hero" style="padding-bottom:24px">
          <span class="label">Guide</span>
          <h1 class="page-title">Installing an APK</h1>
          <p class="tagline" style="font-size:18px;margin-top:12px;max-width:56ch">Apps here aren't on the Play Store, so Android asks you to confirm once. It takes about a minute.</p>
        </section>
        <div class="layout" style="padding-top:0">
          <div>
            <section class="block"><h2>On Android</h2>
              <ol class="howto">
                <li><span>Open this page on your phone and tap <b>Download APK</b> on the app you want.</span></li>
                <li><span>When the download finishes, tap the notification, or open <b>Files → Downloads</b> and tap the APK.</span></li>
                <li><span>Android says your browser isn't allowed to install apps. Tap <b>Settings</b>, turn on <b>Allow from this source</b>, then go back.</span></li>
                <li><span>Tap <b>Install</b>. If Play Protect asks, tap <b>More details → Install anyway</b>. It flags any app it hasn't seen on the Play Store.</span></li>
                <li><span>Open the app. You can turn <b>Allow from this source</b> off again afterwards.</span></li>
              </ol>
            </section>
            <section class="block"><h2>Updating</h2>
              <div class="prose"><p>Each app's page lists every version with what changed. Download the new version and install it over the old one. Your data is kept, because every version is signed with the same key. If Android says the package conflicts with an existing one, the file isn't from here: don't install it.</p></div>
            </section>
            <section class="block"><h2>"Restricted setting"</h2>
              <div class="notice">${icons.shield}<span>Android 13 and newer blocks sensitive permissions, like SMS or notification access, for apps installed outside the Play Store. To allow them: <b>Settings → Apps → the app → ⋮ → Allow restricted settings</b>, then turn the permission on again.</span></div>
            </section>
            <section class="block"><h2>Check the file (optional)</h2>
              <div class="prose"><p>Every version lists its SHA-256 in its version history. On a computer you can compare it with:</p></div>
              <div class="dark-card" style="margin-top:12px"><code>shasum -a 256 spends-1.0.apk</code></div>
            </section>
          </div>
          <aside>
            <div class="panel">
              <span class="label">Apps</span>
              <div style="display:grid;gap:12px;margin-top:12px">
                ${catalog.apps.map((a) => `<a href="/${esc(a.id)}" style="display:flex;gap:12px;align-items:center;color:var(--ink)"><img class="icon" style="width:40px;height:40px;border-radius:10px" src="${esc(a.icon)}" alt=""><span><b style="font-weight:600">${esc(a.name)}</b><br><span style="color:var(--muted);font-size:13px">${a.kind === "apk" ? "Android" : "Web app"}</span></span></a>`).join("")}
              </div>
            </div>
          </aside>
        </div>
      </div>`;
  }

  function renderMissing() {
    document.title = `Not found · ${catalog ? catalog.store.name : "Yashu Apps"}`;
    view.innerHTML = `<div class="wrap empty"><h1>No app here</h1><p>That link doesn't match any app on the shelf.</p><a class="btn btn-primary" href="/">See all apps</a></div>`;
  }

  // ---------- Router ----------
  const pages = { "": "/", install: "/install" };
  let shownPath = null;
  function route() {
    shownPath = location.pathname;
    const id = here();
    if (!id) { document.title = catalog.store.name; renderHome(); }
    else if (id === "install") renderInstall();
    else {
      const app = catalog.apps.find((a) => a.id === id);
      app ? renderApp(app) : renderMissing();
    }
    document.querySelectorAll(".nav-links a").forEach((a) => {
      a.getAttribute("href") === pages[id] ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    });
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }

  // Same-site page links (/, /install, /<app-id>) change the view without a reload.
  // Files such as /privacy/spends.html or /apks/*.apk have a dot and load normally.
  function go(path) {
    if (path !== location.pathname) history.pushState(null, "", path);
    route();
  }

  // ---------- Small interactions ----------
  let toastTimer;
  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  document.addEventListener("click", async (e) => {
    const copy = e.target.closest("[data-copy]");
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        copy.innerHTML = icons.check;
        copy.classList.add("done");
        toast("Checksum copied");
        setTimeout(() => { copy.innerHTML = icons.copy; copy.classList.remove("done"); }, 1600);
      }
      catch { toast("Couldn't copy. Select the text instead."); }
      return;
    }
    const shot = e.target.closest("[data-shot]");
    if (shot) {
      const app = catalog.apps.find((a) => a.id === here());
      if (app) openShot(app, +shot.dataset.shot);
      return;
    }
    const jump = e.target.closest("[data-scroll]");
    if (jump) {
      // stay on the app's page; just scroll to the section
      e.preventDefault();
      document.querySelector(jump.getAttribute("href")).scrollIntoView({ behavior: "smooth" });
      return;
    }
    const dl = e.target.closest("[data-dl]");
    if (dl) { toast(`Downloading ${dl.dataset.dl}…`); return; }
    const link = e.target.closest("a[href^='/']");
    if (link && catalog && !link.target && !link.hasAttribute("download") && !e.defaultPrevented
        && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        && /^\/[^/.]*$/.test(link.getAttribute("href"))) {
      e.preventDefault();
      go(link.getAttribute("href"));
    }
  });

  // ---------- Theme switch (System → Light → Dark) ----------
  const themeIcons = {
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  };
  const themeNames = { system: "System", light: "Light", dark: "Dark" };
  const nextTheme = { system: "light", light: "dark", dark: "system" };
  const themeBtn = document.querySelector("[data-theme-toggle]");
  function syncTheme() {
    const pref = document.documentElement.dataset.themePref || "system";
    if (themeBtn) {
      themeBtn.innerHTML = themeIcons[pref];
      themeBtn.setAttribute("aria-label", `Theme: ${themeNames[pref]}. Switch to ${themeNames[nextTheme[pref]]}`);
      themeBtn.title = `Theme: ${themeNames[pref]}`;
    }
    view.querySelectorAll("img[data-dark]").forEach((img) => { img.src = isDark() ? img.dataset.dark : img.dataset.light; });
    if (viewer && viewer.open) viewer.show_(0);
  }
  themeBtn?.addEventListener("click", () => {
    const pref = nextTheme[document.documentElement.dataset.themePref || "system"];
    window.setTheme(pref);
    toast(pref === "system" ? "Theme follows your device" : `${themeNames[pref]} theme`);
  });
  window.addEventListener("themechange", syncTheme);
  syncTheme();

  // Back/forward. A jump to #apps on the same page also fires this; the browser scrolls for it.
  window.addEventListener("popstate", () => { if (location.pathname !== shownPath) route(); });

  fetch("/apps.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((data) => { catalog = data; route(); })
    .catch(() => {
      view.innerHTML = `<div class="wrap empty"><h1>Couldn't load the apps</h1><p>The catalog didn't load. Refresh to try again.</p></div>`;
    });
})();

// Light / dark / system theme. Loaded in <head> without defer so the saved
// theme is applied before the first paint (no flash of the wrong theme).
// Sets <html data-theme="light|dark"> (what to draw) and data-theme-pref
// ("light|dark|system", what the visitor picked), and fires "themechange".
(() => {
  const KEY = "theme";
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: dark)");

  const saved = () => {
    try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : "system"; }
    catch { return "system"; }
  };

  function apply() {
    const pref = saved();
    const dark = pref === "system" ? system.matches : pref === "dark";
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.themePref = pref;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#0b0b0c" : "#ffffff";
    window.dispatchEvent(new CustomEvent("themechange", { detail: { dark, pref } }));
  }

  window.setTheme = (pref) => {
    try { pref === "system" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, pref); } catch {}
    apply();
  };

  system.addEventListener("change", apply); // follows the OS while on "system"
  window.addEventListener("storage", (e) => { if (e.key === KEY) apply(); }); // other tabs
  apply();
})();

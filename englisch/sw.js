// Zuerst das Netz, damit neue Kapitel sofort erscheinen; ohne Netz aus dem Speicher.
const SPEICHER = "englisch-1";
const HUELLE = ["./", "index.html", "style.css", "app.js", "abfrage.js", "fortschritt.js", "verben.js", "kurzformen.js", "vergleich.js", "hoeren.js", "schrift.js", "lesen.js", "schriftleser.js", "zuordnung.js", "erkenner.js", "merkmale.js", "ort/ort.wasm.min.mjs", "ort/ort-wasm-simd-threaded.mjs", "tresor.js", "manifest.webmanifest", "icon.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(HUELLE)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.url.includes("/modell/")) return; // verwaltet erkenner.js selbst

  e.respondWith((async () => {
    const c = await caches.open(SPEICHER);
    if (e.request.url.includes("/schrift/")) { // groß und unveränderlich
      const da = await c.match(e.request);
      if (da) return da;
    }
    try {
      const a = await fetch(e.request, { cache: "no-cache" });
      if (a.ok) await c.put(e.request, a.clone());
      return a;
    } catch (fehler) {
      const alt = await c.match(e.request, { ignoreSearch: true });
      if (alt) return alt;
      throw fehler;
    }
  })());
});

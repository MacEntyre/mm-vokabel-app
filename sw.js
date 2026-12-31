// Nur für die Sprachauswahl. Die Apps in den Unterordnern haben eigene Service Worker.
const SPEICHER = "auswahl-1";
const HUELLE = ["./", "index.html", "manifest.webmanifest", "icon.png", "symbole/franzoesisch.png", "symbole/englisch.png"];
const EIGENE = new Set(HUELLE.map((n) => new URL(n, self.registration.scope).href));
self.addEventListener("install", (e) => e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(HUELLE)).then(() => self.skipWaiting())));
// Bis zum Umzug lag die Französisch-App hier. Ihr alter Zwischenspeicher wird nicht mehr gebraucht, der Lernstand liegt woanders.
self.addEventListener("activate", (e) => e.waitUntil(caches.delete("vokabeln-1").then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const adresse = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== "GET" || !EIGENE.has(adresse)) return;
  e.respondWith((async () => {
    const c = await caches.open(SPEICHER);
    try {
      const a = await fetch(e.request, { cache: "no-cache" });
      if (a.ok) await c.put(adresse, a.clone());
      return a;
    } catch (fehler) {
      const alt = await c.match(adresse);
      if (alt) return alt;
      throw fehler;
    }
  })());
});

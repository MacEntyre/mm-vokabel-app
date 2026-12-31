// Bereitet die Stiftstriche für das Handschriftmodell auf und fragt es ab.
const HOEHE = 128, RAND = 24;
// Schrifthöhe und Strichbreite in Pixeln. Das Mittel aus drei Größen liest zuverlässiger als eine.
const GROESSEN = [[60, 5], [80, 7], [104, 9]];

let worker = null;
let geladen = null;
let nr = 0;
const offen = new Map();
export function ladeSchrift() {
  geladen ??= new Promise((gut, schlecht) => {
    worker = new Worker(new URL("./schriftleser.js", import.meta.url), { type: "module" });
    const kaputt = (m) => { worker.terminate(); geladen = null; offen.forEach((o) => o.schlecht(new Error(m))); offen.clear(); schlecht(new Error(m)); };
    worker.onerror = (e) => kaputt(e.message || "Worker");
    worker.onmessage = ({ data }) => {
      if (!data.nr) return data.fehler ? kaputt(data.fehler) : gut();
      const o = offen.get(data.nr);
      offen.delete(data.nr);
      if (data.fehler) o?.schlecht(new Error(data.fehler)); else o?.gut(data.ergebnis);
    };
  });
  return geladen;
}

const kasten = (punkte) => punkte.reduce((k, p) => ({ x0: Math.min(k.x0, p.x), x1: Math.max(k.x1, p.x), y0: Math.min(k.y0, p.y), y1: Math.max(k.y1, p.y) }),
  { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });

// Wer umbricht, schreibt weit links und tiefer weiter. Die Zeilen kommen nebeneinander.
export function inEineZeile(striche) {
  const zeilen = [];
  for (const s of striche) {
    const k = kasten(s);
    const z = zeilen.at(-1);
    const hoehe = z && z.k.y1 - z.k.y0;
    if (!z || ((k.y0 + k.y1) / 2 > z.k.y1 - hoehe * 0.05 && k.x0 < z.k.x1 - (z.k.x1 - z.k.x0) * 0.4 && k.y1 - z.k.y1 > hoehe * 0.35)) {
      zeilen.push({ striche: [s], k });
    } else {
      z.striche.push(s);
      z.k = kasten(z.striche.flat());
    }
  }
  let x = 0;
  return zeilen.flatMap(({ striche: teil, k }) => {
    const dx = x - k.x0, dy = -k.y0;
    x += k.x1 - k.x0 + Math.max(20, (k.y1 - k.y0) * 0.4);
    return teil.map((s) => s.map((p) => ({ x: p.x + dx, y: p.y + dy })));
  });
}

function bild(striche, schrifthoehe, strichbreite) {
  const k = kasten(striche.flat());
  const f = schrifthoehe / Math.max(12, k.y1 - k.y0);
  const breite = Math.max(64, Math.ceil((k.x1 - k.x0) * f) + 2 * RAND);
  const c = document.createElement("canvas");
  c.width = breite;
  c.height = HOEHE;
  const s = c.getContext("2d", { willReadFrequently: true });
  s.fillRect(0, 0, breite, HOEHE);
  s.strokeStyle = "#fff";
  s.lineWidth = strichbreite;
  s.lineCap = s.lineJoin = "round";
  const oben = (HOEHE - (k.y1 - k.y0) * f) / 2;
  for (const strich of striche) {
    s.beginPath();
    strich.forEach((p, i) => {
      const x = RAND + (p.x - k.x0) * f, y = oben + (p.y - k.y0) * f;
      if (i) s.lineTo(x, y); else { s.moveTo(x, y); s.lineTo(x + 0.1, y); }
    });
    s.stroke();
  }
  const roh = s.getImageData(0, 0, breite, HOEHE).data;
  return { breite, punkte: Float32Array.from({ length: breite * HOEHE }, (_, i) => roh[i * 4] / 255) };
}

// Liefert { ok, text }.
// gegen: falsche Antworten, die besser passen könnten als die Lösung.
export async function liesSchrift(striche, eintraege, gegen = []) {
  await ladeSchrift();
  const zeile = inEineZeile(striche);
  const bilder = GROESSEN.map(([h, b]) => bild(zeile, h, b));
  return new Promise((gut, schlecht) => {
    offen.set(++nr, { gut, schlecht });
    worker.postMessage({ nr, bilder, eintraege, gegen });
  });
}

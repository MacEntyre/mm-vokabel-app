// Log-Mel-Merkmale, wie sie das NeMo-Modell erwartet (16 kHz, 80 Bänder, je Band normiert).
const RATE = 16000, N = 512, FENSTER = 400, SCHRITT = 160;
export const BAENDER = 80;

const hz = (m) => (m < 15 ? (200 * m) / 3 : 1000 * Math.exp(((m - 15) * Math.log(6.4)) / 27));
const mel = (f) => (f < 1000 ? (3 * f) / 200 : 15 + (27 * Math.log(f / 1000)) / Math.log(6.4));
const filter = (() => {
  const max = mel(RATE / 2);
  const p = Array.from({ length: BAENDER + 2 }, (_, i) => hz((max * i) / (BAENDER + 1)));
  return Array.from({ length: BAENDER }, (_, b) => {
    const werte = [];
    for (let k = 0; k <= N / 2; k++) {
      const f = (k * RATE) / N;
      const g = Math.max(0, Math.min((f - p[b]) / (p[b + 1] - p[b]), (p[b + 2] - f) / (p[b + 2] - p[b + 1])));
      if (g > 0) werte.push([k, (g * 2) / (p[b + 2] - p[b])]);
    }
    return werte;
  });
})();
const hann = Float64Array.from({ length: FENSTER }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FENSTER - 1)));

function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const w = (-2 * Math.PI) / len, h = len / 2;
    for (let k = 0; k < h; k++) {
      const c = Math.cos(w * k), s = Math.sin(w * k);
      for (let i = k; i < N; i += len) {
        const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c;
        re[i + h] = re[i] - x; im[i + h] = im[i] - y;
        re[i] += x; im[i] += y;
      }
    }
  }
}

// Eingabe: Float32Array mit 16 kHz. Ausgabe: { daten [80 × zeit], zeit }
export function merkmale(ton) {
  const zeit = Math.floor(ton.length / SCHRITT) + 1;
  const daten = new Float32Array(BAENDER * zeit);
  const x = (i) => (i < 0 || i >= ton.length ? 0 : i ? ton[i] - 0.97 * ton[i - 1] : ton[0]);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let t = 0; t < zeit; t++) {
    re.fill(0); im.fill(0);
    const start = t * SCHRITT - FENSTER / 2;
    for (let i = 0; i < FENSTER; i++) re[i + (N - FENSTER) / 2] = hann[i] * x(start + i);
    fft(re, im);
    for (let b = 0; b < BAENDER; b++) {
      let e = 0;
      for (const [k, g] of filter[b]) e += g * (re[k] * re[k] + im[k] * im[k]);
      daten[b * zeit + t] = Math.log(e + 2 ** -24);
    }
  }
  for (let b = 0; b < BAENDER; b++) {
    const zeile = daten.subarray(b * zeit, (b + 1) * zeit);
    let m = 0, v = 0;
    for (const w of zeile) m += w / zeit;
    for (const w of zeile) v += (w - m) ** 2 / Math.max(1, zeit - 1);
    const s = Math.sqrt(v) + 1e-5;
    for (let t = 0; t < zeit; t++) zeile[t] = (zeile[t] - m) / s;
  }
  return { daten, zeit };
}

// Bestes Zeichen je Zeitschritt, Wiederholungen und Leerzeichen des Modells (blank) entfernt.
// Es zählen nur Zeichen, die im Französischen vorkommen.
const FRANZ = /^[▁a-zàâäçéèêëîïôöùûüÿœæ0-9'’.,;:!?\-]+$/i;
export function entziffere(werte, schritte, zeichen) {
  const n = zeichen.length, leer = n - 1;
  const erlaubt = zeichen.map((z, i) => i === leer || FRANZ.test(z));
  let vorher = -1, text = "";
  for (let t = 0; t < schritte; t++) {
    let best = leer;
    for (let i = 0; i < n; i++) if (erlaubt[i] && werte[t * n + i] > werte[t * n + best]) best = i;
    if (best !== vorher && best !== leer) text += zeichen[best];
    vorher = best;
  }
  return text.replace(/▁/g, " ").trim();
}

// Vergleicht gelesenen (diktierten) Text Wort für Wort mit dem Original.
// Schreibweisen, die ein Diktat oft anders ausgibt als das Buch.
const GLEICH = {
  m: "monsieur", mme: "madame", km: "kilomètres",
  qn: "quelqu'un", qc: "quelque chose",
  1: "un", 2: "deux", 3: "trois", 4: "quatre", 5: "cinq", 6: "six", 7: "sept", 8: "huit", 9: "neuf", 10: "dix",
  11: "onze", 12: "douze", 13: "treize", 14: "quatorze", 15: "quinze", 16: "seize",
  20: "vingt", 24: "vingt quatre", 2000: "deux mille",
};

export function woerter(text) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/œ/g, "oe")
    .replace(/\(e\)/g, "")
    .replace(/(\d)\s(\d{3})\b/g, "$1$2")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .replace(/'/g, "' ")
    .split(/\s+/)
    .filter((w) => w && w !== "'")
    .flatMap((w) => (GLEICH[w] ?? w).replace(/'(?=.)/g, "' ").split(" "));
}

// Gleich klingende Endungen (parlait/parlaient, ami/amis) zählen als richtig gelesen.
const KURZ = { à: "a", où: "ou", là: "la", ça: "sa", clef: "clé", parcours: "parkour" };
function klang(w) {
  if (KURZ[w]) return KURZ[w];
  if (w.length < 3) return w;
  return w
    .replace(/^é/, "e")
    .replace(/(aient|ait|ais)$/, "è")
    .replace(/(ées|ée|és|er|ez)$/, "é")
    .replace(/[sx]$/, "");
}

const gleich = (x, y) => klang(x) === klang(y) || (Math.min(x.length, y.length) >= 5 && fastGleich(x, y));

// Bei langen Wörtern darf ein Buchstabe abweichen, so genau hört die Erkennung nicht.
function fastGleich(x, y) {
  if (Math.abs(x.length - y.length) > 1) return false;
  let v = 0;
  while (v < x.length && x[v] === y[v]) v++;
  let h = 0;
  while (h < Math.min(x.length, y.length) - v && x[x.length - 1 - h] === y[y.length - 1 - h]) h++;
  return Math.max(x.length, y.length) - v - h <= 1;
}

// Liefert je Originalwort, ob es erkannt wurde, dazu die zusätzlichen Wörter.
// Eigennamen kennt die Spracherkennung oft nicht, sie zählen deshalb immer als richtig.
export function vergleiche(original, gelesen, namen = []) {
  const eigen = new Set(namen.flatMap(woerter));
  const a = woerter(original);
  const b = woerter(gelesen);
  const l = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      l[i][j] = gleich(a[i], b[j]) ? l[i + 1][j + 1] + 1 : Math.max(l[i + 1][j], l[i][j + 1]);
  const worte = [];
  const zusaetzlich = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && gleich(a[i], b[j])) {
      worte.push({ wort: a[i], ok: true });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && l[i + 1][j] >= l[i][j + 1])) {
      worte.push({ wort: a[i], ok: eigen.has(a[i]), name: eigen.has(a[i]) });
      i++;
    } else {
      zusaetzlich.push(b[j++]);
    }
  }
  return { worte, zusaetzlich, treffer: worte.filter((w) => w.ok).length };
}

// Teilt den Originalsatz in Stücke und sagt je Stück, ob alle Wörter darin stimmen.
export function markierungen(original, worte) {
  let n = 0;
  return original.split(/\s+/).map((text) => {
    const teil = worte.slice(n, (n += woerter(text).length));
    return { text, art: teil.every((w) => w.ok) ? "" : "fehlt" };
  });
}

// Prüft eine gesprochene Übersetzung. Es zählt die Fassung, die am besten passt.
// Anders als beim Vorlesen sind auch zusätzliche Wörter ein Fehler, Fülllaute ausgenommen.
const FUELL = new Set(["euh", "heu", "hm", "ah", "ben"]);
export function pruefeUebersetzung(satz, text, namen = []) {
  return [satz.fr, ...(satz.auch ?? [])].map((fr) => {
    const { worte, treffer, zusaetzlich } = vergleiche(fr, text, namen);
    // Ein falsch verstandener Name taucht als ein oder zwei fremde Wörter auf.
    const verhoert = 2 * worte.filter((w) => w.name).length;
    const zuviel = Math.max(0, zusaetzlich.filter((w) => !FUELL.has(w)).length - verhoert);
    return { fr, worte, treffer, zuviel, ok: treffer === worte.length && !zuviel, prozent: Math.floor((100 * treffer) / (worte.length + zuviel)) };
  }).reduce((a, b) => (b.prozent > a.prozent ? b : a));
}

// Vergleicht gelesenen (diktierten) Text Wort für Wort mit dem Original.
// Schreibweisen, die ein Diktat oft anders ausgibt als das Buch.
const GLEICH = {
  m: "monsieur", mme: "madame", km: "kilomètres",
  2: "deux", 20: "vingt", 24: "vingt quatre", 2000: "deux mille",
};

export function woerter(text) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/œ/g, "oe")
    .replace(/(\d)\s(\d{3})\b/g, "$1$2")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .replace(/'/g, "' ")
    .split(/\s+/)
    .filter((w) => w && w !== "'")
    .flatMap((w) => (GLEICH[w] ?? w).split(" "));
}

// Gleich klingende Endungen (parlait/parlaient, ami/amis) zählen als richtig gelesen.
function klang(w) {
  if (w.length < 3) return w;
  return w
    .replace(/(aient|ait|ais)$/, "è")
    .replace(/(ées|ée|és|er|ez)$/, "é")
    .replace(/[sx]$/, "");
}

const ohneAkzente = (w) => w.normalize("NFD").replace(/\p{M}/gu, "");

// Liefert je Originalwort, ob es erkannt wurde, dazu die zusätzlichen Wörter.
// Beim Lesen zählt der Klang, beim Diktat (streng) die genaue Schreibweise.
export function vergleiche(original, gelesen, streng = false) {
  const gleich = streng ? (x, y) => ohneAkzente(x) === ohneAkzente(y) : (x, y) => klang(x) === klang(y);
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
      const ok = !streng || a[i] === b[j];
      worte.push({ wort: a[i], ok, akzent: !ok });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && l[i + 1][j] >= l[i][j + 1])) {
      worte.push({ wort: a[i++], ok: false });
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
    const falsch = teil.filter((w) => !w.ok);
    return { text, art: !falsch.length ? "" : falsch.every((w) => w.akzent) ? "akzent" : "fehlt" };
  });
}

// Vergleicht gelesenen (diktierten) Text Wort für Wort mit dem Original.
import { lang } from "./kurzformen.js";

// Schreibweisen, die die Spracherkennung oft anders ausgibt als das Buch.
const GLEICH = {
  mr: "mister", mrs: "missis", missus: "missis", sb: "somebody", someone: "somebody", sth: "something", ok: "okay", tv: "television", km: "kilometres",
  gonna: "going to", wanna: "want to",
};
const EINER = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const ZEHNER = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const zwei = (n) => (n < 20 ? EINER[n] : ZEHNER[Math.floor(n / 10)] + (n % 10 ? ` ${EINER[n % 10]}` : ""));
function zahl(n, jahr = true) {
  if (n < 100) return zwei(n);
  // Jahreszahlen: 1998 = nineteen ninety eight, 2015 = twenty fifteen
  if (jahr && ((n >= 1100 && n < 2000) || (n >= 2010 && n < 2100))) {
    const h = n % 100;
    return `${zwei(Math.floor(n / 100))} ${h ? (h < 10 ? `oh ${EINER[h]}` : zwei(h)) : "hundred"}`;
  }
  if (n < 1000) return `${EINER[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${zwei(n % 100)}` : ""}`;
  if (n < 1e6) return `${zahl(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${n % 1000 < 100 ? "and " : ""}${zahl(n % 1000)}` : ""}`;
  return String(n);
}
const ORDNUNG = { "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth", "6th": "sixth", "7th": "seventh", "8th": "eighth", "9th": "ninth", "10th": "tenth" };

export function woerter(text) {
  return lang(text.normalize("NFC"))
    .toLowerCase()
    .replace(/\b(\d{1,3})[,\s](\d{3})\b/g, (_, a, b) => zahl(Number(a + b), false)) // mit Komma ist es nie ein Jahr
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => (m === "00" ? h : `${h} ${m}`))
    .replace(/\bto (day|morrow|night)\b/g, "to$1") // so trennt die Erkennung manchmal
    .replace(/\bnineteen hundred (?:and )?(?=[a-z]+(ty|teen|een)\b)/g, "nineteen ")
    .replace(/([a-z])\.(?=[a-z]\b)/g, "$1")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .replace(/(^|\s)'+|'+(?=\s|$)/g, "$1")
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (/^\d+$/.test(w) ? zahl(Number(w)) : ORDNUNG[w] ?? (Object.hasOwn(GLEICH, w) ? GLEICH[w] : w)).split(" "));
}

// Gleich klingende Wörter kann die Erkennung nicht unterscheiden. Britisch und amerikanisch gelten beide.
const GRUPPEN = ["their there", "to too two", "your youre", "its it's", "hear here", "right write", "know no", "knew new", "buy by bye", "see sea",
  "one won", "for four", "our hour", "son sun", "meet meat", "week weak", "wear where", "threw through", "ate eight", "read red", "which witch", "wait weight",
  "piece peace", "break brake", "blue blew", "would wood", "whole hole", "whose who's", "than then", "aloud allowed", "flour flower", "tail tale", "mum mom",
  "grey gray", "colour color", "favourite favorite", "centre center", "theatre theater", "metres meters", "kilometres kilometers", "mister mr", "missis misses",
  "practise practice", "programme program", "neighbour neighbor", "neighbours neighbors", "travelled traveled", "travelling traveling", "passed past", "okay ok"];
const KLANG = new Map(GRUPPEN.flatMap((g) => g.split(" ").map((w) => [w, g.split(" ")[0]])));
// Der Genitiv klingt wie die Mehrzahl: Tom's, Toms, parents'.
const klang = (w) => (KLANG.get(w) ?? w).replace(/'/g, "");

const gleich = (x, y) => klang(x) === klang(y) || (Math.min(x.length, y.length) >= 5 && fastGleich(x, y));

// Bei langen Wörtern darf ein Buchstabe abweichen, so genau hört die Erkennung nicht.
// Endungen zählen aber: friend/friends, like/liked und run/runs sind verschiedene Antworten.
function fastGleich(x, y) {
  const [k, l] = x.length < y.length ? [x, y] : [y, x];
  if (k.length !== l.length && l.startsWith(k)) return false;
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
const FUELL = new Set(["uh", "um", "er", "erm", "hm", "mm", "ah"]);
export function pruefeUebersetzung(satz, text, namen = []) {
  return [satz.en, ...(satz.auch ?? [])].map((fr) => {
    const { worte, treffer, zusaetzlich } = vergleiche(fr, text, namen);
    // Ein falsch verstandener Name taucht als ein oder zwei fremde Wörter auf.
    const verhoert = 2 * worte.filter((w) => w.name).length;
    const zuviel = Math.max(0, zusaetzlich.filter((w) => !FUELL.has(w)).length - verhoert);
    return { fr, worte, treffer, zuviel, ok: treffer === worte.length && !zuviel, prozent: Math.floor((100 * treffer) / (worte.length + zuviel)) };
  }).reduce((a, b) => (b.prozent > a.prozent ? b : a));
}

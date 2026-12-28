// Prüfen getippter Antworten und Lernplan für die Vokabeln.
const ABK = { etw: "etwas", jdm: "jemandem", jdn: "jemanden", qc: "quelque chose", qn: "quelqu'un" };
const PLATZHALTER = /(^|\s)(quelque chose|quelqu'un|etwas|jemandem|jemanden)(?=\s|$)/g;
const ohneAkzente = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");

export function normal(s) {
  return s
    .normalize("NFC").toLowerCase()
    .replace(/[’`´]/g, "'").replace(/œ/g, "oe").replace(/ß/g, "ss")
    .replace(/(^|\s)(etw|jdm|jdn|qc|qn)\.?(?=[\s,;.]|$)/g, (_, a, w) => a + ABK[w])
    .replace(/…|\.\.\./g, " ")
    .replace(/[.,;:!?«»„“”"–()]/g, (z) => (z === "(" || z === ")" ? "" : " ")).replace(/-/g, " ")
    .replace(/\s+/g, " ").trim();
}

const ohnePlatz = (s) => s.replace(PLATZHALTER, " ").replace(/\s+/g, " ").trim();

// "bon/bonne" und "le meilleur/la meilleure" sind je zwei ganze Formen,
// "aussi bon/bonne que" wechselt nur ein Wort mitten im Ausdruck.
export function formen(teil) {
  const mitten = /\s\S+\/\S+\s/.test(` ${teil} `) && !/^\S+\/\S+$/.test(teil) && !/\/(une?|la|les?|des|eine?|der|die|das) /.test(teil);
  if (!mitten) return teil.split("/");
  return ["$1", "$2"].map((n) => teil.replace(/([^\s()/]+)\/([^\s()/]+)/g, n));
}

// "a; b" sind Alternativen, "x/y" sind Formen, "(…)" darf fehlen.
export function loesungen(eintrag) {
  const aus = new Set();
  for (const teil of eintrag.split(";").map((t) => t.trim())) {
    for (const f of [teil, ...formen(teil)]) {
      aus.add(normal(f.replace(/[()]/g, "")));
      aus.add(normal(f.replace(/\([^)]*\)/g, "")));
    }
  }
  return [...aus].filter(Boolean);
}

const artikelFr = /^(une|un|la|le|les|des|l')\s?/;
const artikelDe = /^(eine|ein|die|der|das)\s/;
const geschlecht = { un: "m", le: "m", une: "f", la: "f" };

// Ergebnis: "richtig", "akzent", "artikel" oder "falsch"
export function pruefe(antwort, eintraege, sprache) {
  const a = normal(antwort);
  if (!a) return "falsch";
  if (eintraege.some((e) => normal(e) === a)) return "richtig";
  const alle = eintraege.flatMap(loesungen);
  // Mehrere Bedeutungen oder Formen auf einmal sind auch richtig.
  const teile = antwort.split(/[;,/]/).map(normal).filter(Boolean);
  const passt = (x, l) => x === l || ohnePlatz(x) === ohnePlatz(l);
  if (alle.some((l) => passt(a, l))) return "richtig";
  if (teile.length > 1 && teile.every((t) => alle.some((l) => passt(t, l)))) return "richtig";
  if (sprache === "de") {
    const kern = (s) => umlaut(ohnePlatz(s).replace(artikelDe, ""));
    return alle.some((l) => kern(a) === kern(l)) ||
      (teile.length > 1 && teile.every((t) => alle.some((l) => kern(t) === kern(l)))) ? "richtig" : "falsch";
  }
  if (alle.some((l) => ohneAkzente(ohnePlatz(a)) === ohneAkzente(ohnePlatz(l)))) return "akzent";
  const [aArt, aKern] = zerlege(a);
  for (const l of alle) {
    const [lArt, lKern] = zerlege(l);
    if (!lArt || ohneAkzente(aKern) !== ohneAkzente(lKern)) continue;
    if (aKern === lKern && geschlecht[aArt] && geschlecht[aArt] === geschlecht[lArt]) return "richtig";
    return "artikel";
  }
  return "falsch";
}
const umlaut = (s) => s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue");
function zerlege(s) {
  const m = s.match(artikelFr);
  return m ? [m[1], s.slice(m[0].length)] : ["", s];
}

export const SITZT = 3;
const PAUSE = [0, 1, 3, 14]; // Tage bis zur nächsten Abfrage je Stufe
export const tag = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);

// Wertet den ersten Versuch einer Karte am heutigen Tag.
export function werte(stand, richtig, heute = tag()) {
  const s = stand ?? { stufe: 0, faellig: heute, zuletzt: null };
  if (!richtig) return { stufe: 0, faellig: heute, zuletzt: heute };
  if (s.zuletzt === heute) return { ...s, faellig: Math.max(s.faellig, heute + 1) };
  const stufe = Math.min(SITZT, s.stufe + 1);
  return { stufe, faellig: heute + PAUSE[stufe], zuletzt: heute };
}

// Erst fällige Wiederholungen, dann neue Wörter in Buchreihenfolge.
export function runde(karten, lies, anzahl, heute = tag()) {
  const dran = karten.filter((k) => { const s = lies(k); return s && s.faellig <= heute; });
  const neu = karten.filter((k) => !lies(k));
  dran.sort((x, y) => lies(x).faellig - lies(y).faellig);
  return [...dran, ...neu].slice(0, anzahl);
}

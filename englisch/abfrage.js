// Prüfen getippter Antworten und Lernplan für die Vokabeln.
import { lang } from "./kurzformen.js";
const ABK = { etw: "etwas", jdm: "jemandem", jdn: "jemanden", sb: "somebody", sth: "something" };
const PLATZHALTER = /(^|\s)(something|somebody|etwas|jemandem|jemanden)(?=\s|$)/g;
const ohneAkzente = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");

export function normal(s) {
  return lang(s.normalize("NFC")).toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/(^|[\s(])s\.\s?[ob]\.?(?=[\s,;.')]|$)/g, "$1somebody").replace(/\bsomeone\b/g, "somebody")
    .replace(/(^|[\s(])(etw|jdm|jdn|sb|sth)\.?(?=[\s,;.')]|$)/g, (_, a, w) => a + ABK[w])
    .replace(/…|\.\.\./g, " ")
    .replace(/[.,;:!?«»„“”"–()]/g, (z) => (z === "(" || z === ")" ? "" : " ")).replace(/-/g, " ")
    .replace(/\s+/g, " ").trim();
}

const ohnePlatz = (s) => s.replace(PLATZHALTER, " ").replace(/\s+/g, " ").trim();

// "mum/mom" und "a bike/a bicycle" sind je zwei ganze Formen,
// "to look at/after sb" wechselt nur ein Wort mitten im Ausdruck.
export function formen(teil) {
  const mitten = /\s\S+\/\S+\s/.test(` ${teil} `) && !/^\S+\/\S+$/.test(teil) && !/\/(an?|the|to|eine?|der|die|das) /.test(teil);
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

const KLEIN = /^(an|a|the|to)\s/;
const artikelDe = /^(eine|ein|die|der|das)\s/;

// Ergebnis: "richtig", "apostroph", "artikel" oder "falsch"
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
  // Akzente (café) sind im Englischen freiwillig.
  if (alle.some((l) => ohneAkzente(ohnePlatz(a)) === ohneAkzente(ohnePlatz(l)))) return "richtig";
  const glatt = (x) => ohnePlatz(normal(x.replace(/['’`´]/g, "")));
  if (eintraege.flatMap((e) => e.split(";")).some((e) => glatt(e) === glatt(antwort))) return "apostroph";
  const [aArt, aKern] = zerlege(ohnePlatz(a));
  for (const l of alle) {
    const [lArt, lKern] = zerlege(ohnePlatz(l));
    if (aKern !== lKern) continue;
    // „der Hund“ steht im Buch oft nur als „dog“: „the dog“ gilt auch. Ebenso „the“ statt „a“.
    if (aArt === "the" && lArt !== "to") return "richtig";
    return "artikel";
  }
  return "falsch";
}
const umlaut = (s) => s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue");
function zerlege(s) {
  const m = s.match(KLEIN);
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

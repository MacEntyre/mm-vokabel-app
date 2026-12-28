// Fasst den Lernstand für die Seite „Mein Fortschritt“ zusammen.
import { SITZT, tag } from "./abfrage.js";

export const ARTEN = [
  ["sicher", "Das kann ich sicher"],
  ["halb", "Auf gutem Weg"],
  ["arbeit", "Noch unsicher"],
  ["offen", "Noch nicht geübt"],
];

export function artVon(karte) {
  if (!karte) return "offen";
  if (karte.stufe >= SITZT) return "sicher";
  return karte.stufe > 0 ? "halb" : "arbeit";
}

// Zählt nur erste Versuche, die auch für den Lernstand gelten.
export function merke(tage, richtig, heute = tag()) {
  const t = tage[heute] ?? { geuebt: 0, richtig: 0 };
  return { ...tage, [heute]: { geuebt: t.geuebt + 1, richtig: t.richtig + (richtig ? 1 : 0) } };
}

export function letzteTage(tage, anzahl = 7, heute = tag()) {
  return Array.from({ length: anzahl }, (_, i) => {
    const t = heute - anzahl + 1 + i;
    return { tag: t, geuebt: 0, richtig: 0, ...tage[t] };
  });
}

// Behält neben dem letzten auch das beste Ergebnis eines Satzes.
export function merkeSatz(alt, prozent, heute = tag()) {
  return { prozent, beste: Math.max(prozent, alt?.beste ?? alt?.prozent ?? 0), tag: heute };
}

// Mehrere Vokabeln können denselben Satz haben: Er zählt einmal, mit seinem besten Ergebnis.
export function satzStand(vokabeln, staende) {
  const aus = new Map();
  for (const v of vokabeln) {
    const satz = v.bspFr ?? v.satz;
    if (!satz) continue;
    const s = staende[v.id];
    const bisher = aus.get(satz) ?? null;
    const beste = s && (s.beste ?? s.prozent);
    aus.set(satz, s ? Math.max(bisher ?? 0, beste) : bisher);
  }
  return [...aus].map(([satz, beste]) => ({ satz, beste }));
}

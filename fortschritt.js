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

// Tagesprotokoll. geuebt und richtig zählen nur erste Versuche, die auch für den Lernstand
// gelten; nochmal sind Wiederholungen, saetze gesprochene Sätze, sek die Übungszeit.
const LEERER_TAG = { geuebt: 0, richtig: 0, nochmal: 0, saetze: 0, sek: 0 };
export function merke(tage, dazu, heute = tag()) {
  const t = { ...LEERER_TAG, ...tage[heute] };
  for (const [was, n] of Object.entries(dazu)) t[was] += n;
  return { ...tage, [heute]: t };
}

// Sekunden zwischen zwei Eingaben. Längere Lücken zählen nicht, dann wurde nicht geübt.
export const PAUSE_AB = 60;
export const uebungszeit = (vorher, jetzt) => {
  const sek = (jetzt - vorher) / 1000;
  return sek > 0 && sek <= PAUSE_AB ? sek : 0;
};

// Neueste zuerst: { tag, … } für Übungstage, { pause: n } für n Tage ohne Übung dazwischen.
export function protokoll(tage, heute = tag()) {
  const aus = [];
  let naechster = heute + 1;
  for (const t of Object.keys(tage).map(Number).sort((a, b) => b - a)) {
    // Der heutige Tag ist noch nicht vorbei und gilt nicht als Pause.
    const pause = naechster - t - 1 - (naechster > heute ? 1 : 0);
    if (pause > 0) aus.push({ pause });
    aus.push({ tag: t, ...LEERER_TAG, ...tage[t] });
    naechster = t;
  }
  return aus;
}

export function letzteTage(tage, anzahl = 7, heute = tag()) {
  return Array.from({ length: anzahl }, (_, i) => {
    const t = heute - anzahl + 1 + i;
    return { tag: t, ...LEERER_TAG, ...tage[t] };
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

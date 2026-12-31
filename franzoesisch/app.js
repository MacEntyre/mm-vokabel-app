import { pruefe, werte, runde, SITZT, tag } from "./abfrage.js";
import { ARTEN, artVon, merke, letzteTage, protokoll, uebungszeit, merkeSatz, saetzeVon, satzRunde } from "./fortschritt.js";
import { ZEITEN, einPronomen, gefragte, verbKarten, verbSeiten, standDerSeite } from "./verben.js";
import { vergleiche, markierungen, pruefeUebersetzung } from "./vergleich.js";
import { hoere, beende, ladeModell, modellBereit, modellGespeichert, weckeTon, kannHoeren } from "./hoeren.js";
import { oeffne } from "./tresor.js";
import { schreibfeld } from "./schrift.js";
import { ladeSchrift, liesSchrift } from "./lesen.js";

const $ = (id) => document.getElementById(id);
const main = $("inhalt");

// ---------- Kleine Helfer ----------
function el(name, eig = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(eig)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kinder.filter((k) => k != null && k !== false));
  return e;
}
const knopf = (text, tun, klasse = "") => el("button", { type: "button", class: klasse, onclick: tun }, text);

const SCHLUESSEL = "vokabeln.v1";
const LEER = () => ({ karten: {}, uebersetzt: {}, texte: {}, tage: {}, einst: {} });
function ladeStand() {
  try { return { ...LEER(), ...JSON.parse(localStorage.getItem(SCHLUESSEL)) }; }
  catch { return LEER(); }
}
let stand = ladeStand();
const sichere = () => localStorage.setItem(SCHLUESSEL, JSON.stringify(stand));

// ---------- Übungszeit ----------
// Gemessen wird nur auf Übungsseiten und nur, solange dort etwas getippt, geschrieben oder gesprochen wird.
let uebt = false;
let letzteEingabe = 0;
function regung() {
  const jetzt = Date.now();
  if (uebt) {
    if (jetzt - letzteEingabe < 5000) return; // nicht bei jedem Strich speichern
    const sek = uebungszeit(letzteEingabe, jetzt);
    if (sek) { stand.tage = merke(stand.tage, { sek: Math.round(sek) }); sichere(); }
  }
  letzteEingabe = jetzt;
}
for (const art of ["pointerdown", "keydown"]) document.addEventListener(art, regung, true);

// ---------- Vorlesen ----------
const synth = window.speechSynthesis;
const EINFACH = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|jacques)\b/i;
const stimmen = () => (synth?.getVoices() ?? [])
  .filter((v) => /^fr/i.test(v.lang))
  .sort((a, b) => EINFACH.test(a.name) - EINFACH.test(b.name) || b.lang.startsWith("fr-FR") - a.lang.startsWith("fr-FR"));
let lauf = 0;
let aeusserung; // Referenz halten, sonst bleiben Ereignisse in Safari teils aus
function still() { lauf++; synth?.cancel(); }
function sprich(text, tempo) {
  return new Promise((fertig) => {
    if (!synth) return fertig(false);
    const gesprochen = text
      .replace(/\bMme\b/g, "Madame").replace(/\bM\. /g, "Monsieur ")
      .replace(/(\S+)\(e\)/g, "$1, $1e").replace(/\bqc\b/g, "quelque chose").replace(/\bqn\b/g, "quelqu'un")
      .replace(/\//g, ", ").replace(/[«»]/g, "");
    aeusserung = new SpeechSynthesisUtterance(gesprochen);
    const alle = stimmen();
    const v = alle.find((s) => s.voiceURI === stand.einst.stimme) ?? alle[0];
    if (v) aeusserung.voice = v;
    aeusserung.lang = v?.lang ?? "fr-FR";
    aeusserung.rate = tempo ?? stand.einst.tempo ?? 0.9;
    aeusserung.onend = () => fertig(true);
    aeusserung.onerror = () => fertig(false);
    synth.speak(aeusserung);
  });
}
const sage = (text) => { still(); return sprich(text); };
// Safari spricht erst, nachdem einmal direkt bei einem Fingertipp gesprochen wurde.
let stimmeWach = false;
function weckeStimme() {
  if (stimmeWach || !synth) return;
  stimmeWach = true;
  const leise = new SpeechSynthesisUtterance(" ");
  leise.volume = 0;
  synth.speak(leise);
}

// ---------- Seiten ----------
let kapitel = [];
let zurueckZu = null;
function seite(titel, zurueck, ...inhalt) {
  still();
  beende();
  uebt = false;
  $("titel").textContent = titel;
  zurueckZu = zurueck;
  $("zurueck").hidden = !zurueck;
  main.replaceChildren(...inhalt.filter(Boolean));
  scrollTo(0, 0);
}
$("zurueck").onclick = () => zurueckZu?.();
$("einst").onclick = () => kapitel.length && einstellungen();

// Zur Sprachauswahl eine Ebene höher.
const zurAuswahl = () => { location.href = "../"; };
function start() {
  if (kapitel.length === 1) return kapitelSeite(kapitel[0]);
  seite("Französisch", zurAuswahl, el("h2", {}, "Welches Kapitel?"),
    el("div", { class: "liste" }, ...kapitel.map((k) =>
      el("button", { type: "button", class: "eintrag", onclick: () => kapitelSeite(k) }, el("span", {}, k.titel),
        el("small", {}, `${k.vokabeln.filter(sitzt).length} von ${k.vokabeln.length} sitzen`)))));
}

// Abgefragt wird nur Deutsch → Französisch. „df“ bleibt im Schlüssel, damit der alte Lernstand gilt.
const schluessel = (v) => `${v.id}:df`;
const karteVon = (v) => stand.karten[schluessel(v)];
const sitzt = (v) => (karteVon(v)?.stufe ?? 0) >= SITZT;

function kapitelSeite(k) {
  const n = k.vokabeln.filter(sitzt).length;
  const verben = verbKarten(k);
  seite(k.titel, kapitel.length > 1 ? start : zurAuswahl,
    el("h2", {}, "Vokabeln"), el("div", {}, `${n} von ${k.vokabeln.length} sitzen`,
      el("div", { class: "balken" }, el("i", { style: `width:${(100 * n) / k.vokabeln.length}%` }))),
    verben.length > 0 && el("div", {}, `${verben.filter(sitzt).length} von ${verben.length} Verbformen sitzen`,
      el("div", { class: "balken" }, el("i", { style: `width:${(100 * verben.filter(sitzt).length) / verben.length}%` }))),
    el("div", { class: "reihe" }, knopf("Vokabeln üben", () => auswahl(k)), verben.length > 0 && knopf("Verben üben", () => verbAuswahl(k)), knopf("Sätze sprechen", () => saetzeSprechen(k)), knopf("Mein Fortschritt", () => fortschritt(k), "leise"), knopf("Liste ansehen", () => liste(k), "leise")),
    k.texte.length > 0 && el("h3", {}, "Texte"),
    el("div", { class: "liste" }, ...k.texte.map((t) => {
      const b = stand.texte[t.id];
      return el("button", { type: "button", class: "eintrag", onclick: () => textSeite(k, t) },
        el("span", {}, t.titel), el("small", {}, b ? `zuletzt ${b.prozent} % erkannt` : `Seite ${t.seite}`));
    })));
}

function liste(k) {
  const gruppen = [...new Set(k.vokabeln.map((v) => v.gruppe))];
  seite("Vokabelliste", () => kapitelSeite(k), ...gruppen.flatMap((g) => [
    el("h3", {}, g),
    el("div", { class: "liste" }, ...k.vokabeln.filter((v) => v.gruppe === g).map((v) =>
      el("button", { type: "button", class: "eintrag", onclick: () => sage(v.fr) },
        el("span", {}, v.fr), el("small", {}, v.de + (v.hinweis ? ` (${v.hinweis})` : "")))))]));
}

// ---------- Mein Fortschritt ----------
function stufenVon(v) {
  const n = karteVon(v)?.stufe ?? 0;
  return el("span", { class: "stufen", role: "img", "aria-label": `${n} von ${SITZT} Tagen` }, "●".repeat(n) + "○".repeat(SITZT - n));
}
function fortschritt(k) {
  const nachArt = Object.fromEntries(ARTEN.map(([a]) => [a, []]));
  for (const v of k.vokabeln) nachArt[artVon(karteVon(v))].push(v);
  const sicher = nachArt.sicher.length;
  const saetze = saetzeVon(k).map((s) => ({ satz: s.fr, beste: stand.uebersetzt[s.id]?.beste ?? null }));
  const geuebt = saetze.filter((s) => s.beste != null).sort((a, b) => a.beste - b.beste);
  const ganz = geuebt.filter((s) => s.beste === 100).length;
  const gruppen = [...new Set(k.vokabeln.map((v) => v.gruppe))];
  const woche = letzteTage(stand.tage);
  const summe = (f) => woche.reduce((a, t) => a + t[f], 0);
  const meiste = Math.max(1, ...woche.map((t) => t.geuebt));
  const wochentag = (t) => new Date(t * 86400000).toLocaleDateString("de-DE", { weekday: "short", timeZone: "UTC" });
  seite("Mein Fortschritt", () => kapitelSeite(k),
    el("div", { class: "karte" },
      el("p", { class: "frage" }, `${sicher} von ${k.vokabeln.length} Vokabeln kann ich sicher`),
      el("div", { class: "balken dick" }, ...ARTEN.map(([a]) => el("i", { class: a, style: `width:${(100 * nachArt[a].length) / k.vokabeln.length}%` }))),
      el("div", { class: "legende" }, ...ARTEN.map(([a, name]) => el("span", { class: a }, `${name}: ${nachArt[a].length}`))),
      el("p", { class: "klein" }, "Sicher heißt: vom Deutschen ins Französische an drei verschiedenen Tagen gleich beim ersten Versuch richtig. Bei einem Fehler zählt das Wort wieder von vorn.")),
    el("h3", {}, "Die letzten sieben Tage"),
    el("div", { class: "woche", "aria-hidden": "true" }, ...woche.map((t) => el("div", {},
      el("small", {}, t.geuebt ? `${t.richtig}/${t.geuebt}` : ""),
      el("div", { class: "saeule", style: `height:${(80 * t.geuebt) / meiste}px` }, el("i", { style: `height:${t.geuebt ? (100 * t.richtig) / t.geuebt : 0}%` })),
      el("small", {}, wochentag(t.tag))))),
    el("p", { class: "klein" }, summe("geuebt")
      ? `An ${woche.filter((t) => t.geuebt).length} von 7 Tagen geübt, ${summe("richtig")} von ${summe("geuebt")} Karten gleich beim ersten Versuch richtig.`
      : "In den letzten sieben Tagen wurde noch nichts gezählt."),
    el("div", { class: "reihe" }, knopf("Übungsprotokoll", () => protokollSeite(k), "leise")),
    el("h3", {}, "Teile"),
    ...gruppen.map((g) => {
      const alle = k.vokabeln.filter((v) => v.gruppe === g);
      const n = alle.filter((v) => nachArt.sicher.includes(v)).length;
      return el("div", {}, `${g}: ${n} von ${alle.length} sicher`,
        el("div", { class: "balken" }, el("i", { style: `width:${(100 * n) / alle.length}%` })));
    }),
    ...verbFortschritt(k),
    el("h3", {}, "Sätze auf Französisch"),
    el("p", {}, `${geuebt.length} von ${saetze.length} Sätzen geübt, ${ganz} davon richtig übersetzt`),
    el("div", { class: "balken dick" }, el("i", { class: "sicher", style: `width:${(100 * ganz) / saetze.length}%` }),
      el("i", { class: "arbeit", style: `width:${(100 * (geuebt.length - ganz)) / saetze.length}%` })),
    el("p", { class: "klein" }, "Es zählt das beste Ergebnis, bevor die Lösung zu sehen war. Für „Das kann ich sicher“ oben zählen nur die Vokabeln."),
    geuebt.length > 0 && el("details", {}, el("summary", {}, `Geübte Sätze (${geuebt.length})`),
      el("div", { class: "liste" }, ...geuebt.map((s) => el("div", { class: "eintrag" },
        el("span", { lang: "fr" }, s.satz), el("small", {}, `${s.beste}\u00a0%`))))),
    el("h3", {}, "Alle Wörter"),
    el("p", { class: "klein" }, "Jeder volle Punkt steht für einen Tag, an dem das Wort gleich richtig war."),
    ...ARTEN.map(([a, name]) => el("details", { open: a === "sicher" && sicher > 0 },
      el("summary", {}, `${name} (${nachArt[a].length})`),
      nachArt[a].length ? el("div", { class: "liste" }, ...nachArt[a].map((v) => el("div", { class: "eintrag" },
        el("span", {}, el("span", { lang: "fr" }, v.fr), el("br"), el("small", {}, v.de)),
        stufenVon(v)))) : el("p", {}, "Hier ist gerade kein Wort."))));
}

function verbFortschritt(k) {
  const karten = verbKarten(k);
  if (!karten.length) return [];
  const sicher = karten.filter(sitzt).length;
  return [el("h3", {}, "Verbformen"),
    el("p", {}, `${sicher} von ${karten.length} Verbformen kann ich sicher`),
    el("div", { class: "balken dick" }, ...ARTEN.map(([a]) => el("i", { class: a, style: `width:${(100 * karten.filter((c) => artVon(karteVon(c)) === a).length) / karten.length}%` }))),
    ...k.verben.map((v) => {
      const seine = karten.filter((c) => c.verb === v.fr);
      return el("details", {}, el("summary", {}, `${v.fr}: ${seine.filter(sitzt).length} von ${seine.length} sicher`),
        el("div", { class: "liste" }, ...seine.map((c) => el("div", { class: "eintrag" },
          el("span", {}, el("span", { lang: "fr" }, c.fr), el("br"), el("small", {}, c.zeit)), stufenVon(c)))));
    })];
}

const dauer = (sek) => {
  const min = Math.round(sek / 60);
  if (min < 1) return "unter 1 Min.";
  return min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
};
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
function protokollSeite(k) {
  const eintraege = protokoll(stand.tage);
  const summe = (tage) => `${anzahl(tage.length, "Tag", "Tage")}, ${dauer(tage.reduce((a, t) => a + t.sek, 0))}`;
  const alle = eintraege.filter((t) => t.tag);
  const datum = (t) => new Date(t * 86400000).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const was = (t) => [
    t.geuebt > t.verben && `${anzahl(t.geuebt - t.verben, "Vokabel", "Vokabeln")}, ${t.richtig - t.verbenRichtig} gleich richtig`,
    t.verben && `${anzahl(t.verben, "Verbform", "Verbformen")}, ${t.verbenRichtig} gleich richtig`,
    t.nochmal && anzahl(t.nochmal, "Wiederholung", "Wiederholungen"),
    t.saetze && `${anzahl(t.saetze, "Satz", "Sätze")} gesprochen`,
  ].filter(Boolean);
  seite("Übungsprotokoll", () => fortschritt(k),
    alle.length ? el("div", { class: "karte" },
      el("p", {}, el("b", {}, "Letzte 7 Tage: "), summe(alle.filter((t) => t.tag > tag() - 7))),
      el("p", {}, el("b", {}, "Insgesamt: "), summe(alle)))
      : el("p", {}, "Hier steht nach der ersten Übung, wann und wie viel geübt wurde."),
    el("div", { class: "liste" }, ...eintraege.map((t) => (t.pause
      ? el("p", { class: "pause" }, `${anzahl(t.pause, "Tag", "Tage")} nicht geübt`)
      : el("div", { class: "eintrag" },
        el("span", {}, datum(t.tag), ...(was(t).length ? was(t) : ["nichts beantwortet"]).flatMap((z) => [el("br"), el("small", {}, z)])),
        el("b", { class: "dauer" }, dauer(t.sek)))))),
    el("p", { class: "klein" }, "Die Zeit läuft nur beim Üben. Passiert länger als eine Minute nichts, zählt diese Pause nicht mit. Vorlesen lassen zählt nicht."));
}

// ---------- Vokabeln üben ----------
const wahlLeiste = (zeichne) => (werteListe, ist, setze) => el("div", { class: "wahl" }, ...werteListe.map(([w, t]) =>
  el("button", { type: "button", "aria-pressed": String(ist(w)), onclick: () => { setze(w); sichere(); zeichne(); } }, t)));

function auswahl(k) {
  const gruppen = [...new Set(k.vokabeln.map((v) => v.gruppe))];
  const e = stand.einst;
  e.anzahl ??= 12;
  let gewaehlt = new Set((e.teile?.[k.id] ?? []).filter((g) => gruppen.includes(g)));
  if (!gewaehlt.size) gewaehlt = new Set(gruppen);
  const zeichne = () => {
    ladeSchrift().catch(() => {});
    const wahl = wahlLeiste(zeichne);
    const karten = k.vokabeln.filter((v) => gewaehlt.has(v.gruppe)).map((v) => ({ v }));
    const lies = (c) => karteVon(c.v);
    const dran = runde(karten, lies, e.anzahl);
    const los = (wahlKarten, frei) => uebe(k, wahlKarten, frei, auswahl);
    seite("Vokabeln üben", () => kapitelSeite(k),
      el("h3", {}, "Teile"),
      wahl(gruppen.map((g) => [g, g]), (g) => gewaehlt.has(g), (g) => {
        if (gewaehlt.has(g) && gewaehlt.size > 1) gewaehlt.delete(g); else gewaehlt.add(g);
        e.teile = { ...e.teile, [k.id]: [...gewaehlt] }; // je Kapitel, die Teile heißen überall gleich
      }),
      el("h3", {}, "Karten pro Runde"),
      wahl([[8, "8"], [12, "12"], [20, "20"]], (w) => e.anzahl === w, (w) => { e.anzahl = w; }),
      el("div", { class: "reihe" }, dran.length
        ? knopf(`Runde starten (${dran.length})`, () => los(mische(dran), false))
        : knopf("Trotzdem üben", () => los(mische(karten).slice(0, e.anzahl), true))),
      !dran.length && el("p", {}, "Für heute ist hier alles geschafft. Du kannst trotzdem üben, das zählt dann nicht für den Lernstand."),
      el("p", { class: "klein" }, "Ein Wort sitzt, wenn du es an drei verschiedenen Tagen gleich beim ersten Versuch richtig hattest."));
  };
  zeichne();
}

// ---------- Verben üben ----------
function verbAuswahl(k) {
  const e = stand.einst;
  e.verbAnzahl ??= 4;
  const alle = verbSeiten(k);
  const namen = k.verben.map((v) => v.fr);
  // Gemerkt wird je Kapitel. Ist nichts gemerkt, ist alles gewählt.
  const gemerkt = (feld, moeglich) => {
    const da = (e[feld]?.[k.id] ?? []).filter((x) => moeglich.includes(x));
    return new Set(da.length ? da : moeglich);
  };
  const verben = gemerkt("verben", namen);
  const zeiten = gemerkt("zeiten", ZEITEN);
  const um = (feld, menge) => (x) => {
    if (menge.has(x) && menge.size > 1) menge.delete(x); else menge.add(x);
    e[feld] = { ...e[feld], [k.id]: [...menge] };
  };
  const zeichne = () => {
    ladeSchrift().catch(() => {});
    const wahl = wahlLeiste(zeichne);
    const karten = alle.filter((c) => verben.has(c.verb) && zeiten.has(c.zeit)).map((v) => ({ v }));
    const lies = (c) => (c.v.formen ? standDerSeite(c.v.formen.map(karteVon), tag()) : karteVon(c.v));
    const dran = runde(karten, lies, e.verbAnzahl);
    const los = (was, frei) => uebe(k, mische(was), frei, verbAuswahl);
    seite("Verben üben", () => kapitelSeite(k),
      el("h3", {}, "Zeiten"), wahl(ZEITEN.map((z) => [z, z]), (z) => zeiten.has(z), um("zeiten", zeiten)),
      el("p", { class: "klein" }, "Im Présent schreibst du alle Formen eines Verbs auf einer Seite, in den anderen Zeiten nur die erste Person."),
      el("h3", {}, "Verben"), wahl(namen.map((n) => [n, n]), (n) => verben.has(n), um("verben", verben)),
      el("h3", {}, "Seiten pro Runde"),
      wahl([[4, "4"], [8, "8"], [12, "12"]], (w) => e.verbAnzahl === w, (w) => { e.verbAnzahl = w; }),
      el("div", { class: "reihe" }, dran.length
        ? knopf(`Runde starten (${dran.length})`, () => los(dran, false))
        : knopf("Trotzdem üben", () => los(mische(karten).slice(0, e.verbAnzahl), true))),
      !dran.length && el("p", {}, "Für heute ist hier alles geschafft. Du kannst trotzdem üben, das zählt dann nicht für den Lernstand."),
      el("p", { class: "klein" }, "Eine Form sitzt, wenn du sie an drei verschiedenen Tagen gleich beim ersten Versuch richtig hattest."),
      el("h3", {}, "Alle Formen zum Nachsehen"),
      el("p", { class: "klein" }, "Tippe auf eine Form, um sie zu hören."),
      ...k.verben.map((v) => el("details", {}, el("summary", {}, `${v.fr} (${v.de})`),
        ...ZEITEN.map((z) => el("div", {}, el("h4", {}, z),
          el("div", { class: "liste" }, ...gefragte(v).filter((f) => f.zeit === z).map((f) =>
            el("button", { type: "button", class: "eintrag", lang: "fr", onclick: () => sage(f.fr) }, el("span", {}, f.fr)))))))));
  };
  zeichne();
}

// Eingabefeld mit Tasten für die Akzente.
function tippfeld(name) {
  const feld = el("input", { type: "text", lang: "fr", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: false, "aria-label": name });
  const tasten = el("div", { class: "akzente" }, ..."éèêëàâçîïôùûœ".split("").map((z) =>
    el("button", { type: "button", onpointerdown: (ev) => ev.preventDefault(), onclick: () => {
      feld.setRangeText(z, feld.selectionStart, feld.selectionEnd, "end"); feld.focus();
    } }, z)));
  return { feld, tasten };
}

// Eine Seite mit einem Schreibfeld je Form. Für jede Form gilt wie sonst: zweimal schreiben, dann tippen.
// Ruft am Ende fertig(ergebnis) mit einem Eintrag { form, ok } je gefragter Form auf.
function formenTafel(v, gefragt, fertig) {
  const ausgabe = el("div", { "aria-live": "polite" });
  const zeilen = v.formen.map((form) => {
    const z = { form, versuch: 1, ok: gefragt.includes(form) ? null : true, alt: !gefragt.includes(form) };
    const feld = el("div", { class: "feld" });
    const hinweis = el("p", { class: "klein", hidden: true });
    const wer = el("div", { class: "wer" });
    const setze = (inhalt, weg) => { wer.replaceChildren(el("b", { lang: "fr" }, form.person), ...(weg ? [weg] : [])); feld.replaceChildren(...inhalt); };
    z.teil = el("div", { class: "form" }, wer, feld, hinweis);
    z.sage = (text) => { hinweis.textContent = text; hinweis.hidden = !text; };
    z.schreibe = () => {
      z.stift = schreibfeld(() => { z.weg.disabled = z.stift.leer(); stelle(); });
      z.weg = knopf("Löschen", () => z.stift.loesche(), "leise weg");
      z.weg.disabled = true;
      setze([z.stift.flaeche], z.weg);
    };
    z.tippe = () => {
      z.stift = null;
      z.tipp = tippfeld(form.person);
      z.tipp.feld.addEventListener("input", stelle);
      z.tipp.feld.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !pruefen.disabled) pruefen.click(); });
      setze([z.tipp.feld, z.tipp.tasten]);
    };
    // Eine falsche Form zeigt ihre Lösung erst am Schluss, sie würde sonst die anderen verraten.
    z.loese = (ok) => {
      z.ok = ok;
      z.sage("");
      setze([ok ? z.antwort() : el("p", { class: "schlecht" }, "✗ Die Lösung siehst du am Schluss.")]);
    };
    z.antwort = () => el("p", { class: `loesung ${z.ok ? "gut" : "schlecht"}`, lang: "fr" }, `${z.ok ? "✓" : "✗"} ${form.fr}`);
    z.enthuelle = () => setze([z.antwort()]);
    z.voll = () => z.ok == null && (z.stift ? !z.stift.leer() : Boolean(z.tipp?.feld.value.trim()));
    return z;
  });
  const offen = () => zeilen.filter((z) => z.ok == null);
  function stelle() { pruefen.disabled = !zeilen.some((z) => z.voll()); }
  const pruefen = knopf("Prüfen", async () => {
    const dran = zeilen.filter((z) => z.voll());
    pruefen.disabled = zeigen.disabled = true;
    zeilen.forEach((z) => { if (z.stift) { z.stift.sperre(); z.weg.disabled = true; } });
    ausgabe.replaceChildren(el("p", { class: "urteil" }, "Ich lese …"));
    for (const z of dran) {
      if (z.tipp) {
        const urteil = pruefe(einPronomen(z.tipp.feld.value, z.form), z.form.gueltig, "fr");
        z.loese(urteil === "richtig");
        if (urteil === "akzent") z.sage("Fast! Achte auf die Akzente.");
        continue;
      }
      let e;
      try { e = await liesSchrift(z.stift.striche(), z.form.gueltig, z.form.gegen); }
      catch { e = { ok: false }; }
      if (!ausgabe.isConnected) return;
      if (e.ok) { z.loese(true); continue; }
      const gelesen = e.text == null ? "Ich kann deine Schrift gerade nicht prüfen." : `Ich lese „${e.text}“ und bin nicht sicher, ob das stimmt.`;
      if (z.versuch > 1) { z.tippe(); z.sage(`${gelesen} Bitte tippe die Form.`); }
      else { z.versuch = 2; z.schreibe(); z.sage(`${gelesen} Schreib sie noch einmal.`); }
    }
    zeilen.forEach((z) => { if (z.stift && z.ok == null) { z.stift.entsperre(); z.weg.disabled = z.stift.leer(); } });
    zeigen.disabled = false;
    if (!offen().length) return ende();
    stelle();
    const n = offen().length;
    ausgabe.replaceChildren(el("p", { class: "urteil" }, n === 1 ? "Eine Form fehlt noch." : `${n} Formen fehlen noch.`));
  });
  const zeigen = knopf("Lösung zeigen", () => { offen().forEach((z) => z.loese(false)); ende(); }, "leise");
  const knoepfe = el("div", { class: "reihe" }, pruefen, zeigen);
  function ende() {
    knoepfe.remove();
    zeilen.forEach((z) => z.enthuelle());
    const neu = zeilen.filter((z) => !z.alt);
    const gut = neu.filter((z) => z.ok).length;
    const vorlesen = () => sage(v.formen.map((f) => f.fr).join(". "));
    ausgabe.replaceChildren(
      el("p", { class: `urteil ${gut === neu.length ? "gut" : ""}` }, gut === neu.length ? "Alles richtig!" : `${gut} von ${neu.length} richtig. Die anderen kommen gleich noch einmal.`),
      el("div", { class: "reihe" }, knopf("Weiter", () => fertig(neu)), knopf("Anhören", vorlesen, "leise")));
    ausgabe.scrollIntoView({ block: "nearest" });
    vorlesen();
  }
  zeilen.forEach((z) => (z.alt ? z.loese(true) : z.schreibe()));
  pruefen.disabled = true;
  return el("div", {}, el("div", { class: `formen${v.formen.length < 4 ? " wenig" : ""}` }, ...zeilen.map((z) => z.teil)), ausgabe, knoepfe);
}

function mische(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// auswahlSeite: wohin es nach der Runde zurückgeht.
function uebe(k, karten, frei, auswahlSeite) {
  const stapel = karten.map((c) => ({ ...c, erster: true }));
  const gesamt = stapel.length;
  let geschafft = 0;
  let sofort = 0;
  const naechste = () => {
    if (!stapel.length) return ende();
    const c = stapel.shift();
    // Zählt eine Antwort, beim ersten Mal auch für den Lernstand.
    const zaehle = (v, ok) => {
      if (c.erster && !frei) {
        const s = schluessel(v);
        stand.karten[s] = werte(stand.karten[s], ok);
        stand.tage = merke(stand.tage, { geuebt: 1, richtig: ok ? 1 : 0, ...(v.verb && { verben: 1, verbenRichtig: ok ? 1 : 0 }) });
      } else stand.tage = merke(stand.tage, { nochmal: 1 });
    };
    const danach = (ok, nochmal) => {
      sichere();
      if (ok) { geschafft++; if (c.erster) sofort++; }
      else stapel.splice(Math.min(3, stapel.length), 0, { ...c, ...nochmal, erster: false });
      naechste();
    };
    const zeigeKarte = (...inhalt) => {
      seite(`Noch ${stapel.length + 1}`, () => auswahlSeite(k),
        el("div", { class: "balken" }, el("i", { style: `width:${(100 * geschafft) / gesamt}%` })),
        el("div", { class: "karte" }, ...inhalt.filter(Boolean)));
      uebt = true;
    };
    if (c.v.formen) {
      return zeigeKarte(el("p", { class: "klein" }, c.v.zeit), el("p", { class: "frage", lang: "fr" }, c.v.verb), el("p", { class: "klein" }, c.v.hinweis),
        formenTafel(c.v, c.gefragt ?? c.v.formen, (ergebnis) => {
          ergebnis.forEach((z) => zaehle(z.form, z.ok));
          const falsch = ergebnis.filter((z) => !z.ok).map((z) => z.form);
          danach(!falsch.length, { gefragt: falsch });
        }));
    }
    const frage = c.v.de;
    // Gleiche Frage bei mehreren Einträgen (die Zeit): jede Vokabel gilt.
    // Verbformen bringen ihre Lösungen selbst mit.
    const gueltig = c.v.gueltig ?? k.vokabeln.filter((v) => v.de === frage).map((v) => v.fr);
    const ausgabe = el("div", { "aria-live": "polite" });
    const gut = () => (c.v.gueltig ? c.v.fr : gueltig.join("; "));
    const weiter = (ok) => { zaehle(c.v, ok); danach(ok); };
    const loesung = () => [el("p", { class: "loesung", lang: "fr" }, gut()),
      ...(c.v.bspFr ? [el("p", {}, el("span", { lang: "fr" }, c.v.bspFr), el("br"), el("span", { class: "klein" }, c.v.bspDe))] : [])];
    const anhoeren = () => knopf("Anhören", () => sage(c.v.bspFr ? `${c.v.fr}. ${c.v.bspFr}` : c.v.fr), "leise");
    const eingabe = mitStift();
    zeigeKarte(el("p", { class: "klein" }, c.v.klein ?? "Auf Französisch"),
      el("p", { class: "frage", lang: "de" }, frage),
      c.v.hinweis && el("p", { class: "klein" }, c.v.hinweis), eingabe.teil, ausgabe);

    // Liest die App das Geschriebene nicht sicher als richtig, verrät sie die Lösung nicht.
    // Getippt werden darf erst nach zwei geschriebenen Versuchen, auch wenn das Lesen ausfällt.
    function mitStift() {
      const teil = el("div", {});
      const aufloesen = (ok) => {
        teil.querySelectorAll("button").forEach((b) => b.remove());
        ausgabe.replaceChildren(el("p", { class: `urteil ${ok ? "gut" : ""}` }, ok ? "Richtig!" : "Schau es dir an:"), ...loesung(),
          el("div", { class: "reihe" }, knopf("Weiter", () => weiter(ok)), anhoeren()));
        sage(c.v.fr);
      };
      const tippen = (hinweis) => {
        const t = mitTastatur();
        teil.replaceChildren(t.teil);
        ausgabe.replaceChildren(el("p", {}, hinweis));
        t.start();
      };
      const schreiben = (versuch) => {
        const feld = schreibfeld(() => { fertig.disabled = feld.leer(); });
        const fertig = knopf("Prüfen", async () => {
          feld.sperre();
          reihe.querySelectorAll("button").forEach((b) => { b.disabled = true; });
          ausgabe.replaceChildren(el("p", { class: "urteil" }, "Ich lese …"));
          let e;
          try { e = await liesSchrift(feld.striche(), gueltig, c.v.gegen); }
          catch { e = { ok: false }; }
          if (!teil.isConnected) return;
          if (e.ok) return aufloesen(true);
          if (versuch > 1) return tippen(e.text == null ? "Ich kann deine Schrift gerade nicht prüfen. Bitte tippe die Antwort."
            : `Ich lese „${e.text}“ und bin nicht sicher, ob das stimmt. Bitte tippe die Antwort.`);
          reihe.remove();
          ausgabe.replaceChildren(
            ...(e.text == null ? [el("p", {}, "Ich kann deine Schrift gerade nicht prüfen.")] : [
              el("p", {}, "Ich lese: ", el("b", { lang: "fr" }, `„${e.text}“`)),
              el("p", {}, "Das erkenne ich nicht sicher als richtig. " + (c.v.verb ? "Prüfe Person, Endung und Akzente." : "Prüfe Artikel, Akzente und jeden Buchstaben."))]),
            el("div", { class: "reihe" }, knopf("Nochmal schreiben", () => { ausgabe.replaceChildren(); schreiben(2); }),
              knopf("Lösung zeigen", () => aufloesen(false), "leise")));
        });
        fertig.disabled = true;
        const reihe = el("div", { class: "reihe" }, fertig, knopf("Letzten Strich weg", feld.zurueck, "leise"),
          knopf("Alles löschen", feld.loesche, "leise"), knopf("Weiß ich nicht", () => aufloesen(false), "leise"));
        teil.replaceChildren(feld.flaeche, reihe);
      };
      schreiben(1);
      return { teil };
    }

    function mitTastatur() {
      const { feld, tasten } = tippfeld("Antwort");
      const form = el("form", { class: "schreiben", onsubmit: (ev) => { ev.preventDefault(); zeige(pruefe(c.v.verb ? einPronomen(feld.value, c.v) : feld.value, gueltig, "fr")); } },
        feld, tasten, el("div", { class: "reihe" },
          el("button", { type: "submit" }, "Prüfen"), knopf("Weiß ich nicht", () => zeige("falsch"), "leise")));
      function zeige(urteil) {
        if (feld.disabled) return;
        feld.disabled = true;
        form.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        const text = {
          richtig: "Richtig!",
          akzent: "Fast! Achte auf die Akzente.",
          artikel: "Fast! Achte auf den Artikel.",
          falsch: feld.value.trim() ? "Noch nicht richtig." : "Kein Problem, schau es dir an.",
        }[urteil];
        const w = knopf("Weiter", () => weiter(urteil === "richtig"));
        ausgabe.replaceChildren(
          el("p", { class: `urteil ${urteil === "richtig" ? "gut" : "schlecht"}` }, text), ...loesung(),
          el("div", { class: "reihe" }, w, anhoeren()));
        w.focus();
        sage(c.v.fr);
      }
      return { teil: form, start: () => feld.focus() };
    }
  };
  const ende = () => seite("Runde geschafft", () => kapitelSeite(k),
    el("div", { class: "karte" }, el("h2", {}, "Geschafft!"),
      el("p", {}, `${sofort} von ${gesamt} wusstest du gleich beim ersten Versuch.`),
      el("div", { class: "reihe" }, knopf("Noch eine Runde", () => auswahlSeite(k)), knopf("Mein Fortschritt", () => fortschritt(k), "leise"), knopf("Zum Kapitel", () => kapitelSeite(k), "leise"))));
  naechste();
}

// ---------- Texte ----------
function textSeite(k, t) {
  const spans = [];
  const zeilen = t.zeilen.map((z) => el("p", { class: "zeile", lang: "fr" }, z.sprecher && el("b", {}, z.sprecher),
    ...z.saetze.flatMap((s) => {
      const n = spans.length;
      const e = el("span", { class: "satz", onclick: () => lies(n, n + 1) }, s);
      spans.push(e);
      return [e, " "];
    })));
  const an = knopf("Vorlesen", () => lies(0, spans.length));
  async function lies(von, bis) {
    still();
    const meiner = lauf;
    for (let i = von; i < bis; i++) {
      spans.forEach((s, j) => s.classList.toggle("aktiv", i === j));
      spans[i].scrollIntoView({ block: "nearest" });
      await sprich(spans[i].textContent);
      if (meiner !== lauf) return;
    }
    spans.forEach((s) => s.classList.remove("aktiv"));
  }
  const tempo = el("select", { "aria-label": "Tempo", onchange: (ev) => { stand.einst.tempo = Number(ev.target.value); sichere(); } },
    ...[[0.6, "Langsam"], [0.9, "Normal"], [1.1, "Schnell"]].map(([w, n]) => el("option", { value: String(w), selected: (stand.einst.tempo ?? 0.9) === w }, n)));
  seite(t.titel, () => kapitelSeite(k), el("h2", { lang: "fr" }, t.titel),
    el("div", { class: "reihe" }, an, knopf("Stopp", () => { still(); spans.forEach((s) => s.classList.remove("aktiv")); }, "leise"),
      knopf("Selbst lesen", () => textLesen(k, t), "leise")),
    el("label", {}, "Tempo ", tempo),
    el("p", { class: "klein" }, "Tippe auf einen Satz, um nur diesen zu hören."),
    el("div", { class: "karte" }, ...zeilen));
}


// Sätze zu den Vokabeln: Der deutsche Satz steht da, gesprochen wird auf Französisch.
function saetzeSprechen(k) {
  const gruppen = (stand.einst.teile?.[k.id] ?? []).filter((g) => k.vokabeln.some((v) => v.gruppe === g));
  const alle = saetzeVon(k);
  const gewaehlt = alle.filter((s) => gruppen.includes(s.gruppe));
  // Manche Teile (Wiederholung) haben keine Sätze, dann kommen alle dran.
  sprechen(satzRunde(gewaehlt.length ? gewaehlt : alle, stand.uebersetzt).map((s) => ({ ...s, s: s.fr })), {
    namen: k.namen, zurueck: () => kapitelSeite(k), uebersetzen: true,
    ergebnis: (satz, prozent) => { stand.uebersetzt[satz.id] = merkeSatz(stand.uebersetzt[satz.id], prozent); sichere(); },
    fertig: el("div", { class: "reihe" }, knopf("Noch eine Runde", () => saetzeSprechen(k)), knopf("Zum Kapitel", () => kapitelSeite(k), "leise")),
  });
}
function textLesen(k, t) {
  sprechen(t.zeilen.flatMap((z) => z.saetze.map((s) => ({ s, oben: z.sprecher }))), {
    namen: k.namen, zurueck: () => textSeite(k, t),
    gesamt: (prozent) => { stand.texte[t.id] = { prozent, tag: tag() }; sichere(); },
    fertig: el("div", { class: "reihe" }, knopf("Zum Text", () => textSeite(k, t)), knopf("Zum Kapitel", () => kapitelSeite(k), "leise")),
  });
}

const markiert = (satz, worte) => markierungen(satz, worte).flatMap((m) => [el("span", { class: m.art }, m.text), " "]);
// Mit uebersetzen steht nur der deutsche Satz da. Die Lösung kommt erst, wenn der Satz richtig war,
// nach zwei falschen Versuchen oder auf Wunsch. Was danach gesprochen wird, zählt nicht mehr.
const VERSUCHE = 2;
function sprechen(saetze, { namen, zurueck, uebersetzen = false, ergebnis, gesamt, fertig }) {
  const gesamtzahl = saetze.length;
  let richtige = 0;
  const beste = new Array(saetze.length).fill(null);
  const zeige = (i) => {
    if (i >= saetze.length) return ende();
    const satz = saetze[i];
    const { s, oben } = satz;
    const aus = el("div", { "aria-live": "polite" });
    let offen = !uebersetzen;
    let versuche = 0;
    const zaehle = (prozent) => { if (!satz.nochmal) ergebnis?.(satz, prozent); };
    const loese = (richtig) => {
      offen = true;
      if (richtig && !satz.nochmal) richtige++;
      if (!richtig && !satz.nochmal) saetze.push({ ...satz, nochmal: true });
      loesung.replaceChildren(el("p", { class: "gross", lang: "fr" }, s));
      gesperrt.forEach((b) => { b.hidden = false; });
      zeigen.hidden = true;
      sprichVor();
      los.textContent = "Nachsprechen";
      weiter.textContent = i + 1 < saetze.length ? "Nächster Satz" : "Fertig";
    };
    // Spricht die Lösung einmal vor. Die kurze Pause gibt den Ton nach der Aufnahme wieder frei.
    const sprichVor = () => {
      const meiner = lauf;
      setTimeout(() => { if (da() && meiner === lauf) sage(s); }, 300);
    };
    const pruefeDeutsch = (text) => {
      const r = pruefeUebersetzung(satz, text, namen);
      versuche++;
      regung();
      if (versuche === 1) { stand.tage = merke(stand.tage, satz.nochmal ? { nochmal: 1 } : { saetze: 1 }); sichere(); }
      zaehle(r.ok ? 100 : Math.min(99, r.prozent));
      const verstanden = el("p", { class: "klein" }, "Verstanden: ", el("span", { lang: "fr" }, text));
      if (r.ok) {
        loese(true);
        const anders = r.fr !== s && el("p", { class: "klein" }, "Deine Fassung ist auch richtig. Oben steht die Lösung der App.");
        return aus.replaceChildren(...[el("p", { class: "urteil gut" }, "Richtig!"), verstanden, anders].filter(Boolean));
      }
      const wieviel = `Noch nicht richtig: ${r.treffer} von ${r.worte.length} Wörtern passen${r.zuviel ? `, ${r.zuviel} ${r.zuviel === 1 ? "Wort ist" : "Wörter sind"} zu viel` : ""}.`;
      if (versuche < VERSUCHE) {
        return aus.replaceChildren(el("p", { class: "urteil schlecht" }, wieviel), verstanden,
          el("p", { class: "klein" }, "Versuch es noch einmal. Manchmal versteht das iPad auch etwas falsch."));
      }
      loese(false);
      aus.replaceChildren(el("p", { class: "urteil schlecht" }, wieviel), el("p", { lang: "fr" }, ...markiert(r.fr, r.worte)), verstanden,
        el("p", { class: "klein" }, "Hör zu und sprich den Satz nach. Er kommt am Ende noch einmal."));
    };
    const pruefen = (text) => {
      if (!offen) return pruefeDeutsch(text);
      const r = vergleiche(s, text, namen);
      if (uebersetzen) return zeigeVergleich(r, text);
      const alt = beste[i];
      if (!alt || r.treffer > alt.treffer) beste[i] = { treffer: r.treffer, von: r.worte.length };
      regung();
      if (!alt) { stand.tage = merke(stand.tage, { saetze: 1 }); sichere(); }
      zeigeVergleich(r, text);
    };
    const zeigeVergleich = (r, text) => {
      const alles = r.treffer === r.worte.length;
      aus.replaceChildren(
        el("p", { class: `urteil ${alles ? "gut" : "schlecht"}` }, alles ? "Super, alle Wörter erkannt!" : `${r.treffer} von ${r.worte.length} Wörtern erkannt`),
        el("p", { lang: "fr" }, ...markiert(s, r.worte)),
        el("p", { class: "klein" }, "Verstanden: ", el("span", { lang: "fr" }, text)),
        ...(alles ? [] : [el("p", { class: "klein" }, "Sprich den Satz noch einmal. Manchmal versteht das iPad auch etwas falsch.")]));
    };

    const los = knopf(uebersetzen ? "Auf Französisch sprechen" : "Jetzt lesen", () => { weckeTon(); weckeStimme(); runde(); });
    const gesperrt = [
      knopf(uebersetzen ? "Anhören" : "Vorlesen", () => sage(s), "leise"),
      knopf("Langsam hören", () => { still(); sprich(s, 0.6); }, "leise"),
    ];
    const zeigen = knopf("Lösung zeigen", () => {
      if (!versuche) zaehle(0);
      loese(false);
      aus.replaceChildren(el("p", { class: "klein" }, "Hör zu und sprich den Satz nach. Er kommt am Ende noch einmal."));
    }, "leise");
    const loesung = el("div", {});
    const weiter = knopf(i + 1 < saetze.length || uebersetzen ? "Nächster Satz" : "Fertig", () => {
      if (!offen) { if (!versuche) zaehle(0); loese(false); }
      zeige(i + 1);
    }, "leise");
    if (uebersetzen) gesperrt.forEach((b) => { b.hidden = true; });
    const sperre = (an) => [los, zeigen, ...gesperrt].forEach((k) => { k.disabled = an; });
    const da = () => los.isConnected;
    const melde = (...t) => aus.replaceChildren(el("p", { class: "urteil" }, ...t));
    async function runde() {
      sperre(true);
      still();
      try {
        await ladeModell(localStorage.getItem(PASS), (p) => da() && melde(`Spracherkennung wird geladen … ${p} %`));
      } catch (e) {
        if (!da()) return;
        sperre(false);
        ersatz.open = true;
        return aus.replaceChildren(el("p", {}, "Die Spracherkennung konnte nicht geladen werden. Ist das iPad online?"), el("p", { class: "klein" }, e.message));
      }
      if (!da()) return;
      const r = await hoere({
        ruhe: offen ? undefined : 2500, // beim Übersetzen darf man kurz überlegen
        bereit: () => (da() ? aus.replaceChildren(el("p", { class: "urteil hoert" }, "Jetzt du! Ich höre zu."), el("div", { class: "reihe" }, knopf("Fertig gesprochen", beende))) : beende()),
        rechnet: () => da() && melde("Einen Moment …"),
      });
      if (!da()) return;
      sperre(false);
      if (!uebersetzen || !offen) los.textContent = "Nochmal";
      if (r.text) return pruefen(r.text);
      const text = {
        mikrofon: "Das Mikrofon ist nicht freigegeben. Bitte erlaube es und versuch es noch einmal.",
        stumm: "Ich habe nichts gehört. Versuch es noch einmal und sprich etwas lauter.",
        technik: "Das hat nicht geklappt. Versuch es noch einmal, oder diktiere unten mit der Tastatur.",
      }[r.fehler];
      aus.replaceChildren(el("p", {}, text), r.meldung ? el("p", { class: "klein" }, r.meldung) : "");
      if (r.fehler !== "stumm") ersatz.open = true;
    }

    const feld = el("textarea", { lang: "fr", rows: "2", autocapitalize: "off", autocorrect: "off", spellcheck: false, "aria-label": "Diktierter Satz" });
    const ersatz = el("details", { open: !kannHoeren }, el("summary", {}, "Mit der Tastatur diktieren"),
      el("p", { class: "klein" }, "Tippe in das Feld, stelle die Tastatur auf Französisch, tippe auf ihr Mikrofon und sprich den Satz."),
      feld, el("div", { class: "reihe" }, knopf("Prüfen", () => feld.value.trim() && pruefen(feld.value)),
        knopf("Leeren", () => { feld.value = ""; }, "leise")));
    seite(satz.nochmal ? `Wiederholung ${i + 1 - gesamtzahl} von ${saetze.length - gesamtzahl}` : `Satz ${i + 1} von ${gesamtzahl}`, zurueck,
      el("div", { class: "karte" }, (uebersetzen || oben) && el("p", { class: "klein" }, uebersetzen ? "Sag es auf Französisch" : oben),
        uebersetzen ? el("p", { class: "gross", lang: "de" }, satz.de) : el("p", { class: "gross", lang: "fr" }, s), loesung,
        el("div", { class: "reihe" }, kannHoeren && los, ...gesperrt, uebersetzen && zeigen), aus,
        el("div", { class: "reihe" }, weiter), ersatz));
    uebt = true;
    if (kannHoeren && !modellBereit()) {
      modellGespeichert().then((ja) => {
        if (!ja && da() && !aus.childNodes.length) aus.append(el("p", { class: "klein" }, "Beim ersten Mal lädt die App die Spracherkennung (rund 150 MB). Am besten im WLAN."));
      });
    }
  };
  const ende = () => {
    const gelesen = beste.filter(Boolean);
    const summe = (f) => gelesen.reduce((a, b) => a + b[f], 0);
    const prozent = gelesen.length ? Math.round((100 * summe("treffer")) / summe("von")) : null;
    if (prozent != null) gesamt?.(prozent);
    seite("Geschafft", zurueck, el("div", { class: "karte" }, el("h2", {}, "Fertig!"),
      el("p", {}, uebersetzen ? `${richtige} von ${gesamtzahl} Sätzen hast du richtig auf Französisch gesagt.` : prozent == null ? "Du hast keinen Satz prüfen lassen." : `Du hast ${gelesen.length} von ${saetze.length} Sätzen prüfen lassen. ${prozent} % der Wörter wurden erkannt.`),
      fertig));
  };
  zeige(0);
}

// ---------- Einstellungen ----------
function einstellungen() {
  const alle = stimmen();
  const wahl = el("select", { "aria-label": "Stimme", onchange: (ev) => { stand.einst.stimme = ev.target.value; sichere(); sage("Bonjour! On apprend le français?"); } },
    ...alle.map((v) => el("option", { value: v.voiceURI, selected: v.voiceURI === stand.einst.stimme }, `${v.name} (${v.lang})`)));
  const meldung = el("p", { "aria-live": "polite" });
  const datei = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async (ev) => {
    try {
      const neu = JSON.parse(await ev.target.files[0].text());
      if (neu?.art !== "vokabeln-sicherung" || typeof neu.stand?.karten !== "object") throw 0;
      stand = { ...LEER(), ...neu.stand };
      sichere();
      meldung.textContent = "Der Lernstand wurde geladen.";
    } catch { meldung.textContent = "Diese Datei ist keine Sicherung aus der App."; }
  } });
  seite("Einstellungen", start,
    el("h3", {}, "Vorlesestimme"), alle.length ? wahl : el("p", {}, "Auf diesem Gerät wurde keine französische Stimme gefunden."),
    el("h3", {}, "Lernstand sichern"),
    el("p", {}, "Der Lernstand liegt nur auf diesem iPad."),
    el("div", { class: "reihe" }, knopf("Sicherung speichern", sichern), knopf("Sicherung laden", () => datei.click(), "leise")), datei, meldung);
  async function sichern() {
    const f = new File([JSON.stringify({ art: "vokabeln-sicherung", stand })], `vokabeln-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { /* abgebrochen */ } return; }
    const a = el("a", { href: URL.createObjectURL(f), download: f.name });
    a.click();
  }
}

// ---------- Anmelden und laden ----------
async function ladeKapitel(passwort) {
  const namen = await (await fetch("kapitel/index.json")).json();
  return Promise.all(namen.map(async (n) => oeffne(await (await fetch(`kapitel/${n}`)).json(), passwort)));
}
const PASS = "vokabeln.passwort";
function anmelden(hinweis = "") {
  const feld = el("input", { type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: false, "aria-label": "Passwort" });
  const m = el("p", { class: "schlecht", "aria-live": "polite" }, hinweis);
  seite("Französisch", zurAuswahl, el("div", { class: "karte" }, el("h2", {}, "Passwort eingeben"), el("p", {}, "Das ist nur beim ersten Mal nötig."),
    el("form", { onsubmit: async (ev) => {
      ev.preventDefault();
      const p = feld.value.trim().toLowerCase();
      m.textContent = "Einen Moment …";
      try { kapitel = await ladeKapitel(p); localStorage.setItem(PASS, p); navigator.storage?.persist?.(); start(); }
      catch (e) { m.textContent = e.name === "OperationError" ? "Das Passwort stimmt nicht." : "Die Kapitel konnten nicht geladen werden. Ist das iPad online?"; }
    } }, feld, el("div", { class: "reihe" }, el("button", { type: "submit" }, "Öffnen"))), m));
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
// Beide Sprachen haben dasselbe Passwort, es muss nur einmal eingegeben werden.
const gemerkt = localStorage.getItem(PASS) ?? localStorage.getItem("englisch.passwort");
if (!gemerkt) anmelden();
else ladeKapitel(gemerkt).then((k) => { localStorage.setItem(PASS, gemerkt); kapitel = k; start(); }).catch((e) =>
  anmelden(e.name === "OperationError" ? "Bitte gib das Passwort noch einmal ein." : "Die Kapitel konnten nicht geladen werden. Ist das iPad online?"));

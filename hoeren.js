// Spracherkennung des Browsers, mit Rücksicht auf WebKit-Fehler 321436:
// je Versuch ein neues Objekt, continuous = false und nie stop() oder abort(),
// denn eine abgebrochene Sitzung macht alle folgenden taub.
const Erkennung = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
export const kannHoeren = Boolean(Erkennung);
const WARTEN = 20000;
const pause = (ms) => new Promise((f) => setTimeout(f, ms));

let laufend = Promise.resolve();

// Liefert { text } oder { fehler }. Aufrufen, sobald die Sprachausgabe fertig ist.
export async function hoere({ bereit, zwischen }) {
  await Promise.race([laufend, pause(WARTEN)]);
  await pause(300);
  return new Promise((fertig) => {
    let text = "";
    let fehler = "";
    let sitzungZuEnde;
    laufend = new Promise((f) => { sitzungZuEnde = f; });
    const r = new Erkennung();
    r.lang = "fr-FR";
    r.continuous = false;
    r.interimResults = true;
    const uhr = setTimeout(() => ende(), WARTEN);
    function ende() {
      clearTimeout(uhr);
      fertig(text ? { text } : { fehler: fehler || "stumm" });
    }
    r.onstart = () => bereit?.();
    r.onresult = (e) => {
      text = [...e.results].map((x) => x[0].transcript.trim()).join(" ").trim();
      if (text) zwischen?.(text);
    };
    r.onerror = (e) => { fehler = e.error; };
    r.onend = () => { sitzungZuEnde(); ende(); };
    try { r.start(); } catch (e) { fehler = e.name; sitzungZuEnde(); ende(); }
  });
}

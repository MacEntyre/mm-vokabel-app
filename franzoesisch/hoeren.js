// Aufnehmen und in Text umwandeln, ganz auf dem Gerät. Die eingebaute Erkennung von
// Safari bleibt auf iPadOS 27 ab dem zweiten Mal taub (WebKit-Fehler 321436).
const RATE = 16000;
const MAX = 20000;   // längste Aufnahme in ms
const RUHE = 1300;   // so lange Stille beendet die Aufnahme

export const kannHoeren = Boolean(navigator.mediaDevices?.getUserMedia && globalThis.MediaRecorder && globalThis.Worker);

// ---------- Sprachmodell ----------
let worker = null;
let geladen = null;
let nr = 0;
const offen = new Map();
export const modellBereit = () => geladen?.fertig === true;
export async function modellGespeichert() {
  try {
    const c = await caches.open("sprachmodell-1");
    const plan = await c.match(new URL("../modell/modell.json", import.meta.url).href);
    return Boolean(plan) && (await c.keys()).length > (await plan.json()).teile.length;
  } catch { return false; }
}
let fortschritt = null;
export function ladeModell(passwort, melde) {
  fortschritt = melde;
  if (geladen) return geladen;
  geladen = new Promise((gut, schlecht) => {
    worker = new Worker(new URL("./erkenner.js", import.meta.url), { type: "module" });
    const kaputt = (m) => {
      worker.terminate();
      geladen = null;
      offen.forEach((o) => o.schlecht(new Error(m)));
      offen.clear();
      schlecht(new Error(m));
    };
    worker.onerror = (e) => kaputt(e.message || "Worker");
    worker.onmessage = ({ data }) => {
      if (data.art === "fortschritt") fortschritt?.(data.prozent);
      else if (data.art === "bereit") { geladen.fertig = true; gut(); }
      else if (data.nr == null) kaputt(data.meldung);
      else {
        const o = offen.get(data.nr);
        offen.delete(data.nr);
        if (data.art === "text") o?.gut(data.text); else o?.schlecht(new Error(data.meldung));
      }
    };
    worker.postMessage({ art: "lade", passwort });
  });
  return geladen;
}
function erkenne(ton) {
  return new Promise((gut, schlecht) => {
    offen.set(++nr, { gut, schlecht });
    worker.postMessage({ nr, ton }, [ton.buffer]);
  });
}

// ---------- Mikrofon ----------
let kontext = null;
// Muss in einem Fingertipp aufgerufen werden, sonst gibt Safari den Ton nicht frei.
export function weckeTon() {
  kontext ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
  if (kontext.state !== "running") kontext.resume().catch(() => {});
}

let laeuft = null;
export const beende = () => laeuft?.();

// Nimmt auf, bis nach dem Sprechen Stille ist, beende() gerufen wird oder die Zeit um ist.
// Liefert { text } oder { fehler: "mikrofon" | "stumm" | "technik", meldung }.
export async function hoere({ bereit, rechnet, ruhe = RUHE }) {
  beende();
  let strom;
  try { strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { return { fehler: "mikrofon", meldung: e.name }; }
  let quelle, uhr;
  try {
    const teile = [];
    const rekorder = new MediaRecorder(strom);
    rekorder.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
    const zuEnde = new Promise((f) => { rekorder.onstop = f; });
    const stopp = () => { if (rekorder.state !== "inactive") rekorder.stop(); };
    laeuft = stopp;
    rekorder.start();
    bereit?.();

    weckeTon();
    const messer = kontext.createAnalyser();
    messer.fftSize = 2048;
    quelle = kontext.createMediaStreamSource(strom);
    quelle.connect(messer);
    const puffer = new Float32Array(messer.fftSize);
    const anfang = performance.now();
    let grund = 1, gesprochen = 0, zuletzt = 0;
    uhr = setInterval(() => {
      const jetzt = performance.now();
      if (jetzt - anfang > MAX) return stopp();
      messer.getFloatTimeDomainData(puffer);
      const pegel = Math.sqrt(puffer.reduce((a, x) => a + x * x, 0) / puffer.length);
      if (pegel > 0) grund = Math.min(grund * 1.01, pegel);
      if (pegel > Math.max(0.01, grund * 3)) { gesprochen += 50; zuletzt = jetzt; }
      if (gesprochen >= 200 && jetzt - zuletzt > ruhe) stopp();
    }, 50);

    await zuEnde;
    rechnet?.();
    const ton = await zu16k(new Blob(teile, { type: rekorder.mimeType }));
    if (ton.length < RATE * 0.3 || ton.every((x) => Math.abs(x) < 0.003)) return { fehler: "stumm" };
    const text = await erkenne(ton);
    return text ? { text } : { fehler: "stumm" };
  } catch (e) {
    return { fehler: "technik", meldung: String(e?.message ?? e) };
  } finally {
    clearInterval(uhr);
    laeuft = null;
    quelle?.disconnect();
    strom.getTracks().forEach((t) => t.stop());
  }
}
async function zu16k(blob) {
  const roh = await kontext.decodeAudioData(await blob.arrayBuffer());
  const aus = new OfflineAudioContext(1, Math.max(1, Math.ceil(roh.duration * RATE)), RATE);
  const q = aus.createBufferSource();
  q.buffer = roh;
  q.connect(aus.destination);
  q.start();
  return new Float32Array((await aus.startRendering()).getChannelData(0));
}

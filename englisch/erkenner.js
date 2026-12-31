// Worker: lädt das Sprachmodell einmalig, bewahrt es auf dem Gerät auf und wandelt Ton in Text um.
import * as ort from "./ort/ort.wasm.min.mjs";
import { teilSchluessel, oeffneTeil } from "./tresor.js";
import { merkmale, entziffere, BAENDER } from "./merkmale.js";

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./ort/", import.meta.url).href;
// Dasselbe mehrsprachige Modell wie in der Französisch-App, es liegt dort eine Ebene höher.
const ORT = new URL("../modell/", import.meta.url).href;
const SPEICHER = "sprachmodell-1";

async function hole(cache, name) {
  const alt = await cache?.match(ORT + name);
  if (alt) return alt;
  const a = await fetch(ORT + name);
  if (!a.ok) throw new Error(`${name}: ${a.status}`);
  try { await cache?.put(ORT + name, a.clone()); } catch { /* kein Platz: dann eben ohne Speicher */ }
  return a;
}
async function lade(passwort) {
  const cache = await caches.open(SPEICHER).catch(() => null);
  const plan = await (await hole(cache, "modell.json")).json();
  const k = await teilSchluessel(passwort, plan.salz);
  const alles = new Uint8Array(plan.bytes);
  let da = 0;
  for (const teil of plan.teile) {
    const b = await oeffneTeil(new Uint8Array(await (await hole(cache, teil)).arrayBuffer()), k);
    alles.set(b, da);
    da += b.length;
    postMessage({ art: "fortschritt", prozent: Math.round((100 * da) / plan.bytes) });
  }
  if (da !== plan.bytes) throw new Error("Modell unvollständig");
  return { sitzung: await ort.InferenceSession.create(alles, { executionProviders: ["wasm"] }), zeichen: plan.zeichen };
}
let bereit;
onmessage = async ({ data }) => {
  try {
    if (data.art === "lade") {
      bereit = lade(data.passwort);
      await bereit;
      postMessage({ art: "bereit" });
      return;
    }
    const { sitzung, zeichen } = await bereit;
    const { daten, zeit } = merkmale(data.ton);
    const { logprobs } = await sitzung.run({
      audio_signal: new ort.Tensor("float32", daten, [1, BAENDER, zeit]),
      length: new ort.Tensor("int64", BigInt64Array.of(BigInt(zeit)), [1]),
    });
    postMessage({ art: "text", nr: data.nr, text: entziffere(logprobs.data, logprobs.dims[1], zeichen) });
  } catch (e) {
    postMessage({ art: "fehler", nr: data.nr, meldung: String(e?.message ?? e) });
  }
};

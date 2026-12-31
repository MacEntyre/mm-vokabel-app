// Worker: liest Handschrift mit dem Modell PyLaia RIMES (Teklia, MIT-Lizenz).
import * as ort from "./ort/ort.wasm.min.mjs";
import { beurteile } from "./zuordnung.js";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("./ort/", import.meta.url).href;
const hole = async (n) => {
  const a = await fetch(new URL(`./schrift/${n}`, import.meta.url));
  if (!a.ok) throw new Error(`${n}: ${a.status}`);
  return a;
};
const bereit = (async () => ({
  zeichen: await (await hole("zeichen.json")).json(),
  sitzung: await ort.InferenceSession.create(new Uint8Array(await (await hole("modell.onnx")).arrayBuffer()), { executionProviders: ["wasm"] }),
}))();
bereit.then(() => postMessage({ nr: 0 }), (e) => postMessage({ nr: 0, fehler: String(e?.message ?? e) }));
onmessage = async ({ data }) => {
  try {
    const { zeichen, sitzung } = await bereit;
    const laeufe = [];
    for (const { punkte, breite } of data.bilder) {
      const { logprobs } = await sitzung.run({ bild: new ort.Tensor("float32", punkte, [1, 1, 128, breite]) });
      laeufe.push({ werte: logprobs.data, zeit: logprobs.dims[0], n: logprobs.dims[2] });
    }
    postMessage({ nr: data.nr, ergebnis: beurteile(laeufe, data.eintraege, zeichen, data.gegen) });
  } catch (e) {
    postMessage({ nr: data.nr, fehler: String(e?.message ?? e) });
  }
};

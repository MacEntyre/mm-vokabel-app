// Entscheidet, ob das Geschriebene zur erwarteten Lösung passt. Das Modell liefert je
// Bildspalte Wahrscheinlichkeiten für jedes Zeichen (CTC, Zeichen 0 = leer).
import { formen } from "./abfrage.js";
import { lang } from "./kurzformen.js";

const logadd = (a, b) => {
  if (a < b) [a, b] = [b, a];
  return b === -Infinity ? a : a + Math.log1p(Math.exp(b - a));
};

// Logarithmische Wahrscheinlichkeit, dass genau dieser Text dasteht. Leerzeichen dürfen fehlen, denn
// enge Wortabstände übersieht das Modell oft. Vor dem Apostroph sieht es gern eins (it 's).
export function punkte({ werte, zeit, n }, text, index) {
  const y = [0];
  const luecke = index.get(" ");
  for (const z of text.replace(/(?<=\S)'/g, " '")) {
    if (!index.has(z)) return -Infinity;
    y.push(index.get(z), 0);
  }
  let a = new Float64Array(y.length).fill(-Infinity);
  let b = new Float64Array(y.length);
  a[0] = werte[0];
  if (y.length > 1) a[1] = werte[y[1]];
  for (let t = 1; t < zeit; t++) {
    for (let i = 0; i < y.length; i++) {
      let p = a[i];
      if (i > 0) p = logadd(p, a[i - 1]);
      if (i > 1 && y[i] && y[i] !== y[i - 2]) p = logadd(p, a[i - 2]);
      if (i > 3 && y[i] && y[i - 2] === luecke) {
        p = logadd(p, a[i - 3]);
        if (y[i] !== y[i - 4]) p = logadd(p, a[i - 4]);
      }
      b[i] = p + werte[t * n + y[i]];
    }
    [a, b] = [b, a];
  }
  return y.length > 1 ? logadd(a[y.length - 1], a[y.length - 2]) : a[0];
}
// ohne: Zeichen, die nicht vorkommen können. Sonst liest das Modell „go“ gern als „90“.
export function gelesen({ werte, zeit, n }, zeichen, ohne = /^$/) {
  const erlaubt = zeichen.map((z, i) => !i || !ohne.test(z));
  let vorher = 0, text = "";
  for (let t = 0; t < zeit; t++) {
    let best = 0;
    for (let i = 1; i < n; i++) if (erlaubt[i] && werte[t * n + i] > werte[t * n + best]) best = i;
    if (best && best !== vorher) text += zeichen[best];
    vorher = best;
  }
  return text.trim();
}

const nackt = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");
// Typische Verschreiber: ein Buchstabe fehlt, ist doppelt oder vertauscht.
function verschreiber(text) {
  const aus = new Set();
  // sb und sth liest das Modell kaum, weil es die Kürzel nicht kennt. Dort zählt nur der Abstand.
  const kuerzel = new Set([...text.matchAll(/\b(sb|sth)\b/g)].flatMap((m) => [...m[0]].map((_, i) => m.index + i)));
  [...text].forEach((z, i, alle) => {
    if (!/\p{L}/u.test(z) || kuerzel.has(i)) return;
    const vor = alle.slice(0, i).join(""), nach = alle.slice(i + 1).join("");
    aus.add(vor + nach);
    aus.add(vor + z + z + nach);
    for (const x of "abcdefghijklmnopqrstuvwxyz") aus.add(vor + x + nach);
  });
  return [...aus].filter((v) => v.toLowerCase() !== text.toLowerCase());
}

const beide = (s) => [s, s[0].toLowerCase() + s.slice(1), s[0].toUpperCase() + s.slice(1)];
// „the“ gilt wie beim Tippen auch, wenn im Buch „a“ oder gar kein Artikel steht.
const mitThe = (s) => (/^(to|the) /i.test(s) ? [] : [`the ${s.replace(/^an? /i, "")}`]);
// Alle Schreibweisen, die als Lösung gelten.
export function schreibweisen(eintraege, artikelErlaubt = true) {
  const aus = new Set();
  for (const teil of eintraege.flatMap((e) => e.split(";"))) {
    for (const f of formen(teil.trim())) for (const k of [f.replace(/[()]/g, ""), f.replace(/\([^)]*\)/g, "")]) {
      const grund = nackt(k).replace(/[’`´]/g, "'").replace(/…/g, " ").replace(/\s+/g, " ").trim();
      if (!grund) continue;
      const ohneEnde = grund.replace(/\s*[.!?]+$/, "");
      const mehr = [grund, ohneEnde];
      const voll = (x, sb, sth) => x.replace(/\bsb\b\.?/g, sb).replace(/\bsth\b\.?/g, sth).replace(/\s+/g, " ").trim();
      mehr.push(voll(ohneEnde, "", ""), voll(ohneEnde, "somebody", "something"), voll(ohneEnde, "someone", "something"), lang(ohneEnde));
      if (artikelErlaubt) mehr.push(...mitThe(ohneEnde));
      for (const m of mehr) if (m) beide(m).forEach((x) => aus.add(x));
    }
  }
  return [...aus];
}

// laeufe: Modellausgaben desselben Worts in mehreren Größen.
export function beurteile(laeufe, eintraege, zeichen, gegen = []) {
  const index = new Map(zeichen.map((z, i) => [z, i]));
  const p = (text) => laeufe.reduce((s, l) => s + punkte(l, text, index), 0) / laeufe.length;
  const ohne = eintraege.some((e) => /\d/.test(e)) ? /^$/ : /^([^\p{L}' -]|<unk>)$/u;
  const roh = laeufe.map((l) => gelesen(l, zeichen, ohne));
  const frei = roh.map((t) => [p(t), t]).sort((a, b) => b[0] - a[0])[0];
  const formen = schreibweisen(eintraege, !gegen.length); // Verbformen haben keinen Artikel
  const [ziel, form] = formen.map((f) => [p(f), f]).sort((a, b) => b[0] - a[0])[0];
  const abstand = frei[0] - ziel;
  const erlaubt = new Set(formen.map((f) => f.toLowerCase()));
  const ok = abstand <= 8 && [...verschreiber(form), ...gegen.flatMap(beide)].every((v) => erlaubt.has(v.toLowerCase()) || p(v) <= ziel);
  return { ok, text: frei[1], abstand };
}

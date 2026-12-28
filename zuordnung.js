// Entscheidet, ob das Geschriebene zur erwarteten Lösung passt. Das Modell liefert je
// Bildspalte Wahrscheinlichkeiten für jedes Zeichen (CTC, Zeichen 0 = leer).
const logadd = (a, b) => {
  if (a < b) [a, b] = [b, a];
  return b === -Infinity ? a : a + Math.log1p(Math.exp(b - a));
};

// Logarithmische Wahrscheinlichkeit, dass genau dieser Text dasteht.
export function punkte({ werte, zeit, n }, text, index) {
  const y = [0];
  for (const z of text) {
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
      b[i] = p + werte[t * n + y[i]];
    }
    [a, b] = [b, a];
  }
  return y.length > 1 ? logadd(a[y.length - 1], a[y.length - 2]) : a[0];
}
export function gelesen({ werte, zeit, n }, zeichen) {
  let vorher = 0, text = "";
  for (let t = 0; t < zeit; t++) {
    let best = 0;
    for (let i = 1; i < n; i++) if (werte[t * n + i] > werte[t * n + best]) best = i;
    if (best && best !== vorher) text += zeichen[best];
    vorher = best;
  }
  return text.trim();
}

const nackt = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");
const AKZENTE = { a: "àâ", e: "éèê", i: "î", o: "ô", u: "ùû", c: "ç" };
// Typische Verschreiber: ein Buchstabe fehlt, ist doppelt, vertauscht oder falsch betont.
function verschreiber(text) {
  const aus = new Set();
  // qc und qn liest das Modell kaum, weil es die Kürzel nicht kennt. Dort zählt nur der Abstand.
  const kuerzel = new Set([...text.matchAll(/\bq[cn]\b/g)].flatMap((m) => [m.index, m.index + 1]));
  [...text].forEach((z, i, alle) => {
    if (!/\p{L}/u.test(z) || kuerzel.has(i)) return;
    const vor = alle.slice(0, i).join(""), nach = alle.slice(i + 1).join("");
    const g = nackt(z).toLowerCase();
    aus.add(vor + nach);
    aus.add(vor + z + z + nach);
    for (const x of g + (AKZENTE[g] ?? "") + "abcdefghijklmnopqrstuvwxyz") aus.add(vor + x + nach);
  });
  return [...aus].filter((v) => v.toLowerCase() !== text.toLowerCase());
}

const beide = (s) => [s, s[0].toLowerCase() + s.slice(1), s[0].toUpperCase() + s.slice(1)];
const TAUSCH = [[/^un /, "le "], [/^une /, "la "], [/^le /, "un "], [/^la /, "une "]];
// Alle Schreibweisen, die als Lösung gelten.
export function schreibweisen(eintraege) {
  const aus = new Set();
  for (const teil of eintraege.flatMap((e) => e.split(";"))) {
    const formen = /^[^/]+ \S+\/\S+ [^/]*/.test(teil.trim()) && !/^un /.test(teil.trim())
      ? [teil.replace(/(\S+)\/(\S+)/g, "$1"), teil.replace(/(\S+)\/(\S+)/g, "$2")]
      : /^\s*\S+\/\S+ /.test(teil) && !/^\s*un /.test(teil)
        ? [teil.replace(/(\S+)\/(\S+)/g, "$1"), teil.replace(/(\S+)\/(\S+)/g, "$2")]
        : teil.split("/");
    for (const f of formen) for (const k of [f.replace(/[()]/g, ""), f.replace(/\([^)]*\)/g, "")]) {
      const grund = k.replace(/Ç/g, "C").replace(/’/g, "'").replace(/…/g, " ").replace(/\s+/g, " ").trim();
      if (!grund) continue;
      const ohneEnde = grund.replace(/\s*[.!?]+$/, "");
      const mehr = [grund, ohneEnde];
      mehr.push(ohneEnde.replace(/\b(qc|qn)\b/g, "").replace(/\s+/g, " ").trim(),
        ohneEnde.replace(/\bqc\b/g, "quelque chose").replace(/\bqn\b/g, "quelqu'un"));
      for (const [von, nach] of TAUSCH) if (von.test(ohneEnde)) mehr.push(ohneEnde.replace(von, nach).replace(/^(le|la) (?=[aeiouhéêâîôœ])/i, "l'"));
      for (const m of mehr) if (m) beide(m).forEach((x) => aus.add(x));
    }
  }
  return [...aus];
}

// laeufe: Modellausgaben desselben Worts in mehreren Größen.
export function beurteile(laeufe, eintraege, zeichen) {
  const index = new Map(zeichen.map((z, i) => [z, i]));
  const p = (text) => laeufe.reduce((s, l) => s + punkte(l, text, index), 0) / laeufe.length;
  const roh = laeufe.map((l) => gelesen(l, zeichen));
  const frei = roh.map((t) => [p(t), t]).sort((a, b) => b[0] - a[0])[0];
  const formen = schreibweisen(eintraege);
  const [ziel, form] = formen.map((f) => [p(f), f]).sort((a, b) => b[0] - a[0])[0];
  const abstand = frei[0] - ziel;
  const erlaubt = new Set(formen.map((f) => f.toLowerCase()));
  const ok = abstand <= 8 && verschreiber(form).every((v) => erlaubt.has(v.toLowerCase()) || p(v) <= ziel);
  return { ok, text: frei[1], abstand };
}

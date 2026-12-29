// Verbformen aus den gelben Kästen: macht aus jeder Form eine Karte für die Abfrage.
export const ZEITEN = ["Présent", "Passé composé", "Imparfait"];

// "il/elle/on envoie" gilt mit jedem der drei Pronomen und auch ganz ohne.
function varianten({ person, fr }) {
  const m = fr.match(/^j'(.+)$/);
  if (m) return [fr, m[1]];
  const rest = fr.slice(person.length + 1);
  return [...person.split("/").map((p) => `${p} ${rest}`), rest];
}
const gueltige = (f) => [f.fr, ...(f.auch ? [f.auch] : [])].flatMap((fr) => varianten({ person: f.person, fr }));

// gegen: naheliegende falsche Formen, die beim Lesen der Schrift nicht durchrutschen dürfen.
function falsche(verb, form, gueltig) {
  const aus = new Set(verb.formen.flatMap(gueltige));
  const elision = form.fr.match(/^j'(.+)$/);
  if (elision) aus.add(`je ${elision[1]}`);
  if (form.zeit === "Passé composé") {
    const ohnePartizip = (s) => s.slice(0, s.lastIndexOf(" ") + 1);
    for (const g of gueltig) aus.add(ohnePartizip(g) + verb.fr);
  }
  gueltig.forEach((g) => aus.delete(g));
  return [...aus];
}

// Wer beim Tippen „il/elle/on envoie“ mit allen Pronomen abschreibt, hat auch recht.
export const einPronomen = (antwort, karte) => {
  const alle = karte.fr.split(" ")[0];
  return alle.includes("/") && antwort.trim().toLowerCase().startsWith(`${alle} `) ? antwort.trim().slice(alle.lastIndexOf("/") + 1) : antwort;
};

// Zuerst alle Verben im Présent, dann die nächste Zeit.
export function verbKarten(kapitel) {
  const alle = (kapitel.verben ?? []).flatMap((verb) => verb.formen.map((f) => {
    const gueltig = gueltige(f);
    return { id: f.id, verb: verb.fr, zeit: f.zeit, fr: f.fr, de: `${f.person} … (${verb.fr})`, klein: f.zeit, hinweis: verb.de, gueltig, gegen: falsche(verb, f, gueltig) };
  }));
  return ZEITEN.flatMap((z) => alle.filter((c) => c.zeit === z));
}

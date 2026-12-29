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

// Im Présent kommen alle Formen dran, sonst nur die erste Person Singular. Verben, die es nur
// in der dritten Person gibt, haben dort als erste Form „il“ oder „il/elle“.
export const gefragte = (verb) => ZEITEN.flatMap((z) => {
  const formen = verb.formen.filter((f) => f.zeit === z);
  return z === "Présent" ? formen : formen.slice(0, 1);
});

// Alle abgefragten Formen einzeln, zuerst das Présent aller Verben, dann die nächste Zeit.
export function verbKarten(kapitel) {
  const alle = (kapitel.verben ?? []).flatMap((verb) => gefragte(verb).map((f) => {
    const gueltig = gueltige(f);
    return { id: f.id, person: f.person, verb: verb.fr, zeit: f.zeit, fr: f.fr, de: `${f.person} … (${verb.fr})`, klein: f.zeit, hinweis: verb.de, gueltig, gegen: falsche(verb, f, gueltig) };
  }));
  return ZEITEN.flatMap((z) => alle.filter((c) => c.zeit === z));
}

// So wird geübt: das Présent eines Verbs zusammen auf einer Seite, die anderen Zeiten einzeln.
export function verbSeiten(kapitel) {
  const karten = verbKarten(kapitel);
  const praesens = (kapitel.verben ?? []).map((v) => {
    const formen = karten.filter((c) => c.verb === v.fr && c.zeit === "Présent");
    return { verb: v.fr, zeit: "Présent", hinweis: v.de, formen };
  });
  return [...praesens, ...karten.filter((c) => c.zeit !== "Présent")];
}

// Eine Seite ist dran, sobald eine ihrer Formen dran ist.
export function standDerSeite(staende, heute) {
  if (staende.every((s) => !s)) return undefined;
  return { faellig: Math.min(...staende.map((s) => s?.faellig ?? heute)) };
}

// Unregelmäßige Verben: Alle Formen eines Verbs stehen zusammen auf einer Seite.
export const ZEITEN = ["Infinitive", "Simple past", "Past participle"];

const gueltige = (f) => [f.en, ...(f.auch ?? [])].flatMap((en) => (f.zeit === "Infinitive" ? [en, `to ${en}`] : [en]));

// gegen: naheliegende falsche Formen, die beim Lesen der Schrift nicht durchrutschen dürfen,
// also die anderen Formen des Verbs und die regelmäßig gebildete (goed, catched).
function falsche(verb, gueltig) {
  const aus = new Set(verb.formen.flatMap(gueltige).flatMap((g) => g.split("/")));
  const stamm = verb.en.replace(/^to /, "");
  aus.add(stamm.endsWith("e") ? `${stamm}d` : `${stamm}ed`);
  gueltig.flatMap((g) => [g, ...g.split("/")]).forEach((g) => aus.delete(g));
  return [...aus];
}

// Alle abgefragten Formen einzeln, so zählen sie im Lernstand.
export function verbKarten(kapitel) {
  return (kapitel.verben ?? []).flatMap((verb) => verb.formen.map((f) => {
    const gueltig = gueltige(f);
    return { id: f.id, person: f.zeit, verb: verb.en, zeit: f.zeit, en: f.en, de: verb.de, gueltig, gegen: falsche(verb, gueltig) };
  }));
}

// So wird geübt: je Verb eine Seite. Gefragt wird mit der deutschen Bedeutung.
export function verbSeiten(kapitel, zeiten = new Set(ZEITEN)) {
  const karten = verbKarten(kapitel);
  return (kapitel.verben ?? []).map((v) => ({
    verb: v.en, de: v.de, hinweis: v.hinweis, formen: karten.filter((c) => c.verb === v.en && zeiten.has(c.zeit)),
  })).filter((s) => s.formen.length);
}

// Eine Seite ist dran, sobald eine ihrer Formen dran ist.
export function standDerSeite(staende, heute) {
  if (staende.every((s) => !s)) return undefined;
  return { faellig: Math.min(...staende.map((s) => s?.faellig ?? heute)) };
}

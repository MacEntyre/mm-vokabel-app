// Löst Kurzformen auf, damit „don't“ und „do not“ überall gleich gelten.
// Der Apostroph entscheidet; „its“ bleibt etwas anderes als „it's“.
const FEST = { "won't": "will not", "can't": "can not", cannot: "can not", "shan't": "shall not", "let's": "let us", "o'clock": "o'clock" };
// Nach diesen Wörtern ist 's „is“ oder „has“, sonst der Genitiv (Tom's bike).
const IST = new Set(["it", "he", "she", "that", "this", "there", "here", "what", "who", "where", "when", "how", "why", "everything", "everyone", "nobody", "something"]);
const HAT = /^\s+(got|been|gone|had|done|become)\b/;
const ENDUNG = { "'re": "are", "'ve": "have", "'ll": "will", "'m": "am" };

export function lang(text) {
  return text.replace(/[’`´]/g, "'").replace(/[a-z]+(?:'[a-z]+)?/gi, (w, stelle, alles) => {
    const k = w.toLowerCase();
    if (Object.hasOwn(FEST, k)) return FEST[k];
    if (k.endsWith("n't")) return `${w.slice(0, -3)} not`;
    const i = k.indexOf("'");
    if (i < 1) return w;
    const vorn = w.slice(0, i), ende = k.slice(i);
    if (ENDUNG[ende]) return `${vorn} ${ENDUNG[ende]}`;
    const danach = alles.slice(stelle + w.length);
    // „I'd“ ist „had“ vor better, sonst „would“.
    if (ende === "'d") return `${vorn} ${/^\s+better\b/i.test(danach) ? "had" : "would"}`;
    if (ende === "'s" && IST.has(vorn.toLowerCase())) return `${vorn} ${HAT.test(danach) ? "has" : "is"}`;
    return w;
  });
}

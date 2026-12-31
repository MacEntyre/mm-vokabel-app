// Ver- und Entschlüsseln der Kapiteldateien (PBKDF2 + AES-GCM). Läuft im Browser und in Node.
const RUNDEN = 600000;
const zuB64 = (b) => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const vonB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function schluessel(passwort, salz, runden) {
  const roh = await crypto.subtle.importKey("raw", new TextEncoder().encode(passwort), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salz, iterations: runden }, roh,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function verschliesse(daten, passwort) {
  const salz = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await schluessel(passwort, salz, RUNDEN);
  const inhalt = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(daten)));
  return { runden: RUNDEN, salz: zuB64(salz), iv: zuB64(iv), inhalt: zuB64(inhalt) };
}
export async function oeffne(paket, passwort) {
  const k = await schluessel(passwort, vonB64(paket.salz), paket.runden);
  const klar = await crypto.subtle.decrypt({ name: "AES-GCM", iv: vonB64(paket.iv) }, k, vonB64(paket.inhalt));
  return JSON.parse(new TextDecoder().decode(klar));
}

// Für große Dateien: ein Schlüssel für alle Teile, der iv steht vor dem Inhalt.
export const neuesSalz = () => zuB64(crypto.getRandomValues(new Uint8Array(16)));
export const teilSchluessel = (passwort, salz) => schluessel(passwort, vonB64(salz), RUNDEN);
export async function verschliesseTeil(bytes, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, bytes));
  const aus = new Uint8Array(12 + c.length);
  aus.set(iv);
  aus.set(c, 12);
  return aus;
}
export async function oeffneTeil(bytes, k) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, k, bytes.subarray(12)));
}

// Schreibfeld für den Stift. Die Striche prüft danach lesen.js.
// Sobald ein Stift da war, zählt die aufliegende Hand nicht mehr, auch nicht in den Feldern daneben.
let mitStift = false;
const handstriche = new Set();
export function schreibfeld(beiAenderung) {
  const flaeche = document.createElement("canvas");
  flaeche.className = "schreibflaeche";
  flaeche.setAttribute("aria-label", "Schreibfeld für den Stift");
  const stift = flaeche.getContext("2d");
  let striche = [];
  let aktuell = null;
  let zeiger = null;
  let gesperrt = false;

  function linie(a, b) {
    stift.lineWidth = 2 + 3.5 * b.druck;
    stift.beginPath();
    stift.moveTo(a.x, a.y);
    stift.lineTo(b.x, b.y);
    stift.stroke();
  }
  function zeichne() {
    const r = flaeche.getBoundingClientRect();
    if (!r.width) return;
    const d = devicePixelRatio || 1;
    flaeche.width = Math.round(r.width * d);
    flaeche.height = Math.round(r.height * d);
    stift.scale(d, d);
    stift.lineCap = stift.lineJoin = "round";
    stift.strokeStyle = "#17324d";
    for (const s of striche) s.forEach((p, i) => linie(s[i - 1] ?? p, p));
  }
  const verwerfe = () => { if (aktuell) { striche.pop(); aktuell = zeiger = null; zeichne(); beiAenderung?.(); } };
  const punkt = (e) => {
    const r = flaeche.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, druck: e.pointerType === "pen" ? e.pressure || 0.3 : 0.4 };
  };
  flaeche.addEventListener("pointerdown", (e) => {
    if (gesperrt) return;
    if (e.pointerType === "pen" && !mitStift) {
      mitStift = true;
      handstriche.forEach((weg) => weg());
      handstriche.clear();
    }
    if (aktuell || (mitStift && e.pointerType === "touch")) return;
    zeiger = e.pointerId;
    try { flaeche.setPointerCapture(zeiger); } catch { /* Zeiger schon weg */ }
    if (e.pointerType === "touch") handstriche.add(verwerfe);
    aktuell = [punkt(e)];
    striche.push(aktuell);
    linie(aktuell[0], aktuell[0]);
    beiAenderung?.();
  });
  flaeche.addEventListener("pointermove", (e) => {
    if (!aktuell || e.pointerId !== zeiger) return;
    const alle = e.getCoalescedEvents?.() ?? [];
    for (const t of alle.length ? alle : [e]) {
      const p = punkt(t);
      linie(aktuell.at(-1), p);
      aktuell.push(p);
    }
  });
  const ende = (e) => { if (e.pointerId === zeiger) { aktuell = zeiger = null; handstriche.delete(verwerfe); } };
  flaeche.addEventListener("pointerup", ende);
  flaeche.addEventListener("pointercancel", ende);
  // Sonst fängt "Kritzeln" kurze Striche ab, und die Seite scrollt beim Schreiben.
  for (const art of ["touchstart", "touchmove"]) flaeche.addEventListener(art, (e) => e.preventDefault(), { passive: false });
  new ResizeObserver(zeichne).observe(flaeche);

  return {
    flaeche,
    striche: () => striche.map((s) => s.map(({ x, y }) => ({ x, y }))),
    leer: () => !striche.length,
    zurueck: () => { striche.pop(); zeichne(); beiAenderung?.(); },
    loesche: () => { striche = []; zeichne(); beiAenderung?.(); },
    sperre: () => { gesperrt = true; aktuell = null; },
    entsperre: () => { gesperrt = false; },
  };
}

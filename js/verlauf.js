// verlauf.js – Speichert den freigegebenen Stand und den Verlauf je Studio (im Browser: localStorage).
// Reine Logik: der Speicher wird übergeben (getItem/setItem/removeItem oder null, wenn nicht erreichbar).
// Jeder Zugriff steht in try/catch; Fehler werden gemeldet, nie verschluckt und nie geworfen.

const SCHLUESSEL = 'kuechenstudio-aenderungen-v1:';

/** Fingerabdruck der Originaldaten (djb2 über das JSON). Ändern sich die Originaldaten, ist der Stand veraltet. */
export function basisKennung(studio) {
  const text = JSON.stringify(studio);
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

/** @returns {{live: object, verlauf: object[]} | null}  null bei fehlend, kaputt, falscher Form oder anderer Basis */
export function ladeStand(speicher, studioId, basis) {
  try {
    const roh = speicher?.getItem(SCHLUESSEL + studioId);
    if (!roh) return null;
    const stand = JSON.parse(roh);
    const istObjekt = (w) => w !== null && typeof w === 'object' && !Array.isArray(w);
    if (!istObjekt(stand) || stand.basis !== basis || !istObjekt(stand.live) || !Array.isArray(stand.verlauf)) return null;
    return { live: stand.live, verlauf: stand.verlauf };
  } catch {
    return null;
  }
}

/** @returns {{ok: true} | {ok: false, grund: 'voll' | 'gesperrt'}} */
export function speichereStand(speicher, studioId, basis, live, verlauf) {
  if (!speicher) return { ok: false, grund: 'gesperrt' };
  try {
    speicher.setItem(SCHLUESSEL + studioId, JSON.stringify({ basis, live, verlauf }));
    return { ok: true };
  } catch (e) {
    const voll = e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014;
    return { ok: false, grund: voll ? 'voll' : 'gesperrt' };
  }
}

export function loescheStand(speicher, studioId) {
  try {
    speicher?.removeItem(SCHLUESSEL + studioId);
  } catch {
    // Löschen ist best effort; ein gesperrter Speicher hat auch nichts Gespeichertes.
  }
}

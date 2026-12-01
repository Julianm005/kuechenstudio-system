// sprache.js – Umlaute und kleine Tippfehler bei Stichwörtern ausgleichen.
// korrigiere("verlaengern kuechenplanerin") → "verlängern küchenplanerin" (nur bekannte Wörter, Rest bleibt unberührt).
// Die Regeln in interpreter-*.js arbeiten danach unverändert mit Umlauten.

// Nur Umlaut-/ß-Schreibweisen ausgleichen (kein Tippfehler-Abgleich): kurze Wörter, Wochentage, Monate.
const NUR_FOLD = [
  'füg', 'füge', 'fügt', 'löschen', 'küche', 'küchen', 'märz', 'nächsten', 'nächste', 'übermorgen', 'weiß', 'heißt',
  'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag',
  'montags', 'dienstags', 'mittwochs', 'donnerstags', 'freitags', 'samstags', 'sonntags',
  'januar', 'februar', 'april', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember',
];
// Zusätzlich ein Buchstabe Abstand erlaubt (ab 7 Buchstaben).
const MIT_TIPPFEHLER = [
  'verlängern', 'verlängere', 'verlängert', 'verlängerung', 'beenden', 'beendet', 'abgelaufen', 'entfernen', 'streichen',
  'betriebsferien', 'inventur', 'geschlossen', 'schließen', 'öffnungszeiten', 'öffnungszeit', 'ausstellungsküche',
  'ausstellung', 'telefonnummer', 'hinzufügen', 'teammitglied', 'ruhetag', 'weihnachten', 'silvester', 'enddatum',
  'küchenplanerin', 'küchenplaner', 'verkäuferin', 'montageleiter', 'inhaberin', 'planung',
];

const fold = (s) => s.toLowerCase()
  .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
  .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');

const EXAKT = new Set([...NUR_FOLD, ...MIT_TIPPFEHLER]);
const FOLD_ZIEL = new Map([...NUR_FOLD, ...MIT_TIPPFEHLER].map((w) => [fold(w), w]));
const FUZZY = MIT_TIPPFEHLER.map((w) => [fold(w), w]).filter(([k]) => k.length >= 7);

/** Abstand höchstens 1 (ein Buchstabe ersetzt, fehlt, zu viel oder zwei vertauscht)? */
function nah(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

export function korrigiere(text) {
  return (text ?? '').replace(/[A-Za-zÄÖÜäöüß]+/g, (wort) => {
    if (EXAKT.has(wort.toLowerCase())) return wort;
    const f = fold(wort);
    let ziel = FOLD_ZIEL.get(f);
    // Fortsetzungen wie „Ausstellungsküchen“ (Mehrzahl) sind keine Tippfehler von „Ausstellungsküche“.
    if (!ziel && f.length >= 7) ziel = FUZZY.find(([k]) => nah(f, k) && !f.startsWith(k) && !k.startsWith(f))?.[1];
    if (!ziel) return wort;
    const gross = wort[0] !== wort[0].toLowerCase();
    return gross ? ziel[0].toUpperCase() + ziel.slice(1) : ziel;
  });
}

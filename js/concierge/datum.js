// datum.js – Erkennt Datumsangaben, Uhrzeiten und Wochentage in Chat-Texten.
// Reine Funktionen; `heute` (simuliertes Datum) kommt immer von außen.
import { isoDatum, parseDatum as parseIso, tagKuerzel, tagPlusN } from '../zeit.js';

const WOCHENTAGE = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];
const KUERZEL = { montag: 'mo', dienstag: 'di', mittwoch: 'mi', donnerstag: 'do', freitag: 'fr', samstag: 'sa', sonntag: 'so' };
const REIHE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
const MONAT = { januar: 1, februar: 2, märz: 3, maerz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
const MON = Object.keys(MONAT).join('|');
const WT = WOCHENTAGE.join('|');


const pad = (n) => String(n).padStart(2, '0');

/** ISO-Datum → Date, aber nur wenn es den Tag im Kalender gibt („2026-02-30“ → null). */
function parseDatum(iso) {
  const d = parseIso(iso);
  return isoDatum(d) === iso ? d : null;
}

// ---------- Datum ----------

/** Findet Datumsangaben und ersetzt sie im Rest durch Leerzeichen. Jahr fehlt → nächstes Vorkommen. */
export function findeDaten(text, heute) {
  const treffer = [];
  const sammle = (re, bau) => {
    for (const m of text.matchAll(re)) treffer.push({ idx: m.index, len: m[0].length, ...bau(m) });
  };
  sammle(/(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}))?/g, (m) => ({ art: 'kalender', t: +m[1], m: +m[2], j: m[3] ? +m[3] : null }));
  sammle(new RegExp(`(\\d{1,2})\\.\\s?(${MON})(?:\\s+(\\d{4}))?`, 'g'), (m) => ({ art: 'kalender', t: +m[1], m: MONAT[m[2]], j: m[3] ? +m[3] : null }));
  // Anfangstag ohne Monat („vom 15. bis 19.3.“): Monat und Jahr kommen vom Ende, das selbst stehen bleibt.
  // Ist der Anfangstag größer als der Endtag („28. bis 3.1.“), liegt der Anfang im Vormonat.
  sammle(new RegExp(`(\\d{1,2})\\.(?=\\s*(?:bis|-|–)\\s*(\\d{1,2})\\.\\s?(?:(\\d{1,2})\\.|(${MON}))(?:\\s?(\\d{4}))?)`, 'g'), (m) => {
    let monat = m[3] ? +m[3] : MONAT[m[4]];
    let jahr = m[5] ? +m[5] : null;
    if (+m[1] > +m[2]) {
      monat -= 1;
      if (monat === 0) { monat = 12; if (jahr) jahr -= 1; }
    }
    return { art: 'kalender', t: +m[1], m: monat, j: jahr };
  });
  sammle(new RegExp(`\\b(ende|anfang|mitte|ab|bis)\\s+(${MON})\\b(?:\\s+(\\d{4}))?`, 'g'), (m) => ({
    art: 'monat', teil: m[1], m: MONAT[m[2]], j: m[3] ? +m[3] : null,
  }));
  sammle(/\b(weihnachten|heiligabend|silvester|neujahr)\b/g, (m) => ({ art: 'kalender', ...{ weihnachten: { t: 24, m: 12 }, heiligabend: { t: 24, m: 12 }, silvester: { t: 31, m: 12 }, neujahr: { t: 1, m: 1 } }[m[1]], j: null }));
  sammle(/\b(ab sofort|ab heute|heute|übermorgen|morgen)\b/g, (m) => ({ art: 'relativ', plus: { 'ab sofort': 0, 'ab heute': 0, heute: 0, morgen: 1, übermorgen: 2 }[m[1]] }));
  sammle(new RegExp(`\\b(am|nächsten|nächste|kommenden|kommende)\\s+(${WT})\\b`, 'g'), (m) => ({ art: 'tag', kuerzel: KUERZEL[m[2]] }));

  // Überlappungen entfernen (längerer Treffer gewinnt), dann nach Position sortieren
  treffer.sort((a, b) => a.idx - b.idx || b.len - a.len);
  const frei = [];
  for (const t of treffer) if (!frei.length || t.idx >= frei[frei.length - 1].idx + frei[frei.length - 1].len) frei.push(t);

  let bezug = heute;
  let fehler = null;
  const daten = [];
  for (const t of frei) {
    let d = null;
    if (t.art === 'kalender') d = bauDatum(t.j, t.m, t.t, bezug);
    else if (t.art === 'monat') {
      const tag = t.teil === 'anfang' || t.teil === 'ab' ? 1 : t.teil === 'mitte' ? 15 : 0;
      const jahr = t.j ?? bezug.getFullYear() + (t.m < bezug.getMonth() + 1 ? 1 : 0);
      d = tag ? new Date(jahr, t.m - 1, tag) : new Date(jahr, t.m, 0); // Tag 0 = Monatsletzter
      if (!t.j && d < bezug) d = new Date(jahr + 1, d.getMonth() + (tag ? 0 : 1), tag || 0);
    } else if (t.art === 'relativ') d = tagPlusN(heute, t.plus);
    else if (t.art === 'tag') {
      let n = 1;
      while (tagKuerzel(tagPlusN(heute, n)) !== t.kuerzel) n++;
      d = tagPlusN(heute, n);
    }
    if (!d) {
      fehler = `Den ${t.t}.${t.m}. gibt es im Kalender nicht. Bitte nennen Sie das Datum noch einmal.`;
      break;
    }
    bezug = d > bezug ? d : bezug;
    daten.push({ ...t, datum: d, iso: isoDatum(d) });
  }
  let rest = text;
  for (const t of [...frei].reverse()) rest = rest.slice(0, t.idx) + ' '.repeat(t.len) + rest.slice(t.idx + t.len);
  return { daten, rest, fehler };
}

/** Datum aus Tag/Monat/(Jahr); ohne Jahr das nächste Vorkommen ab Bezug. Ungültig → null. */
function bauDatum(jahr, monat, tag, bezug) {
  const pruef = (j) => parseDatum(`${j}-${pad(monat)}-${pad(tag)}`);
  if (jahr) return pruef(jahr);
  const j = bezug.getFullYear();
  const d = pruef(j);
  if (!d) return null;
  return d < bezug ? pruef(j + 1) : d;
}

// ---------- Uhrzeiten ----------

const zeitStr = (h, min) => `${pad(h)}:${pad(min ?? 0)}`;
const zeitOk = (h, min) => h >= 0 && h <= 23 && (min ?? 0) >= 0 && (min ?? 0) <= 59;

/** Liest "von X bis Y", "bis Y", "ab X". Ergebnis: { von?, bis?, ungueltig? } */
export function findeZeiten(rest) {
  const uhr = '(\\d{1,2})(?::(\\d{2}))?';
  let m = new RegExp(`${uhr}\\s*(?:uhr)?\\s*(?:bis|-|–)\\s*${uhr}\\s*(?:uhr)?`).exec(rest);
  if (m) {
    if (!zeitOk(+m[1], m[2] ? +m[2] : 0) || !zeitOk(+m[3], m[4] ? +m[4] : 0)) return { ungueltig: true };
    return { von: zeitStr(+m[1], m[2] ? +m[2] : 0), bis: zeitStr(+m[3], m[4] ? +m[4] : 0) };
  }
  const ergebnis = {};
  m = new RegExp(`\\bbis\\s+(?:um\\s+)?${uhr}`).exec(rest);
  if (m) {
    if (!zeitOk(+m[1], m[2] ? +m[2] : 0)) return { ungueltig: true };
    ergebnis.bis = zeitStr(+m[1], m[2] ? +m[2] : 0);
  }
  m = new RegExp(`\\bab\\s+(?:um\\s+)?${uhr}`).exec(rest);
  if (m) {
    if (!zeitOk(+m[1], m[2] ? +m[2] : 0)) return { ungueltig: true };
    ergebnis.von = zeitStr(+m[1], m[2] ? +m[2] : 0);
  }
  return ergebnis;
}

function kurzZeit(hhmm) {
  const [h, m] = hhmm.split(':');
  return m === '00' ? String(+h) : `${+h}:${m}`;
}

// ---------- Wochentage ----------

/** Wiederkehrende Wochentage ("samstags", "Montag bis Freitag"). Einmalige ("am Freitag") zählen nicht. */
export function findeWochentage(text) {
  const bereich = new RegExp(`\\b(${WT})s?\\s+(?:bis|-|–)\\s+(${WT})s?\\b`).exec(text);
  if (bereich) {
    const a = REIHE.indexOf(KUERZEL[bereich[1]]);
    const b = REIHE.indexOf(KUERZEL[bereich[2]]);
    return a <= b ? REIHE.slice(a, b + 1) : [];
  }
  const tage = [];
  for (const m of text.matchAll(new RegExp(`(?<!am |nächsten |nächste |kommenden |kommende )\\b(${WT})(s?)\\b`, 'g'))) {
    if (!tage.includes(KUERZEL[m[1]])) tage.push(KUERZEL[m[1]]);
  }
  return tage;
}

export { kurzZeit };

// feiertage.js – gesetzliche Feiertage je Bundesland (reine Funktionen, ohne Uhr, ohne Import von zeit.js).
// Daten als ISO-Strings „YYYY-MM-DD“. Gerechnet wird in UTC, damit keine Sommerzeit-Verschiebung entsteht.

const TAG_MS = 86400000;

function alsIso(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function utc(jahr, monat, tag) {
  return Date.UTC(jahr, monat - 1, tag);
}

/** Ostersonntag nach der anonymen gregorianischen Formel (Meeus/Jones/Butcher). */
export function ostersonntag(jahr) {
  const a = jahr % 19;
  const b = Math.floor(jahr / 100);
  const c = jahr % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31);
  const tag = ((h + l - 7 * m + 114) % 31) + 1;
  return alsIso(utc(jahr, monat, tag));
}

/** Mittwoch vor dem 23. November (Buß- und Bettag). */
function bussUndBettag(jahr) {
  let ms = utc(jahr, 11, 22);
  while (new Date(ms).getUTCDay() !== 3) ms -= TAG_MS;
  return alsIso(ms);
}

// fest: Monat-Tag; ostern: Tage ab Ostersonntag; regel: eigene Funktion
const BUNDESLAENDER = {
  SN: [
    { name: 'Neujahr', fest: '01-01' },
    { name: 'Karfreitag', ostern: -2 },
    { name: 'Ostermontag', ostern: 1 },
    { name: 'Tag der Arbeit', fest: '05-01' },
    { name: 'Christi Himmelfahrt', ostern: 39 },
    { name: 'Pfingstmontag', ostern: 50 },
    { name: 'Tag der Deutschen Einheit', fest: '10-03' },
    { name: 'Reformationstag', fest: '10-31' },
    { name: 'Buß- und Bettag', regel: bussUndBettag },
    { name: '1. Weihnachtstag', fest: '12-25' },
    { name: '2. Weihnachtstag', fest: '12-26' },
  ],
};

/**
 * Gesetzliche Feiertage eines Jahres, nach Datum sortiert.
 * @returns {{datum: string, name: string}[]}  leer bei unbekanntem oder fehlendem Bundesland
 */
export function feiertageImJahr(jahr, bundesland) {
  const tabelle = Object.hasOwn(BUNDESLAENDER, bundesland ?? '') ? BUNDESLAENDER[bundesland] : null;
  if (!tabelle) return [];
  const ostern = utc(...ostersonntag(jahr).split('-').map(Number));
  return tabelle
    .map((f) => {
      let datum;
      if (f.fest) datum = `${jahr}-${f.fest}`;
      else if (f.regel) datum = f.regel(jahr);
      else datum = alsIso(ostern + f.ostern * TAG_MS);
      return { datum, name: f.name };
    })
    .sort((a, b) => a.datum.localeCompare(b.datum));
}

/** Name des Feiertags an diesem Tag oder null. */
export function feiertagAm(iso, bundesland) {
  return feiertageImJahr(Number(iso.slice(0, 4)), bundesland).find((f) => f.datum === iso)?.name ?? null;
}

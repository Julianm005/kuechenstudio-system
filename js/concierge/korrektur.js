// korrektur.js – Korrekturen am letzten Wunsch („mach 13:30“, „lieber Freitag“, „doch nicht“).
// Greift nur, wenn die Regeln nichts verstanden haben und der Entwurf seit dem Wunsch unverändert ist.
// `letzteOps` sind die Operationen des letzten Wunsches, `basis` der Stand direkt vor diesem Wunsch.
// Ergebnis: null | { zurueck: true, antwort } (Wunsch herausnehmen) | { ops, antwort } (ersetzt die Operationen des Wunsches).
import { beschreibeAlle } from '../aenderung.js';
import { findeDaten, findeWochentage, findeZeiten } from './datum.js';
import { leseEnde, ROLLE } from './inhalte.js';
import { korrigiere } from './sprache.js';

const NACH = ' Schauen Sie kurz in die Vorschau. Passt das so?';
const MARKER = /\b(?:mach|machen|doch|lieber|stattdessen|eher|besser|nein|nee|ändere|ändern|korrigiere|setz|setze|nimm)\b/;
const ZURUECK = /^(?:ach\s+|nee\s+|nein\s+)?(?:doch\s+nicht|vergiss\s+(?:das|es)|lass\s+(?:das|es)(?:\s+lieber)?\s+sein|nimm\s+(?:das|es)\s+zurück|streich\s+das|lieber\s+nicht|das\s+(?:bitte\s+)?nicht|abbrechen|vergiss\s+es)/;
const FUELL = /\b(?:bis|ab|von|vom|um|auf|am|den|dem|und|ohne|uhr|enddatum|bitte|mal|erst|noch|nur|geschlossen|zu)\b|[\d:.,\-–]+|\b(?:mon|diens|mittwoch|donners|frei|sams|sonn)\w*/g;

export function interpretiereKorrektur(eingabe, letzteOps, basis, heute) {
  if (!letzteOps?.length) return null;
  const orig = korrigiere(eingabe).replace(/\s+/g, ' ').trim();
  const text = orig.toLowerCase();
  if (!text) return null;

  if (ZURUECK.test(text)) return { zurueck: true, antwort: 'Alles klar, ich habe die letzte Änderung wieder herausgenommen.' };

  const bare = text.replace(FUELL, '').replace(/[\s,.!?]+/g, '').length === 0;
  const letzte = letzteOps.at(-1);
  // Eine bloße Rollenbezeichnung („Küchenplanerin“) gilt beim Teamvorschlag auch ohne Korrekturwort als Antwort.
  const istTeam = letzte.liste === 'team' || /^team\.\d+\.rolle$/.test(letzte.pfad ?? '');
  const rolleAlleine = istTeam && ROLLE.test(text) && !/\d/.test(text) && text.split(' ').length <= 4;
  if (!MARKER.test(text) && !bare && !rolleAlleine) return null;
  const h = { heute, findeDaten };
  const ergebnis = (ops) => ({ ops, antwort: `Alles klar, ich habe es angepasst: ${beschreibeAlle(ops, basis).join('; ')}.${NACH}` });

  // --- Öffnungszeit ändern ---
  if (letzte.op === 'set' && /^oeffnungszeiten\.\w+$/.test(letzte.pfad)) {
    const { rest, fehler } = findeDaten(text, heute);
    if (fehler) return null;
    const z = findeZeiten(rest);
    if (z.ungueltig) return { antwort: 'Diese Uhrzeit gibt es leider nicht. Bitte nennen Sie eine Zeit zwischen 0 und 23 Uhr.' };
    let { von, bis } = z;
    if (!von && !bis) {
      const b = /(\d{1,2})(?::(\d{2}))?\s*(?:uhr)?/.exec(rest);
      if (b && (b[2] || /uhr/.test(text) || MARKER.test(text))) {
        const hh = +b[1];
        const mm = b[2] ? +b[2] : 0;
        if (hh > 23 || mm > 59) return { antwort: 'Diese Uhrzeit gibt es leider nicht. Bitte nennen Sie eine Zeit zwischen 0 und 23 Uhr.' };
        const t = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        if (/\bab\b|öffn|aufmach|beginn/.test(text)) von = t; else bis = t;
      }
    }
    const zu = /geschlossen|\bzu\b|ruhetag/.test(text);
    const tage = findeWochentage(rest);
    const kuerzel = letzteOps.map((o) => o.pfad.split('.')[1]);
    const ziele = tage.length ? tage : kuerzel;
    if (!von && !bis && !zu && !tage.length) return null;
    const ops = ziele.map((t) => {
      const alt = letzte.wert;
      if (zu && !von && !bis) return { op: 'set', pfad: `oeffnungszeiten.${t}`, wert: null };
      if (!von && !bis) return { op: 'set', pfad: `oeffnungszeiten.${t}`, wert: alt };
      return { op: 'set', pfad: `oeffnungszeiten.${t}`, wert: [von ?? alt?.[0] ?? basis.oeffnungszeiten[t]?.[0], bis ?? alt?.[1] ?? basis.oeffnungszeiten[t]?.[1]] };
    });
    if (ops.some((o) => o.wert && (!o.wert[0] || !o.wert[1]))) return { antwort: 'Von wann bis wann soll geöffnet sein? Zum Beispiel: „von 10 bis 14 Uhr“.' };
    return ergebnis(ops);
  }

  // --- Schließzeit ändern ---
  if (letzte.op === 'add' && letzte.liste === 'schliesstage') {
    const { daten: dat, fehler } = findeDaten(text, heute);
    if (fehler) return { antwort: fehler };
    const k = dat.filter((d) => d.art === 'kalender' || d.art === 'monat');
    const wegen = /wegen ([a-zäöüß ]+?)(?:[.!?,]|$)/.exec(text);
    if (!k.length && !wegen) return null;
    const e = { ...letzte.eintrag };
    if (k.length >= 2) { e.von = k[0].iso; e.bis = k[1].iso; }
    else if (k.length === 1) {
      const davor = text.slice(Math.max(0, k[0].idx - 8), k[0].idx);
      if (/\b(?:ab|vom|von|erst)\s*$/.test(davor)) e.von = k[0].iso; else e.bis = k[0].iso;
    }
    if (wegen) e.grund = wegen[1].trim().charAt(0).toUpperCase() + wegen[1].trim().slice(1);
    if (e.bis < e.von) return { antwort: 'Das Ende läge vor dem Beginn. Bitte nennen Sie den Zeitraum noch einmal, zum Beispiel „doch vom 27.12. bis 5.1.“.' };
    return ergebnis([{ ...letzte, eintrag: e }]);
  }

  // --- Aktion: Enddatum ändern ---
  if (letzte.op === 'add' && letzte.liste === 'aktionen') {
    const ende = leseEnde(orig, h);
    if (!ende) return null;
    return ergebnis([{ ...letzte, eintrag: { ...letzte.eintrag, gueltigBis: ende } }]);
  }
  if (letzte.op === 'set' && /^aktionen\.\d+\.gueltigBis$/.test(letzte.pfad)) {
    const ende = leseEnde(orig, h);
    if (!ende) return null;
    return ergebnis([{ ...letzte, wert: ende }]);
  }

  // --- Telefonnummer ---
  if (letzte.op === 'set' && letzte.pfad === 'kontakt.telefon') {
    const m = /([+0-9][0-9 +/()-]{5,})/.exec(orig);
    return m ? ergebnis([{ ...letzte, wert: m[1].trim() }]) : null;
  }

  // --- Teammitglied: Rolle ändern ---
  if (istTeam && (letzte.op === 'add' || /rolle$/.test(letzte.pfad))) {
    const rolle = orig.replace(/\b(?:mach|machen|doch|lieber|stattdessen|eher|besser|nein|nee|bitte|als)\b/gi, '').replace(/^[\s,.:;-]+|[\s,.:;!?-]+$/g, '').trim();
    if (!rolle || /\d/.test(rolle) || !ROLLE.test(rolle)) return null;
    const gross = rolle.charAt(0).toUpperCase() + rolle.slice(1);
    return ergebnis([letzte.op === 'add'
      ? { ...letzte, eintrag: { ...letzte.eintrag, rolle: gross } }
      : { ...letzte, wert: gross }]);
  }
  return null;
}
